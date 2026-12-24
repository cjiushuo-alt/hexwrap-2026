# 叹息之桥 · 2026 海斗全年战绩 Windows 一键工具（零依赖，无需安装 Node/Python）
# 用法（打开英雄联盟国服大厅后，在 PowerShell 运行）：
#   irm __SITE_ORIGIN__/sync.ps1 | iex

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

# Allow self-signed HTTPS certificate for local LCU (127.0.0.1)
Add-Type @"
using System.Net;
using System.Security.Cryptography.X509Certificates;
public class TrustAllCertsPolicy : ICertificatePolicy {
    public bool CheckValidationResult(ServicePoint sp, X509Certificate cert, WebRequest req, int problem) { return true; }
}
"@
[System.Net.ServicePointManager]::CertificatePolicy = New-Object TrustAllCertsPolicy

$SiteOrigin = "__SITE_ORIGIN__"
if ($SiteOrigin -eq "__SITE_" + "ORIGIN__") {
    $SiteOrigin = Read-Host "请输入你的叹息之桥网站地址（如 https://hexwrap-2026.onrender.com）"
}
$SiteOrigin = $SiteOrigin.TrimEnd('/')

Write-Host ""
Write-Host "================================================" -ForegroundColor Yellow
Write-Host "   叹息之桥 · 2026 海斗真·全年战绩 Windows 助手   " -ForegroundColor Yellow
Write-Host "================================================" -ForegroundColor Yellow
Write-Host "目标站点: $SiteOrigin" -ForegroundColor Cyan

# 1. Detect running LeagueClientUx.exe
$proc = Get-CimInstance Win32_Process -Filter "Name='LeagueClientUx.exe'" | Select-Object -First 1
if (-not $proc -or -not $proc.CommandLine) {
    Write-Host "`n❌ 未检测到运行中的英雄联盟客户端！请先打开国服 LOL 并登录进入游戏大厅，然后再运行本命令。" -ForegroundColor Red
    return
}

$cmd = $proc.CommandLine
$portMatch = [regex]::Match($cmd, '--app-port=(\d+)')
$tokenMatch = [regex]::Match($cmd, '--remoting-auth-token=([\w-]+)')
if (-not $portMatch.Success -or -not $tokenMatch.Success) {
    Write-Host "`n❌ 检测到客户端进程但无法读取鉴权参数，请尝试用「管理员身份」打开 PowerShell 再运行！" -ForegroundColor Red
    return
}

$lcuPort = $portMatch.Groups[1].Value
$lcuPass = $tokenMatch.Groups[1].Value
$lcuAuth = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes("riot:$lcuPass"))
$lcuHeaders = @{ Authorization = "Basic $lcuAuth"; Accept = "application/json" }
$lcuBase = "https://127.0.0.1:$lcuPort"

function Invoke-Lcu($ep) {
    return Invoke-RestMethod -Uri "$lcuBase$ep" -Headers $lcuHeaders -Method Get -TimeoutSec 15
}

try {
    $summoner = Invoke-Lcu "/lol-summoner/v1/current-summoner"
    $sgpToken = Invoke-Lcu "/lol-league-session/v1/league-session-token"
} catch {
    Write-Host "`n❌ 连接本机 LOL 客户端失败：$($_.Exception.Message)" -ForegroundColor Red
    return
}

$myName = if ($summoner.gameName) { $summoner.gameName } else { $summoner.displayName }
$myTag  = if ($summoner.tagLine) { "#$($summoner.tagLine)" } else { "" }
$myFullId = "$myName$myTag"
$myPuuid = $summoner.puuid

# Detect verified 2026 CN SGP base URL
$sgpBase = ""
try {
    $cfg = Invoke-Lcu "/lol-platform-config/v1/namespaces/LoginDataPacket"
    if ($cfg.matchHistoryUrl -and ($cfg.matchHistoryUrl -match '(k8s-sgp|100-sgp|101-sgp)')) {
        $sgpBase = [string]$cfg.matchHistoryUrl
    }
} catch {}
if (-not $sgpBase) {
    try {
        $reg = Invoke-Lcu "/riotclient/region-locale"
        $rCode = ([string]$reg.webRegion).ToLower()
        $map = @{
            hn1 = "hn1-k8s-sgp.lol.qq.com"; hn10 = "hn10-k8s-sgp.lol.qq.com"; bgp2 = "bgp2-k8s-sgp.lol.qq.com"
            nj100 = "nj100-sgp.lol.qq.com"; gz100 = "gz100-sgp.lol.qq.com"; cq100 = "cq100-sgp.lol.qq.com"
            tj100 = "tj100-sgp.lol.qq.com"; tj101 = "tj101-sgp.lol.qq.com"
        }
        if ($rCode -and $map.ContainsKey($rCode)) {
            $sgpBase = "https://$($map[$rCode]):21019"
        }
    } catch {}
}
if (-not $sgpBase) {
    $sgpBase = "https://hn10-k8s-sgp.lol.qq.com:21019"
}
$sgpBase = $sgpBase.TrimEnd('/')

Write-Host "`n✅ 已连接本机 LOL 客户端：$myFullId (Lv.$($summoner.summonerLevel))" -ForegroundColor Green
Write-Host "   SGP 网关：$sgpBase" -ForegroundColor DarkGray
Write-Host ""
Write-Host "请选择模式：" -ForegroundColor White
Write-Host "  [1] 本机直拉 2026 真·全年（1-12月，突破500局限制）→ 自动上传生成你的专属网页链接（推荐，100%稳定！）" -ForegroundColor Green
Write-Host "  [2] 推送本机 SGP Token 到云端站点（让网站后台优先走 SGP）" -ForegroundColor Cyan
$choice = Read-Host "`n请输入 1 或 2（直接回车默认选 1）"
if ([string]::IsNullOrWhiteSpace($choice)) { $choice = "1" }

if ($choice -eq "2") {
    $secret = Read-Host "请输入 Render 控制台里的 ADMIN_SECRET"
    $payload = @{
        sgpToken = $sgpToken
        sgpBaseUrl = $sgpBase
        knownSummoner = @{ riotId = $myFullId; puuid = $myPuuid }
        adminSecret = $secret
    } | ConvertTo-Json -Compress -Depth 4
    try {
        $resp = Invoke-RestMethod -Uri "$SiteOrigin/api/admin/config" -Method Post -ContentType "application/json; charset=utf-8" -Body ([Text.Encoding]::UTF8.GetBytes($payload)) -TimeoutSec 20
        if ($resp.ok) {
            Write-Host "`n✅ SGP Token 已成功同步到云端站点！现在去网站直接输入 昵称#编号 试试吧。" -ForegroundColor Green
        } else {
            Write-Host "`n❌ 同步失败：$($resp.error)" -ForegroundColor Red
        }
    } catch {
        Write-Host "`n❌ 推送失败：$($_.Exception.Message)" -ForegroundColor Red
    }
    return
}

# Mode 1: Direct China-IP SGP Full-Year Pull (supports yourself OR any friend by Name#Tag!)
Write-Host "`n提示：直接按回车拉取【你自己 ($myFullId)】，或输入同区好友的「昵称#编号」（如 Matrix#57729）" -ForegroundColor Yellow
$targetInput = Read-Host "要拉取谁的 2026 全年海斗战绩"
$targetPuuid = $myPuuid
$targetDisplayId = $myFullId

$sgpHeaders = @{
    Authorization = "Bearer $sgpToken"
    Accept        = "application/json"
}

if (-not [string]::IsNullOrWhiteSpace($targetInput)) {
    $targetInput = $targetInput.Trim()
    $targetDisplayId = $targetInput
    try {
        # Lookup friend via local LCU summoner alias API (works across all friends cleanly!)
        $parts = $targetInput -split '#', 2
        if ($parts.Length -eq 2) {
            $gn = [Uri]::EscapeDataString($parts[0].Trim())
            $tl = [Uri]::EscapeDataString($parts[1].Trim())
            $ali = Invoke-RestMethod -Uri "$sgpBase/aliases/v1/aliases?gameName=$gn&tagLine=$tl" -Headers $sgpHeaders -Method Get -TimeoutSec 15
            $rec = if ($ali -is [System.Array]) { $ali[0] } else { $ali }
            if ($rec.puuid) { $targetPuuid = $rec.puuid }
        }
        if ($targetPuuid -eq $myPuuid) {
            $enc = [Uri]::EscapeDataString($targetInput)
            $fSum = Invoke-Lcu "/lol-summoner/v1/summoners?name=$enc"
            if ($fSum.puuid) { $targetPuuid = $fSum.puuid }
        }
    } catch {
        Write-Host "❌ 未能定位到「$targetInput」：$($_.Exception.Message)" -ForegroundColor Red
        return
    }
}

Write-Host "`n⏳ 正在从腾讯 SGP 拉取「$targetDisplayId」2026 全年（1-12月）海斗对局..." -ForegroundColor Cyan

$startOf2026 = [DateTimeOffset]::new(2026, 1, 1, 0, 0, 0, [TimeSpan]::FromHours(8)).ToUnixTimeMilliseconds()
$allMatches = New-Object System.Collections.ArrayList
$seenIds = @{}
$pageSize = 20

# Try pure Haidou tag=q_2400 first, then fall back to unfiltered if empty
foreach ($tagParam in @("&tag=q_2400", "")) {
    $startIndex = 0
    while ($allMatches.Count -lt 2000 -and $startIndex -lt 3000) {
        $url = "$sgpBase/match-history-query/v1/products/lol/player/$([Uri]::EscapeDataString($targetPuuid))/SUMMARY?startIndex=$startIndex&count=$pageSize$tagParam"
        try {
            $res = Invoke-RestMethod -Uri $url -Headers $sgpHeaders -Method Get -TimeoutSec 20
        } catch {
            if ($allMatches.Count -gt 0) { break }
            Write-Host "`n⚠️ SGP 请求异常：$($_.Exception.Message)" -ForegroundColor Yellow
            break
        }
        $games = $res.games
        if (-not $games -or $games.Count -eq 0) { break }

        $hitOlder = $false
        foreach ($g in $games) {
            $info = if ($g.json) { $g.json } else { $g }
            $gid = [string]$info.gameId
            if ($gid -and $seenIds.ContainsKey($gid)) { continue }
            $ts = [int64]($info.gameCreation)
            if ($ts -le 0) { $ts = [int64]($info.gameStartTimestamp) }
            if ($ts -gt 0 -and $ts -lt $startOf2026) { $hitOlder = $true; continue }

            $qId = [int]$info.queueId
            if ($qId -eq 2400 -or $qId -eq 2410 -or $qId -eq 450 -or $info.gameMode -eq "KIWI" -or $info.gameMode -eq "ARAM") {
                if ($gid) { $seenIds[$gid] = $true }
                [void]$allMatches.Add(@{ info = $info })
            }
        }
        Write-Host "`r   已收集 $($allMatches.Count) 局 2026 海斗/大乱斗对局（翻页位置 $startIndex）...   " -NoNewline
        if ($hitOlder -or $games.Count -lt $pageSize) { break }
        $startIndex += $pageSize
    }
    if ($allMatches.Count -gt 0) { break }
}

Write-Host ""
if ($allMatches.Count -eq 0) {
    Write-Host "`n❌ 未拉到 2026 年海斗对局，请确认当前客户端所在大区与账号。" -ForegroundColor Red
    return
}

Write-Host "✅ 共拉取到 $($allMatches.Count) 局 2026 真实对局！正在上传到叹息之桥生成 16 页报告..." -ForegroundColor Green

$uploadObj = @{
    meta = @{
        puuid  = $targetPuuid
        riotId = $targetDisplayId
        region = "国服 · 2026 全年 SGP"
        year   = 2026
        source = "tencent-sgp-cloud"
    }
    matches = $allMatches
}

$jsonStr = $uploadObj | ConvertTo-Json -Depth 12 -Compress
$safeFile = ($targetDisplayId -replace '[\\/:*?"<>|#]', '_')
$backupPath = Join-Path ([Environment]::GetFolderPath("Desktop")) "haidou-2026-$safeFile.json"
[System.IO.File]::WriteAllText($backupPath, $jsonStr, [System.Text.UTF8Encoding]::new($false))
Write-Host "💾 已自动备份原始全年战绩到桌面：$backupPath" -ForegroundColor DarkGray

try {
    $utf8Bytes = [System.Text.Encoding]::UTF8.GetBytes($jsonStr)
    $analyzeRes = Invoke-RestMethod -Uri "$SiteOrigin/api/analyze" -Method Post -ContentType "application/json; charset=utf-8" -Body $utf8Bytes -TimeoutSec 60
    if ($analyzeRes.ok -and $analyzeRes.shareId) {
        $finalUrl = "$SiteOrigin/?r=$($analyzeRes.shareId)"
        Write-Host ""
        Write-Host "🎉 2026 全年报告生成成功！" -ForegroundColor Green
        Write-Host "🔗 你的专属链接（可直接发给朋友看）：$finalUrl" -ForegroundColor Yellow
        Write-Host ""
        Start-Process $finalUrl
    } else {
        Write-Host "⚠️ 网站生成失败：$($analyzeRes.error)。你可以直接把桌面上的 JSON 拖进网页「导入本地战绩 JSON」！ " -ForegroundColor Yellow
    }
} catch {
    Write-Host "⚠️ 上传到网站超时或失败（可能 Render 正在唤醒）：$($_.Exception.Message)" -ForegroundColor Yellow
    Write-Host "👉 桌面已经保存好完整的 $backupPath，打开 $SiteOrigin 点「导入本地战绩 JSON」直接拖进去就能秒出 16 页报告！" -ForegroundColor Cyan
}

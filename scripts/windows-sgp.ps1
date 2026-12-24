# 叹息之桥 · 2026 海斗真·全年 Windows 国内中继 & 直拉助手（零依赖）
# 用法（打开英雄联盟国服大厅后，在管理员 PowerShell 运行）：
#   irm __SITE_ORIGIN__/sync.ps1 | iex

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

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
Write-Host "=====================================================" -ForegroundColor Yellow
Write-Host "   叹息之桥 · 2026 海斗国内全年 SGP 中继 & 直拉助手   " -ForegroundColor Yellow
Write-Host "=====================================================" -ForegroundColor Yellow
Write-Host "目标站点: $SiteOrigin" -ForegroundColor Cyan

# Helper: Detect local LCU credentials fresh every time (handles client restarts!)
function Get-LocalLcu {
    $proc = Get-CimInstance Win32_Process -Filter "Name='LeagueClientUx.exe'" | Select-Object -First 1
    if (-not $proc -or -not $proc.CommandLine) {
        throw "未检测到运行中的英雄联盟客户端，请先打开国服 LOL 并停在游戏大厅"
    }
    $cmd = $proc.CommandLine
    $pm = [regex]::Match($cmd, '--app-port=(\d+)')
    $tm = [regex]::Match($cmd, '--remoting-auth-token=([\w-]+)')
    if (-not $pm.Success -or -not $tm.Success) {
        throw "无法读取客户端鉴权参数，请用「管理员身份」打开 PowerShell 再运行"
    }
    $port = $pm.Groups[1].Value
    $pass = $tm.Groups[1].Value
    $auth = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes("riot:$pass"))
    return @{
        Base    = "https://127.0.0.1:$port"
        Headers = @{ Authorization = "Basic $auth"; Accept = "application/json" }
    }
}

function Invoke-Lcu($lcu, $ep) {
    return Invoke-RestMethod -Uri "$($lcu.Base)$ep" -Headers $lcu.Headers -Method Get -TimeoutSec 15
}

# Fast slim raw SGP match (~1/15 size, zero O(n^2) array reallocation!)
function ConvertTo-SlimMatch($info) {
    $slimPlayers = @(foreach ($p in $info.participants) {
        @{
            puuid                          = $p.puuid
            teamId                         = $p.teamId
            championId                     = $p.championId
            championName                   = $p.championName
            riotIdGameName                 = $p.riotIdGameName
            riotIdTagline                  = $p.riotIdTagline
            summonerName                   = $p.summonerName
            win                            = [bool]$p.win
            kills                          = [int]$p.kills
            deaths                         = [int]$p.deaths
            assists                        = [int]$p.assists
            totalDamageDealtToChampions    = [int]$p.totalDamageDealtToChampions
            totalDamageTaken               = [int]$p.totalDamageTaken
            totalHeal                      = [int]$p.totalHeal
            totalDamageShieldedOnTeammates = [int]$p.totalDamageShieldedOnTeammates
            totalHealsOnTeammates          = [int]$p.totalHealsOnTeammates
            goldEarned                     = [int]$p.goldEarned
            timeCCingOthers                = [int]$p.timeCCingOthers
            totalTimeSpentDead             = [int]$p.totalTimeSpentDead
            totalMinionsKilled             = [int]$p.totalMinionsKilled
            neutralMinionsKilled           = [int]$p.neutralMinionsKilled
            turretKills                    = [int]$p.turretKills
            pentaKills                     = [int]$p.pentaKills
            quadraKills                    = [int]$p.quadraKills
            tripleKills                    = [int]$p.tripleKills
            doubleKills                    = [int]$p.doubleKills
            largestKillingSpree            = [int]$p.largestKillingSpree
            firstBloodKill                 = [bool]$p.firstBloodKill
            playerAugment1                 = [int]$p.playerAugment1
            playerAugment2                 = [int]$p.playerAugment2
            playerAugment3                 = [int]$p.playerAugment3
            playerAugment4                 = [int]$p.playerAugment4
            playerAugment5                 = [int]$p.playerAugment5
            playerAugment6                 = [int]$p.playerAugment6
        }
    })
    return @{
        info = @{
            gameId             = $info.gameId
            gameCreation       = $info.gameCreation
            gameStartTimestamp = $info.gameStartTimestamp
            gameDuration       = $info.gameDuration
            queueId            = $info.queueId
            gameMode           = $info.gameMode
            participants       = $slimPlayers
        }
    }
}

function Pull-FullYearSgp($lcu, $targetUid, $sgpHost, $serverName, $year, $progressCb) {
    $summoner = Invoke-Lcu $lcu "/lol-summoner/v1/current-summoner"
    $sgpToken = Invoke-Lcu $lcu "/lol-league-session/v1/league-session-token"
    $myName = if ($summoner.gameName) { $summoner.gameName } else { $summoner.displayName }
    $myTag  = if ($summoner.tagLine) { "#$($summoner.tagLine)" } else { "" }
    $myFullId = "$myName$myTag"

    $sgpBase = "https://$($sgpHost):21019"
    $sgpHeaders = @{ Authorization = "Bearer $sgpToken"; Accept = "application/json" }

    $targetPuuid = ""
    $displayId = $targetUid

    if ([string]::IsNullOrWhiteSpace($targetUid) -or $targetUid.ToLower() -eq $myFullId.ToLower()) {
        $targetPuuid = $summoner.puuid
        $displayId = $myFullId
    } elseif ($targetUid -match '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') {
        $targetPuuid = $targetUid
    } else {
        & $progressCb "正在国内 SGP 精准定位「$targetUid」..." 10
        $parts = $targetUid -split '#', 2
        if ($parts.Length -eq 2) {
            $gn = [Uri]::EscapeDataString($parts[0].Trim())
            $tl = [Uri]::EscapeDataString($parts[1].Trim())
            # Try LCU alias lookup first (works across friends cleanly), then SGP aliases
            try {
                $enc = [Uri]::EscapeDataString($targetUid)
                $lcuSum = Invoke-Lcu $lcu "/lol-summoner/v1/summoners?name=$enc"
                if ($lcuSum.puuid) { $targetPuuid = $lcuSum.puuid }
            } catch {}
            if (-not $targetPuuid) {
                try {
                    $ali = Invoke-RestMethod -Uri "$sgpBase/aliases/v1/aliases?gameName=$gn&tagLine=$tl" -Headers $sgpHeaders -Method Get -TimeoutSec 12
                    $rec = if ($ali -is [System.Array]) { $ali[0] } else { $ali }
                    if ($rec.puuid) { $targetPuuid = $rec.puuid }
                } catch {}
            }
        } else {
            try {
                $enc = [Uri]::EscapeDataString($targetUid)
                $lcuSum = Invoke-Lcu $lcu "/lol-summoner/v1/summoners?name=$enc"
                if ($lcuSum.puuid) { $targetPuuid = $lcuSum.puuid }
            } catch {}
        }
        if (-not $targetPuuid) {
            throw "未能在【$serverName】定位到「$targetUid」（请确认昵称#编号正确且与当前客户端同区）"
        }
    }

    $startOfYear = [DateTimeOffset]::new($year, 1, 1, 0, 0, 0, [TimeSpan]::FromHours(8)).ToUnixTimeMilliseconds()
    $allMatches = New-Object System.Collections.ArrayList
    $seenIds = @{}
    $pageSize = 20

    # Try pure Haidou tag=q_2400 first, then unfiltered fallback
    foreach ($tagParam in @("&tag=q_2400", "")) {
        $startIndex = 0
        while ($allMatches.Count -lt 2000 -and $startIndex -lt 3000) {
            $url = "$sgpBase/match-history-query/v1/products/lol/player/$([Uri]::EscapeDataString($targetPuuid))/SUMMARY?startIndex=$startIndex&count=$pageSize$tagParam"
            try {
                $res = Invoke-RestMethod -Uri $url -Headers $sgpHeaders -Method Get -TimeoutSec 18
            } catch {
                if ($allMatches.Count -gt 0) { break }
                throw "SGP 拉取失败：$($_.Exception.Message)"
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
                if ($ts -gt 0 -and $ts -lt $startOfYear) { $hitOlder = $true; continue }

                $qId = [int]$info.queueId
                if ($qId -eq 2400 -or $qId -eq 2410 -or $qId -eq 450 -or $info.gameMode -eq "KIWI" -or $info.gameMode -eq "ARAM") {
                    if ($gid) { $seenIds[$gid] = $true }
                    [void]$allMatches.Add((ConvertTo-SlimMatch $info))
                }
            }
            $pct = [Math]::Min(90, 15 + [int](($startIndex / 1000.0) * 75))
            & $progressCb "国内 SGP 正在拉取【$serverName】$year 全年海斗（已获 $($allMatches.Count) 局）..." $pct
            if ($hitOlder -or $games.Count -lt $pageSize) { break }
            $startIndex += $pageSize
        }
        if ($allMatches.Count -gt 0) { break }
    }

    if ($allMatches.Count -eq 0) {
        throw "在【$serverName】未查到「$displayId」的 $year 年海斗对局"
    }

    return @{
        meta = @{
            puuid  = $targetPuuid
            riotId = $displayId
            region = "$serverName · 2026 全年"
            year   = $year
            source = "tencent-sgp-cloud"
        }
        matches = $allMatches
    }
}

# Initial LCU verification
try {
    $lcu = Get-LocalLcu
    $me = Invoke-Lcu $lcu "/lol-summoner/v1/current-summoner"
    $meId = "$($me.gameName)#$($me.tagLine)"
    Write-Host "`n✅ 已连接本机 LOL 客户端：$meId (Lv.$($me.summonerLevel))" -ForegroundColor Green
} catch {
    Write-Host "`n❌ $($_.Exception.Message)" -ForegroundColor Red
    return
}

Write-Host ""
Write-Host "请选择模式：" -ForegroundColor White
Write-Host "  [1] 开启国内全年中继服务（推荐！窗口挂着放后台，所有朋友打开官网输 ID 自动查 1-12 月真全年）" -ForegroundColor Green
Write-Host "  [2] 单次本机直拉 1-12 月全年并直接弹出专属网页分享链接" -ForegroundColor Cyan
$choice = Read-Host "`n请输入 1 或 2（直接回车默认选 1）"
if ([string]::IsNullOrWhiteSpace($choice)) { $choice = "1" }

# =====================================================================
# MODE 1: Always-On Domestic Reverse Relay (Friends just use the website!)
# =====================================================================
if ($choice -eq "1") {
    $secret = Read-Host "请输入 Render 控制台里的 ADMIN_SECRET（输一次即可，窗口开着一直生效）"
    $adminHeaders = @{ "X-Admin-Secret" = $secret }

    Write-Host "`n🚀 国内 SGP 全年中继服务已启动！把这个窗口最小化放后台即可。" -ForegroundColor Green
    Write-Host "👉 现在把 $SiteOrigin 发给任何朋友，他们在网页输 ID 就会自动走你本机拉 1-12 月真全年！" -ForegroundColor Yellow
    Write-Host "   （按 Ctrl + C 可随时停止，停止后网站会自动无缝切回 WeGame 500 局通道）`n" -ForegroundColor DarkGray

    while ($true) {
        try {
            $poll = Invoke-RestMethod -Uri "$SiteOrigin/api/relay/poll?worker=win-sgp" -Headers $adminHeaders -Method Get -TimeoutSec 32
            if ($poll.ok -and $poll.job) {
                $job = $poll.job
                $now = (Get-Date).ToString("HH:mm:ss")
                Write-Host "[$now] 📩 收到官网查询：$($job.uid)（$($job.serverName) · $($job.sgpHost)）" -ForegroundColor Cyan
                try {
                    $freshLcu = Get-LocalLcu
                    $throttle = @{ ts = [DateTime]::MinValue }
                    $progressCb = {
                        param($msg, $pct)
                        Write-Host "`r      ⏳ $msg   " -NoNewline
                        # Only report progress across Pacific every 5s so SGP pagination runs at full domestic speed!
                        if (((Get-Date) - $throttle.ts).TotalMilliseconds -ge 5000) {
                            $throttle.ts = Get-Date
                            $pBody = @{ jobId = $job.jobId; message = $msg; current = $pct; total = 100; adminSecret = $secret } | ConvertTo-Json -Compress
                            try { Invoke-RestMethod -Uri "$SiteOrigin/api/relay/progress" -Headers $adminHeaders -Method Post -ContentType "application/json; charset=utf-8" -Body ([Text.Encoding]::UTF8.GetBytes($pBody)) -TimeoutSec 5 | Out-Null } catch {}
                        }
                    }

                    $dataset = Pull-FullYearSgp $freshLcu $job.uid $job.sgpHost $job.serverName ([int]$job.year) $progressCb
                    Write-Host ""
                    Write-Host "      ⬆️ 正在回传 $($dataset.matches.Count) 局全年数据给官网..." -ForegroundColor Yellow

                    $cBody = @{ jobId = $job.jobId; ok = $true; dataset = $dataset; adminSecret = $secret } | ConvertTo-Json -Depth 8 -Compress
                    Invoke-RestMethod -Uri "$SiteOrigin/api/relay/complete" -Headers $adminHeaders -Method Post -ContentType "application/json; charset=utf-8" -Body ([Text.Encoding]::UTF8.GetBytes($cBody)) -TimeoutSec 60 | Out-Null
                    Write-Host "      ✅ 完成！已把 $($job.uid) 的 $($dataset.matches.Count) 局全年报告送达官网浏览器！" -ForegroundColor Green
                } catch {
                    $errMsg = $_.Exception.Message
                    Write-Host "`n      ⚠️ 拉取失败：$errMsg" -ForegroundColor Red
                    $eBody = @{ jobId = $job.jobId; ok = $false; error = $errMsg; adminSecret = $secret } | ConvertTo-Json -Compress
                    try { Invoke-RestMethod -Uri "$SiteOrigin/api/relay/complete" -Headers $adminHeaders -Method Post -ContentType "application/json; charset=utf-8" -Body ([Text.Encoding]::UTF8.GetBytes($eBody)) -TimeoutSec 10 | Out-Null } catch {}
                }
            }
        } catch {
            $m = $_.Exception.Message
            if ($m -match "403") {
                Write-Host "❌ ADMIN_SECRET 校验失败，请检查是否从 Render 复制完整后重新运行！" -ForegroundColor Red
                return
            }
            Write-Host "[$( (Get-Date).ToString('HH:mm:ss') )] 网络波动，3 秒后自动重连... ($m)" -ForegroundColor DarkYellow
            Start-Sleep -Seconds 3
        }
    }
    return
}

# =====================================================================
# MODE 2: Single One-Shot Full-Year Pull + Auto-Open Share Link
# =====================================================================
$targetInput = Read-Host "直接回车拉取你自己 ($meId)，或输入同区好友的「昵称#编号」"
$sgpHost = "hn10-k8s-sgp.lol.qq.com"
$srvName = "黑色玫瑰"
try {
    $reg = Invoke-Lcu $lcu "/riotclient/region-locale"
    $rc = ([string]$reg.webRegion).ToLower()
    $map = @{
        hn1 = @("hn1-k8s-sgp.lol.qq.com", "艾欧尼亚"); hn10 = @("hn10-k8s-sgp.lol.qq.com", "黑色玫瑰")
        bgp2 = @("bgp2-k8s-sgp.lol.qq.com", "峡谷之巅"); nj100 = @("nj100-sgp.lol.qq.com", "联盟一区")
        gz100 = @("gz100-sgp.lol.qq.com", "联盟二区"); cq100 = @("cq100-sgp.lol.qq.com", "联盟三区")
        tj100 = @("tj100-sgp.lol.qq.com", "联盟四区"); tj101 = @("tj101-sgp.lol.qq.com", "联盟五区")
    }
    if ($rc -and $map.ContainsKey($rc)) { $sgpHost = $map[$rc][0]; $srvName = $map[$rc][1] }
} catch {}

try {
    $dataset = Pull-FullYearSgp $lcu $targetInput $sgpHost $srvName 2026 { param($msg, $pct) Write-Host "`r⏳ $msg   " -NoNewline }
    Write-Host "`n✅ 共拉取 $($dataset.matches.Count) 局 2026 全年对局！正在生成官网报告链接..." -ForegroundColor Green
    $jsonStr = $dataset | ConvertTo-Json -Depth 8 -Compress
    $res = Invoke-RestMethod -Uri "$SiteOrigin/api/analyze" -Method Post -ContentType "application/json; charset=utf-8" -Body ([Text.Encoding]::UTF8.GetBytes($jsonStr)) -TimeoutSec 60
    if ($res.ok -and $res.shareId) {
        $finalUrl = "$SiteOrigin/?r=$($res.shareId)"
        Write-Host "`n🎉 专属全年报告链接：$finalUrl`n" -ForegroundColor Yellow
        Start-Process $finalUrl
    }
} catch {
    Write-Host "`n❌ $($_.Exception.Message)" -ForegroundColor Red
}

import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import { execSync } from 'node:child_process';

// =========================================================================
// 1. Riot Official Cloud API (Account-v1 + Match-v5) — 外服全量 2026 云端拉取
// =========================================================================

const RIOT_ROUTING = {
  asia: 'https://asia.api.riotgames.com',         // KR / JP
  americas: 'https://americas.api.riotgames.com', // NA / BR / LAN / LAS
  europe: 'https://europe.api.riotgames.com',     // EUW / EUNE / TR / RU
  sea: 'https://sea.api.riotgames.com',           // TW / SG / VN / PH / TH / OCE
};

// 海克斯大乱斗 / 极地大乱斗常见 queueId
// 2400: ARAM Mayhem (海克斯大乱斗), 450: 极地大乱斗
const MAYHEM_QUEUE_IDS = new Set([2400, 2410, 1700, 1710]);
const ARAM_ALL_QUEUE_IDS = new Set([2400, 2410, 450]);

async function riotFetchJson(url, apiKey, retries = 3) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await fetch(url, {
      headers: { 'X-Riot-Token': apiKey },
    });
    if (res.status === 429) {
      const waitSec = Number(res.headers.get('Retry-After') || 2);
      await new Promise(r => setTimeout(r, (waitSec + 0.5) * 1000));
      continue;
    }
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Riot API 错误 (${res.status}): ${text.slice(0, 180)}`);
    }
    return await res.json();
  }
  throw new Error('Riot API 请求频率超限，请稍后重试');
}

export async function fetchRiotCloudMatches({
  gameName,
  tagLine,
  region = 'asia',
  apiKey,
  year = 2026,
  queueMode = 'mayhem_or_aram',
  maxMatches = 500,
  onProgress = () => {},
}) {
  if (!apiKey) throw new Error('请填写 Riot API Key（可在 developer.riotgames.com 免费获取）');
  if (!gameName || !tagLine) throw new Error('请填写完整的 Riot ID（格式：昵称#编号）');

  const base = RIOT_ROUTING[region] || RIOT_ROUTING.asia;
  onProgress({ stage: 'account', message: `正在云端查找 ${gameName}#${tagLine}...`, current: 0, total: 1 });

  const account = await riotFetchJson(
    `${base}/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`,
    apiKey
  );
  const puuid = account.puuid;

  const startTime = Math.floor(new Date(`${year}-01-01T00:00:00Z`).getTime() / 1000);
  const endTime = Math.floor(new Date(`${year}-12-31T23:59:59Z`).getTime() / 1000);

  // Paginate ALL 2026 match IDs
  const allIds = [];
  let start = 0;
  const pageSize = 100;
  const queueParam = queueMode === 'mayhem_only' ? '&queue=2400' : '';

  while (allIds.length < maxMatches) {
    onProgress({ stage: 'ids', message: `正在扫描 ${year} 全年对局列表（已发现 ${allIds.length} 局）...`, current: allIds.length, total: maxMatches });
    const ids = await riotFetchJson(
      `${base}/lol/match/v5/matches/by-puuid/${encodeURIComponent(puuid)}/ids?startTime=${startTime}&endTime=${endTime}&start=${start}&count=${pageSize}${queueParam}`,
      apiKey
    );
    if (!Array.isArray(ids) || ids.length === 0) break;
    allIds.push(...ids);
    if (ids.length < pageSize) break;
    start += pageSize;
  }

  const targetIds = allIds.slice(0, maxMatches);
  if (!targetIds.length) {
    throw new Error(`未在 ${region.toUpperCase()} 查到 ${year} 年的匹配对局，请确认区服与昵称。`);
  }

  const matches = [];
  for (let i = 0; i < targetIds.length; i++) {
    onProgress({
      stage: 'details',
      message: `正在拉取对局详情 (${i + 1}/${targetIds.length})...`,
      current: i + 1,
      total: targetIds.length,
    });
    const detail = await riotFetchJson(`${base}/lol/match/v5/matches/${targetIds[i]}`, apiKey);
    const qId = detail?.info?.queueId;
    const mode = detail?.info?.gameMode;
    const isHaidou = MAYHEM_QUEUE_IDS.has(qId) || mode === 'KIWI' ||
      (detail?.info?.participants || []).some(p => (p.playerAugment1 || 0) > 0);
    const isAram = ARAM_ALL_QUEUE_IDS.has(qId) || mode === 'ARAM';

    if (queueMode === 'mayhem_only' ? isHaidou : (isHaidou || isAram)) {
      matches.push(detail);
    }
    // Gentle pacing for personal Riot API key (20 req/s, 100 req/2min)
    if (i > 0 && i % 18 === 0) {
      await new Promise(r => setTimeout(r, 1100));
    }
  }

  return {
    meta: {
      puuid,
      gameName: account.gameName,
      tagLine: account.tagLine,
      riotId: `${account.gameName}#${account.tagLine}`,
      region: region.toUpperCase(),
      year,
      source: 'riot-cloud',
    },
    matches,
  };
}

// =========================================================================
// 2. Local LOL Client (LCU) Auto-Detect + Tencent SGP Cloud Full-Year Fetch
// =========================================================================

const insecureAgent = new https.Agent({ rejectUnauthorized: false });

function lcuRequest(port, password, endpoint) {
  return new Promise((resolve, reject) => {
    const auth = Buffer.from(`riot:${password}`).toString('base64');
    const req = https.request(
      {
        hostname: '127.0.0.1',
        port: Number(port),
        path: endpoint,
        method: 'GET',
        agent: insecureAgent,
        headers: { Authorization: `Basic ${auth}`, Accept: 'application/json' },
      },
      (res) => {
        let data = '';
        res.on('data', chunk => { data += chunk; });
        res.on('end', () => {
          if (res.statusCode >= 400) {
            return reject(new Error(`LCU ${res.statusCode}: ${data.slice(0, 120)}`));
          }
          try { resolve(JSON.parse(data)); }
          catch { resolve(data); }
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

export function detectLocalLcu() {
  // Method 1: Check common macOS & Windows lockfile locations
  const candidates = [
    '/Applications/League of Legends.app/Contents/LoL/lockfile',
    path.join(process.env.HOME || '', 'Applications/League of Legends.app/Contents/LoL/lockfile'),
    'C:\\Riot Games\\League of Legends\\lockfile',
    'C:\\Program Files\\WeGameApps\\英雄联盟\\LeagueClient\\lockfile',
    'D:\\WeGameApps\\英雄联盟\\LeagueClient\\lockfile',
  ];

  for (const file of candidates) {
    try {
      if (fs.existsSync(file)) {
        const content = fs.readFileSync(file, 'utf8').trim();
        const parts = content.split(':');
        if (parts.length >= 4) {
          return { port: parts[2], password: parts[3], source: file };
        }
      }
    } catch {}
  }

  // Method 2: Inspect running LeagueClientUx process command line
  try {
    const cmd = process.platform === 'win32'
      ? 'wmic PROCESS WHERE name=\'LeagueClientUx.exe\' GET commandline'
      : 'ps aux | grep -i LeagueClientUx';
    const out = execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const portMatch = out.match(/--app-port=(\d+)/);
    const tokenMatch = out.match(/--remoting-auth-token=([\w-]+)/);
    if (portMatch && tokenMatch) {
      return { port: portMatch[1], password: tokenMatch[1], source: 'process' };
    }
  } catch {}

  return null;
}

export async function getLocalLcuStatus() {
  const creds = detectLocalLcu();
  if (!creds) return { connected: false, reason: '未检测到运行中的英雄联盟客户端' };

  try {
    const summoner = await lcuRequest(creds.port, creds.password, '/lol-summoner/v1/current-summoner');
    const region = await lcuRequest(creds.port, creds.password, '/riotclient/region-locale').catch(() => ({}));
    return {
      connected: true,
      port: creds.port,
      summoner: {
        puuid: summoner.puuid,
        gameName: summoner.gameName || summoner.displayName,
        tagLine: summoner.tagLine || '',
        riotId: `${summoner.gameName || summoner.displayName}${summoner.tagLine ? '#' + summoner.tagLine : ''}`,
        summonerLevel: summoner.summonerLevel,
      },
      region: region.webRegion || region.region || 'CN',
    };
  } catch (err) {
    return { connected: false, reason: err.message };
  }
}

export async function extractLocalSgpToken() {
  const creds = detectLocalLcu();
  if (!creds) {
    throw new Error('未检测到运行中的英雄联盟客户端，请先启动游戏大厅');
  }
  const token = await lcuRequest(creds.port, creds.password, '/lol-league-session/v1/league-session-token');
  if (!token || typeof token !== 'string') {
    throw new Error('未能从客户端提取到 SGP Token，请确认客户端已登录进入大厅');
  }
  return token;
}

/**
 * Fetch full-year 2026 matches using local LCU credentials:
 * 1) First tries Tencent/Riot SGP Cloud endpoint with LCU session token (supports full-year pagination!)
 * 2) Falls back cleanly to LCU match history endpoint if SGP is unavailable.
 */
export async function fetchLocalLcuAndSgpMatches({ year = 2026, maxMatches = 600, queueMode = 'mayhem_or_aram', onProgress = () => {} }) {
  const creds = detectLocalLcu();
  if (!creds) {
    throw new Error('未检测到运行中的英雄联盟客户端，请先启动游戏大厅后再试（或使用云端 Riot API / JSON 导入）。');
  }

  const summoner = await lcuRequest(creds.port, creds.password, '/lol-summoner/v1/current-summoner');
  const puuid = summoner.puuid;
  const gameName = summoner.gameName || summoner.displayName || '召唤师';
  const tagLine = summoner.tagLine || '';
  const startOfYear = new Date(`${year}-01-01T00:00:00+08:00`).getTime();

  const matches = [];
  let usedSgp = false;

  // Attempt SGP Cloud full-year pagination using LCU JWT
  try {
    const sgpToken = await lcuRequest(creds.port, creds.password, '/lol-league-session/v1/league-session-token');
    const platformConfig = await lcuRequest(creds.port, creds.password, '/lol-platform-config/v1/namespaces/LoginDataPacket').catch(() => ({}));
    const sgpUrl = platformConfig?.matchHistoryUrl || '';
    if (sgpToken && sgpUrl) {
      let startIndex = 0;
      const count = 20;
      while (matches.length < maxMatches) {
        onProgress({ stage: 'sgp', message: `正在从腾讯 SGP 云端翻页拉取 ${year} 全年海斗战绩（已获 ${matches.length} 局）...`, current: matches.length, total: maxMatches });
        const url = `${sgpUrl.replace(/\/$/, '')}/match-history-query/v1/products/lol/player/${encodeURIComponent(puuid)}/SUMMARY?startIndex=${startIndex}&count=${count}`;
        const res = await fetch(url, { headers: { Authorization: `Bearer ${sgpToken}` } });
        if (!res.ok) break;
        const payload = await res.json();
        const games = payload?.games || [];
        if (!games.length) break;
        usedSgp = true;
        let hitOlderThanYear = false;
        for (const g of games) {
          const info = g.json || g;
          const ts = info.gameCreation || info.gameStartTimestamp || 0;
          if (ts && ts < startOfYear) { hitOlderThanYear = true; continue; }
          const qId = info.queueId;
          const isHaidou = MAYHEM_QUEUE_IDS.has(qId) || info.gameMode === 'KIWI';
          const isAram = ARAM_ALL_QUEUE_IDS.has(qId) || info.gameMode === 'ARAM';
          if (queueMode === 'mayhem_only' ? isHaidou : (isHaidou || isAram)) {
            matches.push({ info });
          }
        }
        if (hitOlderThanYear || games.length < count) break;
        startIndex += count;
      }
    }
  } catch {
    // Silent fallback to LCU direct match history
  }

  // Fallback / supplement: LCU direct paginated match history
  if (!usedSgp || matches.length === 0) {
    let begIndex = 0;
    const step = 20;
    while (begIndex < maxMatches) {
      onProgress({ stage: 'lcu', message: `正在通过客户端接口拉取战绩（第 ${begIndex + 1}-${begIndex + step} 局）...`, current: begIndex, total: maxMatches });
      const data = await lcuRequest(
        creds.port,
        creds.password,
        `/lol-match-history/v1/products/lol/${encodeURIComponent(puuid)}/matches?begIndex=${begIndex}&endIndex=${begIndex + step - 1}`
      ).catch(() => null);
      const games = data?.games?.games || [];
      if (!games.length) break;

      let hitOlder = false;
      for (const g of games) {
        const ts = g.gameCreation || 0;
        if (ts && ts < startOfYear) { hitOlder = true; continue; }
        const qId = g.queueId;
        const isHaidou = MAYHEM_QUEUE_IDS.has(qId) || g.gameMode === 'KIWI';
        const isAram = ARAM_ALL_QUEUE_IDS.has(qId) || g.gameMode === 'ARAM';
        if (queueMode === 'mayhem_only' ? isHaidou : (isHaidou || isAram)) {
          // Fetch full game detail for complete teammates/augments
          const detail = await lcuRequest(creds.port, creds.password, `/lol-match-history/v1/games/${g.gameId}`).catch(() => g);
          matches.push(detail);
        }
      }
      if (hitOlder || games.length < step) break;
      begIndex += step;
    }
  }

  if (!matches.length) {
    throw new Error(`已连接客户端（${gameName}），但未找到 ${year} 年的海克斯大乱斗/极地大乱斗对局记录。`);
  }

  return {
    meta: {
      puuid,
      gameName,
      tagLine,
      riotId: `${gameName}${tagLine ? '#' + tagLine : ''}`,
      region: '国服 · SGP/LCU',
      year,
      source: usedSgp ? 'tencent-sgp-cloud' : 'lcu-local',
    },
    matches,
  };
}

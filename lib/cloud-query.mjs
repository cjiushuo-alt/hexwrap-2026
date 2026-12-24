// 统一公网云端查询引擎：后端托管凭据，前端访客只需输入 UID / 召唤师 ID 即可直接查 2026 全年海斗战绩
// 支持三大真实上游通道：
// 1) 腾讯国服 SGP 云端网关（SGP_TOKEN — 含完整 playerAugment1..4 海克斯强化符文）
// 2) 腾讯国服 WeGame 云端接口（WEGAME_COOKIE — 支持按 UID / OpenID / 召唤师昵称查全区）
// 3) Riot 官方云端 API（RIOT_API_KEY — 支持韩/日/台/美/欧全外服）

import { findCnServer, getSgpBaseUrl, RIOT_REGIONS } from './cn-servers.mjs';
import { fetchRiotCloudMatches } from './fetchers.mjs';

const MAYHEM_QUEUE_IDS = new Set([2400, 2410, 1700, 1710]);
const ARAM_ALL_QUEUE_IDS = new Set([2400, 2410, 450]);

// =========================================================================
// Channel 1: Tencent SGP Cloud Query (按 昵称#编号 或 PUUID 查国服任意玩家)
// =========================================================================
async function queryCnViaSgp({ uid, serverCode, sgpToken, sgpBaseUrl = '', knownPuuids = {}, year = 2026, queueMode = 'mayhem_or_aram', maxMatches = 1500, onProgress = () => {} }) {
  const srv = findCnServer(serverCode);
  // Always use verified 2026 k8s/mega-region host unless sgpBaseUrl is already a verified k8s/100 host
  const useOverride = sgpBaseUrl && /(k8s-sgp|100-sgp|101-sgp)/.test(sgpBaseUrl);
  const sgpBase = (useOverride ? sgpBaseUrl : getSgpBaseUrl(srv.code)).replace(/\/$/, '');
  const headers = {
    Authorization: `Bearer ${sgpToken}`,
    Accept: 'application/json',
    'User-Agent': 'LeagueOfLegendsClient/16.24',
  };

  let puuid = knownPuuids[uid.toLowerCase()] || '';
  let displayRiotId = uid;

  // Detect if user already passed a UUID-style PUUID
  if (!puuid && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uid)) {
    puuid = uid;
  } else if (!puuid) {
    onProgress({ stage: 'lookup', message: `正在【${srv.name}】SGP 云端定位召唤师 ${uid}...`, current: 5, total: 100 });
    const [gameName, tagLine] = uid.includes('#') ? uid.split('#') : [uid, ''];
    const lookupUrl = tagLine
      ? `${sgpBase}/aliases/v1/aliases?gameName=${encodeURIComponent(gameName)}&tagLine=${encodeURIComponent(tagLine)}`
      : `${sgpBase}/summoner-ledge/v1/regions/${srv.sgp}/summoners/name/${encodeURIComponent(gameName)}`;

    const res = await fetch(lookupUrl, { headers, signal: AbortSignal.timeout(10000) });
    if (res.status === 401 || res.status === 403) {
      throw new Error(`SGP Token 无效或跨区不匹配 (HTTP ${res.status})`);
    }
    if (!res.ok) {
      throw new Error(`SGP 查人失败 (HTTP ${res.status})`);
    }
    const data = await res.json();
    const record = Array.isArray(data) ? data[0] : data;
    puuid = record?.puuid || '';
    if (record?.alias?.game_name) {
      displayRiotId = `${record.alias.game_name}#${record.alias.tag_line || ''}`;
    } else if (record?.gameName) {
      displayRiotId = `${record.gameName}${record.tagLine ? '#' + record.tagLine : ''}`;
    }
    if (!puuid) {
      throw new Error(`SGP 未返回「${uid}」的 PUUID`);
    }
  }

  const startOfYear = new Date(`${year}-01-01T00:00:00+08:00`).getTime();
  const matches = [];
  const seenIds = new Set();
  const pageSize = 20;

  // Try server-side queue tag `q_2400` first (much faster & digs deeper into pure Haidou history!), then fallback to unfiltered
  const tagAttempts = queueMode === 'mayhem_only' ? ['&tag=q_2400', ''] : ['&tag=q_2400', ''];
  for (const tagQuery of tagAttempts) {
    let startIndex = 0;
    while (matches.length < maxMatches && startIndex < 3000) {
      onProgress({
        stage: 'sgp',
        message: `正在从 SGP 拉取【${srv.name}】${year} 全年海斗对局（已收集 ${matches.length} 局）...`,
        current: Math.min(94, 10 + Math.round((startIndex / 1000) * 82)),
        total: 100,
      });

      const url = `${sgpBase}/match-history-query/v1/products/lol/player/${encodeURIComponent(puuid)}/SUMMARY?startIndex=${startIndex}&count=${pageSize}${tagQuery}`;
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(12000) });
      if (!res.ok) {
        if (matches.length > 0) break;
        throw new Error(`SGP 拉取战绩失败（HTTP ${res.status}）`);
      }
      const payload = await res.json();
      const games = payload?.games || [];
      if (!games.length) break;

      let hitOlder = false;
      for (const g of games) {
        const info = g.json || g;
        const gid = String(info.gameId || g.metadata?.match_id || '');
        if (gid && seenIds.has(gid)) continue;
        const ts = Number(info.gameCreation || info.gameStartTimestamp || 0);
        if (ts && ts < startOfYear) { hitOlder = true; continue; }
        const qId = Number(info.queueId || 0);
        const isHaidou = MAYHEM_QUEUE_IDS.has(qId) || info.gameMode === 'KIWI' ||
          (info.participants || []).some(p => (p.playerAugment1 || 0) > 0);
        const isAram = ARAM_ALL_QUEUE_IDS.has(qId) || info.gameMode === 'ARAM';
        if (queueMode === 'mayhem_only' ? isHaidou : (isHaidou || isAram)) {
          if (gid) seenIds.add(gid);
          matches.push({ info });
        }
      }
      if (hitOlder || games.length < pageSize) break;
      startIndex += pageSize;
    }
    if (matches.length > 0) break;
  }

  if (!matches.length) {
    throw new Error(`已在【${srv.name}】查到「${displayRiotId}」，但 ${year} 年暂无海克斯大乱斗/极地大乱斗对局记录。`);
  }

  return {
    meta: {
      puuid,
      riotId: displayRiotId,
      region: `${srv.name} · 国服`,
      year,
      source: 'tencent-sgp-cloud',
    },
    matches,
  };
}

// =========================================================================
// Channel 2: Tencent WeGame Cloud API (支持按 UID / OpenID / 召唤师昵称查国服)
// =========================================================================
async function wegamePost(endpoint, body, cookie, retries = 2) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(`https://www.wegame.com.cn/api/v1/wegame.pallas.game.LolBattle/${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json;charset=UTF-8',
          Cookie: cookie,
          Origin: 'https://www.wegame.com.cn',
          Referer: 'https://www.wegame.com.cn/helper/lol/v2/index.html',
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) throw new Error(`WeGame 接口异常 (HTTP ${res.status})`);
      const json = await res.json();
      if (json?.result?.error_code && json.result.error_code !== 0) {
        const code = json.result.error_code;
        if (code === 8000102 || code === 1000003) {
          throw new Error('WeGame 登录态 Cookie 已失效，请站长更新 WEGAME_COOKIE');
        }
        throw new Error(`WeGame 返回错误 (${code}): ${json.result.error_message || '查询失败'}`);
      }
      return json;
    } catch (err) {
      lastErr = err;
      if (String(err.message).includes('已失效')) throw err;
      if (attempt < retries) {
        await new Promise(r => setTimeout(r, 350 * (attempt + 1)));
      }
    }
  }
  throw lastErr;
}

function safeDecodeName(raw) {
  if (!raw) return '';
  try { return decodeURIComponent(String(raw).replace(/\+/g, ' ')); } catch { return String(raw); }
}

function normalizeWeGameDetail(detail, targetOpenId, battleMeta) {
  const info = detail?.battle_detail || detail;
  const players = info?.player_details || [];
  if (!players.length) return null;

  const me = players.find(p => p.openid === targetOpenId) || players[0];
  const myTeam = String(me.teamId || me.team || '100');
  const allies = players.filter(p => String(p.teamId || p.team || '100') === myTeam);
  const enemies = players.filter(p => String(p.teamId || p.team || '100') !== myTeam);

  const teamKills = Math.max(1, allies.reduce((s, p) => s + Number(p.championsKilled || 0), 0));
  const teamDamage = Math.max(1, allies.reduce((s, p) => s + Number(p.totalDamageToChampions || 0), 0));
  const teamTaken = Math.max(1, allies.reduce((s, p) => s + Number(p.totalDamageTaken || 0), 0));

  const kills = Number(me.championsKilled || 0);
  const deaths = Number(me.numDeaths || 0);
  const assists = Number(me.assists || 0);
  const win = String(me.win || battleMeta?.win || '').toLowerCase() === 'win' || me.win === 1 || me.win === true;

  const tsRaw = Number(info.game_start_time || battleMeta?.game_start_time || Date.now());
  const timestamp = tsRaw < 1e12 ? tsRaw * 1000 : tsRaw;

  const augments = [
    me.playerAugment1, me.playerAugment2, me.playerAugment3,
    me.playerAugment4, me.playerAugment5, me.playerAugment6,
    ...(Array.isArray(me.augments) ? me.augments : []),
  ].map(Number).filter(n => Number.isFinite(n) && n > 0);

  const honour = me.battleHonour || {};

  return {
    _normalized: true,
    matchId: String(info.game_id || battleMeta?.game_id || timestamp),
    timestamp,
    duration: Math.max(60, Number(info.game_time_played || battleMeta?.game_time_played || 1080)),
    queueId: Number(info.game_queue_id || battleMeta?.game_queue_id || 2400),
    win,
    championId: Number(me.championId || battleMeta?.champion_id || 0),
    kills,
    deaths,
    assists,
    damage: Number(me.totalDamageToChampions || 0),
    taken: Number(me.totalDamageTaken || 0),
    heal: Number(me.totalHealth || 0) + Number(me.totalHealthToMate || 0),
    gold: Number(me.goldEarned || 0),
    ccTime: Number(me.timeCcingOthers || me.timeCCingOthers || 0),
    deadSeconds: Number(me.totalTimeSpentDead || deaths * 22),
    cs: Number(me.allMinionsKilled || me.minionsKilled || 0),
    turretKills: Number(me.turretsKilled || 0),
    teamKills,
    teamDamage,
    teamTaken,
    pentaKills: Number(me.pentaKills || 0),
    quadraKills: Number(me.quadraKills || 0),
    tripleKills: Number(me.tripleKills || 0),
    doubleKills: Number(me.doubleKills || 0),
    largestKillingSpree: Number(me.largestKillingSpree || 0),
    firstBlood: Boolean(me.firstBlood),
    mvp: win && Boolean(honour.isMvp || battleMeta?.was_mvp),
    svp: !win && Boolean(honour.isSvp || battleMeta?.was_svp),
    augments: [...new Set(augments)],
    teammates: allies.filter(p => p !== me).map(p => ({
      puuid: p.openid || safeDecodeName(p.tagName || p.name),
      name: safeDecodeName(p.tagName || p.name),
      championId: Number(p.championId || 0),
    })).filter(t => t.name),
    enemyChamps: enemies.map(p => Number(p.championId || 0)).filter(Boolean),
  };
}

async function queryCnViaWeGame({ uid, serverCode, wegameCookie, year = 2026, queueMode = 'mayhem_or_aram', maxMatches = 500, onProgress = () => {} }) {
  const srv = findCnServer(serverCode);
  let openid = '';
  let areaId = srv.areaId;
  let displayName = uid;

  // Support direct base64 OpenID (e.g. "OapmUdtY3hWv+r/ZCwChmQ==") or SummonerName#tag_num search
  const looksLikeOpenId = /^[A-Za-z0-9+/=_-]{20,48}$/.test(uid) && uid.endsWith('==');
  if (looksLikeOpenId) {
    openid = uid;
  } else {
    const hasTag = uid.includes('#');
    const [rawName, rawTag] = hasTag ? uid.split('#') : [uid, ''];
    const cleanName = rawName.trim();
    const cleanTag = (rawTag || '').trim();
    const searchKeyword = hasTag ? `${cleanName}#${cleanTag}` : cleanName;

    onProgress({ stage: 'lookup', message: `正在 WeGame 云端精准定位「${searchKeyword}」...`, current: 6, total: 100 });
    const search = await wegamePost('SearchPlayer', {
      nickname: searchKeyword,
      from_src: 'lol_helper',
    }, wegameCookie);
    let players = search?.players || [];

    // If user entered #tag, strictly match that exact tag_num (never silently fall back to another player!)
    let matched = null;
    if (hasTag && cleanTag) {
      matched = players.find(p => String(p.tag_num) === cleanTag && Number(p.area) === srv.areaId)
        || players.find(p => String(p.tag_num) === cleanTag);
      if (!matched) {
        throw new Error(`未在 WeGame 查到「${searchKeyword}」，请检查昵称与 #编号 是否完全一致`);
      }
    } else {
      // No #tag provided: try up to 3 pages via `tag` cursor to find exact area match
      let allFound = [...players];
      for (let page = 0; page < 3 && players.length === 10; page++) {
        if (allFound.some(p => Number(p.area) === srv.areaId)) break;
        const lastTag = players[players.length - 1]?.tag_num;
        if (!lastTag) break;
        const next = await wegamePost('SearchPlayer', {
          nickname: cleanName,
          tag: String(lastTag),
          from_src: 'lol_helper',
        }, wegameCookie).catch(() => ({ players: [] }));
        players = next?.players || [];
        allFound.push(...players);
      }

      if (!allFound.length) {
        throw new Error(`未在 WeGame 查到召唤师「${cleanName}」，请检查名字或带上 #编号 精确查询`);
      }
      const sameArea = allFound
        .filter(p => Number(p.area) === srv.areaId)
        .sort((a, b) => (b.level || 0) - (a.level || 0));
      if (!sameArea.length) {
        throw new Error(`未在【${srv.name}】查到「${cleanName}」（该名字重名较多，请带上 #编号 精确查询，例如 ${cleanName}#24397）`);
      }
      matched = sameArea[0];
    }

    if (!matched?.openid) {
      throw new Error(`未在 WeGame 匹配到「${uid}」的有效账号`);
    }
    openid = matched.openid;
    areaId = Number(matched.area || srv.areaId);
    displayName = matched.tag_num ? `${cleanName}#${matched.tag_num}` : cleanName;
  }

  const startOfYear = new Date(`${year}-01-01T00:00:00+08:00`).getTime();
  const battleMetas = [];
  let offset = 0;
  const pageSize = 10; // Tencent WeGame GetBattleList max safe page size is 10!

  while (battleMetas.length < maxMatches && offset < 500) {
    onProgress({
      stage: 'list',
      message: `正在扫描 ${findCnServer(areaId).name} ${year} 全年战绩（已发现 ${battleMetas.length} 局海斗/大乱斗）...`,
      current: Math.min(45, 10 + Math.round((offset / 220) * 35)),
      total: 100,
    });
    let listRes;
    try {
      listRes = await wegamePost('GetBattleList', {
        account_type: 2,
        id: openid,
        area: areaId,
        offset,
        count: pageSize,
        filter: '',
        from_src: 'lol_helper',
      }, wegameCookie);
    } catch (e) {
      if (battleMetas.length > 0) break;
      throw e;
    }

    const battles = listRes?.battles || [];
    if (!battles.length) break;

    let hitOlder = false;
    for (const b of battles) {
      const tsRaw = Number(b.game_start_time || 0);
      const ts = tsRaw < 1e12 ? tsRaw * 1000 : tsRaw;
      if (ts && ts < startOfYear) { hitOlder = true; continue; }
      const qId = Number(b.game_queue_id || 0);
      const isHaidou = MAYHEM_QUEUE_IDS.has(qId);
      const isAram = ARAM_ALL_QUEUE_IDS.has(qId) || Number(b.map_id) === 12;
      if (queueMode === 'mayhem_only' ? isHaidou : (isHaidou || isAram)) {
        battleMetas.push(b);
      }
    }
    if (hitOlder || battles.length < pageSize) break;
    offset += pageSize;
  }

  if (!battleMetas.length) {
    throw new Error(`已定位到「${displayName}」（${findCnServer(areaId).name}），但 ${year} 年暂无公开的海斗/大乱斗对局（或对方在 WeGame 开启了隐藏战绩）。`);
  }

  // Concurrent batched GetBattleDetail (8 workers + retry -> fast & stable!)
  const matches = [];
  const concurrency = 8;
  let completed = 0;

  for (let i = 0; i < battleMetas.length; i += concurrency) {
    const chunk = battleMetas.slice(i, i + concurrency);
    const results = await Promise.all(chunk.map(async (meta) => {
      try {
        const detail = await wegamePost('GetBattleDetail', {
          account_type: 2,
          id: openid,
          area: areaId,
          game_id: String(meta.game_id),
          from_src: 'lol_helper',
        }, wegameCookie);
        return normalizeWeGameDetail(detail, openid, meta);
      } catch {
        return null;
      }
    }));
    for (const item of results) {
      if (item) matches.push(item);
    }
    completed += chunk.length;
    onProgress({
      stage: 'details',
      message: `正在拉取海斗对局详情与海克斯符文 (${completed}/${battleMetas.length})...`,
      current: 45 + Math.round((completed / battleMetas.length) * 50),
      total: 100,
    });
  }

  if (!matches.length) {
    throw new Error('对局详情拉取全部失败，请稍后重试或刷新 WeGame Cookie。');
  }

  return {
    meta: {
      puuid: openid,
      riotId: displayName,
      region: `${findCnServer(areaId).name} · 国服`,
      year,
      source: 'wegame-cloud',
    },
    matches,
  };
}

// =========================================================================
// Unified Public Query Router
// =========================================================================
export async function executePublicCloudQuery({
  uid,
  serverCode = 'HN1',
  year = 2026,
  queueMode = 'mayhem_or_aram',
  maxMatches = 400,
  credentials = {},
  onProgress = () => {},
}) {
  const cleanUid = String(uid || '').trim();
  if (!cleanUid) throw new Error('请输入要查询的召唤师 ID（如 猫猫头#47921）或 UID');

  const riotReg = RIOT_REGIONS.find(r => r.code === serverCode);

  // Route A: Riot Overseas Server
  if (riotReg) {
    const apiKey = credentials.riotApiKey;
    if (!apiKey) {
      throw new Error('NEED_CONFIG:riot:本站尚未配置外服 RIOT_API_KEY。站长在后台配置一次后，所有访客即可免 Key 输入 ID 直接查外服！');
    }
    if (!cleanUid.includes('#')) {
      throw new Error('外服查询请按「昵称#编号」格式输入，例如 Hide on bush#KR1');
    }
    const [gameName, tagLine] = cleanUid.split('#');
    return await fetchRiotCloudMatches({
      gameName,
      tagLine,
      region: riotReg.routing,
      apiKey,
      year,
      queueMode,
      maxMatches,
      onProgress,
    });
  }

  // Route B: China Server — prefer SGP (includes full Hextech Augment IDs & 1500+ matches), fallback to WeGame
  if (credentials.sgpToken) {
    try {
      return await queryCnViaSgp({
        uid: cleanUid,
        serverCode,
        sgpToken: credentials.sgpToken,
        sgpBaseUrl: credentials.sgpBaseUrl || '',
        knownPuuids: credentials.knownPuuids || {},
        year,
        queueMode,
        maxMatches: Math.max(maxMatches, 1500),
        onProgress,
      });
    } catch (sgpErr) {
      if (!credentials.wegameCookie) throw sgpErr;
      onProgress({ stage: 'fallback', message: `SGP 通道受限（${sgpErr.message}），正在切换 WeGame 云端通道...`, current: 8, total: 100 });
    }
  }

  if (credentials.wegameCookie) {
    return await queryCnViaWeGame({
      uid: cleanUid,
      serverCode,
      wegameCookie: credentials.wegameCookie,
      year,
      queueMode,
      maxMatches,
      onProgress,
    });
  }

  throw new Error('NEED_CONFIG:cn:本站尚未配置国服云端查询凭据（SGP_TOKEN 或 WEGAME_COOKIE）。站长在右上角「⚙️ 站长配置」填入一次，所有人打开链接输入 UID 就能直接查！');
}

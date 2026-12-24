import { getChampionInfo, getChampionSplashUrl, getChampionIconUrl } from './champions.mjs';
import { getAugmentInfo } from './augments.mjs';

/**
 * Normalize a Riot Match-v5 / Tencent SGP / LCU match object into a uniform internal record
 * focused on the target player (matched by puuid or riotId / summonerName).
 */
export function normalizeMatch(raw, targetIdentifier = {}) {
  // Already normalized?
  if (raw && raw._normalized) return raw;

  const info = raw?.info || raw;
  const participants = info?.participants || [];
  if (!participants.length) return null;

  let me = null;
  if (targetIdentifier.puuid) {
    me = participants.find(p => p.puuid === targetIdentifier.puuid);
  }
  if (!me && targetIdentifier.gameName) {
    const gn = targetIdentifier.gameName.toLowerCase();
    const tl = (targetIdentifier.tagLine || '').toLowerCase();
    me = participants.find(p =>
      (p.riotIdGameName || p.summonerName || '').toLowerCase() === gn &&
      (!tl || (p.riotIdTagline || '').toLowerCase() === tl)
    );
  }
  if (!me && raw?.participantIdentities) {
    // LCU classic format
    const myPid = raw.participantIdentities.find(pi =>
      (targetIdentifier.puuid && pi.player?.puuid === targetIdentifier.puuid) ||
      (targetIdentifier.gameName && (pi.player?.gameName || pi.player?.summonerName || '').toLowerCase() === targetIdentifier.gameName.toLowerCase())
    )?.participantId;
    if (myPid) me = participants.find(p => p.participantId === myPid);
  }
  if (!me) me = participants[0];

  const stats = me.stats || me;
  const teamId = me.teamId || 100;
  const allies = participants.filter(p => (p.teamId || 100) === teamId);
  const enemies = participants.filter(p => (p.teamId || 100) !== teamId);

  const teamKills = Math.max(1, allies.reduce((s, p) => s + ((p.stats || p).kills || 0), 0));
  const teamDamage = Math.max(1, allies.reduce((s, p) => s + ((p.stats || p).totalDamageDealtToChampions || 0), 0));
  const teamTaken = Math.max(1, allies.reduce((s, p) => s + ((p.stats || p).totalDamageTaken || 0), 0));

  const kills = Number(stats.kills || 0);
  const deaths = Number(stats.deaths || 0);
  const assists = Number(stats.assists || 0);
  const damage = Number(stats.totalDamageDealtToChampions || 0);
  const taken = Number(stats.totalDamageTaken || 0);
  const heal = Number(stats.totalHeal || 0) + Number(stats.totalDamageShieldedOnTeammates || 0) + Number(stats.totalHealsOnTeammates || 0);
  const gold = Number(stats.goldEarned || 0);
  const ccTime = Number(stats.timeCCingOthers || stats.totalTimeCCDealt || 0);
  const deadSeconds = Number(stats.totalTimeSpentDead || deaths * 22);
  const duration = Math.max(60, Number(info.gameDuration > 100000 ? info.gameDuration / 1000 : info.gameDuration || 1080));
  const timestamp = Number(info.gameStartTimestamp || info.gameCreation || Date.now());
  const win = Boolean(stats.win);

  const champ = getChampionInfo(me.championId || me.championName);
  const augments = [
    stats.playerAugment1,
    stats.playerAugment2,
    stats.playerAugment3,
    stats.playerAugment4,
    stats.playerAugment5,
    stats.playerAugment6,
  ]
    .concat(Array.isArray(stats.augments) ? stats.augments : [])
    .map(Number)
    .filter(n => Number.isFinite(n) && n > 0);

  const uniqueAugments = [...new Set(augments)];

  const teammates = allies
    .filter(p => p !== me)
    .map(p => {
      const name = p.riotIdGameName
        ? `${p.riotIdGameName}${p.riotIdTagline ? '#' + p.riotIdTagline : ''}`
        : (p.summonerName || p.playerName || '');
      return {
        puuid: p.puuid || name,
        name: name || `队友#${p.participantId || '?'}`,
        championId: p.championId || 0,
      };
    })
    .filter(t => t.name && !t.name.startsWith('队友#'));

  const enemyChamps = enemies.map(p => getChampionInfo(p.championId || p.championName).id);

  // Simple MVP / SVP score
  const scoreOf = (p) => {
    const s = p.stats || p;
    const kda = ((s.kills || 0) + (s.assists || 0)) / Math.max(1, s.deaths || 0);
    return kda * 12 + (s.totalDamageDealtToChampions || 0) / 1800 + (s.totalDamageTaken || 0) / 3800 + (s.timeCCingOthers || 0) * 0.35;
  };
  const allyScores = allies.map(p => ({ p, sc: scoreOf(p) })).sort((a, b) => b.sc - a.sc);
  const isTopAlly = allyScores[0]?.p === me;

  return {
    _normalized: true,
    matchId: raw?.metadata?.matchId || String(info.gameId || `${timestamp}_${champ.id}`),
    timestamp,
    duration,
    queueId: Number(info.queueId || 2400),
    win,
    championId: champ.id,
    championKey: champ.key,
    kills,
    deaths,
    assists,
    damage,
    taken,
    heal,
    gold,
    ccTime,
    deadSeconds,
    cs: Number(stats.totalMinionsKilled || 0) + Number(stats.neutralMinionsKilled || 0),
    turretKills: Number(stats.turretKills || 0),
    teamKills,
    teamDamage,
    teamTaken,
    pentaKills: Number(stats.pentaKills || 0),
    quadraKills: Number(stats.quadraKills || 0),
    tripleKills: Number(stats.tripleKills || 0),
    doubleKills: Number(stats.doubleKills || 0),
    largestKillingSpree: Number(stats.largestKillingSpree || 0),
    firstBlood: Boolean(stats.firstBloodKill),
    mvp: win && isTopAlly,
    svp: !win && isTopAlly,
    augments: uniqueAugments,
    teammates,
    enemyChamps,
  };
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function round(v, d = 1) {
  const f = 10 ** d;
  return Math.round(v * f) / f;
}

// Always interpret timestamps in Beijing Time (UTC+8) so cloud servers running in UTC (Render/Railway) stay 100% accurate!
function bjDate(ts) {
  const d = new Date(Number(ts) + 8 * 3600 * 1000);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth(),       // 0..11
    day: d.getUTCDate(),          // 1..31
    hour: d.getUTCHours(),        // 0..23
    minute: d.getUTCMinutes(),    // 0..59
    dow: d.getUTCDay(),           // 0..6
  };
}

function fmtBjDate(ts) {
  const d = bjDate(ts);
  return `${d.year}.${String(d.month + 1).padStart(2, '0')}.${String(d.day).padStart(2, '0')}`;
}

export function maskRiotId(riotId) {
  const str = String(riotId || '海斗召唤师#2026');
  const [name, tag] = str.split('#');
  const maskedName = name.length <= 1 ? `${name}*` : `${name[0]}${'*'.repeat(Math.min(2, name.length - 1))}`;
  const maskedTag = tag ? `#${tag.slice(0, 2)}${'*'.repeat(Math.max(1, tag.length - 2))}` : '';
  return `${maskedName}${maskedTag}`;
}

/**
 * Compute full 15-page 2026 海斗年度报告 from an array of matches.
 */
export function analyzeMatches(rawMatches, meta = {}) {
  const target = {
    puuid: meta.puuid || '',
    gameName: meta.gameName || '',
    tagLine: meta.tagLine || '',
  };

  let matches = (rawMatches || [])
    .map(m => normalizeMatch(m, target))
    .filter(Boolean)
    .sort((a, b) => a.timestamp - b.timestamp);

  // Filter to year if requested and matches exist in that year (using Beijing Time!)
  const targetYear = meta.year || 2026;
  const yearMatches = matches.filter(m => bjDate(m.timestamp).year === targetYear);
  if (yearMatches.length >= 1) {
    matches = yearMatches;
  }

  if (!matches.length) {
    throw new Error('没有找到可分析的海斗对局数据，请检查时间范围或导入有效战绩 JSON。');
  }

  const totalGames = matches.length;
  const wins = matches.filter(m => m.win).length;
  const losses = totalGames - wins;
  const winRate = round((wins / totalGames) * 100, 1);

  const sum = (fn) => matches.reduce((acc, m) => acc + fn(m), 0);
  const totalKills = sum(m => m.kills);
  const totalDeaths = sum(m => m.deaths);
  const totalAssists = sum(m => m.assists);
  const totalDamage = sum(m => m.damage);
  const totalTaken = sum(m => m.taken);
  const totalHeal = sum(m => m.heal);
  const totalGold = sum(m => m.gold);
  const totalDuration = sum(m => m.duration);
  const totalCC = sum(m => m.ccTime);
  const totalDeadSeconds = sum(m => m.deadSeconds);
  const totalCS = sum(m => m.cs);
  const totalTurrets = sum(m => m.turretKills);

  const avgKDA = round((totalKills + totalAssists) / Math.max(1, totalDeaths), 2);
  const avgDamageShare = round((sum(m => m.damage / Math.max(1, m.teamDamage)) / totalGames) * 100, 1);
  const dmgConversion = Math.round((totalDamage / Math.max(1, totalGold)) * 100);
  const goldPerMin = Math.round(totalGold / Math.max(1, totalDuration / 60));
  const avgKP = round((sum(m => Math.min(1, (m.kills + m.assists) / Math.max(1, m.teamKills))) / totalGames) * 100, 1);
  const avgCC = Math.round(totalCC / totalGames);
  const avgTakenShare = round((sum(m => m.taken / Math.max(1, m.teamTaken)) / totalGames) * 100, 1);
  const takenPerDeath = Math.round(totalTaken / Math.max(1, totalDeaths));

  const avgKills = round(totalKills / totalGames, 1);
  const avgDeaths = round(totalDeaths / totalGames, 1);
  const avgAssists = round(totalAssists / totalGames, 1);
  const totalHours = round(totalDuration / 3600, 1);
  const deadHours = round(totalDeadSeconds / 3600, 1);
  const deadMinutes = Math.round(totalDeadSeconds / 60);

  // Streaks
  let maxWinStreak = 0, curW = 0, maxLoseStreak = 0, curL = 0;
  for (const m of matches) {
    if (m.win) { curW++; curL = 0; maxWinStreak = Math.max(maxWinStreak, curW); }
    else { curL++; curW = 0; maxLoseStreak = Math.max(maxLoseStreak, curL); }
  }

  // 8-Axis Radar (exact 8 dimensions from XHS benchmark!)
  const radarAxes = [
    { key: 'kda', label: 'KDA', display: avgKDA.toFixed(2), score: clamp(Math.round((avgKDA / 5.2) * 100), 18, 99) },
    { key: 'dmgShare', label: '伤害占比', display: `${avgDamageShare}%`, score: clamp(Math.round((avgDamageShare / 30) * 100), 18, 99) },
    { key: 'dmgConv', label: '伤转', display: `${dmgConversion}%`, score: clamp(Math.round((dmgConversion / 310) * 100), 18, 99) },
    { key: 'gpm', label: '分均经济', display: String(goldPerMin), score: clamp(Math.round(((goldPerMin - 650) / 520) * 100), 20, 99) },
    { key: 'kp', label: '参团率', display: `${avgKP}%`, score: clamp(Math.round(((avgKP - 40) / 48) * 100), 20, 99) },
    { key: 'cc', label: '每局控制', display: `${avgCC}秒`, score: clamp(Math.round((avgCC / 42) * 100), 18, 99) },
    { key: 'takenShare', label: '承伤占比', display: `${avgTakenShare}%`, score: clamp(Math.round((avgTakenShare / 30) * 100), 18, 99) },
    { key: 'takenPerDeath', label: '每死承伤', display: takenPerDeath.toLocaleString('en-US'), score: clamp(Math.round((takenPerDeath / 5200) * 100), 18, 99) },
  ];

  const overallScore = Math.round(radarAxes.reduce((s, a) => s + a.score, 0) / radarAxes.length * 0.7 + clamp(winRate, 30, 80) * 0.4);
  const grade = overallScore >= 86 ? 'SSS' : overallScore >= 78 ? 'SS' : overallScore >= 70 ? 'S+' : overallScore >= 62 ? 'S' : overallScore >= 54 ? 'A+' : 'A';

  // Champions aggregation
  const champMap = new Map();
  for (const m of matches) {
    const info = getChampionInfo(m.championId || m.championKey);
    if (!champMap.has(info.id)) {
      champMap.set(info.id, {
        ...info,
        splash: getChampionSplashUrl(info.key, 0),
        icon: getChampionIconUrl(info.key),
        games: 0, wins: 0, kills: 0, deaths: 0, assists: 0,
        damage: 0, gold: 0, taken: 0, mvp: 0,
        bestMatch: null,
        augCounts: new Map(),
      });
    }
    const c = champMap.get(info.id);
    c.games++;
    if (m.win) c.wins++;
    c.kills += m.kills;
    c.deaths += m.deaths;
    c.assists += m.assists;
    c.damage += m.damage;
    c.gold += m.gold;
    c.taken += m.taken;
    if (m.mvp) c.mvp++;
    for (const aId of m.augments) c.augCounts.set(aId, (c.augCounts.get(aId) || 0) + 1);
    const score = (m.kills * 2.2 + m.assists * 1.1 - m.deaths * 1.2) + m.damage / 3500 + (m.win ? 8 : 0);
    if (!c.bestMatch || score > c.bestMatch._score) {
      c.bestMatch = { ...m, _score: score };
    }
  }

  const champs = [...champMap.values()].map(c => ({
    ...c,
    winRate: round((c.wins / c.games) * 100, 1),
    kda: round((c.kills + c.assists) / Math.max(1, c.deaths), 2),
    avgDamage: Math.round(c.damage / c.games),
    dmgConv: Math.round((c.damage / Math.max(1, c.gold)) * 100),
    topAugments: [...c.augCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([id, count]) => ({ ...getAugmentInfo(id), count })),
  }));

  const champsByGames = [...champs].sort((a, b) => b.games - a.games || b.winRate - a.winRate);
  const signatureChamp = champsByGames[0];

  const minQualGames = totalGames >= 40 ? 4 : totalGames >= 15 ? 2 : 1;
  const qualifiedChamps = champs.filter(c => c.games >= minQualGames);
  const carryChamps = [...(qualifiedChamps.length >= 4 ? qualifiedChamps : champs)]
    .sort((a, b) => (b.winRate * 0.7 + b.kda * 6) - (a.winRate * 0.7 + a.kda * 6))
    .slice(0, 4);

  const shameChamps = [...(qualifiedChamps.length >= 3 ? qualifiedChamps : champs)]
    .filter(c => !carryChamps.slice(0, 2).some(cc => cc.id === c.id))
    .sort((a, b) => a.winRate - b.winRate || b.deaths / b.games - a.deaths / a.games)
    .slice(0, 3);

  // Roles breakdown
  const roleOrder = ['射手', '法师', '战士', '坦克', '刺客', '辅助'];
  const roleStats = roleOrder.map(role => {
    const rm = matches.filter(m => getChampionInfo(m.championId).role === role);
    const w = rm.filter(m => m.win).length;
    return {
      role,
      games: rm.length,
      share: round((rm.length / totalGames) * 100, 1),
      winRate: rm.length ? round((w / rm.length) * 100, 1) : 0,
    };
  }).sort((a, b) => b.games - a.games);

  // Combat DNA tug-of-war sliders (0 = left, 100 = right)
  const dnaSliders = [
    {
      left: '输出机器', right: '团队沙包',
      value: clamp(Math.round(50 + (avgTakenShare - avgDamageShare) * 2.2), 10, 90),
    },
    {
      left: '稳健老六', right: '见人就干',
      value: clamp(Math.round((avgDeaths / 11.5) * 100), 12, 92),
    },
    {
      left: 'K头收割机', right: '助攻慈善家',
      value: clamp(Math.round((avgAssists / Math.max(1, avgKills + avgAssists)) * 115 - 10), 12, 90),
    },
    {
      left: '孤狼单核', right: '团战粘合剂',
      value: clamp(Math.round(((avgKP - 55) / 30) * 100), 15, 92),
    },
  ];

  // Time footprint: 12 months & 24 hours & late night (strictly Beijing Time UTC+8!)
  const monthly = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, label: `${i + 1}月`, games: 0, wins: 0 }));
  const hourly = Array.from({ length: 24 }, (_, i) => ({ hour: i, games: 0, wins: 0 }));
  let nightGames = 0, nightWins = 0, dayGames = 0, dayWins = 0;
  let weekendGames = 0, weekendWins = 0, weekdayGames = 0, weekdayWins = 0;

  for (const m of matches) {
    const d = bjDate(m.timestamp);
    const mo = d.month;
    const hr = d.hour;
    const dow = d.dow;
    monthly[mo].games++;
    if (m.win) monthly[mo].wins++;
    hourly[hr].games++;
    if (m.win) hourly[hr].wins++;
    if (hr >= 0 && hr < 5) { nightGames++; if (m.win) nightWins++; }
    else { dayGames++; if (m.win) dayWins++; }
    if (dow === 0 || dow === 6) { weekendGames++; if (m.win) weekendWins++; }
    else { weekdayGames++; if (m.win) weekdayWins++; }
  }

  const peakMonth = [...monthly].sort((a, b) => b.games - a.games)[0];
  const peakHour = [...hourly].sort((a, b) => b.games - a.games)[0];
  const latestNightMatch = [...matches].sort((a, b) => {
    const scoreH = (ts) => {
      const d = bjDate(ts);
      const mins = d.hour * 60 + d.minute;
      // 00:00 - 05:30 ranked highest for "熬夜最晚"
      return d.hour < 6 ? 1440 + mins : mins;
    };
    return scoreH(b.timestamp) - scoreH(a.timestamp);
  })[0];

  // Hextech Augments stats
  const augMap = new Map();
  let tierCounts = { prismatic: 0, gold: 0, silver: 0 };
  for (const m of matches) {
    for (const aId of m.augments) {
      const a = getAugmentInfo(aId);
      if (!a) continue;
      tierCounts[a.tier] = (tierCounts[a.tier] || 0) + 1;
      if (!augMap.has(a.id)) augMap.set(a.id, { ...a, picks: 0, wins: 0 });
      const entry = augMap.get(a.id);
      entry.picks++;
      if (m.win) entry.wins++;
    }
  }
  const augList = [...augMap.values()].map(a => ({
    ...a,
    winRate: round((a.wins / a.picks) * 100, 1),
  }));
  const topPrismatics = augList.filter(a => a.tier === 'prismatic').sort((a, b) => b.picks - a.picks).slice(0, 3);
  const topAllAugments = [...augList].sort((a, b) => b.picks - a.picks).slice(0, 5);
  const qualAugs = augList.filter(a => a.picks >= (totalGames >= 40 ? 4 : 2));
  const luckyAugment = [...(qualAugs.length ? qualAugs : augList)].sort((a, b) => b.winRate - a.winRate || b.picks - a.picks)[0] || null;
  const cursedAugment = [...(qualAugs.length ? qualAugs : augList)].sort((a, b) => a.winRate - b.winRate || b.picks - a.picks)[0] || null;

  // Multikills & records
  const totalPenta = sum(m => m.pentaKills);
  const totalQuadra = sum(m => m.quadraKills);
  const totalTriple = sum(m => m.tripleKills);
  const totalMVP = matches.filter(m => m.mvp).length;
  const totalSVP = matches.filter(m => m.svp).length;
  const totalFirstBlood = matches.filter(m => m.firstBlood).length;
  const legendaryGames = matches.filter(m => m.largestKillingSpree >= 8).length;

  const maxKillsMatch = [...matches].sort((a, b) => b.kills - a.kills)[0];
  const maxDamageMatch = [...matches].sort((a, b) => b.damage - a.damage)[0];
  const maxTakenMatch = [...matches].sort((a, b) => b.taken - a.taken)[0];
  const maxHealMatch = [...matches].sort((a, b) => b.heal - a.heal)[0];
  const maxCCMatch = [...matches].sort((a, b) => b.ccTime - a.ccTime)[0];

  // Best Match ("年度神仙局"), Pain Match ("年度血压局"), Marathon ("年度膀胱局"), Speedrun ("光速下班局")
  const carryScore = (m) => (m.win ? 30 : 0) + m.kills * 2.4 + m.assists * 1.1 - m.deaths * 1.6 + m.damage / 2200 + m.pentaKills * 25 + m.quadraKills * 10;
  const bestMatchRaw = [...matches].sort((a, b) => carryScore(b) - carryScore(a))[0];

  const painScore = (m) => (!m.win ? 25 : 0) + m.deaths * 3.2 - m.kills * 1.1 + (m.svp ? 15 : 0);
  const painMatchRaw = [...matches].sort((a, b) => painScore(b) - painScore(a))[0];

  const longestMatchRaw = [...matches].sort((a, b) => b.duration - a.duration)[0];
  const shortestMatchRaw = [...matches].sort((a, b) => a.duration - b.duration)[0];
  const maxDmgShareMatchRaw = [...matches].sort((a, b) =>
    (b.damage / Math.max(1, b.teamDamage)) - (a.damage / Math.max(1, a.teamDamage))
  )[0];
  const maxTakenShareMatchRaw = [...matches].sort((a, b) =>
    (b.taken / Math.max(1, b.teamTaken)) - (a.taken / Math.max(1, a.teamTaken))
  )[0];

  const formatMatchCard = (m) => {
    const ch = getChampionInfo(m.championId);
    const d = bjDate(m.timestamp);
    return {
      matchId: m.matchId,
      date: `${d.year}.${String(d.month + 1).padStart(2, '0')}.${String(d.day).padStart(2, '0')}`,
      time: `${String(d.hour).padStart(2, '0')}:${String(d.minute).padStart(2, '0')}`,
      champion: { ...ch, splash: getChampionSplashUrl(ch.key, 0), icon: getChampionIconUrl(ch.key) },
      win: m.win,
      kills: m.kills,
      deaths: m.deaths,
      assists: m.assists,
      damage: m.damage,
      damageShare: round((m.damage / Math.max(1, m.teamDamage)) * 100, 1),
      taken: m.taken,
      takenShare: round((m.taken / Math.max(1, m.teamTaken)) * 100, 1),
      gold: m.gold,
      durationMin: `${Math.floor(m.duration / 60)}分${String(Math.round(m.duration % 60)).padStart(2, '0')}秒`,
      durationSeconds: Math.round(m.duration),
      pentaKills: m.pentaKills,
      quadraKills: m.quadraKills,
      mvp: m.mvp,
      svp: m.svp,
      augments: m.augments.slice(0, 4).map(id => getAugmentInfo(id)).filter(Boolean),
    };
  };

  // Teammates (Premade bonds)
  const mateMap = new Map();
  for (const m of matches) {
    for (const t of m.teammates || []) {
      const key = t.name;
      if (!mateMap.has(key)) mateMap.set(key, { name: t.name, games: 0, wins: 0 });
      const e = mateMap.get(key);
      e.games++;
      if (m.win) e.wins++;
    }
  }
  const mates = [...mateMap.values()]
    .filter(x => x.games >= 2)
    .map(x => ({ ...x, winRate: round((x.wins / x.games) * 100, 1) }));
  const topMates = [...mates].sort((a, b) => b.games - a.games || b.winRate - a.winRate).slice(0, 3);
  const toxicMate = [...mates]
    .filter(x => x.games >= (totalGames >= 30 ? 4 : 2))
    .sort((a, b) => a.winRate - b.winRate || b.games - a.games)[0] || null;

  // Rivals & Nemesis (Enemy champions)
  const enemyMap = new Map();
  for (const m of matches) {
    for (const eId of m.enemyChamps || []) {
      if (!enemyMap.has(eId)) enemyMap.set(eId, { id: eId, games: 0, winsAgainst: 0 });
      const e = enemyMap.get(eId);
      e.games++;
      if (m.win) e.winsAgainst++;
    }
  }
  const enemyList = [...enemyMap.values()]
    .filter(e => e.games >= (totalGames >= 40 ? 6 : 2))
    .map(e => {
      const ch = getChampionInfo(e.id);
      return {
        ...ch,
        icon: getChampionIconUrl(ch.key),
        splash: getChampionSplashUrl(ch.key, 0),
        games: e.games,
        winRateAgainst: round((e.winsAgainst / e.games) * 100, 1),
        lossRateAgainst: round(((e.games - e.winsAgainst) / e.games) * 100, 1),
      };
    });
  const nemesis = [...enemyList].sort((a, b) => a.winRateAgainst - b.winRateAgainst || b.games - a.games)[0] || null;
  const atmChamp = [...enemyList].sort((a, b) => b.winRateAgainst - a.winRateAgainst || b.games - a.games)[0] || null;

  // Dynamic Persona & MBTI & Dual-tone Roasts
  const persona = computePersona({
    winRate, avgKDA, avgDamageShare, dmgConversion, avgKP, avgCC, avgTakenShare,
    avgDeaths, avgKills, avgAssists, nightGames, totalGames, totalPenta,
    tierCounts, topPrismatics, signatureChamp, deadHours, maxLoseStreak, maxWinStreak,
  });

  const displayRiotId = meta.riotId || (meta.gameName ? `${meta.gameName}${meta.tagLine ? '#' + meta.tagLine : ''}` : '猫猫头#47921');

  // 2027 Hextech Fortune
  const fortunes = [
    '2027 开年首把海斗必刷棱彩【珠光护手】+【循环往复】，十秒五杀！',
    '2027 嚎哭深渊逢排必遇大腿，连胜直接起飞，告别 10 连跪魔咒！',
    '2027 骰子手气拉满，把把摇出本命绝活，对面五分钟主动点投降！',
    '2027 棱彩强化三连天胡，伤害占比常驻 35%+，桥头尊称你一声爹！',
  ];
  const fortuneIdx = (totalKills + totalGames) % fortunes.length;

  const dateRangeStart = fmtBjDate(matches[0].timestamp);
  const dateRangeEnd = fmtBjDate(matches[matches.length - 1].timestamp);
  const startMonth = bjDate(matches[0].timestamp).month + 1;

  return {
    meta: {
      year: targetYear,
      riotId: displayRiotId,
      maskedRiotId: maskRiotId(displayRiotId),
      region: meta.region || 'CN / 嚎哭深渊',
      source: meta.source || 'demo',
      generatedAt: new Date().toISOString(),
      totalMatchesAnalyzed: totalGames,
      dateRangeStart,
      dateRangeEnd,
      cappedByUpstream: Boolean(meta.source === 'wegame-cloud' && startMonth > 1 && totalGames >= 350),
    },
    p01_cover: {
      grade,
      overallScore,
      heroChamp: {
        id: signatureChamp.id,
        key: signatureChamp.key,
        name: signatureChamp.name,
        cn: signatureChamp.cn,
        nick: signatureChamp.nick,
        splash: signatureChamp.splash,
      },
      radarAxes,
    },
    p02_overview: {
      totalGames,
      wins,
      losses,
      winRate,
      totalHours,
      moviesEquivalent: Math.max(1, Math.round(totalHours / 2)),
      totalKills,
      totalDeaths,
      totalAssists,
      avgKills,
      avgDeaths,
      avgAssists,
      avgKDA,
      maxWinStreak,
      maxLoseStreak,
      totalDamage,
      totalGold,
      baronsEquivalent: Math.max(1, Math.round(totalDamage / 12000)),
    },
    p03_persona: persona,
    p04_time: {
      monthly,
      hourly,
      peakMonth,
      peakHour,
      nightGames,
      nightShare: round((nightGames / totalGames) * 100, 1),
      nightWinRate: nightGames ? round((nightWins / nightGames) * 100, 1) : 0,
      dayWinRate: dayGames ? round((dayWins / dayGames) * 100, 1) : 0,
      weekendGames,
      weekendWinRate: weekendGames ? round((weekendWins / weekendGames) * 100, 1) : 0,
      weekdayWinRate: weekdayGames ? round((weekdayWins / weekdayGames) * 100, 1) : 0,
      latestNightTime: (() => {
        const d = bjDate(latestNightMatch.timestamp);
        return `${String(d.hour).padStart(2, '0')}:${String(d.minute).padStart(2, '0')}`;
      })(),
      latestNightDate: (() => {
        const d = bjDate(latestNightMatch.timestamp);
        return `${d.month + 1}月${d.day}日`;
      })(),
    },
    p05_signature: {
      ...signatureChamp,
      bestMatch: signatureChamp.bestMatch ? formatMatchCard(signatureChamp.bestMatch) : null,
    },
    p06_pool: {
      uniqueChampions: champs.length,
      carryChamps,
      shameChamps,
    },
    p07_roles: {
      roleStats,
      primaryRole: roleStats[0],
      dnaSliders,
    },
    p08_augments: {
      totalAugmentsPicked: tierCounts.prismatic + tierCounts.gold + tierCounts.silver,
      tierCounts,
      topPrismatics,
      topAllAugments,
      luckyAugment,
      cursedAugment,
      bestComboMatch: formatMatchCard(bestMatchRaw),
    },
    p09_highlights: {
      totalPenta,
      totalQuadra,
      totalTriple,
      totalMVP,
      totalSVP,
      totalFirstBlood,
      legendaryGames,
      records: [
        { label: '单局最高击杀', value: `${maxKillsMatch.kills} 杀`, champ: getChampionInfo(maxKillsMatch.championId).nick },
        { label: '单局最高输出', value: `${(maxDamageMatch.damage / 10000).toFixed(1)}万`, champ: getChampionInfo(maxDamageMatch.championId).nick },
        { label: '单局最高承伤', value: `${(maxTakenMatch.taken / 10000).toFixed(1)}万`, champ: getChampionInfo(maxTakenMatch.championId).nick },
        { label: '单局最高奶盾', value: `${(maxHealMatch.heal / 10000).toFixed(1)}万`, champ: getChampionInfo(maxHealMatch.championId).nick },
        { label: '单局最长控制', value: `${Math.round(maxCCMatch.ccTime)} 秒`, champ: getChampionInfo(maxCCMatch.championId).nick },
      ],
    },
    p10_bestMatch: formatMatchCard(bestMatchRaw),
    p10b_peakShares: {
      maxDmgShareMatch: formatMatchCard(maxDmgShareMatchRaw),
      maxTakenShareMatch: formatMatchCard(maxTakenShareMatchRaw),
    },
    p11_painAndMarathon: {
      painMatch: formatMatchCard(painMatchRaw),
      longestMatch: formatMatchCard(longestMatchRaw),
      shortestMatch: formatMatchCard(shortestMatchRaw),
    },
    p12_teammates: {
      hasPremades: mates.length > 0,
      topMates,
      toxicMate,
      soloGamesRatio: mates.length ? clamp(100 - Math.round((topMates[0].games / totalGames) * 100), 15, 95) : 100,
    },
    p13_rivals: {
      nemesis,
      atmChamp,
      topEnemiesFaced: [...enemyList].sort((a, b) => b.games - a.games).slice(0, 4),
    },
    p14_efficiency: {
      dmgConversion,
      goldPerMin,
      avgKP,
      avgCC,
      totalCS,
      totalTurrets,
      deadHours,
      deadMinutes,
      deadSharePct: round((totalDeadSeconds / Math.max(1, totalDuration)) * 100, 1),
    },
    p15_certificate: {
      grade,
      title: persona.title,
      mbti: persona.mbti,
      totalGames,
      winRate,
      avgKDA,
      signatureNick: signatureChamp.nick,
      fortune2027: fortunes[fortuneIdx],
      serialNo: `HEX-2026-${String(totalGames).padStart(4, '0')}-${String(totalKills % 9999).padStart(4, '0')}`,
    },
  };
}

function computePersona(s) {
  // 4-letter 海斗 MBTI
  const l1 = s.avgKills >= s.avgAssists * 0.62 ? 'K' : 'A'; // Killer vs Assister
  const l2 = s.avgDeaths >= 8.2 ? 'R' : 'S';                // Rush莽夫 vs Safe稳健
  const l3 = s.avgDamageShare >= 22.5 ? 'D' : 'T';          // Damage主C vs Tank承伤控制
  const l4 = s.nightGames / Math.max(1, s.totalGames) >= 0.2 ? 'N' : 'P'; // Night熬夜 vs Prime黄金档
  const mbti = `${l1}${l2}${l3}${l4}`;
  const mbtiExplain = [
    l1 === 'K' ? 'K·人头收割' : 'A·团队助攻',
    l2 === 'R' ? 'R·见人就干' : 'S·老谋深算',
    l3 === 'D' ? 'D·暴力输出' : 'T·前排硬汉',
    l4 === 'N' ? 'N·深夜战神' : 'P·黄金档主',
  ];

  let title = '六边形海斗真神';
  let subtitle = '桥头没有短板，只有对面绝望';
  let roast = '';
  let praise = '';
  let tags = [];

  if (s.winRate >= 56 && s.avgDamageShare >= 23 && s.avgKDA >= 3.4) {
    title = '嚎哭深渊·桥头战神';
    subtitle = '只要刷出顺手符文，对面五分钟就想投';
    tags = ['输出拉满', '团战真核', '对面噩梦'];
    roast = `今年打了 ${s.totalGames} 把海斗，胜率高达 ${s.winRate}%，伤害占比 ${s.avgDamageShare}%，伤转干到 ${s.dmgConversion}%——说实话对面匹配到你真挺倒霉的，建议来年别老抢队友五杀了，给别人留口汤喝。`;
    praise = `全能且凶悍的绝对大腿！${s.totalGames} 局海斗交出 ${s.winRate}% 胜率与 ${s.avgKDA} KDA 的豪华答卷，无论是逆风翻盘还是顺风碾压，你都是队友最安心的胜负手。`;
  } else if (s.avgDeaths >= 9.0 && s.winRate < 50) {
    title = '大乱斗·慈善发牌员';
    subtitle = '人头可以送，快乐绝对不能少';
    tags = ['黑白屏常客', '快乐就完事', '反向带飞'];
    roast = `场均阵亡 ${s.avgDeaths} 次，今年光看黑白屏就发呆了 ${s.deadHours} 小时！最长还创下过 ${s.maxLoseStreak} 连跪的惨烈纪录。队友问你为什么一直在送，你淡定回复：不死怎么回家买海克斯？`;
    praise = `嚎哭深渊最无畏的开团先锋！从不贪 KDA、永远第一个冲进人堆吃技能，为了团队胜利和节目效果倾尽所有，有你在的局永远不会无聊！`;
  } else if (s.avgTakenShare >= 23.5 || s.avgCC >= 28) {
    title = '桥头·泥头车尊者';
    subtitle = '你打你的，我一万血往脸上踩';
    tags = ['铁血前排', '控到生活不能自理', '肉得离谱'];
    roast = `承伤占比 ${s.avgTakenShare}%、每局硬控对面 ${s.avgCC} 秒，简直是把嚎哭深渊当碰碰车场在开！对面 AD 点你半分钟自己先被反甲弹死了，真不给人一点游戏体验啊？`;
    praise = `最值得信赖的钢铁长城！你用 ${s.avgTakenShare}% 的团队承伤和每局 ${s.avgCC} 秒的窒息控制，为后排撑起了最安稳的输出空间，真·团队基石！`;
  } else if (s.dmgConversion >= 255 || (s.topPrismatics[0] && ['珠光护手', '循环往复', '玻璃大炮'].includes(s.topPrismatics[0].name))) {
    title = '天选·棱彩赌狗';
    subtitle = '骰子可以没，棱彩必须胡';
    tags = ['胡牌即无敌', '伤转怪物', '强迫症刷符文'];
    roast = `伤转高达 ${s.dmgConversion}%，看见「${s.topPrismatics[0]?.name || '珠光护手'}」眼睛都在发光！哪怕队友都在喊缺前排，你也坚持走极致暴力流——输赢无所谓，爽完这一把再说！`;
    praise = `把海克斯强化机制玩到极致的天才构筑师！高达 ${s.dmgConversion}% 的恐怖伤害转化率证明，只要给你合适的符文，你就能打出毁天灭地的视觉盛宴！`;
  } else if (s.nightGames / Math.max(1, s.totalGames) >= 0.25) {
    title = '凌晨三点·熬夜战神';
    subtitle = '赢一把就睡，结果天亮了';
    tags = ['修仙大师', '黑眼圈代言人', '深夜桥头常客'];
    roast = `全年 ${s.nightGames} 局是在凌晨 0 点到 5 点打的！每晚嘴上说着「最后一把赢了就睡」，结果越熬越精神、胜率还跟睡眠一起掉，2027 建议给发际线留条活路。`;
    praise = `夜深人静时的嚎哭深渊守护者！当别人早已入梦，你依然在极地桥头热血奋战，全年 ${s.totalGames} 局是对热爱最好的注脚！`;
  } else {
    title = '嚎哭深渊·节奏大师';
    subtitle = '进可收割五杀，退可保排控场';
    tags = ['稳中带秀', '参团劳模', '海斗万金油'];
    roast = `${s.totalGames} 局海斗打下来参团率 ${s.avgKP}%、KDA ${s.avgKDA}，主打一个哪儿打架哪儿有你。虽然偶尔也会上头送一两个，但关键时刻还是能靠 ${s.signatureChamp.nick} 站出来兜底！`;
    praise = `极高参团率（${s.avgKP}%）与稳定发挥（KDA ${s.avgKDA}）的完美结合！不管摇到什么英雄都能快速融入阵容，是开黑车队最抢手的百搭王牌！`;
  }

  return {
    title,
    subtitle,
    mbti,
    mbtiExplain,
    tags,
    roast,
    praise,
  };
}

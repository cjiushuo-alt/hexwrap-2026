import { BUILTIN_CHAMPIONS } from './champions.mjs';
import { BUILTIN_AUGMENTS } from './augments.mjs';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PRESETS = {
  carry: {
    riotId: '深渊召唤师#2026',
    region: '艾欧尼亚 · 国服',
    games: 342,
    baseWinRate: 0.565,
    favChamps: [104, 222, 145, 81, 202, 236, 99, 63, 238, 875, 51, 901, 517, 134, 64, 54, 111, 25],
    shameChamps: [157, 76, 55],
    favPrismatics: [1001, 1002, 1005, 1010, 1017, 1004, 1003, 1009, 1013],
    dmgBias: 1.18,
    takenBias: 0.96,
    deathBias: 0.85,
    ccBias: 1.05,
    nightRate: 0.19,
    mates: ['阿离不空E#8821', '深渊大聪明#1024', '别抢我炮车#3390', '野区养猪户#6612', '快乐亚索人#0007'],
  },
  gambler: {
    riotId: '棱彩赌狗#9527',
    region: '黑色玫瑰 · 国服',
    games: 418,
    baseWinRate: 0.515,
    favChamps: [99, 63, 115, 45, 101, 910, 136, 103, 81, 145, 222, 202, 517, 104, 61],
    shameChamps: [54, 14, 122],
    favPrismatics: [1001, 1003, 1004, 1002, 1009, 1008, 1016, 1010, 1012],
    dmgBias: 1.32,
    takenBias: 0.72,
    deathBias: 1.06,
    ccBias: 0.92,
    nightRate: 0.31,
    mates: ['再刷一次棱彩#7777', '法穿鞋战神#2026', '桥头烤肉摊#5521', '凌晨四点见#0400'],
  },
  charity: {
    riotId: '泉水指挥官#0001',
    region: '祖安 · 国服',
    games: 286,
    baseWinRate: 0.468,
    favChamps: [875, 54, 111, 412, 14, 31, 516, 53, 157, 777, 122, 266, 64, 32, 104],
    shameChamps: [67, 238, 105],
    favPrismatics: [1007, 1018, 1008, 1015, 1011, 1012, 1006, 1019],
    dmgBias: 0.88,
    takenBias: 1.48,
    deathBias: 1.34,
    ccBias: 1.45,
    nightRate: 0.24,
    mates: ['开团不跟是狗#9981', '我有大别跑#1145', '红温预警#8848', '投降键扣了#2333'],
  },
};

export function generateDemoDataset(presetKey = 'carry', customRiotId = '') {
  const preset = PRESETS[presetKey] || PRESETS.carry;
  const seed = presetKey === 'carry' ? 2026047 : presetKey === 'gambler' ? 20269527 : 20260001;
  const rand = mulberry32(seed);

  const allChampIds = Object.keys(BUILTIN_CHAMPIONS).map(Number);
  const goldAugs = Object.values(BUILTIN_AUGMENTS).filter(a => a.tier === 'gold').map(a => a.id);
  const silverAugs = Object.values(BUILTIN_AUGMENTS).filter(a => a.tier === 'silver').map(a => a.id);
  const prismAugs = Object.values(BUILTIN_AUGMENTS).filter(a => a.tier === 'prismatic').map(a => a.id);

  // Month activity weights (Jan-Dec 2026, summer & autumn peak!)
  const monthWeights = [0.7, 1.15, 0.8, 0.9, 1.0, 1.25, 1.45, 1.55, 1.1, 1.3, 1.05, 0.95];
  const weightSum = monthWeights.reduce((a, b) => a + b, 0);

  const matches = [];
  const start2026 = new Date('2026-01-01T00:00:00+08:00').getTime();

  for (let i = 0; i < preset.games; i++) {
    // Pick month
    let r = rand() * weightSum;
    let month = 0;
    for (let m = 0; m < 12; m++) {
      r -= monthWeights[m];
      if (r <= 0) { month = m; break; }
    }
    const day = 1 + Math.floor(rand() * (month === 1 ? 28 : [3, 5, 8, 10].includes(month) ? 30 : 31));
    let hour;
    if (rand() < preset.nightRate) {
      hour = Math.floor(rand() * 5); // 00:00 - 04:59
    } else if (rand() < 0.72) {
      hour = 19 + Math.floor(rand() * 5); // 19:00 - 23:59
    } else {
      hour = 10 + Math.floor(rand() * 9); // 10:00 - 18:59
    }
    const minute = Math.floor(rand() * 60);
    const ts = new Date(2026, month, day, hour, minute, Math.floor(rand() * 60)).getTime();

    // Pick champion (weighted towards signature & favorites, plus some shame champs & random rolls)
    let champId;
    const roll = rand();
    if (roll < 0.14) {
      champId = preset.favChamps[0]; // #1 Signature champ!
    } else if (roll < 0.62) {
      champId = preset.favChamps[1 + Math.floor(rand() * (preset.favChamps.length - 1))];
    } else if (roll < 0.74) {
      champId = preset.shameChamps[Math.floor(rand() * preset.shameChamps.length)];
    } else {
      champId = allChampIds[Math.floor(rand() * allChampIds.length)];
    }

    const isShame = preset.shameChamps.includes(champId);
    const isSig = champId === preset.favChamps[0];
    let winProb = preset.baseWinRate;
    if (isSig) winProb += 0.11;
    if (isShame) winProb -= 0.24;
    if (hour >= 1 && hour < 5) winProb -= 0.08; // Late night debuff!

    // Simulate occasional win/lose streaks naturally
    if (i > 20 && i < 29) winProb = 0.92; // hot streak
    if (i > 120 && i < 127) winProb = 0.12; // tilt streak

    const win = rand() < winProb;

    // Duration: mostly 13-22 mins, with 1 marathon ~37 mins and 1 speedrun ~8.5 mins
    let duration = Math.round(780 + rand() * 580);
    if (i === 188) duration = 2294; // 38m14s 膀胱局!
    if (i === 77) duration = 518;   // 8m38s 光速下班局!

    const durFactor = duration / 1080;

    let kills = Math.max(0, Math.round((5 + rand() * 11) * preset.dmgBias * durFactor * (win ? 1.15 : 0.82)));
    let deaths = Math.max(1, Math.round((4.5 + rand() * 6.5) * preset.deathBias * durFactor * (win ? 0.82 : 1.25)));
    let assists = Math.max(2, Math.round((10 + rand() * 15) * durFactor * (win ? 1.15 : 0.88)));

    // Special God Match & Pain Match
    let pentaKills = 0, quadraKills = 0, tripleKills = 0;
    if (i === 210) {
      // God match on signature champ
      champId = preset.favChamps[0];
      kills = 29; deaths = 4; assists = 21;
      pentaKills = 1; quadraKills = 2; tripleKills = 3;
    } else if (i === 145) {
      // Brutal pain match
      champId = preset.shameChamps[0];
      kills = 2; deaths = 17; assists = 9;
    } else {
      if (kills >= 18 && rand() < 0.25) pentaKills = 1;
      if (kills >= 14 && rand() < 0.28) quadraKills = 1;
      if (kills >= 10 && rand() < 0.45) tripleKills = 1 + (rand() < 0.2 ? 1 : 0);
    }

    const gold = Math.round((880 + rand() * 240) * (duration / 60) * (win ? 1.06 : 0.94));
    const dmgPerGold = (1.9 + rand() * 1.1) * preset.dmgBias * (i === 210 ? 1.45 : 1);
    const damage = Math.round(gold * dmgPerGold);
    const teamDamage = Math.round(damage / (0.17 + rand() * 0.14 * preset.dmgBias));

    const taken = Math.round((18000 + rand() * 24000) * preset.takenBias * durFactor);
    const teamTaken = Math.round(taken / (0.15 + rand() * 0.15 * preset.takenBias));
    const heal = Math.round((2800 + rand() * 11000) * durFactor);
    const ccTime = Math.round((11 + rand() * 28) * preset.ccBias * durFactor);
    const teamKills = Math.max(kills + assists, Math.round((kills + assists) / (0.60 + rand() * 0.24)));

    // Pick 4 Hextech Augments (1-2 prismatic, 1-2 gold, 0-1 silver)
    const augs = new Set();
    const pCount = rand() < 0.55 ? 2 : 1;
    for (let k = 0; k < pCount; k++) {
      const pool = rand() < 0.72 ? preset.favPrismatics : prismAugs;
      augs.add(pool[Math.floor(rand() * pool.length)]);
    }
    while (augs.size < 3) augs.add(goldAugs[Math.floor(rand() * goldAugs.length)]);
    while (augs.size < 4) {
      const pool = rand() < 0.55 ? silverAugs : goldAugs;
      augs.add(pool[Math.floor(rand() * pool.length)]);
    }

    // Premade teammates (some games solo, some duo/trio)
    const teammates = [];
    if (rand() < 0.36) {
      const mate = preset.mates[0]; // top duo partner
      teammates.push({ puuid: mate, name: mate, championId: allChampIds[Math.floor(rand() * allChampIds.length)] });
    }
    if (rand() < 0.22) {
      const mate = preset.mates[1];
      teammates.push({ puuid: mate, name: mate, championId: allChampIds[Math.floor(rand() * allChampIds.length)] });
    }
    if (rand() < 0.15) {
      const mate = preset.mates[2 + Math.floor(rand() * (preset.mates.length - 2))];
      teammates.push({ puuid: mate, name: mate, championId: allChampIds[Math.floor(rand() * allChampIds.length)] });
    }

    // Adjust win slightly if paired with toxic last mate
    const hasToxic = teammates.some(t => t.name === preset.mates[preset.mates.length - 1]);
    const finalWin = i === 210 ? true : i === 145 ? false : (hasToxic && rand() < 0.35 ? false : win);

    // 5 Enemy champions (make Teemo/Blitz/Brand appear as memorable nemeses)
    const enemyChamps = [];
    if (!finalWin && rand() < 0.22) enemyChamps.push(63); // Brand nemesis
    if (finalWin && rand() < 0.22) enemyChamps.push(157); // Yasuo ATM
    while (enemyChamps.length < 5) {
      const eid = allChampIds[Math.floor(rand() * allChampIds.length)];
      if (!enemyChamps.includes(eid) && eid !== champId) enemyChamps.push(eid);
    }

    matches.push({
      _normalized: true,
      matchId: `CN_2026_MAYHEM_${String(100000 + i)}`,
      timestamp: Math.max(start2026, ts),
      duration,
      queueId: 2400,
      win: finalWin,
      championId: champId,
      championKey: BUILTIN_CHAMPIONS[champId]?.key || 'Graves',
      kills,
      deaths,
      assists,
      damage,
      taken,
      heal,
      gold,
      ccTime,
      deadSeconds: Math.round(deaths * (18 + rand() * 11)),
      cs: Math.round(28 + rand() * 55),
      turretKills: finalWin ? Math.floor(rand() * 3) : Math.floor(rand() * 2),
      teamKills,
      teamDamage,
      teamTaken,
      pentaKills,
      quadraKills,
      tripleKills,
      doubleKills: kills >= 8 ? Math.floor(rand() * 4) : Math.floor(rand() * 2),
      largestKillingSpree: kills >= 15 ? 9 : kills >= 10 ? 6 : 3,
      firstBlood: rand() < 0.14,
      mvp: finalWin && (i === 210 || rand() < 0.32 * preset.dmgBias),
      svp: !finalWin && (i === 145 || rand() < 0.26),
      augments: [...augs],
      teammates,
      enemyChamps,
    });
  }

  return {
    meta: {
      riotId: customRiotId || preset.riotId,
      region: preset.region,
      year: 2026,
      source: `demo:${presetKey}`,
    },
    matches,
  };
}

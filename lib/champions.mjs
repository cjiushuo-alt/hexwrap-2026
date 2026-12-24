// 英雄联盟中文英雄基础字典（内置高频海斗英雄，服务启动后自动从 Riot Data Dragon zh_CN 合并全量最新英雄列表）

export const BUILTIN_CHAMPIONS = {
  104: { id: 104, key: 'Graves', name: '法外狂徒', cn: '格雷福斯', nick: '男枪', role: '射手' },
  222: { id: 222, key: 'Jinx', name: '暴走萝莉', cn: '金克丝', nick: '金克丝', role: '射手' },
  81:  { id: 81,  key: 'Ezreal', name: '探险家', cn: '伊泽瑞尔', nick: 'EZ', role: '射手' },
  145: { id: 145, key: 'Kaisa', name: '虚空之女', cn: '卡莎', nick: '卡莎', role: '射手' },
  202: { id: 202, key: 'Jhin', name: '戏命师', cn: '烬', nick: '烬', role: '射手' },
  51:  { id: 51,  key: 'Caitlyn', name: '皮城女警', cn: '凯特琳', nick: '女警', role: '射手' },
  236: { id: 236, key: 'Lucian', name: '圣枪游侠', cn: '卢锡安', nick: '卢锡安', role: '射手' },
  21:  { id: 21,  key: 'MissFortune', name: '赏金猎人', cn: '厄运小姐', nick: '女枪', role: '射手' },
  22:  { id: 22,  key: 'Ashe', name: '寒冰射手', cn: '艾希', nick: '寒冰', role: '射手' },
  110: { id: 110, key: 'Varus', name: '惩戒之箭', cn: '韦鲁斯', nick: '韦鲁斯', role: '射手' },
  67:  { id: 67,  key: 'Vayne', name: '暗夜猎手', cn: '薇恩', nick: 'VN', role: '射手' },
  901: { id: 901, key: 'Smolder', name: '炽炎雏龙', cn: '斯莫德', nick: '小火龙', role: '射手' },
  157: { id: 157, key: 'Yasuo', name: '疾风剑豪', cn: '亚索', nick: '亚索', role: '战士' },
  777: { id: 777, key: 'Yone', name: '封魔剑魂', cn: '永恩', nick: '永恩', role: '战士' },
  64:  { id: 64,  key: 'LeeSin', name: '盲僧', cn: '李青', nick: '盲僧', role: '战士' },
  875: { id: 875, key: 'Sett', name: '腕豪', cn: '瑟提', nick: '腕豪', role: '战士' },
  122: { id: 122, key: 'Darius', name: '诺克萨斯之手', cn: '德莱厄斯', nick: '诺手', role: '战士' },
  266: { id: 266, key: 'Aatrox', name: '暗裔剑魔', cn: '亚托克斯', nick: '剑魔', role: '战士' },
  234: { id: 234, key: 'Viego', name: '破败之王', cn: '佛耶戈', nick: '佛耶戈', role: '战士' },
  39:  { id: 39,  key: 'Irelia', name: '刀锋舞者', cn: '艾瑞莉娅', nick: '刀妹', role: '战士' },
  99:  { id: 99,  key: 'Lux', name: '光辉女郎', cn: '拉克丝', nick: '拉克丝', role: '法师' },
  63:  { id: 63,  key: 'Brand', name: '复仇焰魂', cn: '布兰德', nick: '火男', role: '法师' },
  103: { id: 103, key: 'Ahri', name: '九尾妖狐', cn: '阿狸', nick: '狐狸', role: '法师' },
  134: { id: 134, key: 'Syndra', name: '暗黑元首', cn: '辛德拉', nick: '辛德拉', role: '法师' },
  45:  { id: 45,  key: 'Veigar', name: '邪恶小法师', cn: '维迦', nick: '小法', role: '法师' },
  101: { id: 101, key: 'Xerath', name: '远古巫灵', cn: '泽拉斯', nick: '泽拉斯', role: '法师' },
  115: { id: 115, key: 'Ziggs', name: '爆破鬼才', cn: '吉格斯', nick: '炸弹人', role: '法师' },
  910: { id: 910, key: 'Hwei', name: '异画师', cn: '彗', nick: '彗', role: '法师' },
  136: { id: 136, key: 'AurelionSol', name: '铸星龙王', cn: '奥瑞利安·索尔', nick: '龙王', role: '法师' },
  61:  { id: 61,  key: 'Orianna', name: '发条魔灵', cn: '奥莉安娜', nick: '发条', role: '法师' },
  76:  { id: 76,  key: 'Nidalee', name: '狂野女猎手', cn: '奈德丽', nick: '豹女', role: '刺客' },
  238: { id: 238, key: 'Zed', name: '影流之主', cn: '劫', nick: '劫', role: '刺客' },
  84:  { id: 84,  key: 'Akali', name: '离群之刺', cn: '阿卡丽', nick: '阿卡丽', role: '刺客' },
  55:  { id: 55,  key: 'Katarina', name: '不祥之刃', cn: '卡特琳娜', nick: '卡特', role: '刺客' },
  105: { id: 105, key: 'Fizz', name: '潮汐海灵', cn: '菲兹', nick: '小鱼人', role: '刺客' },
  555: { id: 555, key: 'Pyke', name: '血港鬼影', cn: '派克', nick: '派克', role: '刺客' },
  54:  { id: 54,  key: 'Malphite', name: '熔岩巨兽', cn: '墨菲特', nick: '石头人', role: '坦克' },
  53:  { id: 53,  key: 'Blitzcrank', name: '蒸汽机器人', cn: '布里茨', nick: '机器人', role: '坦克' },
  111: { id: 111, key: 'Nautilus', name: '深海泰坦', cn: '诺提勒斯', nick: '泰坦', role: '坦克' },
  412: { id: 412, key: 'Thresh', name: '魂锁典狱长', cn: '锤石', nick: '锤石', role: '坦克' },
  516: { id: 516, key: 'Ornn', name: '山隐之焰', cn: '奥恩', nick: '奥恩', role: '坦克' },
  31:  { id: 31,  key: 'Chogath', name: '虚空恐惧', cn: '科加斯', nick: '大虫子', role: '坦克' },
  14:  { id: 14,  key: 'Sion', name: '亡灵战神', cn: '赛恩', nick: '塞恩', role: '坦克' },
  32:  { id: 32,  key: 'Amumu', name: '殇之木乃伊', cn: '阿木木', nick: '木木', role: '坦克' },
  17:  { id: 17,  key: 'Teemo', name: '迅捷斥候', cn: '提莫', nick: '提莫', role: '射手' },
  25:  { id: 25,  key: 'Morgana', name: '堕落天使', cn: '莫甘娜', nick: '莫甘娜', role: '辅助' },
  147: { id: 147, key: 'Seraphine', name: '星籁歌姬', cn: '萨勒芬妮', nick: '萨勒芬妮', role: '辅助' },
  37:  { id: 37,  key: 'Sona', name: '琴瑟仙女', cn: '娑娜', nick: '琴女', role: '辅助' },
  267: { id: 267, key: 'Nami', name: '唤潮鲛姬', cn: '娜美', nick: '娜美', role: '辅助' },
  16:  { id: 16,  key: 'Soraka', name: '众星之子', cn: '索拉卡', nick: '奶妈', role: '辅助' },
  117: { id: 117, key: 'Lulu', name: '仙灵女巫', cn: '璐璐', nick: '璐璐', role: '辅助' },
  43:  { id: 43,  key: 'Karma', name: '天启者', cn: '卡尔玛', nick: '扇子妈', role: '辅助' },
  40:  { id: 40,  key: 'Janna', name: '风暴之怒', cn: '迦娜', nick: '风女', role: '辅助' },
  517: { id: 517, key: 'Sylas', name: '解脱者', cn: '塞拉斯', nick: '塞拉斯', role: '法师' },
  126: { id: 126, key: 'Jayce', name: '未来守护者', cn: '杰斯', nick: '杰斯', role: '战士' },
};

const TAG_TO_ROLE = {
  Marksman: '射手',
  Mage: '法师',
  Fighter: '战士',
  Tank: '坦克',
  Assassin: '刺客',
  Support: '辅助',
};

let ddragonVersion = '15.24.1';
let champById = { ...BUILTIN_CHAMPIONS };
let champByKey = {};
for (const c of Object.values(champById)) {
  champByKey[c.key.toLowerCase()] = c;
}

export function setDdragonVersion(v) {
  if (v) ddragonVersion = v;
}

export function getDdragonVersion() {
  return ddragonVersion;
}

export function mergeDdragonChampions(dataObj) {
  if (!dataObj || typeof dataObj !== 'object') return;
  for (const c of Object.values(dataObj)) {
    const id = Number(c.key);
    const key = c.id;
    const existing = champById[id];
    const primaryTag = Array.isArray(c.tags) && c.tags[0] ? TAG_TO_ROLE[c.tags[0]] : null;
    const entry = {
      id,
      key,
      name: c.name || existing?.name || key,
      cn: c.title || existing?.cn || key,
      nick: existing?.nick || c.title || c.name || key,
      role: existing?.role || primaryTag || '战士',
    };
    champById[id] = entry;
    champByKey[key.toLowerCase()] = entry;
  }
}

export function getChampionInfo(idOrKey) {
  if (typeof idOrKey === 'number' || /^\d+$/.test(String(idOrKey))) {
    const found = champById[Number(idOrKey)];
    if (found) return found;
  }
  if (typeof idOrKey === 'string') {
    const found = champByKey[idOrKey.toLowerCase()];
    if (found) return found;
  }
  return {
    id: Number(idOrKey) || 0,
    key: typeof idOrKey === 'string' ? idOrKey : 'Graves',
    name: String(idOrKey || '未知英雄'),
    cn: String(idOrKey || '未知英雄'),
    nick: String(idOrKey || '未知英雄'),
    role: '战士',
  };
}

export function getChampionSplashUrl(key, skin = 0) {
  const safeKey = key || 'Graves';
  return `/api/img?url=${encodeURIComponent(`https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${safeKey}_${skin}.jpg`)}`;
}

export function getChampionIconUrl(key) {
  const safeKey = key || 'Graves';
  return `/api/img?url=${encodeURIComponent(`https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/champion/${safeKey}.png`)}`;
}

export function getAllChampions() {
  return champById;
}

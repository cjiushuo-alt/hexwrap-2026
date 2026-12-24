// 海克斯大乱斗强化符文数据库（内置高频符文中文名 + 阶位 + 趣味标签，同时支持动态合并 CommunityDragon 最新数据）

export const BUILTIN_AUGMENTS = {
  // ===== 棱彩 (Prismatic) =====
  1001: { id: 1001, name: '珠光护手', tier: 'prismatic', tag: '技能暴击', roast: '看见珠光护手走不动道，哪怕玩的坦克都想点' },
  1002: { id: 1002, name: '循环往复', tier: 'prismatic', tag: '无限CD', roast: '键盘 QWER 已经按出火星子了' },
  1003: { id: 1003, name: '尤里卡', tier: 'prismatic', tag: '法强转急速', roast: '法强越高冷却越快，对面连闪现都按不出来' },
  1004: { id: 1004, name: '炼狱导管', tier: 'prismatic', tag: '灼烧减CD', roast: '沾一下烫掉半管血，纯纯折磨王' },
  1005: { id: 1005, name: '双刀流', tier: 'prismatic', tag: '攻速翻倍', roast: '走A走得像开了挂，鼠标左键申请工伤' },
  1006: { id: 1006, name: '物法皆修', tier: 'prismatic', tag: '双修怪物', roast: '出啥装备都能赢，物理法师不分家' },
  1007: { id: 1007, name: '歌利亚巨人', tier: 'prismatic', tag: '巨型血牛', roast: '体型大到遮住半个嚎哭深渊，对面点地板都点到你' },
  1008: { id: 1008, name: '小丑学院', tier: 'prismatic', tag: '隐身自爆', roast: '死也要拉对面垫背，快乐大于输赢' },
  1009: { id: 1009, name: '玻璃大炮', tier: 'prismatic', tag: '高伤脆皮', roast: '不是秒对面就是被小兵摸死，主打一个心跳' },
  1010: { id: 1010, name: '终极刷新', tier: 'prismatic', tag: '双大招', roast: '放完大招再放一个，对面直呼这怎么玩' },
  1011: { id: 1011, name: '踢踏舞', tier: 'prismatic', tag: '无限移速', roast: '跑得比导弹还快，主打一个摸不着' },
  1012: { id: 1012, name: '量子计算', tier: 'prismatic', tag: '自动横扫', roast: '站着不动都有伤害，懒人福音' },
  1013: { id: 1013, name: '秘术冲拳', tier: 'prismatic', tag: '普攻减CD', roast: 'A两下又是一套技能，无限连招启动' },
  1014: { id: 1014, name: '虚幻武器', tier: 'prismatic', tag: '技能附特效', roast: '技能触发攻击特效，策划看了都挠头' },
  1015: { id: 1015, name: '神圣干预', tier: 'prismatic', tag: '天降无敌', roast: '关键时刻天降金身，气死对面刺客' },
  1016: { id: 1016, name: '激光眼', tier: 'prismatic', tag: '眼神杀人', roast: '看谁谁融化，真正意义上的眼神杀' },
  1017: { id: 1017, name: '裁决使', tier: 'prismatic', tag: '斩杀重置', roast: '残血收割机，K头效率直接拉满' },
  1018: { id: 1018, name: '坦克引擎', tier: 'prismatic', tag: '越叠越肉', roast: '不死就无限叠血量，后期一万血散步' },
  1019: { id: 1019, name: '交响乐', tier: 'prismatic', tag: '全基石', roast: '致命节奏+征服者全都要，小孩才做选择' },
  1020: { id: 1020, name: '升级：狂风', tier: 'prismatic', tag: '额外位移', roast: '给没有位移的英雄发了一双翅膀' },

  // ===== 黄金 (Gold) =====
  2001: { id: 2001, name: '面包与黄油', tier: 'gold', tag: 'Q技能急速', roast: 'Q 技能已经没有冷却这个概念了' },
  2002: { id: 2002, name: '面包与果酱', tier: 'gold', tag: 'W技能急速', roast: 'W 技能狂按停不下来' },
  2003: { id: 2003, name: '面包与奶酪', tier: 'gold', tag: 'E技能急速', roast: 'E 来 E 去，对面鼠标甩断了' },
  2004: { id: 2004, name: '魔法飞弹', tier: 'gold', tag: '技能追导弹', roast: '丢个技能附赠三发跟踪导弹，消耗之王' },
  2005: { id: 2005, name: '吸血习性', tier: 'gold', tag: '全能吸血', roast: '残血反杀的底气，吸得比打得快' },
  2006: { id: 2006, name: '全凭身法', tier: 'gold', tag: '高额暴击', roast: '刀刀烈火，走位？不存在的' },
  2007: { id: 2007, name: '闪烁', tier: 'gold', tag: '三段闪现', roast: '三个闪现交完照样死在塔下' },
  2008: { id: 2008, name: '罪恶快感', tier: 'gold', tag: '控人加双抗', roast: '控制链越长你越硬，折磨对面一整局' },
  2009: { id: 2009, name: '接二连三', tier: 'gold', tag: '连击爆发', roast: '三环触发快到看不清血条' },
  2010: { id: 2010, name: '心灵净化', tier: 'gold', tag: '法力转血', roast: '法力值越多血越厚，法坦梦中情符' },
  2011: { id: 2011, name: '急急小子', tier: 'gold', tag: '移速加急速', roast: '走位风骚得像在跳广场舞' },
  2012: { id: 2012, name: '大地觉醒', tier: 'gold', tag: '位移留爆裂', roast: '位移所到之处寸草不生' },
  2013: { id: 2013, name: '暗影疾奔', tier: 'gold', tag: '位移加速', roast: '滑得跟泥鳅一样抓不住' },
  2014: { id: 2014, name: '灵魂虹吸', tier: 'gold', tag: '暴击吸血', roast: '暴击还能回血，站撸不带怕的' },
  2015: { id: 2015, name: '利维坦', tier: 'gold', tag: '体型增伤', roast: '越大越强，桥头巨无霸' },

  // ===== 白银 (Silver) =====
  3001: { id: 3001, name: '灵巧', tier: 'silver', tag: '攻速加成', roast: '朴实无华但真香的攻速白银' },
  3002: { id: 3002, name: '巫术思考', tier: 'silver', tag: '法强加成', roast: '前期拿了就是多两本法典' },
  3003: { id: 3003, name: '钝器', tier: 'silver', tag: '攻击力加成', roast: '简单粗暴，数值的美' },
  3004: { id: 3004, name: '坦克杀手', tier: 'silver', tag: '打肉增伤', roast: '专治对面一万血大肉盾' },
  3005: { id: 3005, name: '自我毁灭', tier: 'silver', tag: '开团炸弹', roast: '自带发条大招进场，队友跟不跟看缘分' },
  3006: { id: 3006, name: '急救箱', tier: 'silver', tag: '护盾治疗', roast: '大乱斗奶妈/护盾哥的核心信仰' },
  3007: { id: 3007, name: '海洋之魂', tier: 'silver', tag: '续航回血', roast: '赖线永动机，就是不回家买装备' },
  3008: { id: 3008, name: '迅捷', tier: 'silver', tag: '移速加成', roast: '跑得快才能第一时间去送' },
  3009: { id: 3009, name: '冰寒', tier: 'silver', tag: '减速增强', roast: '对面被减速到怀疑自己断网了' },
  3010: { id: 3010, name: '小火龙叠层', tier: 'silver', tag: '无限成长', roast: '前期刮痧，后期一喷毁天灭地' },
};

let dynamicAugments = { ...BUILTIN_AUGMENTS };

export function mergeDynamicAugments(cdragonList) {
  if (!Array.isArray(cdragonList)) return;
  for (const item of cdragonList) {
    if (!item || !item.id) continue;
    const tierMap = { kSilver: 'silver', kGold: 'gold', kPrismatic: 'prismatic', 0: 'silver', 1: 'gold', 2: 'prismatic' };
    const tier = tierMap[item.rarity] || tierMap[item.tier] || 'gold';
    const existing = dynamicAugments[item.id];
    dynamicAugments[item.id] = {
      id: item.id,
      name: item.name || item.nameTRA || existing?.name || `海克斯 #${item.id}`,
      tier,
      tag: existing?.tag || (tier === 'prismatic' ? '棱彩强化' : tier === 'gold' ? '黄金强化' : '白银强化'),
      roast: existing?.roast || '你的年度心头好符文',
      icon: item.iconSmall || item.iconLarge || null,
    };
  }
}

export function getAugmentInfo(id) {
  if (!id || id <= 0) return null;
  if (dynamicAugments[id]) return dynamicAugments[id];
  // Fallback deterministic tier guess if unknown Riot ID
  const tier = id % 3 === 0 ? 'prismatic' : id % 3 === 1 ? 'gold' : 'silver';
  return {
    id,
    name: `海克斯强化 #${id}`,
    tier,
    tag: tier === 'prismatic' ? '棱彩强化' : tier === 'gold' ? '黄金强化' : '白银强化',
    roast: '神秘海克斯力量加成',
  };
}

export function getAllAugments() {
  return dynamicAugments;
}

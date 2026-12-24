// 英雄联盟国服 29 大区完整映射（WeGame Area ID + 腾讯 SGP 网关代码 + 大区名称）

export const CN_SERVERS = [
  { code: 'HN1',  areaId: 1,  sgp: 'hn1',  name: '艾欧尼亚', group: '电信' },
  { code: 'WT1',  areaId: 2,  sgp: 'wt1',  name: '比尔吉沃特', group: '网通' },
  { code: 'HN2',  areaId: 3,  sgp: 'hn2',  name: '祖安', group: '电信' },
  { code: 'HN3',  areaId: 4,  sgp: 'hn3',  name: '诺克萨斯', group: '电信' },
  { code: 'HN4',  areaId: 5,  sgp: 'hn4',  name: '班德尔城', group: '电信' },
  { code: 'WT2',  areaId: 6,  sgp: 'wt2',  name: '德玛西亚', group: '网通' },
  { code: 'HN5',  areaId: 7,  sgp: 'hn5',  name: '皮尔特沃夫', group: '电信' },
  { code: 'HN6',  areaId: 8,  sgp: 'hn6',  name: '战争学院', group: '电信' },
  { code: 'WT3',  areaId: 9,  sgp: 'wt3',  name: '弗雷尔卓德', group: '网通' },
  { code: 'HN7',  areaId: 10, sgp: 'hn7',  name: '巨神峰', group: '电信' },
  { code: 'HN8',  areaId: 11, sgp: 'hn8',  name: '雷瑟守备', group: '电信' },
  { code: 'WT4',  areaId: 12, sgp: 'wt4',  name: '无畏先锋', group: '网通' },
  { code: 'HN9',  areaId: 13, sgp: 'hn9',  name: '裁决之地', group: '电信' },
  { code: 'HN10', areaId: 14, sgp: 'hn10', name: '黑色玫瑰', group: '电信' },
  { code: 'HN11', areaId: 15, sgp: 'hn11', name: '暗影岛', group: '电信' },
  { code: 'WT5',  areaId: 16, sgp: 'wt5',  name: '恕瑞玛', group: '网通' },
  { code: 'HN12', areaId: 17, sgp: 'hn12', name: '钢铁烈阳', group: '电信' },
  { code: 'HN13', areaId: 18, sgp: 'hn13', name: '水晶之痕', group: '电信' },
  { code: 'HN14', areaId: 19, sgp: 'hn14', name: '均衡教派', group: '电信' },
  { code: 'WT6',  areaId: 20, sgp: 'wt6',  name: '扭曲丛林', group: '网通' },
  { code: 'EDU1', areaId: 21, sgp: 'edu1', name: '教育网专区', group: '教育网' },
  { code: 'HN15', areaId: 22, sgp: 'hn15', name: '影流', group: '电信' },
  { code: 'HN16', areaId: 23, sgp: 'hn16', name: '守望之海', group: '电信' },
  { code: 'HN17', areaId: 24, sgp: 'hn17', name: '征服之海', group: '电信' },
  { code: 'HN18', areaId: 25, sgp: 'hn18', name: '卡拉曼达', group: '电信' },
  { code: 'WT7',  areaId: 26, sgp: 'wt7',  name: '巨龙之巢', group: '网通' },
  { code: 'HN19', areaId: 27, sgp: 'hn19', name: '皮城警备', group: '电信' },
  { code: 'BGP1', areaId: 30, sgp: 'bgp1', name: '男爵领域', group: '全网络' },
  { code: 'BGP2', areaId: 31, sgp: 'bgp2', name: '峡谷之巅', group: '全网络' },
];

export const RIOT_REGIONS = [
  { code: 'RIOT_ASIA',     routing: 'asia',     name: '韩服 / 日服 (KR · JP)' },
  { code: 'RIOT_SEA',      routing: 'sea',      name: '台服 / 东南亚 / 澳服 (TW · SEA)' },
  { code: 'RIOT_AMERICAS', routing: 'americas', name: '美服 / 巴西 / 拉美 (NA · BR)' },
  { code: 'RIOT_EUROPE',   routing: 'europe',   name: '欧西 / 欧东 (EUW · EUNE)' },
];

export function findCnServer(codeOrArea) {
  const key = String(codeOrArea || 'HN1').toUpperCase();
  return CN_SERVERS.find(s => s.code === key || String(s.areaId) === key || s.name === codeOrArea) || CN_SERVERS[0];
}

export function getSgpBaseUrl(serverCode) {
  const srv = findCnServer(serverCode);
  return `https://${srv.sgp}-sgp.lol.qq.com:21019`;
}

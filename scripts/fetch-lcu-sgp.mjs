#!/usr/bin/env node
/**
 * 2026 海斗（海克斯大乱斗）国服全年战绩一键抓取脚本
 * 用法：打开英雄联盟客户端大厅后，运行 `npm run fetch-cn` 或 `node scripts/fetch-lcu-sgp.mjs`
 * 原理：仅在本机读取 LOL 客户端 lockfile 鉴权，直接向腾讯 SGP 云端翻页拉取 2026 全年对局，
 *       数据仅保存在本地 haidou-2026-matches.json，不经过任何第三方服务器。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fetchLocalLcuAndSgpMatches } from '../lib/fetchers.mjs';

const year = Number(process.argv[2] || 2026);
const outFile = path.resolve(process.cwd(), `haidou-${year}-matches.json`);

console.log(`\n⚡ HEXWRAP ${year} · 国服全量海斗战绩抓取工具`);
console.log('----------------------------------------------');
console.log('正在检测本机运行中的英雄联盟客户端...');

try {
  const result = await fetchLocalLcuAndSgpMatches({
    year,
    maxMatches: 800,
    queueMode: 'mayhem_or_aram',
    onProgress: ({ message }) => {
      process.stdout.write(`\r⏳ ${message}          `);
    },
  });

  console.log('\n');
  fs.writeFileSync(outFile, JSON.stringify(result, null, 2), 'utf8');
  console.log(`✅ 拉取完成！召唤师：${result.meta.riotId}`);
  console.log(`📊 共获取 ${result.matches.length} 局 ${year} 年大乱斗/海斗对局（来源：${result.meta.source}）`);
  console.log(`💾 已保存到：${outFile}`);
  console.log('👉 现在把该 JSON 文件拖进网页「导入战绩」即可生成 15 页年度报告！\n');
} catch (err) {
  console.error(`\n❌ 拉取失败：${err.message}\n`);
  process.exit(1);
}

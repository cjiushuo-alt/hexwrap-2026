#!/usr/bin/env node
/**
 * 将本机运行中的 LOL 客户端 SGP Token 一键推送到远程已部署的 HEXWRAP 网站
 * 用法：node scripts/sync-sgp-token.mjs https://你的域名 你的ADMIN_SECRET
 */

import { extractLocalSgpToken } from '../lib/fetchers.mjs';

const targetOrigin = (process.argv[2] || 'http://127.0.0.1:3456').replace(/\/$/, '');
const adminSecret = process.argv[3] || process.env.ADMIN_SECRET || '';

console.log('\n⚡ HEXWRAP 2026 · 远程站长 SGP Token 同步工具');
console.log(`目标站点：${targetOrigin}`);

try {
  const sgpToken = await extractLocalSgpToken();
  const res = await fetch(`${targetOrigin}/api/admin/config`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(adminSecret ? { 'X-Admin-Secret': adminSecret } : {}),
    },
    body: JSON.stringify({ sgpToken, adminSecret }),
  });
  const json = await res.json();
  if (!res.ok || !json.ok) {
    throw new Error(json.error || `HTTP ${res.status}`);
  }
  console.log('✅ 同步成功！现在所有打开你网页的人，输入国服 昵称#编号 即可免费直查 2026 海斗全年报告！\n');
} catch (err) {
  console.error(`❌ 同步失败：${err.message}\n`);
  process.exit(1);
}

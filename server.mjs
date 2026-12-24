import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { analyzeMatches } from './lib/analyzer.mjs';
import { generateDemoDataset } from './lib/demo-generator.mjs';
import { fetchRiotCloudMatches, fetchLocalLcuAndSgpMatches, getLocalLcuStatus, extractLocalSgpToken } from './lib/fetchers.mjs';
import { executePublicCloudQuery } from './lib/cloud-query.mjs';
import { CN_SERVERS, RIOT_REGIONS, findCnServer } from './lib/cn-servers.mjs';
import { setDdragonVersion, mergeDdragonChampions, getAllChampions } from './lib/champions.mjs';
import { mergeDynamicAugments, getAllAugments } from './lib/augments.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const SHARES_DIR = path.join(DATA_DIR, 'shares');
fs.mkdirSync(SHARES_DIR, { recursive: true });

// Zero-dependency .env & .env.local loader
function loadEnvFile(filename) {
  const full = path.join(__dirname, filename);
  if (!fs.existsSync(full)) return;
  const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}
loadEnvFile('.env');
loadEnvFile('.env.local');

const PORT = Number(process.env.PORT || 3456);
const HOST = process.env.HOST || '0.0.0.0';

// Runtime server-side cloud credentials (never returned to public clients!)
const runtimeCreds = {
  wegameCookie: process.env.WEGAME_COOKIE || '',
  sgpToken: process.env.SGP_TOKEN || '',
  sgpBaseUrl: process.env.SGP_BASE_URL || '',
  knownPuuids: {},
  riotApiKey: process.env.RIOT_API_KEY || '',
  adminSecret: process.env.ADMIN_SECRET || '',
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

const ALLOWED_IMG_HOSTS = new Set([
  'ddragon.leagueoflegends.com',
  'raw.communitydragon.org',
]);

const imgCache = new Map();
const reportCache = new Map(); // key -> { report, expiresAt }
const ipHits = new Map();      // ip -> [timestamps]

const CACHE_TTL_MS = 60 * 60 * 1000; // 60 mins

// =========================================================================
// Domestic China SGP Reverse Relay Queue (Windows PC polls Render over HTTPS!)
// =========================================================================
const relayState = {
  lastSeenAt: 0,
  workerName: '',
  pendingJobs: [],     // FIFO queue waiting for worker poll
  activeJobs: new Map(), // jobId -> { resolve, reject, onProgress, timer }
  waitingPoll: null,   // { res, timer }
};

function isRelayOnline() {
  return Date.now() - relayState.lastSeenAt < 35000;
}

function dispatchToRelay({ uid, serverCode, year, queueMode, onProgress }) {
  const srv = findCnServer(serverCode);
  const jobId = crypto.randomBytes(6).toString('hex');
  const jobPayload = {
    jobId,
    uid,
    serverCode: srv.code,
    serverName: srv.name,
    sgpHost: srv.sgpHost,
    sgpRegion: srv.sgp,
    year,
    queueMode,
  };

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      relayState.activeJobs.delete(jobId);
      reject(new Error('国内中继节点拉取超时（240秒）'));
    }, 240000);

    let pickupTimer = null;
    const jobEntry = { resolve, reject, onProgress, timer, pickedUp: false, clearPickup: () => { if (pickupTimer) clearTimeout(pickupTimer); } };
    relayState.activeJobs.set(jobId, jobEntry);

    if (relayState.waitingPoll) {
      const { res, timer: pollTimer } = relayState.waitingPoll;
      clearTimeout(pollTimer);
      relayState.waitingPoll = null;
      jobEntry.pickedUp = true;
      sendJson(res, 200, { ok: true, job: jobPayload });
    } else {
      relayState.pendingJobs.push(jobPayload);
      // Fast 10s pickup guard: if Windows just disconnected, immediately fall back to WeGame instead of hanging!
      pickupTimer = setTimeout(() => {
        const entry = relayState.activeJobs.get(jobId);
        if (entry && !entry.pickedUp) {
          clearTimeout(entry.timer);
          relayState.activeJobs.delete(jobId);
          const idx = relayState.pendingJobs.findIndex(j => j.jobId === jobId);
          if (idx >= 0) relayState.pendingJobs.splice(idx, 1);
          reject(new Error('国内中继刚离线，已快速切换备用通道'));
        }
      }, 10000);
    }
  });
}

function checkRateLimit(req, limitPerMin = 15) {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local').toString().split(',')[0].trim();
  const now = Date.now();
  const arr = (ipHits.get(ip) || []).filter(t => now - t < 60000);
  if (arr.length >= limitPerMin) return false;
  arr.push(now);
  ipHits.set(ip, arr);
  return true;
}

const IS_CLOUD_PROD = Boolean(
  process.env.RENDER ||
  process.env.RAILWAY_ENVIRONMENT ||
  process.env.FLY_APP_NAME ||
  process.env.NODE_ENV === 'production'
);

function isLocalRequest(req) {
  if (IS_CLOUD_PROD) return false;
  if (req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || req.headers['cf-connecting-ip']) {
    return false;
  }
  const addr = req.socket.remoteAddress || '';
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}

function verifyAdmin(req, bodySecret) {
  if (runtimeCreds.adminSecret) {
    const hdr = req.headers['x-admin-secret'] || bodySecret || '';
    return hdr === runtimeCreds.adminSecret;
  }
  if (IS_CLOUD_PROD) return false;
  return isLocalRequest(req);
}

function persistLocalEnv() {
  const envPath = path.join(__dirname, '.env.local');
  const lines = [
    '# HEXWRAP 2026 本地站长云端凭据（请勿提交到公开 Git 仓库）',
    `WEGAME_COOKIE=${JSON.stringify(runtimeCreds.wegameCookie || '')}`,
    `SGP_TOKEN=${JSON.stringify(runtimeCreds.sgpToken || '')}`,
    `RIOT_API_KEY=${JSON.stringify(runtimeCreds.riotApiKey || '')}`,
  ];
  if (runtimeCreds.adminSecret) {
    lines.push(`ADMIN_SECRET=${JSON.stringify(runtimeCreds.adminSecret)}`);
  }
  fs.writeFileSync(envPath, lines.join('\n') + '\n', 'utf8');
}

async function bootstrapRiotMetadata() {
  try {
    const vRes = await fetch('https://ddragon.leagueoflegends.com/api/versions.json', { signal: AbortSignal.timeout(6000) });
    if (vRes.ok) {
      const versions = await vRes.json();
      if (versions?.[0]) {
        setDdragonVersion(versions[0]);
        const cRes = await fetch(`https://ddragon.leagueoflegends.com/cdn/${versions[0]}/data/zh_CN/champion.json`, { signal: AbortSignal.timeout(8000) });
        if (cRes.ok) {
          const cJson = await cRes.json();
          mergeDdragonChampions(cJson.data);
          console.log(`[meta] 已同步 Data Dragon ${versions[0]} 全量中文英雄库 (${Object.keys(getAllChampions()).length} 位)`);
        }
      }
    }
  } catch {
    console.log('[meta] 使用内置离线中文英雄库');
  }

  try {
    // Official CommunityDragon cherry-augments.json (600+ zh_CN augments including 2026 ARAM Mayhem IDs!)
    const aRes = await fetch('https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/zh_cn/v1/cherry-augments.json', { signal: AbortSignal.timeout(10000) });
    if (aRes.ok) {
      const aJson = await aRes.json();
      const list = Array.isArray(aJson) ? aJson : aJson?.augments;
      if (Array.isArray(list)) {
        mergeDynamicAugments(list);
        console.log(`[meta] 已同步 CommunityDragon 海克斯符文库 (${Object.keys(getAllAugments()).length} 个，含 2026 海斗全量中文名)`);
      }
    }
  } catch {
    console.log('[meta] 使用内置离线海克斯符文库');
  }
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBody(req, maxBytes = 25 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > maxBytes) {
        req.destroy();
        return reject(new Error('请求体过大（上限 25MB）'));
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const str = Buffer.concat(chunks).toString('utf8');
        resolve(str ? JSON.parse(str) : {});
      } catch (e) {
        reject(new Error('JSON 格式无效：' + e.message));
      }
    });
    req.on('error', reject);
  });
}

function saveShareSnapshot(report) {
  const shareId = crypto.randomBytes(5).toString('hex');
  const file = path.join(SHARES_DIR, `${shareId}.json`);
  fs.writeFileSync(file, JSON.stringify({ shareId, createdAt: Date.now(), report }), 'utf8');
  return shareId;
}

function loadShareSnapshot(shareId) {
  if (!/^[a-f0-9]{10}$/.test(shareId)) return null;
  const file = path.join(SHARES_DIR, `${shareId}.json`);
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function makeFallbackChampionSvg(label = 'HEXTECH') {
  const safe = String(label).replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]/g, '').slice(0, 14) || 'HEX';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1215 717">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#1E1B4B"/>
        <stop offset="50%" stop-color="#4C1D95"/>
        <stop offset="100%" stop-color="#EC4899"/>
      </linearGradient>
    </defs>
    <rect width="1215" height="717" fill="url(#bg)"/>
    <circle cx="960" cy="180" r="220" fill="#FDE047" opacity="0.18"/>
    <circle cx="240" cy="580" r="260" fill="#34D399" opacity="0.14"/>
    <g stroke="#FDE047" stroke-opacity="0.35" stroke-width="3" fill="none">
      <polygon points="607,130 780,230 780,430 607,530 434,430 434,230"/>
      <polygon points="607,175 740,252 740,408 607,485 474,408 474,252"/>
    </g>
    <text x="607" y="345" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="900" font-size="68" fill="#FDE047">${safe}</text>
    <text x="607" y="405" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="700" font-size="28" fill="#FFFFFF" opacity="0.85">2026 HEXTECH ARAM</text>
  </svg>`;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    // 1. Health & Public Config (servers list + provider readiness)
    if (pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, time: new Date().toISOString() });
    }

    // Zero-dependency Windows PowerShell full-year SGP helper (auto-filled with this site's origin!)
    if (pathname === '/sync.ps1' && req.method === 'GET') {
      const proto = req.headers['x-forwarded-proto'] || 'http';
      const host = req.headers['x-forwarded-host'] || req.headers.host || `127.0.0.1:${PORT}`;
      const origin = `${String(proto).split(',')[0].trim()}://${String(host).split(',')[0].trim()}`;
      const psPath = path.join(__dirname, 'scripts/windows-sgp.ps1');
      const scriptText = fs.readFileSync(psPath, 'utf8').replaceAll('__SITE_ORIGIN__', origin);
      res.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      return res.end(scriptText);
    }

    if (pathname === '/api/public/config' && req.method === 'GET') {
      return sendJson(res, 200, {
        ok: true,
        cnServers: CN_SERVERS,
        riotRegions: RIOT_REGIONS,
        providers: {
          cnRelayOnline: isRelayOnline(),
          cnSgpReady: Boolean(runtimeCreds.sgpToken),
          cnWeGameReady: Boolean(runtimeCreds.wegameCookie),
          cnReady: Boolean(isRelayOnline() || runtimeCreds.sgpToken || runtimeCreds.wegameCookie),
          riotReady: Boolean(runtimeCreds.riotApiKey),
        },
        isCloudProd: IS_CLOUD_PROD,
        isLocal: isLocalRequest(req),
        canAdminHere: isLocalRequest(req) || Boolean(runtimeCreds.adminSecret),
        requiresAdminSecret: IS_CLOUD_PROD || Boolean(runtimeCreds.adminSecret),
      });
    }

    // 2. Admin Credential Hot-Update (for site owner or sync-sgp-token.mjs)
    if (pathname === '/api/admin/config' && req.method === 'POST') {
      const body = await readBody(req);
      if (!verifyAdmin(req, body.adminSecret)) {
        return sendJson(res, 403, { ok: false, error: '站长密钥校验失败（公网部署请在 .env 设置 ADMIN_SECRET）' });
      }
      if (typeof body.wegameCookie === 'string') runtimeCreds.wegameCookie = body.wegameCookie.trim();
      if (typeof body.sgpToken === 'string') runtimeCreds.sgpToken = body.sgpToken.trim();
      if (typeof body.sgpBaseUrl === 'string') runtimeCreds.sgpBaseUrl = body.sgpBaseUrl.trim();
      if (body.knownSummoner?.riotId && body.knownSummoner?.puuid) {
        runtimeCreds.knownPuuids[String(body.knownSummoner.riotId).toLowerCase()] = String(body.knownSummoner.puuid);
      }
      if (typeof body.riotApiKey === 'string') runtimeCreds.riotApiKey = body.riotApiKey.trim();
      if (body.persist !== false) {
        try { persistLocalEnv(); } catch {}
      }
      reportCache.clear();
      return sendJson(res, 200, {
        ok: true,
        providers: {
          cnRelayOnline: isRelayOnline(),
          cnSgpReady: Boolean(runtimeCreds.sgpToken),
          cnWeGameReady: Boolean(runtimeCreds.wegameCookie),
          cnReady: Boolean(isRelayOnline() || runtimeCreds.sgpToken || runtimeCreds.wegameCookie),
          riotReady: Boolean(runtimeCreds.riotApiKey),
        },
      });
    }

    if (pathname === '/api/admin/sync-local-sgp' && req.method === 'POST') {
      const body = await readBody(req);
      if (!verifyAdmin(req, body.adminSecret)) {
        return sendJson(res, 403, { ok: false, error: '仅允许本机站长或携带 ADMIN_SECRET 调用' });
      }
      const token = await extractLocalSgpToken();
      runtimeCreds.sgpToken = token;
      try { persistLocalEnv(); } catch {}
      reportCache.clear();
      return sendJson(res, 200, {
        ok: true,
        message: '已成功从本机 LOL 客户端提取 SGP Token 并武装全站国服云查通道！',
        providers: {
          cnSgpReady: true,
          cnWeGameReady: Boolean(runtimeCreds.wegameCookie),
          cnReady: true,
          riotReady: Boolean(runtimeCreds.riotApiKey),
        },
      });
    }

    // 2.5 Domestic SGP Reverse Relay Endpoints (for Windows PC worker!)
    if (pathname === '/api/relay/poll' && req.method === 'GET') {
      if (!verifyAdmin(req, url.searchParams.get('secret') || '')) {
        return sendJson(res, 403, { ok: false, error: '站长密钥错误，无法接入国内中继节点' });
      }
      relayState.lastSeenAt = Date.now();
      relayState.workerName = url.searchParams.get('worker') || 'windows-relay';

      if (relayState.pendingJobs.length > 0) {
        const nextJob = relayState.pendingJobs.shift();
        const active = relayState.activeJobs.get(nextJob.jobId);
        if (active) {
          active.pickedUp = true;
          active.clearPickup();
        }
        return sendJson(res, 200, { ok: true, job: nextJob });
      }

      // Release any previous stale poll
      if (relayState.waitingPoll) {
        clearTimeout(relayState.waitingPoll.timer);
        try { sendJson(relayState.waitingPoll.res, 200, { ok: true, job: null }); } catch {}
        relayState.waitingPoll = null;
      }

      const timer = setTimeout(() => {
        if (relayState.waitingPoll?.res === res) {
          relayState.waitingPoll = null;
          sendJson(res, 200, { ok: true, job: null });
        }
      }, 22000);

      relayState.waitingPoll = { res, timer };
      req.on('close', () => {
        if (relayState.waitingPoll?.res === res) {
          clearTimeout(timer);
          relayState.waitingPoll = null;
        }
      });
      return;
    }

    if (pathname === '/api/relay/progress' && req.method === 'POST') {
      const body = await readBody(req, 1024 * 1024);
      if (!verifyAdmin(req, body.adminSecret)) {
        return sendJson(res, 403, { ok: false, error: '无权限' });
      }
      relayState.lastSeenAt = Date.now();
      const job = relayState.activeJobs.get(body.jobId);
      if (job?.onProgress) {
        job.onProgress({
          stage: 'relay',
          message: body.message || '国内 SGP 中继拉取中...',
          current: Number(body.current || 30),
          total: Number(body.total || 100),
        });
      }
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/relay/complete' && req.method === 'POST') {
      const body = await readBody(req, 80 * 1024 * 1024);
      if (!verifyAdmin(req, body.adminSecret)) {
        return sendJson(res, 403, { ok: false, error: '无权限' });
      }
      relayState.lastSeenAt = Date.now();
      const job = relayState.activeJobs.get(body.jobId);
      if (job) {
        clearTimeout(job.timer);
        job.clearPickup();
        relayState.activeJobs.delete(body.jobId);
        if (body.ok && body.dataset?.matches?.length) {
          job.resolve(body.dataset);
        } else {
          job.reject(new Error(body.error || '国内中继未能拉到对局数据'));
        }
      }
      return sendJson(res, 200, { ok: true });
    }

    // 3. UNIFIED PUBLIC QUERY ENDPOINT (访客输入 UID / 昵称#编号 直接查!)
    if (pathname === '/api/query' && req.method === 'POST') {
      if (!checkRateLimit(req, 15)) {
        return sendJson(res, 429, { ok: false, error: '查询太频繁啦，请稍等 1 分钟再试' });
      }
      const body = await readBody(req);
      const uid = String(body.uid || '').trim();
      const serverCode = String(body.serverCode || 'HN1').trim();
      const year = Number(body.year || 2026);
      const queueMode = body.queueMode || 'mayhem_or_aram';
      const cacheKey = `${serverCode}:${uid.toLowerCase()}:${year}:${queueMode}`;

      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      const emit = (ev, data) => res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`);
      const keepalive = setInterval(() => { try { res.write(': ping\n\n'); } catch {} }, 12000);

      try {
        const cached = reportCache.get(cacheKey);
        if (cached && cached.expiresAt > Date.now() && !body.bypassCache) {
          emit('progress', { stage: 'cache', message: '命中云端高速缓存，瞬间出图...', current: 95, total: 100 });
          emit('done', { ok: true, report: cached.report, shareId: cached.shareId, cached: true });
          return res.end();
        }

        let dataset = null;
        const isCnServer = !RIOT_REGIONS.some(r => r.code === serverCode);

        // Priority 1 for CN: Domestic Windows SGP Relay (true Jan-Dec full year, bypasses overseas IP block!)
        if (isCnServer && isRelayOnline()) {
          try {
            emit('progress', { stage: 'relay', message: '国内 SGP 全年中继在线，正在穿透 500 局拉取 1–12 月全年战绩...', current: 8, total: 100 });
            dataset = await dispatchToRelay({
              uid,
              serverCode,
              year,
              queueMode,
              onProgress: (p) => emit('progress', p),
            });
          } catch (relayErr) {
            emit('progress', { stage: 'fallback', message: `国内中继受限（${relayErr.message}），正在自动切换 WeGame 云端通道...`, current: 10, total: 100 });
          }
        }

        if (!dataset) {
          dataset = await executePublicCloudQuery({
            uid,
            serverCode,
            year,
            queueMode,
            maxMatches: Number(body.maxMatches || 500),
            credentials: runtimeCreds,
            onProgress: (p) => emit('progress', p),
          });
        }

        emit('progress', { stage: 'analyze', message: `正在计算 ${dataset.matches.length} 局战绩的八维雷达与毒舌锐评...`, current: 97, total: 100 });
        const report = analyzeMatches(dataset.matches, dataset.meta);
        const shareId = saveShareSnapshot(report);
        reportCache.set(cacheKey, { report, shareId, expiresAt: Date.now() + CACHE_TTL_MS });
        emit('done', { ok: true, report, shareId, cached: false });
      } catch (err) {
        emit('error', { message: err.message });
      } finally {
        clearInterval(keepalive);
      }
      return res.end();
    }

    // 4. Shareable Report Snapshot (生成短链接发给朋友直接看!)
    if (pathname === '/api/share' && req.method === 'POST') {
      const body = await readBody(req);
      if (!body.report || !body.report.p01_cover) {
        return sendJson(res, 400, { ok: false, error: '无效的报告数据' });
      }
      const shareId = saveShareSnapshot(body.report);
      return sendJson(res, 200, { ok: true, shareId });
    }

    if (pathname.startsWith('/api/share/') && req.method === 'GET') {
      const shareId = pathname.slice('/api/share/'.length);
      const snap = loadShareSnapshot(shareId);
      if (!snap) return sendJson(res, 404, { ok: false, error: '分享链接不存在或已过期' });
      return sendJson(res, 200, { ok: true, report: snap.report, shareId: snap.shareId });
    }

    // 5. Demo, JSON Analyze, Local LCU & Direct Riot Endpoints
    if (pathname === '/api/demo' && req.method === 'GET') {
      const preset = url.searchParams.get('preset') || 'carry';
      const riotId = url.searchParams.get('riotId') || '';
      const dataset = generateDemoDataset(preset, riotId);
      const report = analyzeMatches(dataset.matches, dataset.meta);
      return sendJson(res, 200, { ok: true, report, rawCount: dataset.matches.length });
    }

    if (pathname === '/api/demo/download' && req.method === 'GET') {
      const preset = url.searchParams.get('preset') || 'carry';
      const dataset = generateDemoDataset(preset);
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="haidou-2026-demo-${preset}.json"`,
      });
      return res.end(JSON.stringify(dataset, null, 2));
    }

    if (pathname === '/api/analyze' && req.method === 'POST') {
      const body = await readBody(req, 80 * 1024 * 1024);
      const rawMatches = Array.isArray(body) ? body : (body.matches || body.games || []);
      const meta = body.meta || {
        riotId: body.riotId || '召唤师#2026',
        region: body.region || '嚎哭深渊',
        year: Number(body.year || 2026),
        source: 'import-json',
      };
      const report = analyzeMatches(rawMatches, meta);
      const shareId = saveShareSnapshot(report);
      return sendJson(res, 200, { ok: true, report, shareId });
    }

    if (pathname === '/api/lcu/status' && req.method === 'GET') {
      const status = await getLocalLcuStatus();
      return sendJson(res, 200, status);
    }

    if (pathname === '/api/fetch/lcu' && req.method === 'POST') {
      const body = await readBody(req);
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      const emit = (ev, data) => res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`);
      try {
        const dataset = await fetchLocalLcuAndSgpMatches({
          year: Number(body.year || 2026),
          maxMatches: Number(body.maxMatches || 600),
          queueMode: body.queueMode || 'mayhem_or_aram',
          onProgress: (p) => emit('progress', p),
        });
        const report = analyzeMatches(dataset.matches, dataset.meta);
        const shareId = saveShareSnapshot(report);
        emit('done', { ok: true, report, shareId });
      } catch (err) {
        emit('error', { message: err.message });
      }
      return res.end();
    }

    if (pathname === '/api/fetch/riot' && req.method === 'POST') {
      const body = await readBody(req);
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      const emit = (ev, data) => res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`);
      try {
        const dataset = await fetchRiotCloudMatches({
          gameName: body.gameName,
          tagLine: body.tagLine,
          region: body.region || 'asia',
          apiKey: body.apiKey || runtimeCreds.riotApiKey,
          year: Number(body.year || 2026),
          queueMode: body.queueMode || 'mayhem_or_aram',
          maxMatches: Number(body.maxMatches || 400),
          onProgress: (p) => emit('progress', p),
        });
        const report = analyzeMatches(dataset.matches, dataset.meta);
        const shareId = saveShareSnapshot(report);
        emit('done', { ok: true, report, shareId });
      } catch (err) {
        emit('error', { message: err.message });
      }
      return res.end();
    }

    // 6. Safe allowlisted image proxy for CORS-clean 3x PNG export
    if (pathname === '/api/img' && req.method === 'GET') {
      const targetUrl = url.searchParams.get('url');
      if (!targetUrl) { res.writeHead(400); return res.end('Missing url'); }
      let parsed;
      try { parsed = new URL(targetUrl); } catch { res.writeHead(400); return res.end('Invalid url'); }
      if (!ALLOWED_IMG_HOSTS.has(parsed.hostname)) { res.writeHead(403); return res.end('Host not allowed'); }

      if (imgCache.has(targetUrl)) {
        const cached = imgCache.get(targetUrl);
        res.writeHead(200, {
          'Content-Type': cached.type,
          'Cache-Control': 'public, max-age=86400',
          'Access-Control-Allow-Origin': '*',
        });
        return res.end(cached.buf);
      }

      try {
        const imgRes = await fetch(targetUrl, { signal: AbortSignal.timeout(8000) });
        if (!imgRes.ok) throw new Error(`HTTP ${imgRes.status}`);
        const type = imgRes.headers.get('content-type') || 'image/jpeg';
        const buf = Buffer.from(await imgRes.arrayBuffer());
        if (imgCache.size > 160) imgCache.clear();
        imgCache.set(targetUrl, { type, buf });
        res.writeHead(200, {
          'Content-Type': type,
          'Cache-Control': 'public, max-age=86400',
          'Access-Control-Allow-Origin': '*',
        });
        return res.end(buf);
      } catch {
        const nameMatch = parsed.pathname.match(/\/([A-Za-z]+)(?:_\d+)?\.(?:jpg|png)/);
        const svg = makeFallbackChampionSvg(nameMatch?.[1] || 'HEX');
        res.writeHead(200, {
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Cache-Control': 'public, max-age=300',
          'Access-Control-Allow-Origin': '*',
        });
        return res.end(svg);
      }
    }

    // 7. Vendor bundles
    if (pathname === '/vendor/html-to-image.js') {
      const f = path.join(__dirname, 'node_modules/html-to-image/dist/html-to-image.js');
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
      return fs.createReadStream(f).pipe(res);
    }
    if (pathname === '/vendor/jszip.min.js') {
      const f = path.join(__dirname, 'node_modules/jszip/dist/jszip.min.js');
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
      return fs.createReadStream(f).pipe(res);
    }

    // 8. Static files from public/
    const relPath = pathname === '/' ? '/index.html' : pathname;
    const safePath = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
    const filePath = path.join(PUBLIC_DIR, safePath);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      return fs.createReadStream(filePath).pipe(res);
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
  } catch (err) {
    console.error('[server error]', err);
    if (!res.headersSent) sendJson(res, 500, { ok: false, error: err.message });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`\n🚀 HEXWRAP 2026 海斗年度报告公网版已启动：http://${HOST}:${PORT}`);
  console.log(`   运行模式：${IS_CLOUD_PROD ? '云端生产模式' : '本机模式'} | 国服通道：${runtimeCreds.sgpToken ? 'SGP✅' : 'SGP未配'} / ${runtimeCreds.wegameCookie ? 'WeGame✅' : 'WeGame未配'} | 外服通道：${runtimeCreds.riotApiKey ? 'Riot✅' : 'Riot未配'}\n`);
  bootstrapRiotMetadata();
});

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  });
}

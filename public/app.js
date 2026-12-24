import { PAGE_DEFS, renderCardHtml } from './renderers.js';

const state = {
  report: null,
  shareId: null,
  pageIndex: 0,
  roastMode: true,
  maskId: false,
  customRiotId: '',
  footerTag: '叹息之桥 · 2026 海斗报告',
  exporting: false,
  publicConfig: null,
};

const $ = (id) => document.getElementById(id);
const landingView = $('landingView');
const reportView = $('reportView');
const cardStage = $('cardStage');
const storyBar = $('storyBar');
const pageCounterText = $('pageCounterText');
const inputDisplayId = $('inputDisplayId');
const inputFooterTag = $('inputFooterTag');

// =========================================================================
// View Switching: Landing Query <-> Immersive Report
// =========================================================================
function showLanding() {
  reportView.classList.add('hidden');
  landingView.classList.remove('hidden');
  window.scrollTo(0, 0);
}

function showReport() {
  landingView.classList.add('hidden');
  reportView.classList.remove('hidden');
  window.scrollTo(0, 0);
}

// =========================================================================
// Initialize
// =========================================================================
async function init() {
  buildStoryBar();
  bindEvents();
  await loadPublicConfig();

  const params = new URLSearchParams(location.search);
  const shareId = params.get('r');
  const urlUid = params.get('uid');
  const urlServer = params.get('server');

  // Direct shared report link -> open Report View straight away
  if (shareId) {
    try {
      const res = await fetch(`/api/share/${encodeURIComponent(shareId)}`);
      const json = await res.json();
      if (json.ok && json.report) {
        applyReport(json.report, json.shareId);
        showReport();
        return;
      }
    } catch {}
  }

  // Deep-link UID auto-query
  if (urlUid) {
    $('queryUidInput').value = urlUid;
    if (urlServer) $('queryServerSelect').value = urlServer;
    await runPublicUidQuery();
    return;
  }

  // Default: clean minimal landing query page!
  showLanding();
}

function showToast(msg, ms = 2600) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.add('hidden'), ms);
}

async function loadPublicConfig() {
  try {
    const res = await fetch('/api/public/config');
    const cfg = await res.json();
    if (!cfg.ok) return;
    state.publicConfig = cfg;

    $('optGroupCn').innerHTML = cfg.cnServers.map(s =>
      `<option value="${s.code}">${s.name}（${s.group} · ${s.code}）</option>`
    ).join('');
    $('optGroupRiot').innerHTML = cfg.riotRegions.map(r =>
      `<option value="${r.code}">${r.name}</option>`
    ).join('');

    updateProviderIndicators(cfg.providers);
    if (cfg.requiresAdminSecret) {
      $('adminSecretWrap').classList.remove('hidden');
    }

    const urlParams = new URLSearchParams(location.search);
    const showAdminByParam = urlParams.get('admin') === '1' || location.hash === '#admin';
    if (cfg.isCloudProd && !showAdminByParam) {
      $('btnOpenAdmin').classList.add('hidden');
      $('adminSep').classList.add('hidden');
    } else if (showAdminByParam) {
      $('adminModal').classList.remove('hidden');
    }
  } catch {}
}

function updateProviderIndicators(providers = {}) {
  const anyReady = providers.cnReady || providers.riotReady;
  $('cloudStatusDot').classList.toggle('ready', Boolean(anyReady));

  $('adminProviderBadges').innerHTML = `
    <span class="prov-pill ${providers.cnWeGameReady ? 'ok' : ''}">国服 WeGame：${providers.cnWeGameReady ? '已就绪 ✅' : '未配置'}</span>
    <span class="prov-pill ${providers.cnSgpReady ? 'ok' : ''}">国服 SGP：${providers.cnSgpReady ? '已就绪 ✅' : '未配置'}</span>
    <span class="prov-pill ${providers.riotReady ? 'ok' : ''}">外服 Riot：${providers.riotReady ? '已就绪 ✅' : '未配置'}</span>
  `;
}

function buildStoryBar() {
  storyBar.innerHTML = PAGE_DEFS.map((p, idx) =>
    `<div class="story-seg" data-idx="${idx}" title="${p.num} ${p.name}"></div>`
  ).join('');

  storyBar.addEventListener('click', (e) => {
    const seg = e.target.closest('.story-seg');
    if (seg) goToPage(Number(seg.dataset.idx));
  });
}

async function loadDemo(preset = 'carry') {
  try {
    const res = await fetch(`/api/demo?preset=${encodeURIComponent(preset)}`);
    const json = await res.json();
    if (!json.ok) throw new Error(json.error || '加载失败');
    applyReport(json.report, null);
    state.pageIndex = 0;
    renderCurrentPage();
    showReport();
  } catch (err) {
    showToast('加载示例报告失败：' + err.message);
  }
}

function applyReport(report, shareId = null) {
  state.report = report;
  state.shareId = shareId;
  state.customRiotId = report.meta.riotId;
  inputDisplayId.value = report.meta.riotId;

  const sourceLabels = {
    'riot-cloud': '☁️ Riot 云端',
    'tencent-sgp-cloud': '☁️ 腾讯 SGP 云端',
    'wegame-cloud': '☁️ WeGame 云端',
    'lcu-local': '🖥️ LOL 客户端',
    'import-json': '📂 导入 JSON',
  };
  $('metaSource').textContent = sourceLabels[report.meta.source] || '🎮 示例数据';
  $('metaMatches').textContent = `${report.meta.totalMatchesAnalyzed} 局`;
  $('metaYear').textContent = `${report.meta.year} 全年`;

  renderCurrentPage();
}

function getRenderOpts() {
  return {
    roastMode: state.roastMode,
    maskId: state.maskId,
    customRiotId: state.customRiotId,
    footerTag: state.footerTag,
  };
}

function renderCurrentPage() {
  if (!state.report) return;
  const { theme, html } = renderCardHtml(state.pageIndex, state.report, getRenderOpts());
  cardStage.className = `xhs-card ${theme}`;
  cardStage.innerHTML = html;

  pageCounterText.textContent = `${String(state.pageIndex + 1).padStart(2, '0')} / ${PAGE_DEFS.length}`;

  storyBar.querySelectorAll('.story-seg').forEach((seg, idx) => {
    seg.classList.toggle('active', idx === state.pageIndex);
    seg.classList.toggle('visited', idx < state.pageIndex);
  });
}

function goToPage(idx) {
  state.pageIndex = (idx + PAGE_DEFS.length) % PAGE_DEFS.length;
  renderCurrentPage();
}

// =========================================================================
// Public UID Cloud Query
// =========================================================================
function setPublicQueryUi(show, pct = 10, text = '', isError = false, showConfigBtn = false) {
  $('publicQueryProgress').classList.toggle('hidden', !show);
  $('publicQueryFill').style.width = `${pct}%`;
  $('publicQueryFill').style.background = isError ? '#FB7185' : 'linear-gradient(90deg, #FF6B9D, #FDE047)';
  $('publicQueryText').textContent = text;
  $('btnQuickOpenAdmin').classList.toggle('hidden', !showConfigBtn);
}

async function runPublicUidQuery() {
  const uid = $('queryUidInput').value.trim();
  const serverCode = $('queryServerSelect').value;
  if (!uid) {
    setPublicQueryUi(true, 100, '⚠️ 请输入召唤师 ID（如 昵称#编号）或 WeGame/掌盟 UID', true, false);
    $('queryUidInput').focus();
    return;
  }

  $('btnPublicQuery').disabled = true;
  setPublicQueryUi(true, 10, `☁️ 正在云端检索「${uid}」的 2026 全年海斗战绩...`, false, false);

  try {
    const res = await fetch('/api/query', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid, serverCode, year: 2026, queueMode: 'mayhem_or_aram' }),
    });
    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.error || `请求失败 (${res.status})`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const blocks = buf.split('\n\n');
      buf = blocks.pop() || '';
      for (const block of blocks) {
        const evLine = block.split('\n').find(l => l.startsWith('event:'));
        const dataLine = block.split('\n').find(l => l.startsWith('data:'));
        if (!dataLine) continue;
        const ev = evLine ? evLine.slice(6).trim() : 'message';
        const data = JSON.parse(dataLine.slice(5).trim());

        if (ev === 'progress') {
          const pct = data.total ? Math.min(96, Math.max(10, Math.round((data.current / data.total) * 100))) : 35;
          setPublicQueryUi(true, pct, `⏳ ${data.message}`, false, false);
        } else if (ev === 'done' && data.report) {
          setPublicQueryUi(false);
          applyReport(data.report, data.shareId || null);
          state.pageIndex = 0;
          renderCurrentPage();
          showReport();
          if (data.shareId) {
            history.replaceState(null, '', `/?r=${data.shareId}`);
          }
          return;
        } else if (ev === 'error') {
          throw new Error(data.message || '查询失败');
        }
      }
    }
  } catch (err) {
    const rawMsg = err.message || '查询失败';
    const isNeedConfig = rawMsg.startsWith('NEED_CONFIG:');
    const cleanMsg = isNeedConfig ? rawMsg.split(':').slice(2).join(':') : rawMsg;
    const allowConfigShortcut = isNeedConfig && state.publicConfig && (!state.publicConfig.isCloudProd || new URLSearchParams(location.search).get('admin') === '1');
    setPublicQueryUi(true, 100, `❌ ${cleanMsg}`, true, Boolean(allowConfigShortcut));
  } finally {
    $('btnPublicQuery').disabled = false;
  }
}

// =========================================================================
// Shareable Short Link
// =========================================================================
async function copyShareLink() {
  if (!state.report) return;
  try {
    let shareId = state.shareId;
    const reportCopy = structuredClone(state.report);
    if (state.customRiotId.trim()) reportCopy.meta.riotId = state.customRiotId.trim();
    if (!shareId || reportCopy.meta.riotId !== state.report.meta.riotId) {
      const res = await fetch('/api/share', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ report: reportCopy }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || '生成链接失败');
      shareId = json.shareId;
      state.shareId = shareId;
    }
    const shareUrl = `${location.origin}/?r=${shareId}`;
    history.replaceState(null, '', `/?r=${shareId}`);
    await navigator.clipboard.writeText(shareUrl).catch(() => {});
    showToast(`🔗 分享链接已复制：${shareUrl}`);
  } catch (err) {
    showToast('❌ 生成分享链接失败：' + err.message);
  }
}

// =========================================================================
// Admin Credential Management
// =========================================================================
function showAdminMsg(text, isErr = false) {
  $('adminMsg').classList.remove('hidden');
  $('adminMsgText').textContent = text;
  $('adminMsgText').style.color = isErr ? '#DC2626' : '#059669';
}

async function saveAdminConfig() {
  const payload = { adminSecret: $('adminSecretInput').value.trim() };
  const sgp = $('adminSgpInput').value.trim();
  const wg = $('adminWeGameInput').value.trim();
  const riot = $('adminRiotInput').value.trim();
  if (sgp) payload.sgpToken = sgp;
  if (wg) payload.wegameCookie = wg;
  if (riot) payload.riotApiKey = riot;

  if (!sgp && !wg && !riot) {
    return showAdminMsg('⚠️ 请至少填入一项云端凭据', true);
  }
  try {
    const res = await fetch('/api/admin/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!json.ok) throw new Error(json.error || '保存失败');
    updateProviderIndicators(json.providers);
    showAdminMsg('✅ 云端凭据已生效，现可直接按召唤师 ID / UID 查询战绩！');
    $('adminSgpInput').value = '';
    $('adminWeGameInput').value = '';
    $('adminRiotInput').value = '';
  } catch (err) {
    showAdminMsg('❌ ' + err.message, true);
  }
}

async function syncLocalSgpToServer() {
  showAdminMsg('⏳ 正在扫描本机运行中的 LOL 客户端并提取 SGP Token...');
  try {
    const res = await fetch('/api/admin/sync-local-sgp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminSecret: $('adminSecretInput').value.trim() }),
    });
    const json = await res.json();
    if (!json.ok) throw new Error(json.error || '同步失败');
    updateProviderIndicators(json.providers);
    showAdminMsg('✅ ' + json.message);
  } catch (err) {
    showAdminMsg('❌ ' + err.message, true);
  }
}

// =========================================================================
// Event Binding
// =========================================================================
function bindEvents() {
  $('publicQueryForm').addEventListener('submit', (e) => {
    e.preventDefault();
    runPublicUidQuery();
  });

  $('btnViewSample').addEventListener('click', () => loadDemo('carry'));
  $('btnBackToLanding').addEventListener('click', () => {
    history.replaceState(null, '', '/');
    showLanding();
  });

  $('btnQuickOpenAdmin').addEventListener('click', () => $('adminModal').classList.remove('hidden'));
  $('btnPrev').addEventListener('click', () => goToPage(state.pageIndex - 1));
  $('btnNext').addEventListener('click', () => goToPage(state.pageIndex + 1));

  document.addEventListener('keydown', (e) => {
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    const anyModalOpen = !$('importModal').classList.contains('hidden') ||
      !$('adminModal').classList.contains('hidden') ||
      !$('gridModal').classList.contains('hidden');
    if (e.key === 'Escape') {
      $('importModal').classList.add('hidden');
      $('adminModal').classList.add('hidden');
      $('gridModal').classList.add('hidden');
      return;
    }
    if (anyModalOpen || reportView.classList.contains('hidden')) return;
    if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); goToPage(state.pageIndex + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); goToPage(state.pageIndex - 1); }
  });

  let startX = null;
  const vp = $('cardViewport');
  vp.addEventListener('pointerdown', (e) => { startX = e.clientX; });
  vp.addEventListener('pointerup', (e) => {
    if (startX === null) return;
    const dx = e.clientX - startX;
    startX = null;
    if (Math.abs(dx) > 45) goToPage(state.pageIndex + (dx < 0 ? 1 : -1));
  });

  $('btnToggleTone').addEventListener('click', () => {
    state.roastMode = !state.roastMode;
    const btn = $('btnToggleTone');
    btn.textContent = state.roastMode ? '🔥 毒舌锐评：开' : '💛 暖心夸夸：开';
    btn.className = `dock-btn ${state.roastMode ? 'active-roast' : 'active-praise'}`;
    renderCurrentPage();
  });

  $('btnToggleMask').addEventListener('click', () => {
    state.maskId = !state.maskId;
    const btn = $('btnToggleMask');
    btn.textContent = state.maskId ? '🙈 昵称打码：开' : '👀 昵称打码：关';
    btn.classList.toggle('active-mask', state.maskId);
    renderCurrentPage();
  });

  $('btnToggleCustomize').addEventListener('click', () => {
    $('customizeDrawer').classList.toggle('hidden');
  });

  inputDisplayId.addEventListener('input', (e) => { state.customRiotId = e.target.value; renderCurrentPage(); });
  inputFooterTag.addEventListener('input', (e) => { state.footerTag = e.target.value; renderCurrentPage(); });

  // Modals
  $('btnOpenAdmin').addEventListener('click', () => {
    $('adminMsg').classList.add('hidden');
    $('adminModal').classList.remove('hidden');
  });
  $('btnCloseAdmin').addEventListener('click', () => $('adminModal').classList.add('hidden'));
  $('adminModal').addEventListener('click', (e) => { if (e.target === $('adminModal')) $('adminModal').classList.add('hidden'); });
  $('btnSaveAdmin').addEventListener('click', saveAdminConfig);
  $('btnSyncLocalSgp').addEventListener('click', syncLocalSgpToServer);

  $('btnOpenGrid').addEventListener('click', openGridModal);
  $('btnCloseGrid').addEventListener('click', () => $('gridModal').classList.add('hidden'));
  $('gridModal').addEventListener('click', (e) => { if (e.target === $('gridModal')) $('gridModal').classList.add('hidden'); });

  $('btnOpenImport').addEventListener('click', () => {
    $('importModal').classList.remove('hidden');
    $('fetchStatusBox').classList.add('hidden');
  });
  $('btnCloseImport').addEventListener('click', () => $('importModal').classList.add('hidden'));
  $('importModal').addEventListener('click', (e) => { if (e.target === $('importModal')) $('importModal').classList.add('hidden'); });

  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      $(`tab-${btn.dataset.tab}`).classList.add('active');
    });
  });

  $('btnStartRiotFetch').addEventListener('click', startDirectRiotFetch);
  $('btnCheckLcu').addEventListener('click', checkLocalLcu);
  $('btnStartLcuFetch').addEventListener('click', startLcuFetch);

  const dropZone = $('jsonDropZone');
  const fileInput = $('jsonFileInput');
  $('btnPickJson').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', (e) => { if (e.target.files?.[0]) handleJsonFile(e.target.files[0]); });
  dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('dragover'); });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('dragover');
    if (e.dataTransfer.files?.[0]) handleJsonFile(e.dataTransfer.files[0]);
  });

  $('btnCopyShareLink').addEventListener('click', copyShareLink);
  $('btnExportCurrent').addEventListener('click', exportCurrentCard);
  $('btnExportZip').addEventListener('click', exportAllZip);
  $('btnExportLong').addEventListener('click', exportLongPoster);
}

// =========================================================================
// Grid Overview Modal
// =========================================================================
function openGridModal() {
  if (!state.report) return;
  const container = $('gridContainer');
  const opts = getRenderOpts();
  container.innerHTML = PAGE_DEFS.map((p, idx) => {
    const { theme, html } = renderCardHtml(idx, state.report, opts);
    return `
      <button class="grid-thumb-btn" data-idx="${idx}">
        <div class="grid-thumb-preview">
          <div class="grid-thumb-scaled xhs-card ${theme}">${html}</div>
        </div>
        <div class="grid-thumb-label">${p.num} · ${p.name}</div>
      </button>
    `;
  }).join('');
  $('gridModal').classList.remove('hidden');
  requestAnimationFrame(() => {
    container.querySelectorAll('.grid-thumb-preview').forEach(box => {
      const inner = box.querySelector('.grid-thumb-scaled');
      if (inner) inner.style.transform = `scale(${box.clientWidth / 450})`;
    });
  });
  container.onclick = (e) => {
    const btn = e.target.closest('.grid-thumb-btn');
    if (btn) { goToPage(Number(btn.dataset.idx)); $('gridModal').classList.add('hidden'); }
  };
}

// =========================================================================
// Modal Import Helpers
// =========================================================================
function showFetchStatus(text, pct = 10, isError = false) {
  $('fetchStatusBox').classList.remove('hidden');
  $('fetchProgressFill').style.width = `${pct}%`;
  $('fetchProgressFill').style.background = isError ? '#FB7185' : 'linear-gradient(90deg, #FF6B9D, #FDE047)';
  $('fetchStatusText').textContent = text;
}

async function consumeModalSse(url, payload) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`请求失败 (${res.status})`);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const events = buf.split('\n\n');
    buf = events.pop() || '';
    for (const block of events) {
      const evLine = block.split('\n').find(l => l.startsWith('event:'));
      const dataLine = block.split('\n').find(l => l.startsWith('data:'));
      if (!dataLine) continue;
      const ev = evLine ? evLine.slice(6).trim() : 'message';
      const data = JSON.parse(dataLine.slice(5).trim());
      if (ev === 'progress') {
        const pct = data.total ? Math.min(95, Math.max(8, Math.round((data.current / data.total) * 100))) : 30;
        showFetchStatus(`⏳ ${data.message}`, pct);
      } else if (ev === 'done' && data.report) {
        showFetchStatus(`✅ 分析完成！共 ${data.report.meta.totalMatchesAnalyzed} 局`, 100);
        applyReport(data.report, data.shareId || null);
        state.pageIndex = 0;
        renderCurrentPage();
        setTimeout(() => {
          $('importModal').classList.add('hidden');
          showReport();
        }, 450);
        return;
      } else if (ev === 'error') {
        throw new Error(data.message || '拉取失败');
      }
    }
  }
}

async function startDirectRiotFetch() {
  const fullId = $('riotIdInput').value.trim();
  const apiKey = $('riotApiKeyInput').value.trim();
  const region = $('riotRegionSelect').value;
  if (!fullId.includes('#')) return showFetchStatus('❌ 请按「昵称#编号」格式填写 Riot ID', 100, true);
  const [gameName, tagLine] = fullId.split('#');
  showFetchStatus('☁️ 正在连接 Riot 官方云端 API...', 10);
  try {
    await consumeModalSse('/api/fetch/riot', { gameName, tagLine, region, apiKey, year: 2026 });
  } catch (err) {
    showFetchStatus(`❌ ${err.message}`, 100, true);
  }
}

async function checkLocalLcu() {
  const card = $('lcuStatusCard');
  const txt = $('lcuStatusText');
  card.className = 'lcu-status-card';
  txt.textContent = '正在扫描本机英雄联盟客户端...';
  try {
    const res = await fetch('/api/lcu/status');
    const json = await res.json();
    if (json.connected) {
      card.classList.add('ok');
      txt.textContent = `✅ 已检测到运行中的客户端：${json.summoner.riotId}（Lv.${json.summoner.summonerLevel}）`;
    } else {
      card.classList.add('err');
      txt.textContent = `⚠️ ${json.reason}`;
    }
  } catch (err) {
    card.classList.add('err');
    txt.textContent = `❌ ${err.message}`;
  }
}

async function startLcuFetch() {
  showFetchStatus('🚀 正在拉取本机客户端 2026 全年战绩...', 12);
  try {
    await consumeModalSse('/api/fetch/lcu', { year: 2026, maxMatches: 600 });
  } catch (err) {
    showFetchStatus(`❌ ${err.message}`, 100, true);
  }
}

async function handleJsonFile(file) {
  showFetchStatus(`📂 正在解析 ${file.name}...`, 30);
  try {
    const parsed = JSON.parse(await file.text());
    const res = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(parsed),
    });
    const json = await res.json();
    if (!json.ok) throw new Error(json.error || '分析失败');
    showFetchStatus(`✅ 成功解析 ${json.report.meta.totalMatchesAnalyzed} 局 2026 战绩！`, 100);
    applyReport(json.report, json.shareId || null);
    state.pageIndex = 0;
    renderCurrentPage();
    setTimeout(() => {
      $('importModal').classList.add('hidden');
      showReport();
    }, 450);
  } catch (err) {
    showFetchStatus(`❌ JSON 解析失败：${err.message}`, 100, true);
  }
}

// =========================================================================
// 3x HD PNG Export Engine
// =========================================================================
function setExportProgress(show, pct = 0, text = '') {
  $('exportProgress').classList.toggle('hidden', !show);
  $('exportProgressFill').style.width = `${pct}%`;
  $('exportProgressText').textContent = text;
  state.exporting = show;
  $('btnExportCurrent').disabled = show;
  $('btnExportZip').disabled = show;
  $('btnExportLong').disabled = show;
}

async function waitImages(rootEl) {
  const imgs = [...rootEl.querySelectorAll('img')];
  await Promise.all(imgs.map(img => {
    if (img.complete && img.naturalWidth > 0) return Promise.resolve();
    return new Promise(resolve => { img.onload = resolve; img.onerror = resolve; setTimeout(resolve, 3500); });
  }));
}

async function renderPageToDataUrl(pageIndex, pixelRatio = 3) {
  const off = $('exportOffscreen');
  const { theme, html } = renderCardHtml(pageIndex, state.report, getRenderOpts());
  const card = document.createElement('div');
  card.className = `xhs-card ${theme}`;
  card.innerHTML = html;
  off.innerHTML = '';
  off.appendChild(card);
  await waitImages(card);
  const dataUrl = await window.htmlToImage.toPng(card, { width: 450, height: 600, pixelRatio, cacheBust: false });
  off.innerHTML = '';
  return dataUrl;
}

function triggerDownload(href, filename) {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

async function exportCurrentCard() {
  if (!state.report || state.exporting) return;
  const p = PAGE_DEFS[state.pageIndex];
  setExportProgress(true, 45, `正在渲染第 ${p.num} 页高清图片...`);
  try {
    const dataUrl = await renderPageToDataUrl(state.pageIndex, 3);
    setExportProgress(true, 100, `✅ 第 ${p.num} 页保存完成！`);
    triggerDownload(dataUrl, `海斗2026_${p.num}_${p.name.replace(/\s+/g, '')}.png`);
  } catch (err) {
    showToast('导出失败：' + err.message);
  } finally {
    setTimeout(() => setExportProgress(false), 900);
  }
}

async function exportAllZip() {
  if (!state.report || state.exporting) return;
  setExportProgress(true, 5, '正在打包全部报告卡片...');
  try {
    const zip = new window.JSZip();
    for (let i = 0; i < PAGE_DEFS.length; i++) {
      const p = PAGE_DEFS[i];
      setExportProgress(true, Math.round(((i + 0.5) / PAGE_DEFS.length) * 90), `正在渲染 (${i + 1}/${PAGE_DEFS.length}) ${p.name}...`);
      const dataUrl = await renderPageToDataUrl(i, 2.5);
      zip.file(`${p.num}_${p.name.replace(/\s+/g, '')}.png`, dataUrl.split(',')[1], { base64: true });
    }
    setExportProgress(true, 95, '正在压缩生成 ZIP...');
    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, `2026海斗专属报告_全套卡片.zip`);
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    setExportProgress(true, 100, '✅ 全套高清卡片打包完成！');
  } catch (err) {
    showToast('打包失败：' + err.message);
  } finally {
    setTimeout(() => setExportProgress(false), 1200);
  }
}

async function exportLongPoster() {
  if (!state.report || state.exporting) return;
  setExportProgress(true, 5, '正在拼接 2026 完整战绩长图...');
  try {
    const scale = 2;
    const cardW = 450 * scale;
    const cardH = 600 * scale;
    const gap = 16;
    const pad = 24;
    const canvas = document.createElement('canvas');
    canvas.width = cardW + pad * 2;
    canvas.height = pad * 2 + PAGE_DEFS.length * cardH + (PAGE_DEFS.length - 1) * gap;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1C1A3A';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < PAGE_DEFS.length; i++) {
      const p = PAGE_DEFS[i];
      setExportProgress(true, Math.round(((i + 0.5) / PAGE_DEFS.length) * 92), `正在拼接 (${i + 1}/${PAGE_DEFS.length}) ${p.name}...`);
      const dataUrl = await renderPageToDataUrl(i, scale);
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = dataUrl; });
      ctx.drawImage(img, pad, pad + i * (cardH + gap), cardW, cardH);
    }

    setExportProgress(true, 97, '正在生成最终长图 PNG...');
    triggerDownload(canvas.toDataURL('image/png'), `2026海斗专属报告_完整长图.png`);
    setExportProgress(true, 100, '✅ 2026 完整长图导出完成！');
  } catch (err) {
    showToast('长图拼接失败：' + err.message);
  } finally {
    setTimeout(() => setExportProgress(false), 1200);
  }
}

init();

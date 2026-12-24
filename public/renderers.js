// 15 页 2026 海斗专属报告 Neo-Brutalist 卡片渲染引擎

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtWan(n) {
  const num = Number(n || 0);
  if (num >= 100000000) return `${(num / 100000000).toFixed(2)}亿`;
  if (num >= 10000) return `${(num / 10000).toFixed(1)}万`;
  return num.toLocaleString('en-US');
}

export function maskId(riotId) {
  const str = String(riotId || '海斗召唤师#2026');
  const [name, tag] = str.split('#');
  const mName = name.length <= 1 ? `${name}*` : `${name[0]}${'*'.repeat(Math.min(2, name.length - 1))}`;
  const mTag = tag ? `#${tag.slice(0, 2)}${'*'.repeat(Math.max(1, tag.length - 2))}` : '';
  return `${mName}${mTag}`;
}

function getDisplayId(report, opts) {
  const raw = (opts.customRiotId || '').trim() || report.meta.riotId;
  return opts.maskId ? maskId(raw) : raw;
}

// =========================================================================
// 8-Axis Octagon Radar SVG (Exact XHS Benchmark Upgrade)
// =========================================================================
function renderOctagonRadar(axes) {
  const cx = 128;
  const cy = 122;
  const R = 58;
  const n = axes.length;

  const pt = (i, r) => {
    const a = (-Math.PI / 2) + (i * 2 * Math.PI) / n;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  };

  const polyPoints = (ratio) =>
    axes.map((_, i) => pt(i, R * ratio).map(v => v.toFixed(1)).join(',')).join(' ');

  const dataPts = axes.map((ax, i) => pt(i, R * (Math.max(15, Math.min(100, ax.score)) / 100)));
  const dataPoly = dataPts.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ');

  const spokes = axes.map((_, i) => {
    const [x, y] = pt(i, R);
    return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#1C1A3A" stroke-opacity="0.16" stroke-width="1"/>`;
  }).join('');

  const dots = dataPts.map(([x, y]) =>
    `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" fill="#FF4D84" stroke="#1C1A3A" stroke-width="1.3"/>`
  ).join('');

  const labels = axes.map((ax, i) => {
    const a = (-Math.PI / 2) + (i * 2 * Math.PI) / n;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const lr = R + (Math.abs(sin) > 0.85 ? 20 : 14);
    let lx = cx + lr * cos;
    let ly = cy + lr * sin;
    let anchor = 'middle';
    if (cos > 0.25) { anchor = 'start'; lx += 2; }
    else if (cos < -0.25) { anchor = 'end'; lx -= 2; }
    if (sin < -0.85) ly -= 6;
    if (sin > 0.85) ly += 4;

    return `
      <text x="${lx.toFixed(1)}" y="${(ly - 1).toFixed(1)}" text-anchor="${anchor}" font-size="10.2" font-weight="800" fill="#1C1A3A">${esc(ax.label)}</text>
      <text x="${lx.toFixed(1)}" y="${(ly + 11).toFixed(1)}" text-anchor="${anchor}" font-size="10.5" font-weight="900" fill="#1C1A3A">${esc(ax.display)}</text>
    `;
  }).join('');

  return `
    <svg viewBox="0 0 256 248" width="234" height="226" xmlns="http://www.w3.org/2000/svg" style="overflow:visible">
      <polygon points="${polyPoints(1)}" fill="#FFFDF6" stroke="#1C1A3A" stroke-opacity="0.22" stroke-width="1.2"/>
      <polygon points="${polyPoints(0.75)}" fill="none" stroke="#1C1A3A" stroke-opacity="0.12" stroke-width="1"/>
      <polygon points="${polyPoints(0.5)}" fill="none" stroke="#1C1A3A" stroke-opacity="0.38" stroke-width="1.2" stroke-dasharray="3 3"/>
      <polygon points="${polyPoints(0.25)}" fill="none" stroke="#1C1A3A" stroke-opacity="0.12" stroke-width="1"/>
      ${spokes}
      <polygon points="${dataPoly}" fill="rgba(255, 118, 158, 0.56)" stroke="#FF4D84" stroke-width="2.2" stroke-linejoin="round"/>
      ${dots}
      ${labels}
    </svg>
  `;
}

// =========================================================================
// 12-Month Bar Chart SVG (P04)
// =========================================================================
function renderMonthlyChart(monthly) {
  const maxG = Math.max(1, ...monthly.map(m => m.games));
  const w = 386, h = 112;
  const barW = 20, gap = 11, startX = 10, baseY = 92, maxH = 74;

  const bars = monthly.map((m, idx) => {
    const bh = Math.max(4, Math.round((m.games / maxG) * maxH));
    const x = startX + idx * (barW + gap);
    const y = baseY - bh;
    const isPeak = m.games === maxG && maxG > 0;
    const fill = isPeak ? '#FDE047' : '#A78BFA';
    return `
      <rect x="${x}" y="${y}" width="${barW}" height="${bh}" rx="5" fill="${fill}" stroke="#0F0D26" stroke-width="1.5"/>
      ${isPeak ? `<text x="${x + barW / 2}" y="${y - 4}" text-anchor="middle" font-size="9.5" font-weight="900" fill="#FDE047">${m.games}</text>` : ''}
      <text x="${x + barW / 2}" y="${baseY + 14}" text-anchor="middle" font-size="9.5" font-weight="800" fill="rgba(255,255,255,0.78)">${m.month}月</text>
    `;
  }).join('');

  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="112" xmlns="http://www.w3.org/2000/svg">${bars}</svg>`;
}

// =========================================================================
// 24-Hour Spark Bars SVG (P04)
// =========================================================================
function renderHourlyChart(hourly) {
  const maxG = Math.max(1, ...hourly.map(h => h.games));
  const w = 386, h = 64, baseY = 48, maxH = 38;
  const step = w / 24;

  const bars = hourly.map((item, hr) => {
    const bh = Math.max(3, Math.round((item.games / maxG) * maxH));
    const x = hr * step + 2;
    const y = baseY - bh;
    const isNight = hr >= 0 && hr < 5;
    const fill = isNight ? '#FF6B9D' : '#34D399';
    return `<rect x="${x.toFixed(1)}" y="${y}" width="${(step - 4).toFixed(1)}" height="${bh}" rx="3" fill="${fill}"/>`;
  }).join('');

  const ticks = [0, 4, 8, 12, 16, 20, 23].map(hr =>
    `<text x="${(hr * step + step / 2).toFixed(1)}" y="61" text-anchor="middle" font-size="9" font-weight="800" fill="rgba(255,255,255,0.68)">${String(hr).padStart(2, '0')}h</text>`
  ).join('');

  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="64" xmlns="http://www.w3.org/2000/svg">${bars}${ticks}</svg>`;
}

function augBadge(a) {
  if (!a) return '';
  const cls = a.tier === 'prismatic' ? 'aug-prismatic' : a.tier === 'gold' ? 'aug-gold' : 'aug-silver';
  const dot = a.tier === 'prismatic' ? '✦' : a.tier === 'gold' ? '★' : '◆';
  return `<span class="aug-pill ${cls}">${dot} ${esc(a.name)}</span>`;
}

// =========================================================================
// 15 PAGE DEFINITIONS
// =========================================================================

export const PAGE_DEFS = [
  { id: 'p01', num: '01', name: '封面 & 八维雷达', theme: 'theme-p01', render: renderP01 },
  { id: 'p02', num: '02', name: '2026 年度总账单', theme: 'theme-p02', render: renderP02 },
  { id: 'p03', num: '03', name: '海斗人格 & 毒舌锐评', theme: 'theme-p03', render: renderP03 },
  { id: 'p04', num: '04', name: '时间印记 & 熬夜图谱', theme: 'theme-p04', render: renderP04 },
  { id: 'p05', num: '05', name: '本命英雄王座', theme: 'theme-p05', render: renderP05 },
  { id: 'p06', num: '06', name: '英雄池红黑榜', theme: 'theme-p06', render: renderP06 },
  { id: 'p07', num: '07', name: '位置偏好 & 战斗DNA', theme: 'theme-p07', render: renderP07 },
  { id: 'p08', num: '08', name: '海克斯强化符文图鉴', theme: 'theme-p08', render: renderP08 },
  { id: 'p09', num: '09', name: '高光时刻 & 多杀名人堂', theme: 'theme-p09', render: renderP09 },
  { id: 'p10', num: '10', name: '名场面 · 年度神仙局', theme: 'theme-p10', render: renderP10 },
  { id: 'p10b', num: '11', name: '极限双王 · 最高伤占&承伤占', theme: 'theme-p10b', render: renderP10b },
  { id: 'p11', num: '12', name: '名场面 · 血压局&膀胱局', theme: 'theme-p11', render: renderP11 },
  { id: 'p12', num: '13', name: '开黑羁绊 · 最强搭子', theme: 'theme-p12', render: renderP12 },
  { id: 'p13', num: '14', name: '宿命对手 & 桥头恩怨', theme: 'theme-p13', render: renderP13 },
  { id: 'p14', num: '15', name: '效率控 & 黑白屏账单', theme: 'theme-p14', render: renderP14 },
  { id: 'p15', num: '16', name: '结业证书 & 2027签文', theme: 'theme-p15', render: renderP15 },
];

// --- P01: Cover & 8-Axis Radar ---
function renderP01(r, opts) {
  const d = r.p01_cover;
  const idText = getDisplayId(r, opts);
  const footer = (opts.footerTag || '叹息之桥 · 2026 海斗报告').trim();
  return `
    <div class="c-pad">
      <div class="c-top-row">
        <span class="c-pill">${r.meta.year} 海斗专属报告</span>
        <span class="c-page-tag">01 / 15</span>
      </div>

      <div class="p01-hero-frame">
        <img class="p01-hero-img" src="${esc(d.heroChamp.splash)}" alt="${esc(d.heroChamp.cn)}" crossorigin="anonymous" />
        <div class="p01-grade-stamp">评级 ${esc(d.grade)}</div>
        <div class="p01-hero-caption">本命王牌 · ${esc(d.heroChamp.cn)} (${esc(d.heroChamp.nick)})</div>
      </div>

      <div class="p01-bottom-grid">
        <div>
          <div class="p01-year">${r.meta.year}</div>
          <div class="p01-report-title">海斗专属报告</div>
          <div class="p01-id-pill">${esc(idText)}</div>
          <div>
            <span class="p01-cta-pill">↓ ${esc(footer)}</span>
          </div>
        </div>

        <div class="p01-radar-wrap">
          ${renderOctagonRadar(d.radarAxes)}
        </div>
      </div>
    </div>
  `;
}

// --- P02: Year in Numbers ---
function renderP02(r, opts) {
  const d = r.p02_overview;
  return `
    <div class="c-pad">
      <div class="c-top-row">
        <span class="c-pill">YEAR IN NUMBERS · 年度总账单</span>
        <span class="c-page-tag">02 / 15</span>
      </div>

      <div class="c-title-xl" style="margin-bottom:4px;">这一年，你在嚎哭深渊</div>
      <div class="c-sub" style="margin-bottom:12px;">
        统计区间：${esc(r.meta.dateRangeStart || `${r.meta.year}.01.01`)} — ${esc(r.meta.dateRangeEnd || `${r.meta.year}.12.31`)}${r.meta.cappedByUpstream ? '（WeGame 最近500局上限）' : ''}
      </div>

      <div class="kpi-grid-2" style="margin-bottom:10px;">
        <div class="c-box" style="background:#FDE047;">
          <div class="kpi-label">2026 海斗总场次</div>
          <div class="kpi-big">${d.totalGames}<span style="font-size:15px;"> 局</span></div>
          <div class="kpi-note">平均每周干 ${Math.max(1, Math.round(d.totalGames / 52))} 把</div>
        </div>
        <div class="c-box" style="background:#BFDBFE;">
          <div class="kpi-label">全年净投入时长</div>
          <div class="kpi-big">${d.totalHours}<span style="font-size:15px;"> 小时</span></div>
          <div class="kpi-note">≈ 刷完 ${d.moviesEquivalent} 部院线电影</div>
        </div>
      </div>

      <div class="c-box" style="margin-bottom:10px;">
        <div style="display:flex;justify-content:space-between;align-items:baseline;">
          <span style="font-size:12px;font-weight:900;">全年胜负战绩</span>
          <span style="font-size:20px;font-weight:900;color:#059669;">胜率 ${d.winRate}%</span>
        </div>
        <div class="wl-bar">
          <div class="wl-win" style="width:${Math.min(100, Math.max(8, d.winRate))}%"></div>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:11.5px;font-weight:800;">
          <span>🏆 ${d.wins} 胜 · 最长 ${d.maxWinStreak} 连胜</span>
          <span>💀 ${d.losses} 负 · 最惨 ${d.maxLoseStreak} 连跪</span>
        </div>
      </div>

      <div class="mini-stat-row" style="margin-bottom:10px;">
        <div class="mini-stat-cell" style="background:#FEF3C7;">
          <div class="mini-stat-num">${d.totalKills.toLocaleString()}</div>
          <div class="mini-stat-cap">总击杀 (均 ${d.avgKills})</div>
        </div>
        <div class="mini-stat-cell" style="background:#FFE4E6;">
          <div class="mini-stat-num">${d.totalDeaths.toLocaleString()}</div>
          <div class="mini-stat-cap">总阵亡 (均 ${d.avgDeaths})</div>
        </div>
        <div class="mini-stat-cell" style="background:#D1FAE5;">
          <div class="mini-stat-num">${d.totalAssists.toLocaleString()}</div>
          <div class="mini-stat-cap">总助攻 (均 ${d.avgAssists})</div>
        </div>
      </div>

      <div class="c-box" style="background:#1C1A3A;color:#FFFDF4;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div>
            <div style="font-size:11px;color:#FDE047;font-weight:900;">全年对英雄总伤害</div>
            <div style="font-size:24px;font-weight:900;">${fmtWan(d.totalDamage)}</div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:11px;color:#6EE7B7;font-weight:900;">累计赚取金币</div>
            <div style="font-size:20px;font-weight:900;">${fmtWan(d.totalGold)}</div>
          </div>
        </div>
        <div style="font-size:11px;color:rgba(255,255,255,0.78);margin-top:5px;font-weight:700;">
          💥 你的输出相当于在桥头徒手打爆了 ${d.baronsEquivalent.toLocaleString()} 条纳什男爵！
        </div>
      </div>

      <div class="c-footer">
        <span>${esc(getDisplayId(r, opts))}</span>
        <span>${esc(r.meta.region)}</span>
      </div>
    </div>
  `;
}

// --- P03: Persona & Roast ---
function renderP03(r, opts) {
  const d = r.p03_persona;
  const isRoast = opts.roastMode !== false;
  return `
    <div class="c-pad">
      <div class="c-top-row">
        <span class="c-pill">海斗人格诊断 · PERSONA</span>
        <span class="c-page-tag">03 / 15</span>
      </div>

      <div class="persona-title-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <span style="font-size:11.5px;font-weight:900;color:#FF4D84;">2026 年度专属称号</span>
          <span class="c-pill-yellow" style="padding:3px 9px;border-radius:999px;font-size:12px;font-weight:900;">MBTI · ${esc(d.mbti)}</span>
        </div>
        <div class="persona-big-title">${esc(d.title)}</div>
        <div style="font-size:12.5px;font-weight:800;color:#43406B;margin-top:6px;">「${esc(d.subtitle)}」</div>

        <div class="mbti-row">
          ${d.mbtiExplain.map(x => `<span class="mbti-badge">${esc(x)}</span>`).join('')}
        </div>
      </div>

      <div style="display:flex;gap:7px;flex-wrap:wrap;margin-bottom:12px;">
        ${d.tags.map(t => `<span class="c-pill-white" style="padding:5px 11px;border-radius:999px;font-size:12px;font-weight:900;">#${esc(t)}</span>`).join('')}
      </div>

      <div class="roast-bubble" style="flex:1;display:flex;flex-direction:column;justify-content:space-between;">
        <div>
          <span class="roast-tag">${isRoast ? '🔥 毒舌锐评模式' : '✨ 暖心夸夸模式'}</span>
          <p>${esc(isRoast ? d.roast : d.praise)}</p>
        </div>
        <div style="font-size:11px;font-weight:800;color:#6B7280;margin-top:10px;border-top:2px dashed rgba(28,26,58,0.2);padding-top:8px;">
          ${isRoast ? '⚡ 注：以上锐评由你 2026 真实战绩算法自动生成，不服请 2027 拿五杀打脸。' : '💛 致敬每一位在嚎哭深渊认真打团的召唤师！'}
        </div>
      </div>

      <div class="c-footer">
        <span>${esc(getDisplayId(r, opts))}</span>
        <span>${esc(opts.footerTag)}</span>
      </div>
    </div>
  `;
}

// --- P04: Time Footprint & Night Owl ---
function renderP04(r, opts) {
  const d = r.p04_time;
  const nightDiff = (d.nightWinRate - d.dayWinRate).toFixed(1);
  return `
    <div class="c-pad">
      <div class="c-top-row">
        <span class="c-pill" style="background:#FDE047;color:#1C1A3A;">TIME FOOTPRINT · 时间印记</span>
        <span class="c-page-tag" style="color:#FDE047;">04 / 15</span>
      </div>

      <div class="c-title-lg" style="color:#FDE047;">最肝的月份是 ${d.peakMonth.label}</div>
      <div class="c-sub" style="color:rgba(255,255,255,0.78);margin-bottom:10px;">
        单月狂打 <strong style="color:#FDE047;">${d.peakMonth.games} 局</strong> · 最爱在 <strong style="color:#34D399;">${String(d.peakHour.hour).padStart(2, '0')}:00</strong> 开把海斗
      </div>

      <div class="c-box-dark" style="margin-bottom:10px;padding:10px 10px 6px;">
        <div style="display:flex;justify-content:space-between;font-size:10.5px;font-weight:900;color:#C4B5FD;margin-bottom:4px;">
          <span>${r.meta.year} 月度活跃（${esc(r.meta.dateRangeStart || '')} ~ ${esc(r.meta.dateRangeEnd || '')}）</span>
          ${r.meta.cappedByUpstream ? '<span style="color:#FDE047;">近500局窗口</span>' : ''}
        </div>
        ${renderMonthlyChart(d.monthly)}
      </div>

      <div class="c-box-dark" style="margin-bottom:10px;padding:10px 10px 6px;border-color:#FF6B9D;">
        <div style="display:flex;justify-content:space-between;font-size:11px;font-weight:900;margin-bottom:4px;">
          <span style="color:#FF87B2;">24 小时出没曲线（粉色 = 凌晨修仙档）</span>
          <span style="color:#FDE047;">熬夜占比 ${d.nightShare}%</span>
        </div>
        ${renderHourlyChart(d.hourly)}
      </div>

      <div class="kpi-grid-2">
        <div class="c-box-dark" style="border-color:#34D399;padding:10px 11px;">
          <div style="font-size:10.5px;color:#6EE7B7;font-weight:800;">凌晨 0-5 点战绩</div>
          <div style="font-size:21px;font-weight:900;margin:2px 0;">${d.nightGames} 局 · ${d.nightWinRate}%</div>
          <div style="font-size:10.5px;color:rgba(255,255,255,0.78);font-weight:700;">
            ${Number(nightDiff) < 0 ? `比白天低 ${Math.abs(nightDiff)}%，别熬了！` : `比白天高 +${nightDiff}%，真夜神！`}
          </div>
        </div>
        <div class="c-box-dark" style="border-color:#FDE047;padding:10px 11px;">
          <div style="font-size:10.5px;color:#FDE047;font-weight:800;">2026 最晚修仙记录</div>
          <div style="font-size:21px;font-weight:900;margin:2px 0;">${esc(d.latestNightTime)}</div>
          <div style="font-size:10.5px;color:rgba(255,255,255,0.78);font-weight:700;">${esc(d.latestNightDate)} · 赢一把就睡？</div>
        </div>
      </div>

      <div class="c-footer" style="color:rgba(255,255,255,0.68);">
        <span>周末胜率 ${d.weekendWinRate}% · 工作日 ${d.weekdayWinRate}%</span>
        <span>${esc(getDisplayId(r, opts))}</span>
      </div>
    </div>
  `;
}

// --- P05: Signature Champion ---
function renderP05(r, opts) {
  const d = r.p05_signature;
  return `
    <div class="c-pad">
      <div class="c-top-row">
        <span class="c-pill">SIGNATURE CHAMP · 本命王座</span>
        <span class="c-page-tag">05 / 15</span>
      </div>

      <div class="sig-banner">
        <img src="${esc(d.splash)}" alt="${esc(d.cn)}" crossorigin="anonymous" />
        <div class="sig-overlay">
          <div style="font-size:11px;font-weight:900;color:#FDE047;">2026 登场次数 NO.1 · ${esc(d.role)}</div>
          <div class="sig-champ-name">${esc(d.cn)} · ${esc(d.name)}</div>
          <div class="sig-champ-sub">只要骰子摇到「${esc(d.nick)}」，队友这把就稳了一半</div>
        </div>
      </div>

      <div class="mini-stat-row" style="margin-bottom:10px;">
        <div class="mini-stat-cell" style="background:#FFFDF4;">
          <div class="mini-stat-num">${d.games}局</div>
          <div class="mini-stat-cap">总登场</div>
        </div>
        <div class="mini-stat-cell" style="background:#BBF7D0;">
          <div class="mini-stat-num">${d.winRate}%</div>
          <div class="mini-stat-cap">本命胜率</div>
        </div>
        <div class="mini-stat-cell" style="background:#FDE68A;">
          <div class="mini-stat-num">${d.kda}</div>
          <div class="mini-stat-cap">场均 KDA</div>
        </div>
      </div>

      <div class="c-box" style="margin-bottom:10px;">
        <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:900;margin-bottom:6px;">
          <span>场均伤害 ${fmtWan(d.avgDamage)}</span>
          <span>伤转 ${d.dmgConv}%</span>
          <span>MVP ${d.mvp} 次</span>
        </div>
        <div style="font-size:11px;font-weight:800;color:#43406B;margin-bottom:6px;">玩 ${esc(d.nick)} 时最爱拿的海克斯：</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${(d.topAugments || []).map(a => augBadge(a)).join('') || '<span class="aug-pill aug-gold">全能出装流</span>'}
        </div>
      </div>

      ${d.bestMatch ? `
        <div class="c-box" style="background:#1C1A3A;color:#FFFDF4;">
          <div style="font-size:11px;font-weight:900;color:#FDE047;margin-bottom:3px;">👑 本命代表作（${esc(d.bestMatch.date)}）</div>
          <div style="font-size:14px;font-weight:900;">
            ${d.bestMatch.kills} / ${d.bestMatch.deaths} / ${d.bestMatch.assists} · 打出 ${fmtWan(d.bestMatch.damage)} 伤害 (${d.bestMatch.damageShare}%)
          </div>
        </div>
      ` : ''}

      <div class="c-footer">
        <span>${esc(getDisplayId(r, opts))}</span>
        <span>本命绝活认证</span>
      </div>
    </div>
  `;
}

// --- P06: Champion Pool Red & Black List ---
function renderP06(r, opts) {
  const d = r.p06_pool;
  return `
    <div class="c-pad">
      <div class="c-top-row">
        <span class="c-pill">CHAMPION POOL · 英雄红黑榜</span>
        <span class="c-page-tag">06 / 15</span>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px;">
        <div class="c-title-lg">今年共摇到 ${d.uniqueChampions} 位英雄</div>
        <span class="c-pill-yellow" style="padding:3px 9px;border-radius:999px;font-size:11px;font-weight:900;">英雄海认证</span>
      </div>

      <div style="font-size:12px;font-weight:900;color:#059669;margin-bottom:6px;">🟢 上分密码 · 拿到就赢（红榜 TOP 4）</div>
      <div class="champ-row-list" style="margin-bottom:11px;">
        ${d.carryChamps.map(c => `
          <div class="champ-row">
            <img class="champ-avatar" src="${esc(c.icon)}" alt="${esc(c.nick)}" crossorigin="anonymous" />
            <div class="champ-row-mid">
              <div class="champ-row-name">${esc(c.cn)} <span style="font-size:11px;color:#6B7280;">(${esc(c.nick)})</span></div>
              <div class="champ-row-meta">${c.games} 局 · KDA ${c.kda} · 均伤 ${fmtWan(c.avgDamage)}</div>
            </div>
            <span class="wr-pill good">${c.winRate}%</span>
          </div>
        `).join('')}
      </div>

      <div style="font-size:12px;font-weight:900;color:#E11D48;margin-bottom:6px;">🔴 血压陷阱 · 求你别选了（黑榜 TOP 3）</div>
      <div class="champ-row-list">
        ${d.shameChamps.map(c => `
          <div class="champ-row" style="background:#FFF1F2;">
            <img class="champ-avatar" src="${esc(c.icon)}" alt="${esc(c.nick)}" crossorigin="anonymous" />
            <div class="champ-row-mid">
              <div class="champ-row-name">${esc(c.cn)} <span style="font-size:11px;color:#6B7280;">(${esc(c.nick)})</span></div>
              <div class="champ-row-meta">${c.games} 局 · KDA ${c.kda} · 下次直接重随吧</div>
            </div>
            <span class="wr-pill bad">${c.winRate}%</span>
          </div>
        `).join('')}
      </div>

      <div class="c-footer">
        <span>${esc(getDisplayId(r, opts))}</span>
        <span>红榜靠实力，黑榜怪队友</span>
      </div>
    </div>
  `;
}

// --- P07: Role & Combat DNA ---
function renderP07(r, opts) {
  const d = r.p07_roles;
  const maxShare = Math.max(10, ...d.roleStats.map(x => x.share));
  const barColors = ['#1C1A3A', '#EC4899', '#3B82F6', '#10B981', '#F59E0B', '#8B5CF6'];
  return `
    <div class="c-pad">
      <div class="c-top-row" style="margin-bottom:8px;">
        <span class="c-pill">COMBAT DNA · 职业与打法基因</span>
        <span class="c-page-tag">07 / 15</span>
      </div>

      <div class="c-title-lg" style="margin-bottom:2px;font-size:21px;">最偏爱「${esc(d.primaryRole.role)}」位</div>
      <div class="c-sub" style="margin-bottom:9px;">出场占比 ${d.primaryRole.share}% · 胜率 ${d.primaryRole.winRate}%</div>

      <div class="c-box" style="margin-bottom:9px;padding:10px 12px;">
        <div style="font-size:11px;font-weight:900;margin-bottom:6px;">六大职业出场占比 & 胜率</div>
        ${d.roleStats.map((item, i) => `
          <div class="role-bar-row" style="margin-bottom:5px;">
            <span>${esc(item.role)}</span>
            <div class="role-track" style="height:11px;">
              <div class="role-fill" style="width:${Math.max(4, Math.round((item.share / maxShare) * 100))}%;background:${barColors[i % barColors.length]};"></div>
            </div>
            <span style="text-align:right;font-size:10.5px;">${item.share}% · ${item.winRate}%胜</span>
          </div>
        `).join('')}
      </div>

      <div class="c-box" style="background:#FFFDF4;padding:10px 12px;flex:1;">
        <div style="font-size:11.5px;font-weight:900;margin-bottom:7px;">🧬 你的嚎哭深渊打法 DNA 滑块</div>
        ${d.dnaSliders.map(s => `
          <div class="dna-item" style="margin-bottom:7px;">
            <div class="dna-labels" style="font-size:11px;margin-bottom:3px;">
              <span>${esc(s.left)}</span>
              <span>${esc(s.right)}</span>
            </div>
            <div class="dna-track" style="height:10px;">
              <div class="dna-knob" style="left:${s.value}%;width:15px;height:15px;"></div>
            </div>
          </div>
        `).join('')}
      </div>

      <div class="c-footer">
        <span>${esc(getDisplayId(r, opts))}</span>
        <span>打法成分鉴定完成</span>
      </div>
    </div>
  `;
}

// --- P08: Hextech Augments ---
function renderP08(r, opts) {
  const d = r.p08_augments;
  const tot = Math.max(1, d.totalAugmentsPicked);
  const pPct = Math.round((d.tierCounts.prismatic / tot) * 100);
  const gPct = Math.round((d.tierCounts.gold / tot) * 100);
  const sPct = Math.max(0, 100 - pPct - gPct);

  return `
    <div class="c-pad">
      <div class="c-top-row">
        <span class="c-pill" style="background:linear-gradient(120deg,#F9A8D4,#FDE047,#67E8F9);color:#1C1A3A;">HEXTECH AUGMENTS · 海克斯图鉴</span>
        <span class="c-page-tag" style="color:#FDE047;">08 / 15</span>
      </div>

      <div class="c-title-lg" style="color:#FFFFFF;">全年共选取 <span style="color:#FDE047;">${d.totalAugmentsPicked}</span> 次海克斯</div>
      <div class="c-sub" style="color:rgba(255,255,255,0.75);margin-bottom:10px;">
        棱彩 ${d.tierCounts.prismatic} (${pPct}%) · 黄金 ${d.tierCounts.gold} (${gPct}%) · 白银 ${d.tierCounts.silver} (${sPct}%)
      </div>

      <div style="height:14px;border-radius:999px;overflow:hidden;display:flex;border:2px solid #FDE047;margin-bottom:11px;">
        <div style="width:${pPct}%;background:linear-gradient(90deg,#F472B6,#FDE047,#38BDF8);"></div>
        <div style="width:${gPct}%;background:#FBBF24;"></div>
        <div style="width:${sPct}%;background:#CBD5E1;"></div>
      </div>

      <div style="font-size:11.5px;font-weight:900;color:#F9A8D4;margin-bottom:6px;">✦ 最爱点的棱彩强化 TOP 3</div>
      ${(d.topPrismatics.length ? d.topPrismatics : d.topAllAugments.slice(0, 3)).map((a, idx) => `
        <div class="aug-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px;">
            <span style="font-size:14px;font-weight:900;color:#FDE047;">#${idx + 1} ${esc(a.name)} <span style="font-size:10.5px;color:#67E8F9;font-weight:800;">[${esc(a.tag)}]</span></span>
            <span style="font-size:12px;font-weight:900;color:#6EE7B7;">${a.picks}次 · ${a.winRate}%胜</span>
          </div>
          <div style="font-size:11px;color:rgba(255,255,255,0.8);font-weight:600;">“${esc(a.roast)}”</div>
        </div>
      `).join('')}

      <div class="kpi-grid-2" style="margin-top:4px;">
        <div class="c-box-dark" style="border-color:#34D399;padding:9px 10px;">
          <div style="font-size:10.5px;color:#6EE7B7;font-weight:900;">🍀 天胡神符</div>
          <div style="font-size:15px;font-weight:900;margin:2px 0;">${esc(d.luckyAugment?.name || '珠光护手')}</div>
          <div style="font-size:11px;color:#FDE047;font-weight:800;">胜率高达 ${d.luckyAugment?.winRate || 75}%</div>
        </div>
        <div class="c-box-dark" style="border-color:#FB7185;padding:9px 10px;">
          <div style="font-size:10.5px;color:#FDA4AF;font-weight:900;">☠️ 毒奶符文</div>
          <div style="font-size:15px;font-weight:900;margin:2px 0;">${esc(d.cursedAugment?.name || '小丑学院')}</div>
          <div style="font-size:11px;color:#FDA4AF;font-weight:800;">胜率仅 ${d.cursedAugment?.winRate || 32}%</div>
        </div>
      </div>

      <div class="c-footer" style="color:rgba(255,255,255,0.68);">
        <span>骰子可以输，棱彩必须帅</span>
        <span>${esc(getDisplayId(r, opts))}</span>
      </div>
    </div>
  `;
}

// --- P09: Peak Moments & Multikills ---
function renderP09(r, opts) {
  const d = r.p09_highlights;
  return `
    <div class="c-pad">
      <div class="c-top-row">
        <span class="c-pill">HALL OF FAME · 高光名人堂</span>
        <span class="c-page-tag">09 / 15</span>
      </div>

      <div class="c-title-xl" style="margin-bottom:4px;">你的 2026 封神时刻</div>
      <div class="c-sub" style="margin-bottom:12px;">拿过 ${d.totalFirstBlood} 次一血 · ${d.legendaryGames} 次超神 · ${d.totalSVP} 次败方 SVP</div>

      <div class="medal-grid">
        <div class="medal-box" style="background:#FEF08A;">
          <div class="medal-num">${d.totalPenta}</div>
          <div class="medal-cap">🔥 五杀</div>
        </div>
        <div class="medal-box">
          <div class="medal-num">${d.totalQuadra}</div>
          <div class="medal-cap">⚡ 四杀</div>
        </div>
        <div class="medal-box">
          <div class="medal-num">${d.totalTriple}</div>
          <div class="medal-cap">⚔️ 三杀</div>
        </div>
        <div class="medal-box" style="background:#BBF7D0;">
          <div class="medal-num">${d.totalMVP}</div>
          <div class="medal-cap">👑 MVP</div>
        </div>
      </div>

      <div style="font-size:12px;font-weight:900;margin-bottom:7px;">🏅 2026 单局极限纪录墙</div>
      <div>
        ${d.records.map(rec => `
          <div class="record-row">
            <span>${esc(rec.label)}</span>
            <span>
              <strong style="font-size:15px;color:#DC2626;">${esc(rec.value)}</strong>
              <span style="font-size:11px;color:#43406B;margin-left:5px;">(${esc(rec.champ)})</span>
            </span>
          </div>
        `).join('')}
      </div>

      <div class="c-footer">
        <span>${esc(getDisplayId(r, opts))}</span>
        <span>${d.totalPenta > 0 ? '五杀收割机认证' : '2027 必拿五杀！'}</span>
      </div>
    </div>
  `;
}

// --- P10: Best Match of 2026 ---
function renderP10(r, opts) {
  const m = r.p10_bestMatch;
  return `
    <div class="c-pad">
      <div class="c-top-row">
        <span class="c-pill">MATCH OF THE YEAR · 年度神仙局</span>
        <span class="c-page-tag">10 / 15</span>
      </div>

      <div class="c-box" style="background:#FFFDF4;padding:10px 12px;margin-bottom:10px;">
        <div style="font-size:10.5px;font-weight:900;color:#059669;">📰 嚎哭深渊头条新闻 · ${esc(m.date)} ${esc(m.time)}</div>
        <div style="font-size:18px;font-weight:900;margin-top:2px;">
          「${esc(m.champion.nick)}」单核乱杀，${m.kills}杀带飞全场！
        </div>
      </div>

      <div class="sig-banner" style="height:155px;margin-bottom:10px;">
        <img src="${esc(m.champion.splash)}" alt="${esc(m.champion.cn)}" crossorigin="anonymous" />
        <div class="sig-overlay" style="padding:11px;">
          <div style="display:flex;justify-content:space-between;align-items:flex-end;">
            <div>
              <div style="font-size:24px;font-weight:900;">${m.kills} / ${m.deaths} / ${m.assists}</div>
              <div style="font-size:11.5px;color:#FDE047;font-weight:800;">${esc(m.champion.cn)} · 对局时长 ${esc(m.durationMin)}</div>
            </div>
            <span class="c-pill-yellow" style="padding:4px 10px;border-radius:999px;font-size:12px;font-weight:900;">
              ${m.pentaKills > 0 ? '🔥 五杀神局' : m.mvp ? '👑 全场 MVP' : '🏆 胜利 CARRY'}
            </span>
          </div>
        </div>
      </div>

      <div class="mini-stat-row" style="margin-bottom:10px;">
        <div class="mini-stat-cell">
          <div class="mini-stat-num">${fmtWan(m.damage)}</div>
          <div class="mini-stat-cap">输出伤害</div>
        </div>
        <div class="mini-stat-cell" style="background:#FEF08A;">
          <div class="mini-stat-num">${m.damageShare}%</div>
          <div class="mini-stat-cap">团队伤害占比</div>
        </div>
        <div class="mini-stat-cell">
          <div class="mini-stat-num">${fmtWan(m.gold)}</div>
          <div class="mini-stat-cap">本局经济</div>
        </div>
      </div>

      <div class="c-box" style="flex:1;">
        <div style="font-size:11.5px;font-weight:900;margin-bottom:7px;">✦ 该局天胡海克斯组合</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
          ${m.augments.map(a => augBadge(a)).join('') || '<span class="aug-pill aug-prismatic">纯手法碾压</span>'}
        </div>
        <div style="font-size:11.5px;font-weight:700;color:#43406B;">
          对面五个人看完赛后伤害面板，默默点开了举报界面。
        </div>
      </div>

      <div class="c-footer">
        <span>${esc(getDisplayId(r, opts))}</span>
        <span>高光已永久刻录</span>
      </div>
    </div>
  `;
}

// --- P10b: Peak Damage Share & Peak Damage Taken Share Matches ---
function renderP10b(r, opts) {
  const peak = r.p10b_peakShares || {};
  const dm = peak.maxDmgShareMatch || r.p10_bestMatch;
  const tm = peak.maxTakenShareMatch || r.p10_bestMatch;
  return `
    <div class="c-pad">
      <div class="c-top-row" style="margin-bottom:10px;">
        <span class="c-pill">PEAK SHARE · 极限双王局</span>
        <span class="c-page-tag">11 / 16</span>
      </div>

      <div class="c-title-lg" style="margin-bottom:2px;font-size:21px;">最炸输出 & 最硬前排</div>
      <div class="c-sub" style="margin-bottom:10px;">2026 伤害占比与承伤占比最高的两场名局</div>

      <!-- Card 1: Highest Damage Share Match -->
      <div class="c-box" style="background:#FFF1F2;margin-bottom:11px;padding:11px 12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:7px;">
          <span style="font-size:12px;font-weight:900;color:#E11D48;">🔥 最高伤害占比局</span>
          <span class="wr-pill ${dm.win ? 'good' : 'bad'}" style="font-size:10.5px;">${dm.win ? '胜利' : '败北'} · ${esc(dm.date)}</span>
        </div>

        <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
          <img class="champ-avatar" style="width:48px;height:48px;border-radius:12px;" src="${esc(dm.champion.icon)}" alt="${esc(dm.champion.nick)}" crossorigin="anonymous" />
          <div style="flex:1;min-width:0;">
            <div style="font-size:15px;font-weight:900;">${esc(dm.champion.cn)} <span style="font-size:11.5px;color:#43406B;">${dm.kills}/${dm.deaths}/${dm.assists}</span></div>
            <div style="font-size:11px;font-weight:800;color:#43406B;margin-top:2px;">
              对英雄输出 <strong>${fmtWan(dm.damage)}</strong> · 时长 ${esc(dm.durationMin)}
            </div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:27px;font-weight:900;line-height:1;color:#E11D48;">${dm.damageShare}%</div>
            <div style="font-size:10px;font-weight:900;color:#43406B;margin-top:2px;">团队伤害占比</div>
          </div>
        </div>

        <div style="display:flex;gap:5px;flex-wrap:wrap;">
          ${(dm.augments || []).slice(0, 4).map(a => augBadge(a)).join('') || '<span class="aug-pill aug-gold">纯伤害拉满</span>'}
        </div>
      </div>

      <!-- Card 2: Highest Taken Share Match -->
      <div class="c-box" style="background:#EFF6FF;padding:11px 12px;flex:1;display:flex;flex-direction:column;justify-content:space-between;">
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:7px;">
            <span style="font-size:12px;font-weight:900;color:#1D4ED8;">🛡️ 最高承伤占比局</span>
            <span class="wr-pill ${tm.win ? 'good' : 'bad'}" style="font-size:10.5px;">${tm.win ? '胜利' : '败北'} · ${esc(tm.date)}</span>
          </div>

          <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
            <img class="champ-avatar" style="width:48px;height:48px;border-radius:12px;" src="${esc(tm.champion.icon)}" alt="${esc(tm.champion.nick)}" crossorigin="anonymous" />
            <div style="flex:1;min-width:0;">
              <div style="font-size:15px;font-weight:900;">${esc(tm.champion.cn)} <span style="font-size:11.5px;color:#43406B;">${tm.kills}/${tm.deaths}/${tm.assists}</span></div>
              <div style="font-size:11px;font-weight:800;color:#43406B;margin-top:2px;">
                承受总伤害 <strong>${fmtWan(tm.taken)}</strong> · 时长 ${esc(tm.durationMin)}
              </div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:27px;font-weight:900;line-height:1;color:#1D4ED8;">${tm.takenShare ?? '—'}%</div>
              <div style="font-size:10px;font-weight:900;color:#43406B;margin-top:2px;">团队承伤占比</div>
            </div>
          </div>

          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            ${(tm.augments || []).slice(0, 4).map(a => augBadge(a)).join('') || '<span class="aug-pill aug-gold">铁血前排</span>'}
          </div>
        </div>

        <div style="font-size:11px;font-weight:800;color:#43406B;margin-top:8px;padding-top:6px;border-top:1.5px dashed rgba(28,26,58,0.2);">
          ⚔️ 能打能扛，一个人就是一支队伍！
        </div>
      </div>

      <div class="c-footer">
        <span>${esc(getDisplayId(r, opts))}</span>
        <span>攻防双天花板认证</span>
      </div>
    </div>
  `;
}

// --- P11: Pain Match & Marathon Match ---
function renderP11(r, opts) {
  const { painMatch: p, longestMatch: l, shortestMatch: s } = r.p11_painAndMarathon;
  return `
    <div style="display:flex;flex-direction:column;height:100%;">
      <div class="hazard-strip"></div>
      <div class="c-pad" style="flex:1;padding-top:14px;">
        <div class="c-top-row">
          <span class="c-pill" style="background:#E11D48;color:#FFFFFF;">WARNING · 血压局 & 膀胱局</span>
          <span class="c-page-tag">11 / 15</span>
        </div>

        <div class="c-box" style="background:#FFFDF4;margin-bottom:10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <span style="font-size:13px;font-weight:900;color:#E11D48;">🩸 2026 最惨折磨局</span>
            <span style="font-size:11px;font-weight:800;color:#6B7280;">${esc(p.date)} · ${esc(p.durationMin)}</span>
          </div>
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:7px;">
            <img class="champ-avatar" style="width:46px;height:46px;" src="${esc(p.champion.icon)}" alt="${esc(p.champion.nick)}" crossorigin="anonymous" />
            <div>
              <div style="font-size:21px;font-weight:900;">${p.kills} / <span style="color:#E11D48;">${p.deaths}</span> / ${p.assists}</div>
              <div style="font-size:11.5px;font-weight:800;color:#43406B;">${esc(p.champion.cn)} · 输出 ${fmtWan(p.damage)} (${p.damageShare}%)</div>
            </div>
          </div>
          <div style="font-size:11.5px;font-weight:800;background:#FFE4E6;padding:7px 9px;border-radius:10px;border:1.5px solid #1C1A3A;">
            💬 ${p.svp ? '拿了败方 SVP 还是赢不了，这把纯纯 1v9 坐大牢！' : `阵亡 ${p.deaths} 次！屏幕灰得像在看黑白老电影。`}
          </div>
        </div>

        <div class="c-box" style="background:#FEF9C3;margin-bottom:10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <span style="font-size:13px;font-weight:900;">⏳ 年度最长「膀胱局」</span>
            <span class="wr-pill ${l.win ? 'good' : 'bad'}">${l.win ? '鏖战险胜' : '遗憾惜败'}</span>
          </div>
          <div style="font-size:28px;font-weight:900;line-height:1.1;margin:3px 0;">${esc(l.durationMin)}</div>
          <div style="font-size:11.5px;font-weight:800;color:#43406B;">
            ${esc(l.date)} · ${esc(l.champion.nick)} (${l.kills}/${l.deaths}/${l.assists}) · 双方互拆水晶硬是不肯下班
          </div>
        </div>

        <div class="c-box" style="background:#E0F2FE;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div>
              <div style="font-size:12px;font-weight:900;">⚡ 光速下班局 · ${esc(s.durationMin)}</div>
              <div style="font-size:11px;font-weight:700;color:#43406B;margin-top:2px;">
                ${esc(s.date)} · ${esc(s.champion.nick)} · ${s.win ? '对面直接 8 分钟投降' : '泡杯面的功夫基地没了'}
              </div>
            </div>
            <span class="wr-pill ${s.win ? 'good' : 'bad'}">${s.win ? '速胜' : '速败'}</span>
          </div>
        </div>

        <div class="c-footer">
          <span>${esc(getDisplayId(r, opts))}</span>
          <span>红温过，但下一把照样点确定</span>
        </div>
      </div>
    </div>
  `;
}

// --- P12: Premade Teammates ---
function renderP12(r, opts) {
  const d = r.p12_teammates;
  return `
    <div class="c-pad">
      <div class="c-top-row">
        <span class="c-pill">PREMADE BONDS · 开黑羁绊</span>
        <span class="c-page-tag">12 / 15</span>
      </div>

      <div class="c-title-lg" style="margin-bottom:4px;">${d.hasPremades ? '2026 最铁海斗搭子' : '2026 嚎哭深渊孤狼'}</div>
      <div class="c-sub" style="margin-bottom:12px;">
        ${d.hasPremades ? '那些陪你一起大喊「再来最后一把」的战友们' : '全年基本单排闯荡深渊，独自面对一切风雨！'}
      </div>

      ${d.hasPremades ? `
        <div style="font-size:12px;font-weight:900;margin-bottom:7px;">💛 并肩作战 TOP 3</div>
        <div class="champ-row-list" style="margin-bottom:12px;">
          ${d.topMates.map((m, idx) => `
            <div class="champ-row" style="padding:10px 12px;background:${idx === 0 ? '#FEF08A' : '#FFFFFF'};">
              <div style="width:34px;height:34px;border-radius:10px;background:#1C1A3A;color:#FDE047;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:14px;">
                #${idx + 1}
              </div>
              <div class="champ-row-mid">
                <div class="champ-row-name">${esc(opts.maskId ? maskId(m.name) : m.name)}</div>
                <div class="champ-row-meta">今年一起排了 <strong>${m.games} 局</strong> · 赢下 ${m.wins} 局</div>
              </div>
              <span class="wr-pill ${m.winRate >= 52 ? 'good' : 'bad'}">${m.winRate}%胜</span>
            </div>
          `).join('')}
        </div>

        ${d.toxicMate ? `
          <div class="c-box" style="background:#FFE4E6;flex:1;">
            <div style="font-size:12px;font-weight:900;color:#E11D48;margin-bottom:5px;">🤡 年度「掉分黑洞 / 欢喜冤家」</div>
            <div style="font-size:18px;font-weight:900;">${esc(opts.maskId ? maskId(d.toxicMate.name) : d.toxicMate.name)}</div>
            <div style="font-size:12px;font-weight:800;color:#43406B;margin-top:4px;">
              同队 ${d.toxicMate.games} 局，合体胜率仅 <strong style="color:#E11D48;">${d.toxicMate.winRate}%</strong>！
            </div>
            <div style="font-size:11.5px;font-weight:700;margin-top:7px;">
              建议：嘴上说着「再跟你排我是狗」，明天上线还是秒接组队邀请。
            </div>
          </div>
        ` : ''}
      ` : `
        <div class="c-box" style="background:#FEF08A;padding:24px 16px;text-align:center;flex:1;display:flex;flex-direction:column;justify-content:center;">
          <div style="font-size:46px;margin-bottom:10px;">🐺</div>
          <div style="font-size:22px;font-weight:900;">100% 独行侠认证</div>
          <div style="font-size:13px;font-weight:700;color:#43406B;margin-top:8px;line-height:1.6;">
            不需要麦序，不需要开黑车队，<br/>你一个人就是整条嚎哭深渊最靓的仔！
          </div>
        </div>
      `}

      <div class="c-footer">
        <span>${esc(getDisplayId(r, opts))}</span>
        <span>@你的开黑搭子来看报告</span>
      </div>
    </div>
  `;
}

// --- P13: Rivals & Nemesis ---
function renderP13(r, opts) {
  const { nemesis, atmChamp, topEnemiesFaced } = r.p13_rivals;
  return `
    <div class="c-pad">
      <div class="c-top-row">
        <span class="c-pill">NEMESIS · 桥头恩怨录</span>
        <span class="c-page-tag">13 / 15</span>
      </div>

      <div class="c-title-lg" style="margin-bottom:3px;">对面选谁你最头疼？</div>
      <div class="c-sub" style="margin-bottom:12px;">基于 2026 全部对局中对面英雄的交手胜率统计</div>

      <div class="vs-grid" style="margin-bottom:12px;">
        <div class="c-box" style="background:#FFE4E6;text-align:center;padding:13px 10px;">
          <div style="font-size:11px;font-weight:900;color:#E11D48;margin-bottom:7px;">💀 年度一生之敌</div>
          ${nemesis ? `
            <img class="champ-avatar" style="width:62px;height:62px;border-radius:15px;margin:0 auto 7px;display:block;" src="${esc(nemesis.icon)}" alt="${esc(nemesis.nick)}" crossorigin="anonymous" />
            <div style="font-size:17px;font-weight:900;">${esc(nemesis.nick)}</div>
            <div style="font-size:11px;font-weight:800;color:#43406B;margin:3px 0;">交手 ${nemesis.games} 局</div>
            <div class="wr-pill bad" style="display:inline-block;margin-top:4px;">对战胜率 ${nemesis.winRateAgainst}%</div>
          ` : '<div style="font-size:13px;font-weight:800;">暂无克星</div>'}
        </div>

        <div class="c-box" style="background:#DCFCE7;text-align:center;padding:13px 10px;">
          <div style="font-size:11px;font-weight:900;color:#059669;margin-bottom:7px;">🏧 年度提款机</div>
          ${atmChamp ? `
            <img class="champ-avatar" style="width:62px;height:62px;border-radius:15px;margin:0 auto 7px;display:block;" src="${esc(atmChamp.icon)}" alt="${esc(atmChamp.nick)}" crossorigin="anonymous" />
            <div style="font-size:17px;font-weight:900;">${esc(atmChamp.nick)}</div>
            <div style="font-size:11px;font-weight:800;color:#43406B;margin:3px 0;">交手 ${atmChamp.games} 局</div>
            <div class="wr-pill good" style="display:inline-block;margin-top:4px;">对战胜率 ${atmChamp.winRateAgainst}%</div>
          ` : '<div style="font-size:13px;font-weight:800;">众生平等</div>'}
        </div>
      </div>

      <div class="c-box" style="background:#FFFDF4;flex:1;">
        <div style="font-size:12px;font-weight:900;margin-bottom:8px;">⚔️ 2026 对面最常撞见的英雄</div>
        <div class="champ-row-list">
          ${(topEnemiesFaced || []).slice(0, 3).map(e => `
            <div class="champ-row" style="box-shadow:none;padding:5px 8px;">
              <img class="champ-avatar" style="width:30px;height:30px;" src="${esc(e.icon)}" alt="${esc(e.nick)}" crossorigin="anonymous" />
              <div class="champ-row-mid">
                <div class="champ-row-name" style="font-size:12px;">${esc(e.cn)} (${esc(e.nick)})</div>
                <div class="champ-row-meta">碰见 ${e.games} 次</div>
              </div>
              <span class="wr-pill ${e.winRateAgainst >= 50 ? 'good' : 'bad'}" style="font-size:11px;">我方 ${e.winRateAgainst}% 胜</span>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="c-footer">
        <span>${esc(getDisplayId(r, opts))}</span>
        <span>${nemesis ? `见到${nemesis.nick}记得先集火！` : '桥头无敌手'}</span>
      </div>
    </div>
  `;
}

// --- P14: Efficiency & Grey Screen ---
function renderP14(r, opts) {
  const d = r.p14_efficiency;
  return `
    <div class="c-pad">
      <div class="c-top-row">
        <span class="c-pill">MICRO & GREY SCREEN · 细节账单</span>
        <span class="c-page-tag">14 / 15</span>
      </div>

      <div class="c-title-lg" style="margin-bottom:4px;">每一块钱都花在刀刃上</div>
      <div class="c-sub" style="margin-bottom:11px;">细节数据拉出来溜溜，顺便算算你看了多久黑白屏</div>

      <div class="kpi-grid-2" style="margin-bottom:11px;">
        <div class="c-box">
          <div class="kpi-label">伤害转化率（伤转）</div>
          <div class="kpi-big" style="font-size:28px;color:#DC2626;">${d.dmgConversion}%</div>
          <div class="kpi-note">每 1 金币换 ${(d.dmgConversion / 100).toFixed(2)} 伤害</div>
        </div>
        <div class="c-box">
          <div class="kpi-label">分均经济</div>
          <div class="kpi-big" style="font-size:28px;color:#D97706;">${d.goldPerMin}</div>
          <div class="kpi-note">全年推掉 ${d.totalTurrets} 座防御塔</div>
        </div>
        <div class="c-box">
          <div class="kpi-label">平均参团率</div>
          <div class="kpi-big" style="font-size:28px;color:#2563EB;">${d.avgKP}%</div>
          <div class="kpi-note">哪儿打架哪儿有你</div>
        </div>
        <div class="c-box">
          <div class="kpi-label">每局控制时长</div>
          <div class="kpi-big" style="font-size:28px;color:#7C3AED;">${d.avgCC}秒</div>
          <div class="kpi-note">累计补刀 ${d.totalCS.toLocaleString()} 个</div>
        </div>
      </div>

      <div class="grey-screen-card" style="flex:1;display:flex;flex-direction:column;justify-content:center;">
        <div style="font-size:11.5px;font-weight:900;color:#A1A1AA;letter-spacing:0.06em;">📺 2026 年度黑白屏发呆总时长</div>
        <div style="font-size:38px;font-weight:900;color:#FDE047;margin:6px 0;line-height:1.05;">
          ${d.deadHours} <span style="font-size:18px;">小时</span>
        </div>
        <div style="font-size:12px;font-weight:800;color:#E4E4E7;">
          约 ${d.deadMinutes.toLocaleString()} 分钟 · 占总游戏时长的 <strong style="color:#FB7185;">${d.deadSharePct}%</strong>
        </div>
        <div style="font-size:11px;color:#A1A1AA;margin-top:7px;font-weight:700;">
          “我没在挂机，我在等复活顺便研究下一个海克斯选啥。”
        </div>
      </div>

      <div class="c-footer">
        <span>${esc(getDisplayId(r, opts))}</span>
        <span>黑白屏时间管理大师</span>
      </div>
    </div>
  `;
}

// --- P15: 2026 Certificate & 2027 Fortune ---
function renderP15(r, opts) {
  const d = r.p15_certificate;
  const idText = getDisplayId(r, opts);
  const footer = (opts.footerTag || '叹息之桥 · 2026 海斗报告').trim();
  return `
    <div class="c-pad">
      <div class="c-top-row" style="margin-bottom:9px;">
        <span class="c-pill">DIPLOMA · 2026 海斗结业证书</span>
        <span class="c-page-tag">15 / 15</span>
      </div>

      <div class="cert-frame" style="padding:13px;">
        <div class="cert-inner" style="padding:12px;">
          <div style="text-align:center;margin-bottom:7px;">
            <div style="font-size:10.5px;font-weight:900;letter-spacing:0.14em;color:#6B7280;">SIGH ABYSS ACADEMY · 叹息之桥</div>
            <div style="font-size:21px;font-weight:900;margin-top:2px;">2026 海克斯大乱斗结业证书</div>
          </div>

          <div style="text-align:center;margin-bottom:8px;">
            <span style="font-size:11.5px;font-weight:800;color:#43406B;">兹授予召唤师</span>
            <div style="font-size:21px;font-weight:900;margin:3px 0;color:#1C1A3A;text-decoration:underline;text-decoration-color:#FF6B9D;text-decoration-thickness:4px;">
              ${esc(idText)}
            </div>
            <span class="c-pill-pink" style="padding:3px 11px;border-radius:999px;font-size:12px;font-weight:900;display:inline-block;margin-top:2px;">
              年度荣誉：${esc(d.title)}
            </span>
          </div>

          <div class="kpi-grid-2" style="gap:6px;margin-bottom:8px;">
            <div style="background:#FEF9C3;border:2px solid #1C1A3A;border-radius:10px;padding:6px 9px;">
              <div style="font-size:10px;font-weight:800;color:#43406B;">全年场次 / 胜率</div>
              <div style="font-size:14.5px;font-weight:900;">${d.totalGames}局 · ${d.winRate}%</div>
            </div>
            <div style="background:#E0E7FF;border:2px solid #1C1A3A;border-radius:10px;padding:6px 9px;">
              <div style="font-size:10px;font-weight:800;color:#43406B;">综合评级 / KDA</div>
              <div style="font-size:14.5px;font-weight:900;">${esc(d.grade)} · ${d.avgKDA}</div>
            </div>
            <div style="background:#DCFCE7;border:2px solid #1C1A3A;border-radius:10px;padding:6px 9px;">
              <div style="font-size:10px;font-weight:800;color:#43406B;">本命英雄</div>
              <div style="font-size:14.5px;font-weight:900;">${esc(d.signatureNick)}</div>
            </div>
            <div style="background:#FFE4E6;border:2px solid #1C1A3A;border-radius:10px;padding:6px 9px;">
              <div style="font-size:10px;font-weight:800;color:#43406B;">海斗 MBTI</div>
              <div style="font-size:14.5px;font-weight:900;">${esc(d.mbti)}</div>
            </div>
          </div>

          <div style="background:#1C1A3A;color:#FFFDF4;border-radius:12px;padding:9px 11px;margin-top:auto;">
            <div style="font-size:10px;font-weight:900;color:#FDE047;margin-bottom:2px;">🧧 2027 海克斯上上签</div>
            <div style="font-size:11.5px;font-weight:800;line-height:1.4;padding-right:56px;">
              ${esc(d.fortune2027)}
            </div>
          </div>

          <div class="cert-squad-roll">
            ✦ 叹息之桥车队：原应叹息 · 我好累好累啊 · Matrix · zhying · 晚安 · Gloria · 起风了 · 线高小王子3号
          </div>
        </div>

        <div class="wax-seal">
          <span>2026</span>
          <span style="font-size:15px;">${esc(d.grade)}</span>
          <span>海斗认证</span>
        </div>
      </div>

      <div class="c-footer">
        <span>${esc(footer)}</span>
        <span>叹息之桥 · 2026</span>
      </div>
    </div>
  `;
}

export function renderCardHtml(pageIndex, report, opts) {
  const def = PAGE_DEFS[pageIndex] || PAGE_DEFS[0];
  const rawHtml = def.render(report, opts);
  const pageTag = `${String(pageIndex + 1).padStart(2, '0')} / ${PAGE_DEFS.length}`;
  // Automatically keep every card's top-right page tag synchronized with PAGE_DEFS.length
  const html = rawHtml.replace(/(<span class="c-page-tag"[^>]*>)[^<]+(<\/span>)/, `$1${pageTag}$2`);
  return {
    theme: def.theme,
    html,
  };
}

import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.js';
import { escapeHtml, formatMinutesToHours, todayStr } from '../utils.js';

export const SUBJECT_COLORS = {
  finance431: '#10448A',
  math3: '#D99B26',
  english1: '#2F8F5B',
  politics: '#C84B31'
};

const viewState = {
  period: 'week', // day | week | month | year
  anchorDate: todayStr() // YYYY-MM-DD
};

function parseDate(str) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function fmtDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function fmtHM(ts) {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function normalizeSession(s) {
  const mins = Math.max(1, Number(s.minutes) || 0);
  const endTs = s.endedAt || s.createdAt || parseDate(s.date || todayStr()).getTime() + 12 * 3600000;
  const startTs = s.startedAt || endTs - mins * 60000;
  return { ...s, minutes: mins, startTs, endTs };
}

function shiftAnchor(dir) {
  const d = parseDate(viewState.anchorDate);
  if (viewState.period === 'day') d.setDate(d.getDate() + dir);
  else if (viewState.period === 'week') d.setDate(d.getDate() + dir * 7);
  else if (viewState.period === 'month') d.setMonth(d.getMonth() + dir);
  else if (viewState.period === 'year') d.setFullYear(d.getFullYear() + dir);
  viewState.anchorDate = fmtDate(d);
}

function getPeriodBounds(period, anchorStr) {
  const d = parseDate(anchorStr);
  const y = d.getFullYear();
  const m = d.getMonth();

  if (period === 'day') {
    const label = `${y}年${m + 1}月${d.getDate()}日`;
    return { start: anchorStr, end: anchorStr, label, days: 1 };
  }
  if (period === 'week') {
    const dow = d.getDay() || 7;
    const mon = new Date(y, m, d.getDate() - dow + 1);
    const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
    const label = `${mon.getMonth() + 1}.${mon.getDate()} - ${sun.getMonth() + 1}.${sun.getDate()}`;
    return { start: fmtDate(mon), end: fmtDate(sun), label, days: 7, mon };
  }
  if (period === 'month') {
    const first = new Date(y, m, 1);
    const last = new Date(y, m + 1, 0);
    return { start: fmtDate(first), end: fmtDate(last), label: `${y}年 ${m + 1}月`, days: last.getDate(), year: y, month: m };
  }
  const first = new Date(y, 0, 1);
  const last = new Date(y, 11, 31);
  return { start: fmtDate(first), end: fmtDate(last), label: `${y} 全年`, days: 365, year: y };
}

function buildDonutSvg(bySubject, totalMins) {
  const r = 46;
  const cx = 60;
  const cy = 60;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  if (totalMins <= 0) {
    return `
      <svg viewBox="0 0 120 120" class="donut-svg">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#E8E2D9" stroke-width="18" />
        <text x="60" y="58" text-anchor="middle" font-size="16" font-weight="900" fill="#1C1917">0.0h</text>
        <text x="60" y="73" text-anchor="middle" font-size="9.5" fill="#6B6560">暂无记录</text>
      </svg>
    `;
  }

  const slices = SUBJECTS.map((subj) => {
    const mins = bySubject[subj.id] || 0;
    if (mins <= 0) return '';
    const frac = mins / totalMins;
    const len = frac * circ;
    const dash = `${len} ${circ - len}`;
    const el = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${SUBJECT_COLORS[subj.id]}" stroke-width="18" stroke-dasharray="${dash}" stroke-dashoffset="${-offset}" transform="rotate(-90 60 60)" />`;
    offset += len;
    return el;
  }).join('');

  return `
    <svg viewBox="0 0 120 120" class="donut-svg">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#E8E2D9" stroke-width="18" />
      ${slices}
      <text x="60" y="57" text-anchor="middle" font-size="16" font-weight="900" fill="#1C1917">${formatMinutesToHours(totalMins)}h</text>
      <text x="60" y="72" text-anchor="middle" font-size="9.5" fill="#6B6560">总专注</text>
    </svg>
  `;
}

function buildTrendBuckets(period, bounds, sessions) {
  if (period === 'day') {
    const labels = ['00-04', '04-08', '08-12', '12-16', '16-20', '20-24'];
    const buckets = labels.map((l) => ({ label: l, total: 0, bySubj: {} }));
    for (const s of sessions) {
      const h = new Date(s.startTs).getHours();
      const idx = Math.min(5, Math.floor(h / 4));
      buckets[idx].total += s.minutes;
      buckets[idx].bySubj[s.subjectId] = (buckets[idx].bySubj[s.subjectId] || 0) + s.minutes;
    }
    return buckets;
  }
  if (period === 'week') {
    const wNames = ['一', '二', '三', '四', '五', '六', '日'];
    const buckets = wNames.map((n, i) => {
      const d = new Date(bounds.mon.getFullYear(), bounds.mon.getMonth(), bounds.mon.getDate() + i);
      return { key: fmtDate(d), label: '周' + n, total: 0, bySubj: {} };
    });
    const map = Object.fromEntries(buckets.map((b) => [b.key, b]));
    for (const s of sessions) {
      if (map[s.date]) {
        map[s.date].total += s.minutes;
        map[s.date].bySubj[s.subjectId] = (map[s.date].bySubj[s.subjectId] || 0) + s.minutes;
      }
    }
    return buckets;
  }
  if (period === 'month') {
    const buckets = [];
    for (let day = 1; day <= bounds.days; day++) {
      const key = `${bounds.year}-${String(bounds.month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      buckets.push({ key, label: day % 5 === 1 || day === bounds.days ? String(day) : '', fullLabel: `${day}日`, total: 0, bySubj: {} });
    }
    const map = Object.fromEntries(buckets.map((b) => [b.key, b]));
    for (const s of sessions) {
      if (map[s.date]) {
        map[s.date].total += s.minutes;
        map[s.date].bySubj[s.subjectId] = (map[s.date].bySubj[s.subjectId] || 0) + s.minutes;
      }
    }
    return buckets;
  }
  // year: 12 months
  const buckets = Array.from({ length: 12 }, (_, i) => ({
    key: `${bounds.year}-${String(i + 1).padStart(2, '0')}`,
    label: `${i + 1}月`,
    total: 0,
    bySubj: {}
  }));
  const map = Object.fromEntries(buckets.map((b) => [b.key, b]));
  for (const s of sessions) {
    const ym = (s.date || '').slice(0, 7);
    if (map[ym]) {
      map[ym].total += s.minutes;
      map[ym].bySubj[s.subjectId] = (map[ym].bySubj[s.subjectId] || 0) + s.minutes;
    }
  }
  return buckets;
}

function buildHeatmapHtml(anchorStr, allSessions) {
  const d = parseDate(anchorStr);
  const year = d.getFullYear();
  const month = d.getMonth();
  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startOffset = (firstDay.getDay() || 7) - 1; // Mon=0

  const minsByDate = {};
  for (const s of allSessions) {
    minsByDate[s.date] = (minsByDate[s.date] || 0) + s.minutes;
  }

  const levelOf = (mins) => {
    if (!mins) return 0;
    if (mins < 60) return 1;
    if (mins < 180) return 2;
    if (mins < 360) return 3;
    return 4;
  };

  let cells = '';
  for (let i = 0; i < startOffset; i++) {
    cells += `<div class="hm-cell hm-empty"></div>`;
  }
  const today = todayStr();
  for (let day = 1; day <= daysInMonth; day++) {
    const ds = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const mins = minsByDate[ds] || 0;
    const lv = levelOf(mins);
    const isSel = ds === anchorStr;
    const isToday = ds === today;
    cells += `
      <button class="hm-cell hm-lv-${lv} ${isSel ? 'hm-selected' : ''} ${isToday ? 'hm-today' : ''}" data-hm-date="${ds}" title="${ds} · 专注 ${formatMinutesToHours(mins)} 小时">
        <span>${day}</span>
      </button>
    `;
  }

  return `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
      <strong style="font-size:15px;">月度打卡热力图（${year}年${month + 1}月）</strong>
      <div class="hm-legend">
        <span>少</span>
        <i class="hm-dot hm-lv-0"></i>
        <i class="hm-dot hm-lv-1"></i>
        <i class="hm-dot hm-lv-2"></i>
        <i class="hm-dot hm-lv-3"></i>
        <i class="hm-dot hm-lv-4"></i>
        <span>多</span>
      </div>
    </div>
    <div class="hm-weekdays">
      <span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span>
    </div>
    <div class="hm-grid">${cells}</div>
    <div style="font-size:11.5px; color:var(--ink-muted); margin-top:6px;">
      点击任意一天可查看当天时间轴与各科明细（深浅色阶：&lt;1h / 1-3h / 3-6h / 6h+）
    </div>
  `;
}

function buildPeakHoursHtml(sessions) {
  const slots = [
    { label: '清晨 05-08', check: (h) => h >= 5 && h < 8, mins: 0 },
    { label: '上午 08-12', check: (h) => h >= 8 && h < 12, mins: 0 },
    { label: '中午 12-14', check: (h) => h >= 12 && h < 14, mins: 0 },
    { label: '下午 14-18', check: (h) => h >= 14 && h < 18, mins: 0 },
    { label: '晚间 18-22', check: (h) => h >= 18 && h < 22, mins: 0 },
    { label: '深夜 22-05', check: (h) => h >= 22 || h < 5, mins: 0 }
  ];

  let total = 0;
  for (const s of sessions) {
    const h = new Date(s.startTs).getHours();
    const slot = slots.find((sl) => sl.check(h));
    if (slot) {
      slot.mins += s.minutes;
      total += s.minutes;
    }
  }

  const maxMins = Math.max(1, ...slots.map((s) => s.mins));
  const best = total > 0 ? [...slots].sort((a, b) => b.mins - a.mins)[0] : null;

  return `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; flex-wrap:wrap; gap:6px;">
      <strong style="font-size:15px;">高效时段分析</strong>
      ${best ? `<span class="badge badge-ok">👑 黄金时段：${best.label}</span>` : `<span class="badge">暂无数据</span>`}
    </div>
    ${slots
      .map((sl) => {
        const w = total > 0 ? Math.round((sl.mins / maxMins) * 100) : 0;
        const pct = total > 0 ? Math.round((sl.mins / total) * 100) : 0;
        const isBest = best && sl.label === best.label;
        return `
          <div class="peak-row">
            <span class="peak-label">${sl.label}</span>
            <div class="peak-track">
              <div class="peak-fill ${isBest ? 'is-best' : ''}" style="width:${w}%"></div>
            </div>
            <span class="peak-val">${formatMinutesToHours(sl.mins)}h (${pct}%)</span>
          </div>
        `;
      })
      .join('')}
  `;
}

export function renderStats(container, ctx) {
  const { state } = ctx;
  const allSessions = state.focusSessions.map(normalizeSession);
  const bounds = getPeriodBounds(viewState.period, viewState.anchorDate);

  const periodSessions = allSessions.filter((s) => s.date >= bounds.start && s.date <= bounds.end);
  const totalMins = periodSessions.reduce((sum, s) => sum + s.minutes, 0);
  const uniqueDays = new Set(periodSessions.map((s) => s.date)).size;
  const avgMins = uniqueDays > 0 ? Math.round(totalMins / uniqueDays) : 0;
  const maxSingle = periodSessions.reduce((m, s) => Math.max(m, s.minutes), 0);

  const bySubject = {};
  const countBySubject = {};
  for (const s of periodSessions) {
    bySubject[s.subjectId] = (bySubject[s.subjectId] || 0) + s.minutes;
    countBySubject[s.subjectId] = (countBySubject[s.subjectId] || 0) + 1;
  }

  // Trend chart buckets
  const buckets = buildTrendBuckets(viewState.period, bounds, periodSessions);
  const maxBucket = Math.max(30, ...buckets.map((b) => b.total));

  // Daily Timeline for selected anchorDate
  const dayTimeline = allSessions
    .filter((s) => s.date === viewState.anchorDate)
    .sort((a, b) => a.startTs - b.startTs);

  const periodTitleMap = { day: '当日时段分布', week: '本周每日趋势', month: '本月每日趋势', year: '全年各月趋势' };

  container.innerHTML = `
    <div class="page-header-row">
      <div>
        <h1 class="page-title">专注统计与复盘</h1>
        <div class="page-subtitle">日 / 周 / 月 / 全年 · 每科备考时间全景划分</div>
      </div>
    </div>

    <!-- Period Switcher -->
    <div class="nb-card" style="padding:10px 12px;">
      <div class="period-tabs">
        ${[
          { id: 'day', label: '日' },
          { id: 'week', label: '周' },
          { id: 'month', label: '月' },
          { id: 'year', label: '全年' }
        ]
          .map((t) => `<button class="period-tab ${viewState.period === t.id ? 'active' : ''}" data-period="${t.id}">${t.label}</button>`)
          .join('')}
      </div>
      <div class="period-nav-row">
        <button class="btn btn-sm" id="btn-prev-period">‹ 上一周期</button>
        <strong style="font-size:14.5px;">${bounds.label}</strong>
        <button class="btn btn-sm" id="btn-next-period">下一周期 ›</button>
      </div>
    </div>

    <!-- Summary KPI Grid -->
    <div class="stats-kpi-grid">
      <div class="nb-card stats-kpi">
        <div class="stats-kpi-label">周期总专注</div>
        <div class="stats-kpi-val">${formatMinutesToHours(totalMins)}<span>h</span></div>
      </div>
      <div class="nb-card stats-kpi">
        <div class="stats-kpi-label">学习天数 / 次数</div>
        <div class="stats-kpi-val">${uniqueDays}<span>天</span> · ${periodSessions.length}<span>次</span></div>
      </div>
      <div class="nb-card stats-kpi">
        <div class="stats-kpi-label">学习日均</div>
        <div class="stats-kpi-val">${formatMinutesToHours(avgMins)}<span>h</span></div>
      </div>
      <div class="nb-card stats-kpi">
        <div class="stats-kpi-label">最长单次</div>
        <div class="stats-kpi-val">${maxSingle}<span>分</span></div>
      </div>
    </div>

    <!-- 1. Subject Pie Chart -->
    <div class="nb-card">
      <div style="font-weight:900; font-size:15.5px; margin-bottom:10px;">各科时间占比（${bounds.label}）</div>
      <div class="donut-layout">
        ${buildDonutSvg(bySubject, totalMins)}
        <div class="donut-legend">
          ${SUBJECTS.map((subj) => {
            const mins = bySubject[subj.id] || 0;
            const pct = totalMins > 0 ? Math.round((mins / totalMins) * 100) : 0;
            return `
              <div class="donut-legend-row">
                <span class="legend-dot" style="background:${SUBJECT_COLORS[subj.id]}; width:10px; height:10px;"></span>
                <span style="font-weight:700; flex:1;">${subj.shortName}</span>
                <span style="font-size:12.5px; color:var(--ink-muted);">${formatMinutesToHours(mins)}h</span>
                <strong style="width:36px; text-align:right; font-size:12.5px;">${pct}%</strong>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </div>

    <!-- 2. Stacked Trend Bar Chart -->
    <div class="nb-card">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <strong style="font-size:15.5px;">${periodTitleMap[viewState.period]}</strong>
        <span style="font-size:11.5px; color:var(--ink-muted);">峰值 ${formatMinutesToHours(maxBucket)}h</span>
      </div>
      <div class="bar-chart ${viewState.period === 'month' ? 'dense' : ''}">
        ${buckets
          .map((b) => {
            const hPct = Math.round((b.total / maxBucket) * 100);
            const segs = SUBJECTS.map((subj) => {
              const m = b.bySubj[subj.id] || 0;
              if (m <= 0 || b.total <= 0) return '';
              const segPct = (m / b.total) * 100;
              return `<div style="height:${segPct}%; background:${SUBJECT_COLORS[subj.id]}; width:100%;"></div>`;
            }).join('');
            return `
              <div class="bar-col" title="${b.fullLabel || b.label}：${formatMinutesToHours(b.total)}小时">
                <div class="bar-val">${b.total > 0 && viewState.period !== 'month' ? formatMinutesToHours(b.total) : ''}</div>
                <div class="bar-stack-wrap">
                  <div class="bar-stack" style="height:${Math.max(b.total > 0 ? 4 : 0, hPct)}%;">
                    ${segs}
                  </div>
                </div>
                <div class="bar-label">${b.label}</div>
              </div>
            `;
          })
          .join('')}
      </div>
    </div>

    <!-- 3. Daily Timeline -->
    <div class="nb-card">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <strong style="font-size:15.5px;">每日时间轴（${viewState.anchorDate}）</strong>
        <button class="btn btn-sm" id="btn-jump-today">回到今天</button>
      </div>
      ${
        dayTimeline.length === 0
          ? `<div class="empty-hand">${viewState.anchorDate} 还没有专注记录。去「专注」开一个番茄或在「今天」补录吧！</div>`
          : `<div class="timeline-list">
              ${dayTimeline
                .map((s) => {
                  const subj = SUBJECT_MAP[s.subjectId];
                  const color = SUBJECT_COLORS[s.subjectId] || 'var(--theme-primary)';
                  return `
                    <div class="timeline-item">
                      <div class="timeline-time">
                        <div>${fmtHM(s.startTs)}</div>
                        <div style="font-size:11px; color:var(--ink-light);">${fmtHM(s.endTs)}</div>
                      </div>
                      <div class="timeline-rail">
                        <span class="timeline-dot" style="background:${color};"></span>
                        <span class="timeline-line"></span>
                      </div>
                      <div class="timeline-card">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                          <span class="todo-tag" style="background:${color}; color:#fff;">${subj?.shortName || '学习'}</span>
                          <strong style="font-size:13px; color:${color};">${s.minutes} 分钟</strong>
                        </div>
                        <div style="font-size:13.5px; font-weight:700; margin-top:4px;">
                          ${escapeHtml(s.taskTitle || (s.mode === 'manual' ? '补录专注学习' : '番茄专注学习'))}
                        </div>
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>`
      }
    </div>

    <!-- 4. Monthly Heatmap -->
    <div class="nb-card">
      ${buildHeatmapHtml(viewState.anchorDate, allSessions)}
    </div>

    <!-- 5. Peak Hours Analysis -->
    <div class="nb-card">
      ${buildPeakHoursHtml(periodSessions.length > 0 ? periodSessions : allSessions)}
    </div>
  `;

  container.querySelectorAll('[data-period]').forEach((el) => {
    el.onclick = () => {
      viewState.period = el.dataset.period;
      renderStats(container, ctx);
    };
  });

  container.querySelector('#btn-prev-period').onclick = () => {
    shiftAnchor(-1);
    renderStats(container, ctx);
  };

  container.querySelector('#btn-next-period').onclick = () => {
    shiftAnchor(1);
    renderStats(container, ctx);
  };

  container.querySelector('#btn-jump-today').onclick = () => {
    viewState.anchorDate = todayStr();
    renderStats(container, ctx);
  };

  container.querySelectorAll('[data-hm-date]').forEach((el) => {
    el.onclick = () => {
      viewState.anchorDate = el.dataset.hmDate;
      renderStats(container, ctx);
    };
  });
}

import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.js';
import { escapeHtml, formatMinutesToHours, todayStr } from '../utils.js';

export const SUBJECT_COLORS = {
  finance431: '#10448A',
  math3: '#D9921E',
  english1: '#248A57',
  politics: '#CC4B37'
};

const viewState = {
  subTab: 'charts', // charts | timeline | heatmap
  period: 'week', // day | week | month | year
  anchorDate: todayStr()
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

function shiftAnchor(dir, forceUnit = null) {
  const d = parseDate(viewState.anchorDate);
  const unit = forceUnit || viewState.period;
  if (unit === 'day') d.setDate(d.getDate() + dir);
  else if (unit === 'week') d.setDate(d.getDate() + dir * 7);
  else if (unit === 'month') d.setMonth(d.getMonth() + dir);
  else if (unit === 'year') d.setFullYear(d.getFullYear() + dir);
  viewState.anchorDate = fmtDate(d);
}

function getPeriodBounds(period, anchorStr) {
  const d = parseDate(anchorStr);
  const y = d.getFullYear();
  const m = d.getMonth();

  if (period === 'day') {
    return { start: anchorStr, end: anchorStr, label: `${y}年${m + 1}月${d.getDate()}日`, days: 1 };
  }
  if (period === 'week') {
    const dow = d.getDay() || 7;
    const mon = new Date(y, m, d.getDate() - dow + 1);
    const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
    return {
      start: fmtDate(mon),
      end: fmtDate(sun),
      label: `${mon.getMonth() + 1}.${mon.getDate()} - ${sun.getMonth() + 1}.${sun.getDate()}`,
      days: 7,
      mon
    };
  }
  if (period === 'month') {
    const first = new Date(y, m, 1);
    const last = new Date(y, m + 1, 0);
    return { start: fmtDate(first), end: fmtDate(last), label: `${y}年 ${m + 1}月`, days: last.getDate(), year: y, month: m };
  }
  return { start: `${y}-01-01`, end: `${y}-12-31`, label: `${y} 全年`, days: 365, year: y };
}

function buildDonutSvg(bySubject, totalMins) {
  const r = 44;
  const cx = 56;
  const cy = 56;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  if (totalMins <= 0) {
    return `
      <svg viewBox="0 0 112 112" class="donut-svg">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#ECE8E0" stroke-width="15" />
        <text x="56" y="54" text-anchor="middle" font-size="15" font-weight="800" fill="#1A1D21">0.0h</text>
        <text x="56" y="68" text-anchor="middle" font-size="9.5" fill="#8C929C">暂无记录</text>
      </svg>
    `;
  }

  const slices = SUBJECTS.map((subj) => {
    const mins = bySubject[subj.id] || 0;
    if (mins <= 0) return '';
    const len = (mins / totalMins) * circ;
    const el = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${SUBJECT_COLORS[subj.id]}" stroke-width="15" stroke-dasharray="${len} ${circ - len}" stroke-dashoffset="${-offset}" transform="rotate(-90 56 56)" />`;
    offset += len;
    return el;
  }).join('');

  return `
    <svg viewBox="0 0 112 112" class="donut-svg">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#ECE8E0" stroke-width="15" />
      ${slices}
      <text x="56" y="54" text-anchor="middle" font-size="15" font-weight="800" fill="#1A1D21">${formatMinutesToHours(totalMins)}h</text>
      <text x="56" y="68" text-anchor="middle" font-size="9.5" fill="#8C929C">总专注</text>
    </svg>
  `;
}

function buildTrendBuckets(period, bounds, sessions) {
  if (period === 'day') {
    const labels = ['00-04', '04-08', '08-12', '12-16', '16-20', '20-24'];
    const buckets = labels.map((l) => ({ label: l, total: 0, bySubj: {} }));
    for (const s of sessions) {
      const idx = Math.min(5, Math.floor(new Date(s.startTs).getHours() / 4));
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

function buildTimelineHtml(dateStr, dayTimeline) {
  if (dayTimeline.length === 0) {
    return `<div class="empty-hand">${dateStr} 暂无专注记录，去「专注」开启一段学习吧</div>`;
  }
  return `
    <div class="timeline-list">
      ${dayTimeline
        .map((s) => {
          const subj = SUBJECT_MAP[s.subjectId];
          const color = SUBJECT_COLORS[s.subjectId] || 'var(--theme-primary)';
          return `
            <div class="timeline-item">
              <div class="timeline-time">
                <div>${fmtHM(s.startTs)}</div>
                <div style="font-size:10.5px; color:var(--ink-muted);">${fmtHM(s.endTs)}</div>
              </div>
              <div class="timeline-rail">
                <span class="timeline-dot" style="background:${color};"></span>
                <span class="timeline-line"></span>
              </div>
              <div class="timeline-card">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                  <span class="todo-tag" style="background:${color}; color:#fff;">${subj?.shortName || '学习'}</span>
                  <strong style="font-size:12.5px; color:${color};">${s.minutes} 分钟</strong>
                </div>
                <div style="font-size:13px; font-weight:600; margin-top:4px;">
                  ${escapeHtml(s.taskTitle || (s.mode === 'manual' ? '补录专注学习' : '番茄专注学习'))}
                </div>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

function buildHeatmapHtml(anchorStr, allSessions) {
  const d = parseDate(anchorStr);
  const year = d.getFullYear();
  const month = d.getMonth();
  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startOffset = (firstDay.getDay() || 7) - 1;

  const minsByDate = {};
  for (const s of allSessions) {
    minsByDate[s.date] = (minsByDate[s.date] || 0) + s.minutes;
  }
  const levelOf = (m) => (!m ? 0 : m < 60 ? 1 : m < 180 ? 2 : m < 360 ? 3 : 4);

  let cells = '';
  for (let i = 0; i < startOffset; i++) cells += `<div class="hm-cell hm-empty"></div>`;
  const today = todayStr();
  for (let day = 1; day <= daysInMonth; day++) {
    const ds = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const mins = minsByDate[ds] || 0;
    cells += `
      <button class="hm-cell hm-lv-${levelOf(mins)} ${ds === anchorStr ? 'hm-selected' : ''} ${ds === today ? 'hm-today' : ''}" data-hm-date="${ds}" title="${ds} · ${formatMinutesToHours(mins)}h">
        <span>${day}</span>
      </button>
    `;
  }

  return `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
      <button class="btn btn-sm" id="btn-hm-prev">‹ 上月</button>
      <strong style="font-size:14.5px;">${year}年 ${month + 1}月</strong>
      <button class="btn btn-sm" id="btn-hm-next">下月 ›</button>
    </div>
    <div class="hm-weekdays">
      <span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span>
    </div>
    <div class="hm-grid">${cells}</div>
    <div style="display:flex; justify-content:space-between; align-items:center; margin-top:10px;">
      <span style="font-size:11px; color:var(--ink-muted);">点击任意日期查看当天时间轴</span>
      <div class="hm-legend">
        <span>少</span><i class="hm-dot hm-lv-0"></i><i class="hm-dot hm-lv-1"></i><i class="hm-dot hm-lv-2"></i><i class="hm-dot hm-lv-3"></i><i class="hm-dot hm-lv-4"></i><span>多</span>
      </div>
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
    const slot = slots.find((sl) => sl.check(new Date(s.startTs).getHours()));
    if (slot) {
      slot.mins += s.minutes;
      total += s.minutes;
    }
  }
  const maxMins = Math.max(1, ...slots.map((s) => s.mins));
  const best = total > 0 ? [...slots].sort((a, b) => b.mins - a.mins)[0] : null;

  return `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; gap:6px;">
      <strong style="font-size:14.5px;">高效时段分析</strong>
      ${best ? `<span class="badge badge-ok">👑 黄金时段 ${best.label}</span>` : `<span class="badge">暂无数据</span>`}
    </div>
    ${slots
      .map((sl) => {
        const w = total > 0 ? Math.round((sl.mins / maxMins) * 100) : 0;
        const pct = total > 0 ? Math.round((sl.mins / total) * 100) : 0;
        return `
          <div class="peak-row">
            <span class="peak-label">${sl.label}</span>
            <div class="peak-track"><div class="peak-fill ${best && sl.label === best.label ? 'is-best' : ''}" style="width:${w}%"></div></div>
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

  const bySubject = {};
  for (const s of periodSessions) {
    bySubject[s.subjectId] = (bySubject[s.subjectId] || 0) + s.minutes;
  }

  const buckets = buildTrendBuckets(viewState.period, bounds, periodSessions);
  const maxBucket = Math.max(30, ...buckets.map((b) => b.total));
  const dayTimeline = allSessions
    .filter((s) => s.date === viewState.anchorDate)
    .sort((a, b) => a.startTs - b.startTs);
  const dayTotal = dayTimeline.reduce((sum, s) => sum + s.minutes, 0);

  const periodTitleMap = { day: '当日时段分布', week: '本周每日趋势', month: '本月每日趋势', year: '全年各月趋势' };

  container.innerHTML = `
    <div class="page-header-row">
      <div>
        <h1 class="page-title">数据复盘</h1>
        <div class="page-subtitle">每科时间划分 · 时间轴 · 热力图</div>
      </div>
    </div>

    <div class="seg-control">
      <button class="seg-btn ${viewState.subTab === 'charts' ? 'active' : ''}" data-stab="charts">图表总览</button>
      <button class="seg-btn ${viewState.subTab === 'timeline' ? 'active' : ''}" data-stab="timeline">每日时间轴</button>
      <button class="seg-btn ${viewState.subTab === 'heatmap' ? 'active' : ''}" data-stab="heatmap">打卡热力图</button>
    </div>

    ${
      viewState.subTab === 'charts'
        ? `
      <div class="nb-card" style="padding:12px 14px;">
        <div class="seg-control" style="margin-bottom:10px;">
          ${[
            { id: 'day', label: '日' },
            { id: 'week', label: '周' },
            { id: 'month', label: '月' },
            { id: 'year', label: '全年' }
          ]
            .map((t) => `<button class="seg-btn ${viewState.period === t.id ? 'active' : ''}" data-period="${t.id}">${t.label}</button>`)
            .join('')}
        </div>
        <div class="period-nav-row">
          <button class="btn btn-sm" id="btn-prev-period">‹ 上一周期</button>
          <strong style="font-size:14px;">${bounds.label}</strong>
          <button class="btn btn-sm" id="btn-next-period">下一周期 ›</button>
        </div>
      </div>

      <div class="stats-kpi-grid">
        <div class="nb-card stats-kpi">
          <div class="stats-kpi-label">总专注</div>
          <div class="stats-kpi-val">${formatMinutesToHours(totalMins)}<span>h</span></div>
        </div>
        <div class="nb-card stats-kpi">
          <div class="stats-kpi-label">学习天数</div>
          <div class="stats-kpi-val">${uniqueDays}<span>天</span></div>
        </div>
        <div class="nb-card stats-kpi">
          <div class="stats-kpi-label">日均专注</div>
          <div class="stats-kpi-val">${formatMinutesToHours(avgMins)}<span>h</span></div>
        </div>
      </div>

      <div class="nb-card">
        <div style="font-weight:700; font-size:14.5px; margin-bottom:10px;">各科时间占比</div>
        <div class="donut-layout">
          ${buildDonutSvg(bySubject, totalMins)}
          <div class="donut-legend">
            ${SUBJECTS.map((subj) => {
              const mins = bySubject[subj.id] || 0;
              const pct = totalMins > 0 ? Math.round((mins / totalMins) * 100) : 0;
              return `
                <div class="donut-legend-row">
                  <span class="legend-dot" style="background:${SUBJECT_COLORS[subj.id]};"></span>
                  <span style="font-weight:600; flex:1;">${subj.shortName}</span>
                  <span style="font-size:12px; color:var(--ink-muted);">${formatMinutesToHours(mins)}h</span>
                  <strong style="width:34px; text-align:right; font-size:12px;">${pct}%</strong>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>

      <div class="nb-card">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
          <strong style="font-size:14.5px;">${periodTitleMap[viewState.period]}</strong>
          <span style="font-size:11px; color:var(--ink-muted);">峰值 ${formatMinutesToHours(maxBucket)}h</span>
        </div>
        <div class="bar-chart ${viewState.period === 'month' ? 'dense' : ''}">
          ${buckets
            .map((b) => {
              const hPct = Math.round((b.total / maxBucket) * 100);
              const segs = SUBJECTS.map((subj) => {
                const m = b.bySubj[subj.id] || 0;
                if (m <= 0 || b.total <= 0) return '';
                return `<div style="height:${(m / b.total) * 100}%; background:${SUBJECT_COLORS[subj.id]}; width:100%;"></div>`;
              }).join('');
              return `
                <div class="bar-col" title="${b.fullLabel || b.label}：${formatMinutesToHours(b.total)}h">
                  <div class="bar-val">${b.total > 0 && viewState.period !== 'month' ? formatMinutesToHours(b.total) : ''}</div>
                  <div class="bar-stack-wrap"><div class="bar-stack" style="height:${Math.max(b.total > 0 ? 4 : 0, hPct)}%;">${segs}</div></div>
                  <div class="bar-label">${b.label}</div>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>

      <div class="nb-card">
        ${buildPeakHoursHtml(periodSessions.length > 0 ? periodSessions : allSessions)}
      </div>
    `
        : viewState.subTab === 'timeline'
        ? `
      <div class="nb-card" style="padding:12px 14px;">
        <div class="period-nav-row" style="margin-top:0;">
          <button class="btn btn-sm" id="btn-day-prev">‹ 前一天</button>
          <div style="text-align:center;">
            <strong style="font-size:14.5px;">${viewState.anchorDate}</strong>
            <div style="font-size:11px; color:var(--ink-muted);">当日共专注 ${formatMinutesToHours(dayTotal)} 小时</div>
          </div>
          <button class="btn btn-sm" id="btn-day-next">后一天 ›</button>
        </div>
      </div>
      <div class="nb-card">
        ${buildTimelineHtml(viewState.anchorDate, dayTimeline)}
      </div>
    `
        : `
      <div class="nb-card">
        ${buildHeatmapHtml(viewState.anchorDate, allSessions)}
      </div>
      <div class="nb-card">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
          <strong style="font-size:14px;">${viewState.anchorDate} 时间轴</strong>
          <span class="badge">${formatMinutesToHours(dayTotal)} 小时</span>
        </div>
        ${buildTimelineHtml(viewState.anchorDate, dayTimeline)}
      </div>
    `
    }
  `;

  container.querySelectorAll('[data-stab]').forEach((el) => {
    el.onclick = () => {
      viewState.subTab = el.dataset.stab;
      renderStats(container, ctx);
    };
  });

  container.querySelectorAll('[data-period]').forEach((el) => {
    el.onclick = () => {
      viewState.period = el.dataset.period;
      renderStats(container, ctx);
    };
  });

  container.querySelector('#btn-prev-period')?.addEventListener('click', () => {
    shiftAnchor(-1);
    renderStats(container, ctx);
  });
  container.querySelector('#btn-next-period')?.addEventListener('click', () => {
    shiftAnchor(1);
    renderStats(container, ctx);
  });
  container.querySelector('#btn-day-prev')?.addEventListener('click', () => {
    shiftAnchor(-1, 'day');
    renderStats(container, ctx);
  });
  container.querySelector('#btn-day-next')?.addEventListener('click', () => {
    shiftAnchor(1, 'day');
    renderStats(container, ctx);
  });
  container.querySelector('#btn-hm-prev')?.addEventListener('click', () => {
    shiftAnchor(-1, 'month');
    renderStats(container, ctx);
  });
  container.querySelector('#btn-hm-next')?.addEventListener('click', () => {
    shiftAnchor(1, 'month');
    renderStats(container, ctx);
  });

  container.querySelectorAll('[data-hm-date]').forEach((el) => {
    el.onclick = () => {
      viewState.anchorDate = el.dataset.hmDate;
      renderStats(container, ctx);
    };
  });
}

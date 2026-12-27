import { ICONS } from '../icons.js';
import {
  computeEstimates,
  daysBetween,
  escapeHtml,
  formatMinutesToHours,
  getStageInfo,
  getWeekRange,
  todayStr
} from '../utils.js';

export function renderOverview(container, ctx) {
  const { state, theme, navigate } = ctx;
  const today = todayStr();
  const daysLeft = Math.max(0, daysBetween(today, state.settings.examDate));
  const totalSpan = Math.max(1, daysBetween(state.settings.startDate, state.settings.examDate));
  const elapsed = Math.max(0, totalSpan - daysLeft);
  const progressPct = Math.min(100, Math.max(2, Math.round((elapsed / totalSpan) * 100)));
  const stage = getStageInfo(daysLeft);

  const todayMins = state.focusSessions
    .filter((s) => s.date === today)
    .reduce((sum, s) => sum + (s.minutes || 0), 0);
  const todayGoalH = (state.settings.dailyGoalMinutes / 60).toFixed(1);
  const todayGoalPct = Math.min(100, Math.round((todayMins / Math.max(1, state.settings.dailyGoalMinutes)) * 100));

  const week = getWeekRange();
  const weekMins = state.focusSessions
    .filter((s) => s.date >= week.start && s.date <= week.end)
    .reduce((sum, s) => sum + (s.minutes || 0), 0);

  const todayTodos = state.todos.filter((t) => !t.done && (!t.date || t.date === today));
  const unmasteredMistakes = state.mistakes.filter((m) => !m.mastered);
  const est = computeEstimates(state.masteryMap, state.settings.targets);
  const customBgStyle = state.settings.customBg
    ? `style="background-image: url('${state.settings.customBg}')"`
    : '';

  container.innerHTML = `
    <section class="hero-banner ${state.settings.customBg ? 'has-custom-bg' : ''}" ${customBgStyle}>
      ${theme.emblemUrl ? `<img src="${theme.emblemUrl}" class="hero-watermark" alt="" aria-hidden="true" />` : ''}
      <div class="hero-top">
        <div class="hero-school-info">
          <div class="hero-crest ${theme.emblemUrl ? 'has-img' : ''}">
            ${theme.emblemUrl ? `<img src="${theme.emblemUrl}" class="emblem-img" alt="${theme.name}校徽" />` : theme.shortName}
          </div>
          <div>
            <div class="hero-school-name">${theme.name}</div>
            <div class="hero-motto">${theme.motto}</div>
          </div>
        </div>
        <div class="hero-stamp">${theme.stampTop} · ${theme.stampBottom}</div>
      </div>

      <div class="hero-mid">
        <div>
          <div class="hero-countdown-label">距离考研初试 · ${state.settings.examDate}</div>
          <div>
            <span class="hero-days-num">${daysLeft}</span>
            <span class="hero-days-unit">天</span>
          </div>
        </div>
        <div class="hero-actions" style="margin-top:0;">
          <button class="hero-pill-btn" data-action="view-plan">备考规划</button>
          <button class="hero-pill-btn ghost" data-action="switch-school">主题</button>
        </div>
      </div>

      <div class="hero-progress-bar">
        <div class="hero-progress-fill" style="width:${progressPct}%"></div>
      </div>
      <div class="hero-stage-row">
        <span>${stage.name}</span>
        <span>${stage.nextMilestone}</span>
      </div>
    </section>

    <!-- Primary Daily Focus Strip -->
    <div class="nb-card theme-solid clickable focus-cta-card" data-go="focus">
      ${theme.emblemUrl ? `<img src="${theme.emblemUrl}" class="dash-card-watermark" alt="" aria-hidden="true" />` : ''}
      <div style="flex:1; min-width:0; padding-right:12px;">
        <div style="font-size:12px; opacity:0.84; font-weight:600;">今日专注 · 目标 ${todayGoalH} 小时</div>
        <div style="display:flex; align-items:baseline; gap:6px; margin-top:2px;">
          <span style="font-size:28px; font-weight:800; line-height:1.1; font-variant-numeric:tabular-nums;">${formatMinutesToHours(todayMins)}</span>
          <span style="font-size:13px; opacity:0.86;">小时 (${todayGoalPct}%)</span>
        </div>
      </div>
      <div class="focus-cta-btn" aria-label="开始专注">${ICONS.play}</div>
    </div>

    <!-- Clean 2x2 Bento Grid -->
    <div class="dash-grid">
      <div class="nb-card dash-card clickable" data-go="today">
        <div class="dash-card-head">
          <span class="dash-card-title">今日待办</span>
          <span class="dash-card-icon">${ICONS.list}</span>
        </div>
        <div class="dash-metric">
          <span class="dash-metric-big">${todayTodos.length}</span>
          <span class="dash-metric-sub">项待完成</span>
        </div>
        <div class="dash-foot">${todayTodos.length > 0 ? escapeHtml(todayTodos[0].text) : '轻装上阵，添加今日任务'}</div>
      </div>

      <div class="nb-card dash-card clickable" data-go="progress">
        <div class="dash-card-head">
          <span class="dash-card-title">预估总分</span>
          <span class="dash-card-icon">${ICONS.target}</span>
        </div>
        <div class="dash-metric">
          <span class="dash-metric-big">${est.totalEst}</span>
          <span class="dash-metric-sub">/ ${est.totalTarget}</span>
        </div>
        <div class="dash-foot">431 ${est.perSubject.finance431.estimated} · 数三 ${est.perSubject.math3.estimated}</div>
      </div>

      <div class="nb-card dash-card clickable" data-go="mistakes">
        <div class="dash-card-head">
          <span class="dash-card-title">错题本</span>
          <span class="dash-card-icon">${ICONS.book}</span>
        </div>
        <div class="dash-metric">
          <span class="dash-metric-big">${unmasteredMistakes.length}</span>
          <span class="dash-metric-sub">道待攻克</span>
        </div>
        <div class="dash-foot">拍照录题 · A4 导出打印</div>
      </div>

      <div class="nb-card dash-card clickable" data-go="stats">
        <div class="dash-card-head">
          <span class="dash-card-title">数据复盘</span>
          <span class="dash-card-icon">${ICONS.report}</span>
        </div>
        <div class="dash-metric">
          <span class="dash-metric-big">${formatMinutesToHours(weekMins)}</span>
          <span class="dash-metric-sub">h / 本周</span>
        </div>
        <div class="dash-foot">时间轴 · 饼图 · 热力图</div>
      </div>
    </div>
  `;

  container.querySelector('[data-action="switch-school"]').onclick = () => navigate('settings');
  container.querySelector('[data-action="view-plan"]').onclick = () => navigate('plan');
  container.querySelectorAll('[data-go]').forEach((el) => {
    el.onclick = () => navigate(el.dataset.go);
  });
}

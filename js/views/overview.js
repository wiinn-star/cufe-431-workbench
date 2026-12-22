import { DAILY_QUOTES } from '../data/themes.js';
import { ICONS } from '../icons.js';
import {
  computeEstimates,
  daysBetween,
  formatMinutesToHours,
  getGreeting,
  getStageInfo,
  getWeekRange,
  todayStr
} from '../utils.js';

export function renderOverview(container, ctx) {
  const { state, theme, navigate, openModal, showToast } = ctx;
  const today = todayStr();
  const daysLeft = Math.max(0, daysBetween(today, state.settings.examDate));
  const totalSpan = Math.max(1, daysBetween(state.settings.startDate, state.settings.examDate));
  const elapsed = Math.max(0, totalSpan - daysLeft);
  const progressPct = Math.min(100, Math.max(2, Math.round((elapsed / totalSpan) * 100)));
  const stage = getStageInfo(daysLeft);

  const todayMins = state.focusSessions
    .filter((s) => s.date === today)
    .reduce((sum, s) => sum + (s.minutes || 0), 0);
  const todayPomodoros = state.focusSessions.filter((s) => s.date === today && s.mode !== 'stopwatch').length;

  const week = getWeekRange();
  const weekMins = state.focusSessions
    .filter((s) => s.date >= week.start && s.date <= week.end)
    .reduce((sum, s) => sum + (s.minutes || 0), 0);

  const todayTodos = state.todos.filter((t) => !t.done && (!t.date || t.date === today));
  const unmasteredMistakes = state.mistakes.filter((m) => !m.mastered);
  const weekMistakes = state.mistakes.filter((m) => m.date >= week.start && m.date <= week.end);

  const est = computeEstimates(state.masteryMap, state.settings.targets);
  const gap = Math.max(0, est.totalTarget - est.totalEst);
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
            <div class="hero-school-en">${theme.enName}</div>
          </div>
        </div>
        <div class="hero-stamp">
          <span>${theme.stampTop}</span>
          <span>${theme.stampBottom}</span>
        </div>
      </div>

      <div class="hero-motto">${theme.motto}</div>
      ${theme.campusTag ? `<div class="hero-campus-tag">✦ ${theme.campusTag}</div>` : ''}

      <div class="hero-countdown-row">
        <div class="hero-countdown-label">距离考研初试 · ${state.settings.examDate}</div>
        <div class="hero-days">
          <span class="hero-days-num">${daysLeft}</span>
          <span class="hero-days-unit">天</span>
        </div>
      </div>

      <div class="hero-stage-row">
        <span>${stage.name}</span>
        <span>${stage.nextMilestone}</span>
      </div>
      <div class="hero-progress-bar">
        <div class="hero-progress-fill" style="width:${progressPct}%"></div>
      </div>

      <div class="hero-actions">
        <button class="hero-pill-btn" data-action="switch-school">换学校</button>
        <button class="hero-pill-btn ghost" data-action="view-plan">看规划</button>
        <button class="hero-pill-btn ghost" data-action="daily-quote">今日一句</button>
      </div>
    </section>

    <div class="greeting-block">
      <div class="greeting-main">${getGreeting()}</div>
      <div class="greeting-sub">${todayMins === 0 ? '还没开始？先来一个番茄 ↓' : `今日已专注 ${formatMinutesToHours(todayMins)} 小时，继续保持！`}</div>
    </div>

    <div class="dash-grid">
      <div class="nb-card dash-card theme-solid clickable" data-go="focus">
        ${theme.emblemUrl ? `<img src="${theme.emblemUrl}" class="dash-card-watermark" alt="" aria-hidden="true" />` : ''}
        <div class="dash-card-head">
          <span class="dash-card-title">开始专注</span>
          <span class="dash-card-icon">${ICONS.play}</span>
        </div>
        <div class="dash-metric">
          <span class="dash-metric-big">${formatMinutesToHours(todayMins)}</span>
          <span class="dash-metric-sub">小时</span>
        </div>
        <div class="dash-foot">今日目标 ${(state.settings.dailyGoalMinutes / 60).toFixed(1)} 小时 · ${todayPomodoros} 个番茄</div>
      </div>

      <div class="nb-card dash-card clickable" data-go="today">
        <div class="dash-card-head">
          <span class="dash-card-title">今天</span>
          <span class="dash-card-icon">${ICONS.list}</span>
        </div>
        <div class="dash-metric">
          <span class="dash-metric-big">${todayTodos.length}</span>
          <span class="dash-metric-sub">项待办</span>
        </div>
        <div class="dash-foot">${todayTodos.length > 0 ? '下一项：' + todayTodos[0].text : '点进去一键添加待办'}</div>
      </div>

      <div class="nb-card dash-card clickable" data-go="progress">
        <div class="dash-card-head">
          <span class="dash-card-title">预估分</span>
          <span class="dash-card-icon">${ICONS.target}</span>
        </div>
        <div class="dash-metric">
          <span class="dash-metric-big">${est.totalEst}</span>
          <span class="dash-metric-sub">/ ${est.totalTarget}</span>
        </div>
        <div class="dash-foot">还差 ${gap} 分 · 431 ${est.perSubject.finance431.estimated} · 数三 ${est.perSubject.math3.estimated}</div>
      </div>

      <div class="nb-card dash-card clickable" data-go="mistakes">
        <div class="dash-card-head">
          <span class="dash-card-title">错题本</span>
          <span class="dash-card-icon">${ICONS.book}</span>
        </div>
        <div class="dash-metric">
          <span class="dash-metric-big">${unmasteredMistakes.length}</span>
          <span class="dash-metric-sub">道未弄懂</span>
        </div>
        <div class="dash-foot">本周新增 ${weekMistakes.length} 道 · 支持导PDF</div>
      </div>

      <div class="nb-card dash-card clickable" data-go="report">
        <div class="dash-card-head">
          <span class="dash-card-title">本周周报</span>
          <span class="dash-card-icon">${ICONS.report}</span>
        </div>
        <div class="dash-metric">
          <span class="dash-metric-big">${formatMinutesToHours(weekMins)}</span>
          <span class="dash-metric-sub">小时</span>
        </div>
        <div class="dash-foot">${week.label} · 可复制复盘</div>
      </div>

      <div class="nb-card dash-card clickable" data-go="progress-kp">
        <div class="dash-card-head">
          <span class="dash-card-title">知识库</span>
          <span class="dash-card-icon">${ICONS.knowledge}</span>
        </div>
        <div class="dash-metric">
          <span class="dash-metric-big">${est.totalLearned}</span>
          <span class="dash-metric-sub">/ ${est.totalPoints} 学过</span>
        </div>
        <div class="dash-foot">点一下就能标记掌握程度</div>
      </div>
    </div>
  `;

  container.querySelector('[data-action="switch-school"]').onclick = () => navigate('settings');
  container.querySelector('[data-action="view-plan"]').onclick = () => navigate('plan');
  container.querySelector('[data-action="daily-quote"]').onclick = () => {
    const q = DAILY_QUOTES[Math.floor(Math.random() * DAILY_QUOTES.length)];
    showToast(q);
  };

  container.querySelectorAll('[data-go]').forEach((el) => {
    el.onclick = () => {
      const target = el.dataset.go;
      if (target === 'progress-kp') {
        navigate('progress', { scrollToKp: true });
      } else {
        navigate(target);
      }
    };
  });
}

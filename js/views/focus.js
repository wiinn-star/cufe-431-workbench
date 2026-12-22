import { SUBJECTS } from '../data/syllabus.js';
import { db } from '../db.js';
import { ICONS } from '../icons.js';
import { todayStr, uid } from '../utils.js';

const MODES = [
  { id: 'p25', label: '番茄 25', minutes: 25 },
  { id: 'p45', label: '45 分钟', minutes: 45 },
  { id: 'p60', label: '60 分钟', minutes: 60 },
  { id: 'stopwatch', label: '正计时', minutes: 0 }
];

const timerState = {
  mode: 'p25',
  subjectId: 'finance431',
  taskTitle: '',
  startedAt: null,
  running: false,
  remainingSec: 25 * 60,
  elapsedSec: 0,
  intervalId: null,
  immersive: false
};

function formatClock(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export function renderFocus(container, ctx, opts = {}) {
  if (opts.subjectId && !timerState.running) timerState.subjectId = opts.subjectId;
  if (opts.taskTitle && !timerState.running) timerState.taskTitle = opts.taskTitle;
  const { state, refresh, showToast, navigate } = ctx;
  const today = todayStr();
  const todaySessions = state.focusSessions.filter((s) => s.date === today);
  const todayMins = todaySessions.reduce((sum, s) => sum + (s.minutes || 0), 0);
  const todayPomos = todaySessions.filter((s) => s.mode !== 'stopwatch').length;

  const displaySec = timerState.mode === 'stopwatch' ? timerState.elapsedSec : timerState.remainingSec;

  container.innerHTML = `
    <div class="focus-screen">
      ${ctx.theme.emblemUrl ? `<img src="${ctx.theme.emblemUrl}" class="focus-watermark" alt="" aria-hidden="true" />` : ''}
      ${
        timerState.immersive
          ? ''
          : `
        <div class="focus-pill-row">
          ${MODES.map(
            (m) => `<button class="focus-pill ${timerState.mode === m.id ? 'active' : ''}" data-mode="${m.id}">${m.label}</button>`
          ).join('')}
        </div>
        <div class="focus-pill-row">
          ${SUBJECTS.map(
            (s) => `<button class="focus-pill ${timerState.subjectId === s.id ? 'active' : ''}" data-subj="${s.id}">${s.shortName}</button>`
          ).join('')}
        </div>
        <div style="width:100%; max-width:300px; margin-bottom:4px;">
          <input id="focus-task-input" class="focus-task-input" placeholder="本次专注内容（可选，会记入时间轴）" value="${timerState.taskTitle.replace(/"/g, '&quot;')}" />
        </div>
      `
      }

      <div class="focus-dial">
        <div class="focus-time" id="focus-clock">${formatClock(displaySec)}</div>
        <div class="focus-status" id="focus-status">
          ${timerState.running ? '专注进行中…' : timerState.elapsedSec > 0 ? '已暂停' : '准备开始'}
        </div>
      </div>

      <div class="focus-controls">
        <button class="focus-sub-btn" id="btn-focus-reset" title="重置">重置</button>
        <button class="focus-play-btn" id="btn-focus-toggle" aria-label="开始或暂停">
          ${timerState.running ? ICONS.pause : ICONS.play}
        </button>
        <button class="focus-sub-btn" id="btn-focus-finish" title="结束并保存">完成</button>
      </div>

      <div style="margin-top:22px; font-size:13px; opacity:0.88;">
        今日 ${todayPomos} 个番茄 · 专注 ${todayMins} 分钟
      </div>

      <div class="focus-pill-row" style="margin-top:16px;">
        <button class="focus-pill" id="btn-toggle-immersive">${timerState.immersive ? '退出沉浸' : '沉浸模式'}</button>
        <button class="focus-pill" id="btn-focus-today">今日待办</button>
        <button class="focus-pill" id="btn-focus-stats">专注统计</button>
      </div>
    </div>
  `;

  const saveSession = async (mins) => {
    const validMins = Math.max(1, Math.round(mins));
    const endedAt = Date.now();
    const startedAt = timerState.startedAt || endedAt - validMins * 60000;
    await db.put('focusSessions', {
      id: uid('focus'),
      subjectId: timerState.subjectId,
      taskTitle: timerState.taskTitle.trim(),
      minutes: validMins,
      mode: timerState.mode,
      date: todayStr(),
      startedAt,
      endedAt,
      createdAt: endedAt
    });
    timerState.startedAt = null;
    showToast(`太棒了！已记录 ${validMins} 分钟专注`);
    await refresh();
  };

  const stopInterval = () => {
    if (timerState.intervalId) {
      clearInterval(timerState.intervalId);
      timerState.intervalId = null;
    }
    timerState.running = false;
  };

  const resetTimer = () => {
    stopInterval();
    const modeObj = MODES.find((m) => m.id === timerState.mode);
    timerState.remainingSec = (modeObj?.minutes || 0) * 60;
    timerState.elapsedSec = 0;
    timerState.startedAt = null;
  };

  container.querySelector('#focus-task-input')?.addEventListener('input', (e) => {
    timerState.taskTitle = e.target.value;
  });

  container.querySelectorAll('[data-mode]').forEach((el) => {
    el.onclick = () => {
      if (timerState.running) return showToast('请先暂停计时再切换模式');
      timerState.mode = el.dataset.mode;
      resetTimer();
      renderFocus(container, ctx);
    };
  });

  container.querySelectorAll('[data-subj]').forEach((el) => {
    el.onclick = () => {
      timerState.subjectId = el.dataset.subj;
      renderFocus(container, ctx);
    };
  });

  container.querySelector('#btn-focus-toggle').onclick = () => {
    if (timerState.running) {
      stopInterval();
      renderFocus(container, ctx);
      return;
    }
    timerState.running = true;
    if (!timerState.startedAt) timerState.startedAt = Date.now();
    timerState.intervalId = setInterval(async () => {
      timerState.elapsedSec += 1;
      if (timerState.mode !== 'stopwatch') {
        timerState.remainingSec = Math.max(0, timerState.remainingSec - 1);
      }
      const clockEl = document.getElementById('focus-clock');
      if (clockEl) {
        clockEl.textContent = formatClock(
          timerState.mode === 'stopwatch' ? timerState.elapsedSec : timerState.remainingSec
        );
      }
      if (timerState.mode !== 'stopwatch' && timerState.remainingSec <= 0) {
        const mins = timerState.elapsedSec / 60;
        resetTimer();
        await saveSession(mins);
      }
    }, 1000);
    renderFocus(container, ctx);
  };

  container.querySelector('#btn-focus-reset').onclick = () => {
    resetTimer();
    renderFocus(container, ctx);
  };

  container.querySelector('#btn-focus-finish').onclick = async () => {
    if (timerState.elapsedSec < 30) {
      return showToast('至少专注 30 秒以上再保存哦');
    }
    const mins = timerState.elapsedSec / 60;
    resetTimer();
    await saveSession(mins);
  };

  container.querySelector('#btn-toggle-immersive').onclick = () => {
    timerState.immersive = !timerState.immersive;
    renderFocus(container, ctx);
  };

  container.querySelector('#btn-focus-today').onclick = () => navigate('today');
  container.querySelector('#btn-focus-stats').onclick = () => navigate('stats');
}

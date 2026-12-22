import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.js';
import { db } from '../db.js';
import { calcStreak, escapeHtml, formatMinutesToHours, todayStr, uid } from '../utils.js';

let selectedSubject = 'finance431';
const QUICK_TAGS = [
  '+ 真题 1 套',
  '+ 错题重做 5 道',
  '+ 431 名词解释 5 个',
  '+ 公司理财计算 3 道',
  '+ 数三计算 10 道'
];

export function renderToday(container, ctx) {
  const { state, refresh, showToast } = ctx;
  const today = todayStr();
  const dateObj = new Date();
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const dateLabel = `${dateObj.getMonth() + 1} 月 ${dateObj.getDate()} 日 ${weekdays[dateObj.getDay()]}`;

  const todayFocusMins = state.focusSessions
    .filter((s) => s.date === today)
    .reduce((sum, s) => sum + (s.minutes || 0), 0);

  const todos = state.todos.filter((t) => !t.date || t.date === today);
  const pendingCount = todos.filter((t) => !t.done).length;
  const reviewMistakes = state.mistakes.filter((m) => !m.mastered).slice(0, 5);

  container.innerHTML = `
    <div class="page-header-row">
      <div>
        <h1 class="page-title">今天</h1>
        <div class="page-subtitle">${dateLabel} · 待办 ${pendingCount} · 复习 ${reviewMistakes.length} · 专注 ${formatMinutesToHours(todayFocusMins)} h</div>
      </div>
    </div>

    <div class="checkin-grid">
      ${state.settings.checkins
        .map((c) => {
          const done = c.dates.includes(today);
          const streak = calcStreak(c.dates);
          return `
            <div class="nb-card checkin-card ${done ? 'done' : ''}" data-checkin="${c.id}">
              <div class="checkin-circle">${done ? '✓' : ''}</div>
              <div>
                <div style="font-weight:800; font-size:15px;">${escapeHtml(c.title)}</div>
                <div style="font-size:11.5px; color:var(--ink-muted);">连续 ${streak} 天 · 累计 ${c.dates.length} 天</div>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>

    <div class="nb-card">
      <div class="page-header-row" style="margin-bottom:8px;">
        <span style="font-weight:800; font-size:16px;">待办</span>
        <span style="font-size:12px; color:var(--ink-muted);">已完成 ${todos.length - pendingCount}/${todos.length}</span>
      </div>

      <div id="todo-list">
        ${
          todos.length === 0
            ? `<div class="empty-hand">今天还没有待办。写下第一件要做的事。</div>`
            : todos
                .map(
                  (t) => `
                <div class="todo-item ${t.done ? 'done' : ''}">
                  <button class="todo-check" data-toggle-todo="${t.id}">${t.done ? '✓' : ''}</button>
                  <div class="todo-text" style="flex:1; font-size:14px;">
                    <span class="todo-tag">${SUBJECT_MAP[t.subjectId]?.shortName || '通用'}</span>${escapeHtml(t.text)}
                  </div>
                  ${!t.done ? `<button class="btn btn-sm" data-focus-todo="${t.id}" style="padding:2px 8px; font-size:11.5px; flex-shrink:0;" title="以此待办开始专注">▶</button>` : ''}
                  <button class="todo-del" data-del-todo="${t.id}" aria-label="删除">✕</button>
                </div>
              `
                )
                .join('')
        }
      </div>

      <div class="pill-row" style="margin-top:12px;">
        ${SUBJECTS.map(
          (s) => `
          <button class="pill ${selectedSubject === s.id ? 'active' : ''}" data-subj="${s.id}">${s.shortName}</button>
        `
        ).join('')}
      </div>

      <div class="pill-row" style="margin-top:8px;">
        ${QUICK_TAGS.map((tag) => `<button class="pill" data-quick-tag="${tag}">${tag}</button>`).join('')}
      </div>

      <div style="display:flex; gap:8px; margin-top:10px;">
        <input type="text" id="input-todo" class="input" placeholder="或者自己写一条" />
        <button class="btn btn-primary" id="btn-add-todo" style="flex-shrink:0;">添加</button>
      </div>
    </div>

    <div class="nb-card">
      <div class="page-header-row" style="margin-bottom:6px;">
        <span style="font-weight:800; font-size:16px;">今日错题复习 (${reviewMistakes.length})</span>
        <button class="btn btn-sm" id="btn-go-mistakes">去错题本</button>
      </div>
      ${
        reviewMistakes.length === 0
          ? `<div class="empty-hand">今天的复习做完了 ✓</div>`
          : reviewMistakes
              .map(
                (m) => `
            <div class="todo-item">
              <div style="flex:1; font-size:13.5px;">
                <span class="todo-tag">${SUBJECT_MAP[m.subjectId]?.shortName || ''}</span>
                <strong>${escapeHtml(m.title || '未命名错题')}</strong>
                <div style="font-size:12px; color:var(--ink-muted); margin-top:2px;">错因：${escapeHtml(m.reason || '待补充')}</div>
              </div>
              <button class="btn btn-sm" data-mark-mastered="${m.id}">已弄懂</button>
            </div>
          `
              )
              .join('')
      }
    </div>

    <div class="nb-card">
      <div style="font-weight:800; font-size:15px; margin-bottom:10px;">补录专注时间（同步记入时间轴）</div>
      <div style="display:grid; grid-template-columns: 1fr 90px; gap:8px; margin-bottom:8px;">
        <select id="manual-subj" class="select">
          ${SUBJECTS.map((s) => `<option value="${s.id}">${s.name}</option>`).join('')}
        </select>
        <input type="number" id="manual-mins" class="input" value="45" min="5" max="600" placeholder="分钟" />
      </div>
      <div style="display:grid; grid-template-columns: 112px 1fr auto; gap:8px; align-items:center;">
        <input type="time" id="manual-start" class="input" title="开始时间（可选）" />
        <input type="text" id="manual-note" class="input" placeholder="学习内容（可选，如 1000题）" />
        <button class="btn btn-primary" id="btn-manual-log">补录</button>
      </div>
    </div>
  `;

  // Check-ins
  container.querySelectorAll('[data-checkin]').forEach((el) => {
    el.onclick = async () => {
      const id = el.dataset.checkin;
      const next = structuredClone(state.settings);
      const item = next.checkins.find((c) => c.id === id);
      if (!item) return;
      if (item.dates.includes(today)) {
        item.dates = item.dates.filter((d) => d !== today);
      } else {
        item.dates.push(today);
        showToast(`「${item.title}」打卡成功！`);
      }
      await db.saveSettings(next);
      await refresh();
    };
  });

  // Subject select
  container.querySelectorAll('[data-subj]').forEach((el) => {
    el.onclick = () => {
      selectedSubject = el.dataset.subj;
      renderToday(container, ctx);
    };
  });

  const addTodo = async (text) => {
    const clean = text.trim();
    if (!clean) return;
    await db.put('todos', {
      id: uid('todo'),
      subjectId: selectedSubject,
      text: clean,
      done: false,
      date: today,
      createdAt: Date.now()
    });
    await refresh();
  };

  container.querySelectorAll('[data-quick-tag]').forEach((el) => {
    el.onclick = () => addTodo(el.dataset.quickTag.replace(/^\+\s*/, ''));
  });

  const inputEl = container.querySelector('#input-todo');
  container.querySelector('#btn-add-todo').onclick = () => addTodo(inputEl.value);
  inputEl.onkeydown = (e) => {
    if (e.key === 'Enter') addTodo(inputEl.value);
  };

  container.querySelectorAll('[data-toggle-todo]').forEach((el) => {
    el.onclick = async () => {
      const item = state.todos.find((t) => t.id === el.dataset.toggleTodo);
      if (!item) return;
      await db.put('todos', { ...item, done: !item.done });
      await refresh();
    };
  });

  container.querySelectorAll('[data-focus-todo]').forEach((el) => {
    el.onclick = () => {
      const item = state.todos.find((t) => t.id === el.dataset.focusTodo);
      if (!item) return;
      ctx.navigate('focus', { subjectId: item.subjectId, taskTitle: item.text });
    };
  });

  container.querySelectorAll('[data-del-todo]').forEach((el) => {
    el.onclick = async () => {
      await db.delete('todos', el.dataset.delTodo);
      await refresh();
    };
  });

  container.querySelector('#btn-go-mistakes').onclick = () => ctx.navigate('mistakes');

  container.querySelectorAll('[data-mark-mastered]').forEach((el) => {
    el.onclick = async () => {
      const m = state.mistakes.find((x) => x.id === el.dataset.markMastered);
      if (!m) return;
      await db.put('mistakes', { ...m, mastered: true });
      showToast('已标记为弄懂！');
      await refresh();
    };
  });

  container.querySelector('#btn-manual-log').onclick = async () => {
    const subjId = container.querySelector('#manual-subj').value;
    const mins = parseInt(container.querySelector('#manual-mins').value, 10);
    const startClock = container.querySelector('#manual-start').value;
    const note = container.querySelector('#manual-note').value.trim();
    if (!mins || mins <= 0) return showToast('请输入有效分钟数');

    let endedAt = Date.now();
    let startedAt = endedAt - mins * 60000;
    if (startClock) {
      const [hh, mm] = startClock.split(':').map(Number);
      const d = new Date();
      d.setHours(hh, mm, 0, 0);
      startedAt = d.getTime();
      endedAt = startedAt + mins * 60000;
    }

    await db.put('focusSessions', {
      id: uid('focus'),
      subjectId: subjId,
      taskTitle: note || '补录专注学习',
      minutes: mins,
      mode: 'manual',
      date: today,
      startedAt,
      endedAt,
      createdAt: Date.now()
    });
    showToast(`已补录 ${mins} 分钟专注记录`);
    await refresh();
  };
}

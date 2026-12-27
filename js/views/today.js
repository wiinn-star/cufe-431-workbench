import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.js';
import { db } from '../db.js';
import { calcStreak, escapeHtml, formatMinutesToHours, todayStr, uid } from '../utils.js';

let selectedSubject = 'finance431';
let filterSubj = 'all';
let showQuickTags = false;

const QUICK_TAGS = [
  '真题 1 套',
  '错题重做 5 道',
  '431 名词解释 5 个',
  '公司理财计算 3 道',
  '数三计算 10 道'
];

function openManualLogModal(ctx) {
  const { openModal, closeModal, refresh, showToast } = ctx;
  const today = todayStr();
  openModal(`
    <h3 style="margin:0 0 12px;">补录专注时间</h3>
    <div class="field-group">
      <label class="field-label">科目</label>
      <select id="m-subj" class="select">
        ${SUBJECTS.map((s) => `<option value="${s.id}">${s.name}</option>`).join('')}
      </select>
    </div>
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
      <div class="field-group">
        <label class="field-label">时长（分钟）</label>
        <input type="number" id="m-mins" class="input" value="45" min="5" max="600" />
      </div>
      <div class="field-group">
        <label class="field-label">开始时间（可选）</label>
        <input type="time" id="m-start" class="input" />
      </div>
    </div>
    <div class="field-group">
      <label class="field-label">学习内容（记入时间轴）</label>
      <input type="text" id="m-note" class="input" placeholder="例如：张宇30讲 / 金融学第18章" />
    </div>
    <div style="display:flex; gap:8px;">
      <button class="btn" id="m-cancel" style="flex:1;">取消</button>
      <button class="btn btn-primary" id="m-save" style="flex:1;">确认补录</button>
    </div>
  `);
  document.getElementById('m-cancel').onclick = closeModal;
  document.getElementById('m-save').onclick = async () => {
    const subjId = document.getElementById('m-subj').value;
    const mins = parseInt(document.getElementById('m-mins').value, 10);
    const startClock = document.getElementById('m-start').value;
    const note = document.getElementById('m-note').value.trim();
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
    closeModal();
    showToast(`已补录 ${mins} 分钟，已同步到时间轴`);
    await refresh();
  };
}

export function renderToday(container, ctx) {
  const { state, refresh, showToast } = ctx;
  const today = todayStr();
  const dateObj = new Date();
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const dateLabel = `${dateObj.getMonth() + 1}月${dateObj.getDate()}日 ${weekdays[dateObj.getDay()]}`;

  const todayFocusMins = state.focusSessions
    .filter((s) => s.date === today)
    .reduce((sum, s) => sum + (s.minutes || 0), 0);

  const allTodos = state.todos.filter((t) => !t.date || t.date === today);
  const todos = filterSubj === 'all' ? allTodos : allTodos.filter((t) => t.subjectId === filterSubj);
  const pendingCount = allTodos.filter((t) => !t.done).length;
  const reviewMistakes = state.mistakes.filter((m) => !m.mastered).slice(0, 3);

  container.innerHTML = `
    <div class="page-header-row">
      <div>
        <h1 class="page-title">今天</h1>
        <div class="page-subtitle">${dateLabel} · 已专注 ${formatMinutesToHours(todayFocusMins)}h · 剩余 ${pendingCount} 项</div>
      </div>
      <button class="btn btn-soft btn-sm" id="btn-open-manual">+ 补录专注</button>
    </div>

    <!-- Daily Habits -->
    <div class="checkin-grid">
      ${state.settings.checkins
        .map((c) => {
          const done = c.dates.includes(today);
          const streak = calcStreak(c.dates);
          return `
            <div class="nb-card checkin-card ${done ? 'done' : ''}" data-checkin="${c.id}">
              <div class="checkin-circle">${done ? '✓' : ''}</div>
              <div style="min-width:0;">
                <div style="font-weight:700; font-size:14px;">${escapeHtml(c.title)}</div>
                <div style="font-size:11px; color:var(--ink-muted);">连续 ${streak} 天</div>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>

    <!-- Today Tasks -->
    <div class="nb-card">
      <div class="pill-row" style="margin-bottom:10px;">
        <button class="pill ${filterSubj === 'all' ? 'active' : ''}" data-fsubj="all">全部 (${allTodos.length})</button>
        ${SUBJECTS.map(
          (s) => `<button class="pill ${filterSubj === s.id ? 'active' : ''}" data-fsubj="${s.id}">${s.shortName}</button>`
        ).join('')}
      </div>

      <div id="todo-list">
        ${
          todos.length === 0
            ? `<div class="empty-hand">暂无待办，在下方写下今天要攻克的任务</div>`
            : todos
                .map(
                  (t) => `
                <div class="todo-item ${t.done ? 'done' : ''}">
                  <button class="todo-check" data-toggle-todo="${t.id}">${t.done ? '✓' : ''}</button>
                  <div class="todo-text" style="flex:1; font-size:13.5px; min-width:0;">
                    <span class="todo-tag">${SUBJECT_MAP[t.subjectId]?.shortName || '通用'}</span>${escapeHtml(t.text)}
                  </div>
                  ${!t.done ? `<button class="btn btn-soft btn-sm" data-focus-todo="${t.id}" style="padding:3px 9px;" title="以此待办开始专注">▶</button>` : ''}
                  <button class="todo-del" data-del-todo="${t.id}" aria-label="删除">✕</button>
                </div>
              `
                )
                .join('')
        }
      </div>

      <!-- Compact Inline Add Bar -->
      <div style="margin-top:12px; padding-top:12px; border-top:1px solid var(--border);">
        <div style="display:flex; gap:6px; align-items:center;">
          <select id="add-todo-subj" class="select" style="width:78px; padding:8px 6px; font-size:12.5px; flex-shrink:0;">
            ${SUBJECTS.map((s) => `<option value="${s.id}" ${selectedSubject === s.id ? 'selected' : ''}>${s.shortName}</option>`).join('')}
          </select>
          <input type="text" id="input-todo" class="input" placeholder="添加新任务…" />
          <button class="btn btn-primary" id="btn-add-todo" style="flex-shrink:0; padding:8px 13px;">添加</button>
        </div>
        <div style="margin-top:8px;">
          <button class="btn btn-sm" id="btn-toggle-tags" style="border:none; background:transparent; color:var(--ink-muted); padding:2px 0;">
            ${showQuickTags ? '收起快捷模板 ▴' : '+ 快捷任务模板 ▾'}
          </button>
          ${
            showQuickTags
              ? `<div class="pill-row" style="margin-top:6px;">
                  ${QUICK_TAGS.map((tag) => `<button class="pill" data-quick-tag="${tag}">+ ${tag}</button>`).join('')}
                </div>`
              : ''
          }
        </div>
      </div>
    </div>

    ${
      reviewMistakes.length > 0
        ? `
      <div class="nb-card">
        <div class="page-header-row" style="margin-bottom:6px;">
          <span style="font-weight:700; font-size:14.5px;">待复习错题 (${reviewMistakes.length})</span>
          <button class="btn btn-sm" id="btn-go-mistakes">查看全部</button>
        </div>
        ${reviewMistakes
          .map(
            (m) => `
          <div class="todo-item">
            <div style="flex:1; font-size:13px; min-width:0;">
              <span class="todo-tag">${SUBJECT_MAP[m.subjectId]?.shortName || ''}</span>
              <strong>${escapeHtml(m.title || '未命名错题')}</strong>
            </div>
            <button class="btn btn-soft btn-sm" data-mark-mastered="${m.id}">已懂</button>
          </div>
        `
          )
          .join('')}
      </div>
    `
        : ''
    }
  `;

  container.querySelector('#btn-open-manual').onclick = () => openManualLogModal(ctx);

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
        showToast(`「${item.title}」打卡完成 ✓`);
      }
      await db.saveSettings(next);
      await refresh();
    };
  });

  container.querySelectorAll('[data-fsubj]').forEach((el) => {
    el.onclick = () => {
      filterSubj = el.dataset.fsubj;
      if (filterSubj !== 'all') selectedSubject = filterSubj;
      renderToday(container, ctx);
    };
  });

  container.querySelector('#add-todo-subj').onchange = (e) => {
    selectedSubject = e.target.value;
  };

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

  container.querySelector('#btn-toggle-tags').onclick = () => {
    showQuickTags = !showQuickTags;
    renderToday(container, ctx);
  };

  container.querySelectorAll('[data-quick-tag]').forEach((el) => {
    el.onclick = () => addTodo(el.dataset.quickTag);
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

  container.querySelector('#btn-go-mistakes')?.addEventListener('click', () => ctx.navigate('mistakes'));
  container.querySelectorAll('[data-mark-mastered]').forEach((el) => {
    el.onclick = async () => {
      const m = state.mistakes.find((x) => x.id === el.dataset.markMastered);
      if (!m) return;
      await db.put('mistakes', { ...m, mastered: true });
      showToast('已标记为弄懂 ✓');
      await refresh();
    };
  });
}

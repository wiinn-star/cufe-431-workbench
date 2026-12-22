import { CUFE_431_INSIGHTS, MATH3_PHASES, MATH3_RESOURCES } from '../data/plan.js';
import { db } from '../db.js';
import { escapeHtml, todayStr, uid } from '../utils.js';

let activeTab = 'math3'; // math3 | cufe431

export function renderPlan(container, ctx, opts = {}) {
  if (opts.tab) activeTab = opts.tab;
  const { state, refresh, showToast } = ctx;
  const checks = state.planChecks || {};

  // Compute Math 3 plan progress
  const allTasks = MATH3_PHASES.flatMap((p) => p.blocks.flatMap((b) => b.tasks));
  const doneCount = allTasks.filter((t) => checks[t.id]).length;
  const pct = allTasks.length ? Math.round((doneCount / allTasks.length) * 100) : 0;

  container.innerHTML = `
    <div class="page-header-row">
      <div>
        <h1 class="page-title">备考规划与考情</h1>
        <div class="page-subtitle">数三全年路线图 · 央财 431 近5年真题规律</div>
      </div>
    </div>

    <div class="pill-row" style="margin-bottom:12px;">
      <button class="pill ${activeTab === 'math3' ? 'active' : ''}" data-ptab="math3">数三全年规划 (${doneCount}/${allTasks.length})</button>
      <button class="pill ${activeTab === 'cufe431' ? 'active' : ''}" data-ptab="cufe431">中财 431 考情与高频</button>
    </div>

    ${
      activeTab === 'math3'
        ? `
      <div class="nb-card theme-solid">
        <div style="display:flex; justify-content:space-between; align-items:baseline;">
          <div style="font-weight:900; font-size:16px;">数三规划执行进度</div>
          <div style="font-size:22px; font-weight:900;">${pct}%</div>
        </div>
        <div class="hero-progress-bar" style="margin-top:8px;">
          <div class="hero-progress-fill" style="width:${pct}%"></div>
        </div>
        <div style="font-size:12px; opacity:0.88; margin-top:8px;">
          已完成 ${doneCount} / ${allTasks.length} 个阶段里程碑 · 点「+今日」可直接加入今日待办
        </div>
      </div>

      <div class="nb-card">
        <div style="font-weight:900; font-size:15.5px; margin-bottom:8px;">师资与资料清单</div>
        <div style="font-size:13px; line-height:1.7;">
          ${MATH3_RESOURCES.teachers
            .map((t) => `<div><span class="todo-tag">${t.part}</span><strong>${escapeHtml(t.detail)}</strong></div>`)
            .join('')}
        </div>
        <div style="margin-top:8px; padding-top:8px; border-top:1px dashed var(--border-soft);">
          <div style="font-size:12px; font-weight:700; color:var(--ink-muted); margin-bottom:5px;">核心习题册</div>
          <div class="pill-row">
            ${MATH3_RESOURCES.workbooks.map((w) => `<span class="badge">${escapeHtml(w)}</span>`).join('')}
          </div>
        </div>
        <div style="margin-top:8px; padding-top:8px; border-top:1px dashed var(--border-soft);">
          <div style="font-size:12px; font-weight:700; color:var(--ink-muted); margin-bottom:5px;">B站 / 辅助名师与UP主</div>
          <div class="pill-row">
            ${MATH3_RESOURCES.helpers.map((h) => `<span class="badge">${escapeHtml(h)}</span>`).join('')}
          </div>
        </div>
      </div>

      ${MATH3_PHASES.map(
        (phase) => `
        <div class="nb-card">
          <div style="font-weight:900; font-size:16px; color:var(--theme-primary);">${escapeHtml(phase.title)}</div>
          <div style="font-size:12px; color:var(--ink-muted); margin:2px 0 10px;">${escapeHtml(phase.subtitle)}</div>
          ${phase.blocks
            .map(
              (blk) => `
            <div style="margin-top:10px;">
              <div style="font-weight:800; font-size:13.5px; padding:4px 9px; background:var(--bg-soft); border-radius:8px; margin-bottom:4px;">
                ${escapeHtml(blk.name)}
              </div>
              ${blk.tasks
                .map((tk) => {
                  const done = !!checks[tk.id];
                  return `
                    <div class="todo-item ${done ? 'done' : ''}">
                      <button class="todo-check" data-check-plan="${tk.id}">${done ? '✓' : ''}</button>
                      <div class="todo-text" style="flex:1; font-size:13.5px; line-height:1.5;">${escapeHtml(tk.text)}</div>
                      <button class="btn btn-sm" data-send-today="${escapeHtml(tk.text)}" style="flex-shrink:0; font-size:11px; padding:3px 7px;">+今日</button>
                    </div>
                  `;
                })
                .join('')}
            </div>
          `
            )
            .join('')}
        </div>
      `
      ).join('')}
    `
        : `
      <div class="nb-card">
        <div style="font-weight:900; font-size:16px; margin-bottom:4px;">央财 431 试卷结构（满分 150 分）</div>
        <div style="font-size:12px; color:var(--ink-muted); margin-bottom:10px;">基于 2021–2025 近5年真题实测汇总 · 李健《金融学》+ 刘力《公司财务》</div>
        ${CUFE_431_INSIGHTS.paperStructure
          .map(
            (row) => `
          <div style="padding:8px 0; border-bottom:1px dashed var(--border-soft);">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <strong style="font-size:14px;">${row.type}</strong>
              <span style="font-size:13px; font-weight:800; color:var(--theme-primary);">${row.count} = ${row.total}</span>
            </div>
            <div style="font-size:12px; color:var(--ink-muted); margin-top:2px;">${row.note}</div>
          </div>
        `
          )
          .join('')}
      </div>

      <div class="nb-card">
        <div style="font-weight:900; font-size:16px; margin-bottom:8px;">近5年真题 TOP 高频核心规律</div>
        ${CUFE_431_INSIGHTS.topTrends
          .map(
            (tr) => `
          <div style="padding:10px 0; border-bottom:1px dashed var(--border-soft);">
            <div style="margin-bottom:4px;">
              <span class="badge badge-high">${escapeHtml(tr.tag)}</span>
            </div>
            <div style="font-weight:800; font-size:14.5px;">${escapeHtml(tr.title)}</div>
            <div style="font-size:12px; color:var(--ink-muted); margin-top:3px;">真题印证：${escapeHtml(tr.years)}</div>
          </div>
        `
          )
          .join('')}
        <button class="btn btn-primary btn-block" id="btn-go-431-kp" style="margin-top:12px;">去 431 知识库逐章打卡 →</button>
      </div>
    `
    }
  `;

  container.querySelectorAll('[data-ptab]').forEach((el) => {
    el.onclick = () => {
      activeTab = el.dataset.ptab;
      renderPlan(container, ctx);
    };
  });

  container.querySelectorAll('[data-check-plan]').forEach((el) => {
    el.onclick = async () => {
      const id = el.dataset.checkPlan;
      const next = { ...checks, [id]: !checks[id] };
      await db.savePlanChecks(next);
      await refresh();
    };
  });

  container.querySelectorAll('[data-send-today]').forEach((el) => {
    el.onclick = async () => {
      const text = el.dataset.sendToday;
      await db.put('todos', {
        id: uid('todo'),
        subjectId: 'math3',
        text,
        done: false,
        date: todayStr(),
        createdAt: Date.now()
      });
      showToast('已加入今日数三待办！');
      await refresh();
    };
  });

  container.querySelector('#btn-go-431-kp')?.addEventListener('click', () => {
    ctx.navigate('progress', { scrollToKp: true });
  });
}

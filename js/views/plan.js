import { CUFE_431_INSIGHTS, MATH3_PHASES, MATH3_RESOURCES } from '../data/plan.js';
import { db } from '../db.js';
import { escapeHtml, todayStr, uid } from '../utils.js';

let activeTab = 'math3'; // math3 | cufe431
let openPhaseId = 'm3_basic';
let showResources = false;

export function renderPlan(container, ctx, opts = {}) {
  if (opts.tab) activeTab = opts.tab;
  const { state, refresh, showToast } = ctx;
  const checks = state.planChecks || {};

  const allTasks = MATH3_PHASES.flatMap((p) => p.blocks.flatMap((b) => b.tasks));
  const doneCount = allTasks.filter((t) => checks[t.id]).length;
  const pct = allTasks.length ? Math.round((doneCount / allTasks.length) * 100) : 0;

  container.innerHTML = `
    <div class="page-header-row">
      <div>
        <h1 class="page-title">备考规划</h1>
        <div class="page-subtitle">数三全年路线图 · 央财 431 考情规律</div>
      </div>
    </div>

    <div class="seg-control">
      <button class="seg-btn ${activeTab === 'math3' ? 'active' : ''}" data-ptab="math3">数三规划 (${doneCount}/${allTasks.length})</button>
      <button class="seg-btn ${activeTab === 'cufe431' ? 'active' : ''}" data-ptab="cufe431">中财 431 考情</button>
    </div>

    ${
      activeTab === 'math3'
        ? `
      <div class="nb-card theme-solid" style="padding:15px 16px;">
        <div style="display:flex; justify-content:space-between; align-items:baseline;">
          <div style="font-weight:700; font-size:14.5px;">数三全年执行进度</div>
          <div style="font-size:22px; font-weight:800; font-variant-numeric:tabular-nums;">${pct}%</div>
        </div>
        <div class="hero-progress-bar" style="margin-top:8px;">
          <div class="hero-progress-fill" style="width:${pct}%"></div>
        </div>
        <div style="font-size:11.5px; opacity:0.84; margin-top:7px;">
          已完成 ${doneCount} / ${allTasks.length} 项里程碑 · 点「+今日」直接加入今日待办
        </div>
      </div>

      <!-- Collapsible Resources Card -->
      <div class="nb-card ${showResources ? 'acc-open' : ''}">
        <button class="acc-header" id="btn-toggle-res">
          <div>
            <strong style="font-size:14.5px;">师资与习题资料清单</strong>
            <div style="font-size:11.5px; color:var(--ink-muted);">张宇 · 姜晓千 · 李良 · 方浩 · 1000/660/880</div>
          </div>
          <span class="acc-chevron">▾</span>
        </button>
        ${
          showResources
            ? `
          <div style="margin-top:12px; padding-top:10px; border-top:1px solid var(--border); font-size:13px; line-height:1.7;">
            ${MATH3_RESOURCES.teachers
              .map((t) => `<div><span class="todo-tag">${t.part}</span><strong>${escapeHtml(t.detail)}</strong></div>`)
              .join('')}
            <div style="margin-top:8px;" class="pill-row">
              ${MATH3_RESOURCES.workbooks.map((w) => `<span class="badge">${escapeHtml(w)}</span>`).join('')}
            </div>
            <div style="margin-top:8px;" class="pill-row">
              ${MATH3_RESOURCES.helpers.map((h) => `<span class="badge">${escapeHtml(h)}</span>`).join('')}
            </div>
          </div>
        `
            : ''
        }
      </div>

      <!-- Collapsible Phase Accordions -->
      ${MATH3_PHASES.map((phase) => {
        const pTasks = phase.blocks.flatMap((b) => b.tasks);
        const pDone = pTasks.filter((t) => checks[t.id]).length;
        const isOpen = openPhaseId === phase.id;
        return `
          <div class="nb-card ${isOpen ? 'acc-open' : ''}">
            <button class="acc-header" data-toggle-phase="${phase.id}">
              <div>
                <div style="font-weight:700; font-size:15px; color:var(--theme-primary);">${escapeHtml(phase.title)}</div>
                <div style="font-size:11.5px; color:var(--ink-muted); margin-top:2px;">${escapeHtml(phase.subtitle)}</div>
              </div>
              <div style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
                <span class="badge ${pDone === pTasks.length ? 'badge-ok' : ''}">${pDone}/${pTasks.length}</span>
                <span class="acc-chevron">▾</span>
              </div>
            </button>
            ${
              isOpen
                ? `
              <div style="margin-top:10px; padding-top:6px; border-top:1px solid var(--border);">
                ${phase.blocks
                  .map(
                    (blk) => `
                  <div style="margin-top:10px;">
                    <div style="font-weight:700; font-size:12.5px; color:var(--ink-secondary); margin-bottom:4px;">${escapeHtml(blk.name)}</div>
                    ${blk.tasks
                      .map((tk) => {
                        const done = !!checks[tk.id];
                        return `
                          <div class="todo-item ${done ? 'done' : ''}">
                            <button class="todo-check" data-check-plan="${tk.id}">${done ? '✓' : ''}</button>
                            <div class="todo-text" style="flex:1; font-size:13px; line-height:1.5;">${escapeHtml(tk.text)}</div>
                            <button class="btn btn-soft btn-sm" data-send-today="${escapeHtml(tk.text)}" style="flex-shrink:0; font-size:11px; padding:3px 8px;">+今日</button>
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
                : ''
            }
          </div>
        `;
      }).join('')}
    `
        : `
      <div class="nb-card">
        <div style="font-weight:700; font-size:15px; margin-bottom:2px;">央财 431 试卷结构（满分 150 分）</div>
        <div style="font-size:11.5px; color:var(--ink-muted); margin-bottom:10px;">2021–2025 近5年真题实测 · 李健《金融学》+ 刘力《公司财务》</div>
        ${CUFE_431_INSIGHTS.paperStructure
          .map(
            (row) => `
          <div style="padding:8px 0; border-bottom:1px solid var(--border);">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <strong style="font-size:13.5px;">${row.type}</strong>
              <span style="font-size:12.5px; font-weight:700; color:var(--theme-primary);">${row.count} = ${row.total}</span>
            </div>
            <div style="font-size:11.5px; color:var(--ink-muted); margin-top:2px;">${row.note}</div>
          </div>
        `
          )
          .join('')}
      </div>

      <div class="nb-card">
        <div style="font-weight:700; font-size:15px; margin-bottom:8px;">近5年真题 TOP 高频规律</div>
        ${CUFE_431_INSIGHTS.topTrends
          .map(
            (tr) => `
          <div style="padding:9px 0; border-bottom:1px solid var(--border);">
            <span class="badge badge-high">${escapeHtml(tr.tag)}</span>
            <div style="font-weight:700; font-size:14px; margin-top:4px;">${escapeHtml(tr.title)}</div>
            <div style="font-size:11.5px; color:var(--ink-muted); margin-top:2px;">${escapeHtml(tr.years)}</div>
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

  container.querySelector('#btn-toggle-res')?.addEventListener('click', () => {
    showResources = !showResources;
    renderPlan(container, ctx);
  });

  container.querySelectorAll('[data-toggle-phase]').forEach((el) => {
    el.onclick = () => {
      const id = el.dataset.togglePhase;
      openPhaseId = openPhaseId === id ? '' : id;
      renderPlan(container, ctx);
    };
  });

  container.querySelectorAll('[data-check-plan]').forEach((el) => {
    el.onclick = async () => {
      const id = el.dataset.checkPlan;
      await db.savePlanChecks({ ...checks, [id]: !checks[id] });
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
      showToast('已加入今日数三待办 ✓');
      await refresh();
    };
  });

  container.querySelector('#btn-go-431-kp')?.addEventListener('click', () => {
    ctx.navigate('progress', { scrollToKp: true });
  });
}

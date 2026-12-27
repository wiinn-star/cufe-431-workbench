import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.js';
import { db } from '../db.js';
import {
  MASTERY_CYCLE,
  MASTERY_LABELS,
  computeEstimates,
  escapeHtml
} from '../utils.js';

let progressTab = 'score'; // score | kp
let activeKpSubject = 'finance431';
let selectedKp = null;

export function renderProgress(container, ctx, options = {}) {
  if (options.scrollToKp) progressTab = 'kp';
  const { state, refresh, showToast, openModal, closeModal } = ctx;
  const est = computeEstimates(state.masteryMap, state.settings.targets);
  const pct = Math.min(100, Math.round((est.totalEst / Math.max(1, est.totalTarget)) * 100));
  const gap = Math.max(0, est.totalTarget - est.totalEst);
  const currentSubj = SUBJECT_MAP[activeKpSubject] || SUBJECTS[0];

  container.innerHTML = `
    <div class="page-header-row">
      <div>
        <h1 class="page-title">学习进度</h1>
        <div class="page-subtitle">已学 ${est.totalLearned} / ${est.totalPoints} 个考点 · 预估 ${est.totalEst} 分</div>
      </div>
      ${progressTab === 'kp' ? `<button class="btn btn-soft btn-sm" id="btn-batch-mark">按章快标</button>` : ''}
    </div>

    <div class="seg-control">
      <button class="seg-btn ${progressTab === 'score' ? 'active' : ''}" data-ptab="score">预估分总览</button>
      <button class="seg-btn ${progressTab === 'kp' ? 'active' : ''}" data-ptab="kp">知识库打卡 (${est.totalLearned}/${est.totalPoints})</button>
    </div>

    ${
      progressTab === 'score'
        ? `
      <div class="nb-card">
        <div class="score-ring-wrap">
          <div class="score-ring" style="background: conic-gradient(var(--theme-primary) ${pct * 3.6}deg, #ECE8E0 0deg);">
            <div class="score-ring-inner">
              <span class="score-ring-num">${est.totalEst}</span>
              <span class="score-ring-target">目标 ${est.totalTarget}</span>
            </div>
          </div>
          <div>
            <div style="font-size:12px; color:var(--ink-muted);">当前预估总分</div>
            <div style="font-size:24px; font-weight:800; line-height:1.2;">${est.totalEst} 分</div>
            <div style="font-size:12px; color:var(--ink-secondary); margin-top:3px;">
              区间 ${est.rangeLow} ~ ${est.rangeHigh} · 距目标差 <strong style="color:var(--state-weak);">${gap}</strong> 分
            </div>
            <div class="legend-row">
              <span><i class="legend-dot" style="background:var(--state-mastered)"></i>熟练</span>
              <span><i class="legend-dot" style="background:var(--state-normal)"></i>一般</span>
              <span><i class="legend-dot" style="background:var(--state-weak)"></i>不熟</span>
              <span><i class="legend-dot" style="background:var(--state-unlearned)"></i>没学</span>
            </div>
          </div>
        </div>

        ${SUBJECTS.map((subj) => {
          const s = est.perSubject[subj.id];
          const mPct = (s.counts.mastered / s.totalCount) * 100;
          const nPct = (s.counts.normal / s.totalCount) * 100;
          const wPct = (s.counts.weak / s.totalCount) * 100;
          const targetPct = Math.min(98, (s.target / subj.fullScore) * 100);
          return `
            <div class="subject-bar-row" data-jump-subj="${subj.id}" style="cursor:pointer;">
              <div class="subject-bar-head">
                <div>
                  <strong style="font-size:14px;">${subj.name}</strong>
                  <span style="font-size:11.5px; color:var(--ink-muted); margin-left:6px;">目标 ${s.target} / ${subj.fullScore}</span>
                </div>
                <div>
                  <strong style="font-size:17px; font-variant-numeric:tabular-nums;">${s.estimated}</strong>
                  <span style="font-size:12px; font-weight:700; color:${s.diff >= 0 ? 'var(--state-mastered)' : 'var(--state-weak)'}; margin-left:4px;">
                    ${s.diff >= 0 ? '+' + s.diff : s.diff}
                  </span>
                </div>
              </div>
              <div class="subject-bar-track">
                <div class="bar-seg-mastered" style="width:${mPct}%"></div>
                <div class="bar-seg-normal" style="width:${nPct}%"></div>
                <div class="bar-seg-weak" style="width:${wPct}%"></div>
                <div class="target-marker" style="left:${targetPct}%"></div>
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <div class="nb-card">
        <div style="font-weight:700; font-size:15px; margin-bottom:4px;">提分优先级</div>
        <div style="font-size:11.5px; color:var(--ink-muted); margin-bottom:6px;">点击直接跳到对应科目知识库攻克</div>
        ${
          est.boosts.length === 0
            ? `<div class="empty-hand">全部考点均已熟练掌握！</div>`
            : est.boosts
                .slice(0, 4)
                .map(
                  (b, i) => `
              <div class="boost-item" data-jump-subj="${b.subjectId}">
                <span class="boost-rank ${i === 0 ? 'top' : ''}">${i + 1}</span>
                <span style="font-size:13px; font-weight:600;">${escapeHtml(b.text)}</span>
                <span class="boost-gain">+${b.gain}</span>
              </div>
            `
                )
                .join('')
        }
      </div>
    `
        : `
      <div class="pill-row" style="margin-bottom:12px;">
        ${SUBJECTS.map(
          (s) => `<button class="pill ${activeKpSubject === s.id ? 'active' : ''}" data-kp-subj="${s.id}">${s.shortName}</button>`
        ).join('')}
      </div>

      ${
        selectedKp
          ? `
        <div class="kp-detail-card">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
            <div style="font-weight:700; font-size:14px; color:var(--theme-primary);">${escapeHtml(selectedKp.name)}</div>
            <button id="btn-close-kp" style="border:none; background:none; color:var(--ink-muted); cursor:pointer; font-size:14px;">✕</button>
          </div>
          ${
            selectedKp.exams && selectedKp.exams.length
              ? `<div style="margin-top:6px; display:flex; flex-wrap:wrap; gap:4px;">
                  ${selectedKp.exams.map((ex) => `<span class="badge badge-high">${escapeHtml(ex)}</span>`).join('')}
                </div>`
              : `<div style="font-size:11.5px; color:var(--ink-muted); margin-top:3px;">核心大纲考点</div>`
          }
          <div class="state-picker">
            ${MASTERY_CYCLE.map((st) => {
              const cur = state.masteryMap[selectedKp.id] || 'unlearned';
              return `<button class="state-pick-btn ${cur === st ? 'active' : ''}" data-set-state="${st}">${MASTERY_LABELS[st]}</button>`;
            }).join('')}
          </div>
        </div>
      `
          : `<div style="font-size:12px; color:var(--ink-muted); margin-bottom:10px; padding:0 2px;">点击任意方块查看考点与近5年真题考频，带深边框为高频考点。</div>`
      }

      ${currentSubj.modules
        .map(
          (mod) => `
          <div class="section-label">${escapeHtml(mod.title)}</div>
          ${mod.chapters
            .map((ch) => {
              const learnedInCh = ch.points.filter((p) => (state.masteryMap[p.id] || 'unlearned') !== 'unlearned').length;
              return `
                <div class="nb-card kp-chapter-card">
                  <div style="display:flex; justify-content:space-between; align-items:center;">
                    <strong style="font-size:13.5px;">${escapeHtml(ch.title)}</strong>
                    <span class="badge">${learnedInCh} / ${ch.points.length}</span>
                  </div>
                  <div class="kp-squares">
                    ${ch.points
                      .map((p) => {
                        const st = state.masteryMap[p.id] || 'unlearned';
                        const isSel = selectedKp && selectedKp.id === p.id;
                        return `<button class="kp-box state-${st} ${p.highFreq ? 'high-freq' : ''} ${isSel ? 'selected' : ''}" data-kp-id="${p.id}" data-kp-name="${escapeHtml(p.name)}" data-kp-exams="${escapeHtml((p.exams || []).join(','))}" title="${escapeHtml(p.name)}"></button>`;
                      })
                      .join('')}
                  </div>
                </div>
              `;
            })
            .join('')}
        `
        )
        .join('')}
    `
    }
  `;

  container.querySelectorAll('[data-ptab]').forEach((el) => {
    el.onclick = () => {
      progressTab = el.dataset.ptab;
      renderProgress(container, ctx);
    };
  });

  container.querySelectorAll('[data-jump-subj]').forEach((el) => {
    el.onclick = () => {
      activeKpSubject = el.dataset.jumpSubj;
      progressTab = 'kp';
      selectedKp = null;
      renderProgress(container, ctx);
    };
  });

  container.querySelectorAll('[data-kp-subj]').forEach((el) => {
    el.onclick = () => {
      activeKpSubject = el.dataset.kpSubj;
      selectedKp = null;
      renderProgress(container, ctx);
    };
  });

  container.querySelector('#btn-close-kp')?.addEventListener('click', () => {
    selectedKp = null;
    renderProgress(container, ctx);
  });

  container.querySelectorAll('[data-kp-id]').forEach((el) => {
    el.onclick = async () => {
      const id = el.dataset.kpId;
      const name = el.dataset.kpName;
      const exams = el.dataset.kpExams ? el.dataset.kpExams.split(',').filter(Boolean) : [];
      if (selectedKp && selectedKp.id === id) {
        // Second tap cycles state directly
        const cur = state.masteryMap[id] || 'unlearned';
        const next = MASTERY_CYCLE[(MASTERY_CYCLE.indexOf(cur) + 1) % MASTERY_CYCLE.length];
        await db.saveMasteryMap({ ...state.masteryMap, [id]: next });
        showToast(`${name} → ${MASTERY_LABELS[next]}`);
        await refresh();
      } else {
        selectedKp = { id, name, exams };
        renderProgress(container, ctx);
      }
    };
  });

  container.querySelectorAll('[data-set-state]').forEach((el) => {
    el.onclick = async () => {
      if (!selectedKp) return;
      const st = el.dataset.setState;
      await db.saveMasteryMap({ ...state.masteryMap, [selectedKp.id]: st });
      showToast(`已设为「${MASTERY_LABELS[st]}」`);
      await refresh();
    };
  });

  container.querySelector('#btn-batch-mark')?.addEventListener('click', () => {
    const chOptions = [];
    currentSubj.modules.forEach((m) =>
      m.chapters.forEach((c) => chOptions.push({ title: c.title, points: c.points }))
    );
    openModal(`
      <h3 style="margin:0 0 12px;">按章快速标记（${currentSubj.shortName}）</h3>
      <div class="field-group">
        <label class="field-label">选择章节</label>
        <select id="batch-ch" class="select">
          ${chOptions.map((c, idx) => `<option value="${idx}">${escapeHtml(c.title)} (${c.points.length}点)</option>`).join('')}
        </select>
      </div>
      <div class="field-group">
        <label class="field-label">统一设为</label>
        <select id="batch-state" class="select">
          <option value="mastered">熟练</option>
          <option value="normal">一般</option>
          <option value="weak">不熟</option>
          <option value="unlearned">没学</option>
        </select>
      </div>
      <div style="display:flex; gap:8px;">
        <button class="btn" id="btn-batch-cancel" style="flex:1;">取消</button>
        <button class="btn btn-primary" id="btn-batch-apply" style="flex:1;">应用</button>
      </div>
    `);
    document.getElementById('btn-batch-cancel').onclick = closeModal;
    document.getElementById('btn-batch-apply').onclick = async () => {
      const idx = parseInt(document.getElementById('batch-ch').value, 10);
      const st = document.getElementById('batch-state').value;
      const nextMap = { ...state.masteryMap };
      chOptions[idx].points.forEach((p) => (nextMap[p.id] = st));
      await db.saveMasteryMap(nextMap);
      closeModal();
      showToast(`整章已设为「${MASTERY_LABELS[st]}」`);
      await refresh();
    };
  });
}

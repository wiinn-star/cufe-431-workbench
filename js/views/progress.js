import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.js';
import { db } from '../db.js';
import {
  MASTERY_CYCLE,
  MASTERY_LABELS,
  computeEstimates,
  escapeHtml
} from '../utils.js';

let activeKpSubject = 'finance431';
let lastSelectedKp = null;

export function renderProgress(container, ctx, options = {}) {
  const { state, refresh, showToast, openModal, closeModal } = ctx;
  const est = computeEstimates(state.masteryMap, state.settings.targets);
  const pct = Math.min(100, Math.round((est.totalEst / Math.max(1, est.totalTarget)) * 100));
  const gap = Math.max(0, est.totalTarget - est.totalEst);

  const currentSubj = SUBJECT_MAP[activeKpSubject] || SUBJECTS[0];

  container.innerHTML = `
    <div class="page-header-row">
      <h1 class="page-title">进度与预估分</h1>
      <button class="btn btn-sm" id="btn-batch-mark">按章快标</button>
    </div>

    <div class="nb-card">
      <div class="score-ring-wrap">
        <div class="score-ring" style="background: conic-gradient(var(--theme-primary) ${pct * 3.6}deg, #E8E2D9 0deg);">
          <div class="score-ring-inner">
            <span class="score-ring-num">${est.totalEst}</span>
            <span class="score-ring-target">目标 ${est.totalTarget}</span>
          </div>
        </div>
        <div>
          <div style="font-size:12.5px; color:var(--ink-muted);">现在去考，预估总分</div>
          <div style="font-size:26px; font-weight:900; line-height:1.2;">${est.totalEst} 分</div>
          <div style="font-size:12.5px; color:var(--ink-muted); margin-top:4px;">
            大概在 <strong>${est.rangeLow} ~ ${est.rangeHigh}</strong> 之间 · 离目标还差 <strong style="color:var(--state-weak);">${gap}</strong> 分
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
          <div class="subject-bar-row">
            <div class="subject-bar-head">
              <div>
                <strong style="font-size:15px;">${subj.name}</strong>
                <span style="font-size:12px; color:var(--ink-muted); margin-left:6px;">满分 ${subj.fullScore}</span>
              </div>
              <div>
                <strong style="font-size:19px;">${s.estimated}</strong>
                <span style="font-size:12.5px; font-weight:700; color:${s.diff >= 0 ? 'var(--state-mastered)' : 'var(--state-weak)'}; margin-left:4px;">
                  ${s.diff >= 0 ? '+' + s.diff : s.diff}
                </span>
              </div>
            </div>
            <div class="subject-bar-track">
              <div class="bar-seg-mastered" style="width:${mPct}%"></div>
              <div class="bar-seg-normal" style="width:${nPct}%"></div>
              <div class="bar-seg-weak" style="width:${wPct}%"></div>
              <div class="target-marker" style="left:${targetPct}%" title="目标 ${s.target} 分"></div>
            </div>
            <div class="legend-row">
              <span>熟练 ${s.counts.mastered}个≈${s.scores.mastered}分</span>
              <span>一般 ${s.counts.normal}个≈${s.scores.normal}分</span>
              <span>不熟 ${s.counts.weak}个≈${s.scores.weak}分</span>
              <span>没学 ${s.counts.unlearned}个≈${s.scores.unlearned}分</span>
            </div>
          </div>
        `;
      }).join('')}

      <div style="font-size:11.5px; color:var(--ink-muted); margin-top:12px; padding-top:10px; border-top:1px dashed var(--border-soft);">
        怎么算的：每个知识点按高频权重分摊到满分里，熟练算 90%、一般 60%、不熟 35%、没学 10%。
      </div>
    </div>

    <div class="nb-card">
      <div style="font-weight:900; font-size:16px; margin-bottom:6px;">最快的提分办法</div>
      ${
        est.boosts.length === 0
          ? `<div class="empty-hand">所有知识点都已熟练掌握，冲刺满分！</div>`
          : est.boosts
              .map(
                (b, i) => `
            <div class="boost-item" data-boost-subj="${b.subjectId}">
              <span class="boost-rank ${i === 0 ? 'top' : ''}">${i + 1}</span>
              <span style="font-size:13.5px; font-weight:600;">${escapeHtml(b.text)}</span>
              <span class="boost-gain">+${b.gain}</span>
            </div>
          `
              )
              .join('')
      }
    </div>

    <div class="nb-card" id="kp-section">
      <div style="font-weight:900; font-size:16px; margin-bottom:10px;">${currentSubj.name} · 每章掌握情况</div>
      <div class="pill-row" style="margin-bottom:10px;">
        ${SUBJECTS.map(
          (s) => `<button class="pill ${activeKpSubject === s.id ? 'active' : ''}" data-kp-subj="${s.id}">${s.shortName}</button>`
        ).join('')}
      </div>
      <div style="font-size:12px; color:var(--ink-muted); margin-bottom:10px;">
        每个小方块是一个知识点，带黑框的是高频考点，点一下切换状态（没学→不熟→一般→熟练），下方会显示对应的近5年真题考频。
      </div>
      ${
        lastSelectedKp
          ? `<div style="background:var(--theme-primary-light); border:1.5px solid var(--theme-primary); border-radius:10px; padding:8px 10px; margin-bottom:10px; font-size:12.5px;">
              <div style="font-weight:800; color:var(--theme-primary);">${escapeHtml(lastSelectedKp.name)} · ${MASTERY_LABELS[state.masteryMap[lastSelectedKp.id] || 'unlearned']}</div>
              ${
                lastSelectedKp.exams && lastSelectedKp.exams.length
                  ? `<div style="margin-top:4px; display:flex; flex-wrap:wrap; gap:4px;">${lastSelectedKp.exams
                      .map((ex) => `<span class="badge badge-high">${escapeHtml(ex)}</span>`)
                      .join('')}</div>`
                  : `<div style="font-size:11.5px; color:var(--ink-muted); margin-top:2px;">基础核心考点（点方块继续切换状态）</div>`
              }
            </div>`
          : ''
      }

      ${currentSubj.modules
        .map(
          (mod) => `
          <div style="font-weight:800; font-size:13.5px; padding:6px 10px; background:var(--bg-soft); border-radius:8px; margin:10px 0 6px;">
            ${escapeHtml(mod.title)}
          </div>
          ${mod.chapters
            .map((ch) => {
              const learnedInCh = ch.points.filter((p) => (state.masteryMap[p.id] || 'unlearned') !== 'unlearned').length;
              return `
                <div class="kp-chapter-row">
                  <div style="font-size:13px; font-weight:700; line-height:1.35;">${escapeHtml(ch.title)}</div>
                  <div class="kp-squares">
                    ${ch.points
                      .map((p) => {
                        const st = state.masteryMap[p.id] || 'unlearned';
                        const examTag = p.exams && p.exams.length ? ` ｜ 真题：${p.exams.join(' / ')}` : '';
                        return `<button class="kp-box state-${st} ${p.highFreq ? 'high-freq' : ''}" data-kp-id="${p.id}" data-kp-name="${escapeHtml(p.name)}" data-kp-exams="${escapeHtml((p.exams || []).join(','))}" title="${escapeHtml(p.name)}（${MASTERY_LABELS[st]}${examTag}）"></button>`;
                      })
                      .join('')}
                  </div>
                  <div style="font-size:12px; font-weight:700; text-align:right; color:var(--ink-muted);">${learnedInCh} / ${ch.points.length}</div>
                </div>
              `;
            })
            .join('')}
        `
        )
        .join('')}
    </div>
  `;

  if (options.scrollToKp) {
    setTimeout(() => {
      document.getElementById('kp-section')?.scrollIntoView({ behavior: 'smooth' });
    }, 50);
  }

  container.querySelectorAll('[data-kp-subj]').forEach((el) => {
    el.onclick = () => {
      activeKpSubject = el.dataset.kpSubj;
      renderProgress(container, ctx);
    };
  });

  container.querySelectorAll('[data-boost-subj]').forEach((el) => {
    el.onclick = () => {
      activeKpSubject = el.dataset.boostSubj;
      renderProgress(container, ctx, { scrollToKp: true });
    };
  });

  container.querySelectorAll('[data-kp-id]').forEach((el) => {
    el.onclick = async () => {
      const id = el.dataset.kpId;
      const name = el.dataset.kpName;
      const exams = el.dataset.kpExams ? el.dataset.kpExams.split(',').filter(Boolean) : [];
      const cur = state.masteryMap[id] || 'unlearned';
      const next = MASTERY_CYCLE[(MASTERY_CYCLE.indexOf(cur) + 1) % MASTERY_CYCLE.length];
      lastSelectedKp = { id, name, exams };
      const nextMap = { ...state.masteryMap, [id]: next };
      await db.saveMasteryMap(nextMap);
      showToast(`${name} → ${MASTERY_LABELS[next]}`);
      await refresh();
    };
  });

  container.querySelector('#btn-batch-mark').onclick = () => {
    const chOptions = [];
    currentSubj.modules.forEach((m) =>
      m.chapters.forEach((c) => chOptions.push({ title: `${m.title} · ${c.title}`, points: c.points }))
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
      showToast(`已将整章标记为「${MASTERY_LABELS[st]}」`);
      await refresh();
    };
  };
}

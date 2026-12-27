import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.js';
import { db } from '../db.js';
import { compressImageFile, escapeHtml, getWeekRange, todayStr, uid } from '../utils.js';

const REASONS = ['概念不清', '公式记错', '计算失误', '审题偏差', '思路卡壳', '热点/论述欠缺'];

const filterState = {
  range: 'all',
  subjectId: 'all',
  importance: 'all',
  status: 'unmastered',
  reason: 'all',
  showFilters: false
};

export function openAddMistakeModal(ctx) {
  const { openModal, closeModal, refresh, showToast } = ctx;
  let imgDataUrl = '';

  openModal(`
    <h3 style="margin:0 0 12px;">拍一道错题</h3>
    <div class="field-group">
      <label class="field-label">科目</label>
      <select id="mk-subj" class="select">
        ${SUBJECTS.map((s) => `<option value="${s.id}">${s.name}</option>`).join('')}
      </select>
    </div>
    <div class="field-group">
      <label class="field-label">题目简述 / 知识点</label>
      <input id="mk-title" class="input" placeholder="例如：有税MM定理计算 / 中值定理证明" />
    </div>
    <div class="field-group">
      <label class="field-label">拍照或选图（自动压缩存本地与云端）</label>
      <input id="mk-file" type="file" accept="image/*" capture="environment" class="input" style="padding:6px;" />
      <img id="mk-preview" class="mistake-img hidden" alt="预览" />
    </div>
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
      <div class="field-group">
        <label class="field-label">重要程度</label>
        <select id="mk-imp" class="select">
          <option value="high">极其重要</option>
          <option value="mid" selected>重要</option>
          <option value="normal">一般</option>
        </select>
      </div>
      <div class="field-group">
        <label class="field-label">错因归类</label>
        <select id="mk-reason" class="select">
          ${REASONS.map((r) => `<option value="${r}">${r}</option>`).join('')}
        </select>
      </div>
    </div>
    <div class="field-group">
      <label class="field-label">复盘笔记</label>
      <textarea id="mk-note" class="textarea" rows="3" placeholder="写下关键一步，下次不再踩坑…"></textarea>
    </div>
    <div style="display:flex; gap:8px;">
      <button class="btn" id="mk-cancel" style="flex:1;">取消</button>
      <button class="btn btn-primary" id="mk-save" style="flex:1;">保存错题</button>
    </div>
  `);

  document.getElementById('mk-file').onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      imgDataUrl = await compressImageFile(file);
      const preview = document.getElementById('mk-preview');
      preview.src = imgDataUrl;
      preview.classList.remove('hidden');
    } catch {
      showToast('图片读取失败，请重试');
    }
  };

  document.getElementById('mk-cancel').onclick = closeModal;
  document.getElementById('mk-save').onclick = async () => {
    const title = document.getElementById('mk-title').value.trim();
    if (!title && !imgDataUrl) return showToast('请至少填写简述或上传一张图片');
    await db.put('mistakes', {
      id: uid('mk'),
      subjectId: document.getElementById('mk-subj').value,
      title: title || '拍照错题',
      image: imgDataUrl,
      importance: document.getElementById('mk-imp').value,
      reason: document.getElementById('mk-reason').value,
      note: document.getElementById('mk-note').value.trim(),
      mastered: false,
      date: todayStr(),
      createdAt: Date.now()
    });
    closeModal();
    showToast('已收入错题本 ✓');
    await refresh();
  };
}

export function renderMistakes(container, ctx) {
  const { state, refresh, showToast } = ctx;
  const week = getWeekRange();
  const d30 = new Date();
  d30.setDate(d30.getDate() - 30);
  const last30Str = todayStr(d30);

  const filtered = state.mistakes
    .filter((m) => {
      if (filterState.range === 'week' && (m.date < week.start || m.date > week.end)) return false;
      if (filterState.range === 'last30' && m.date < last30Str) return false;
      if (filterState.subjectId !== 'all' && m.subjectId !== filterState.subjectId) return false;
      if (filterState.importance !== 'all' && m.importance !== filterState.importance) return false;
      if (filterState.status === 'unmastered' && m.mastered) return false;
      if (filterState.status === 'mastered' && !m.mastered) return false;
      if (filterState.reason !== 'all' && m.reason !== filterState.reason) return false;
      return true;
    })
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  const impLabel = { high: '极其重要', mid: '重要', normal: '一般' };
  const impClass = { high: 'badge-high', mid: 'badge-mid', normal: '' };

  container.innerHTML = `
    <div class="page-header-row no-print">
      <div>
        <h1 class="page-title">错题本</h1>
        <div class="page-subtitle">当前显示 ${filtered.length} 道 · 共 ${state.mistakes.length} 道</div>
      </div>
      <div style="display:flex; gap:6px;">
        <button class="btn btn-sm" id="btn-toggle-filters">${filterState.showFilters ? '收起筛选 ▴' : '筛选/打印 ▾'}</button>
        <button class="btn btn-primary btn-sm" id="btn-add-mistake">+ 拍错题</button>
      </div>
    </div>

    <div class="pill-row no-print" style="margin-bottom:12px;">
      <button class="pill ${filterState.subjectId === 'all' ? 'active' : ''}" data-subj="all">全部</button>
      ${SUBJECTS.map(
        (s) => `<button class="pill ${filterState.subjectId === s.id ? 'active' : ''}" data-subj="${s.id}">${s.shortName}</button>`
      ).join('')}
    </div>

    ${
      filterState.showFilters
        ? `
      <div class="nb-card no-print">
        <div class="pill-row" style="margin-bottom:8px;">
          <button class="pill ${filterState.status === 'unmastered' ? 'active' : ''}" data-status="unmastered">未弄懂</button>
          <button class="pill ${filterState.status === 'mastered' ? 'active' : ''}" data-status="mastered">已弄懂</button>
          <button class="pill ${filterState.status === 'all' ? 'active' : ''}" data-status="all">全部状态</button>
        </div>
        <div class="pill-row" style="margin-bottom:8px;">
          <button class="pill ${filterState.range === 'week' ? 'active' : ''}" data-range="week">本周</button>
          <button class="pill ${filterState.range === 'last30' ? 'active' : ''}" data-range="last30">近30天</button>
          <button class="pill ${filterState.range === 'all' ? 'active' : ''}" data-range="all">全部时间</button>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:10px;">
          <select id="filter-imp" class="select" style="font-size:12.5px; padding:7px 10px;">
            <option value="all" ${filterState.importance === 'all' ? 'selected' : ''}>全部重要度</option>
            <option value="high" ${filterState.importance === 'high' ? 'selected' : ''}>极其重要</option>
            <option value="mid" ${filterState.importance === 'mid' ? 'selected' : ''}>重要</option>
          </select>
          <select id="filter-reason" class="select" style="font-size:12.5px; padding:7px 10px;">
            <option value="all">全部错因</option>
            ${REASONS.map((r) => `<option value="${r}" ${filterState.reason === r ? 'selected' : ''}>${r}</option>`).join('')}
          </select>
        </div>
        <div style="display:flex; gap:8px; padding-top:8px; border-top:1px solid var(--border);">
          <button class="btn btn-primary btn-sm" id="btn-export-pdf" style="flex:1;">导出 A4 PDF / 打印</button>
          <button class="btn btn-sm" id="btn-export-html" style="flex:1;">导出网页文件</button>
        </div>
      </div>
    `
        : ''
    }

    ${
      filtered.length === 0
        ? `<div class="nb-card"><div class="empty-hand">当前筛选下还没有错题，点右上角「+ 拍错题」随时记录</div></div>`
        : filtered
            .map(
              (m) => `
          <div class="nb-card">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
              <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
                <span class="todo-tag" style="margin-right:0;">${SUBJECT_MAP[m.subjectId]?.shortName || ''}</span>
                <span class="badge ${impClass[m.importance] || ''}">${impLabel[m.importance] || '一般'}</span>
                <span class="badge">${escapeHtml(m.reason || '未分类')}</span>
              </div>
              <span style="font-size:11px; color:var(--ink-muted);">${m.date}</span>
            </div>
            <div style="font-weight:700; font-size:14.5px; margin-top:8px;">${escapeHtml(m.title)}</div>
            ${m.image ? `<img src="${m.image}" class="mistake-img" alt="错题图片" />` : ''}
            ${m.note ? `<div style="font-size:13px; color:var(--ink-secondary); background:var(--bg-page); padding:8px 10px; border-radius:8px; margin-top:6px;">${escapeHtml(m.note)}</div>` : ''}
            <div class="no-print" style="display:flex; justify-content:flex-end; gap:8px; margin-top:10px;">
              <button class="btn btn-soft btn-sm" data-toggle-mk="${m.id}">${m.mastered ? '标为未懂' : '已弄懂 ✓'}</button>
              <button class="btn btn-sm" data-del-mk="${m.id}" style="color:var(--state-weak);">删除</button>
            </div>
          </div>
        `
            )
            .join('')
    }
  `;

  container.querySelector('#btn-add-mistake').onclick = () => openAddMistakeModal(ctx);
  container.querySelector('#btn-toggle-filters').onclick = () => {
    filterState.showFilters = !filterState.showFilters;
    renderMistakes(container, ctx);
  };

  container.querySelectorAll('[data-subj]').forEach((el) => {
    el.onclick = () => {
      filterState.subjectId = el.dataset.subj;
      renderMistakes(container, ctx);
    };
  });
  container.querySelectorAll('[data-range]').forEach((el) => {
    el.onclick = () => {
      filterState.range = el.dataset.range;
      renderMistakes(container, ctx);
    };
  });
  container.querySelectorAll('[data-status]').forEach((el) => {
    el.onclick = () => {
      filterState.status = el.dataset.status;
      renderMistakes(container, ctx);
    };
  });
  container.querySelector('#filter-imp')?.addEventListener('change', (e) => {
    filterState.importance = e.target.value;
    renderMistakes(container, ctx);
  });
  container.querySelector('#filter-reason')?.addEventListener('change', (e) => {
    filterState.reason = e.target.value;
    renderMistakes(container, ctx);
  });

  container.querySelector('#btn-export-pdf')?.addEventListener('click', () => {
    if (filtered.length === 0) return showToast('没有可打印的错题');
    window.print();
  });

  container.querySelector('#btn-export-html')?.addEventListener('click', () => {
    if (filtered.length === 0) return showToast('没有可导出的错题');
    const htmlDoc = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>中财431错题本</title>
      <style>body{font-family:sans-serif;max-width:780px;margin:20px auto;padding:0 16px;}
      .card{border:1px solid #ddd;border-radius:10px;padding:14px;margin-bottom:14px;page-break-inside:avoid;}
      img{max-width:100%;max-height:360px;display:block;margin:8px 0;}</style></head><body>
      <h2>中财 431 错题本（${todayStr()}，共 ${filtered.length} 题）</h2>
      ${filtered
        .map(
          (m, idx) => `<div class="card"><strong>${idx + 1}. [${SUBJECT_MAP[m.subjectId]?.shortName || ''}] ${escapeHtml(m.title)}</strong>
          <div style="font-size:12px;color:#666;margin:4px 0;">${m.date} ｜ ${escapeHtml(m.reason)}</div>
          ${m.image ? `<img src="${m.image}" />` : ''}
          ${m.note ? `<div>复盘：${escapeHtml(m.note)}</div>` : ''}</div>`
        )
        .join('')}</body></html>`;
    const blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `中财431错题本_${todayStr()}.html`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('已导出错题本网页文件');
  });

  container.querySelectorAll('[data-toggle-mk]').forEach((el) => {
    el.onclick = async () => {
      const m = state.mistakes.find((x) => x.id === el.dataset.toggleMk);
      if (!m) return;
      await db.put('mistakes', { ...m, mastered: !m.mastered });
      await refresh();
    };
  });

  container.querySelectorAll('[data-del-mk]').forEach((el) => {
    el.onclick = async () => {
      await db.delete('mistakes', el.dataset.delMk);
      showToast('已删除');
      await refresh();
    };
  });
}

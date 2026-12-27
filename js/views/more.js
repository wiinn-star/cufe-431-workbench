import { SCHOOL_THEMES } from '../data/themes.js';
import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.js';
import { db } from '../db.js';
import {
  SUPABASE_INIT_SQL,
  getSyncConfig,
  getSyncStatus,
  saveSyncConfig,
  syncNow
} from '../sync.js';
import {
  compressImageFile,
  computeEstimates,
  escapeHtml,
  formatMinutesToHours,
  getWeekRange,
  todayStr,
  uid
} from '../utils.js';

let settingsTab = 'sync'; // sync | goals | theme

export function renderMore(container, ctx) {
  const { state, navigate } = ctx;
  const unmastered = state.mistakes.filter((m) => !m.mastered).length;

  const items = [
    { id: 'plan', title: '备考规划', desc: '数三路线图 · 431 考情' },
    { id: 'stats', title: '数据复盘', desc: '时间轴 · 饼图 · 热力图' },
    { id: 'mistakes', title: '错题本', desc: `待攻克 ${unmastered} 道 · 导 PDF` },
    { id: 'papers', title: '真题套卷', desc: `已记录 ${state.papers.length} 套模考` },
    { id: 'report', title: '每周周报', desc: '一键生成复盘文本' },
    { id: 'settings', title: '设置与同步', desc: '云同步 · 目标分 · 主题' }
  ];

  container.innerHTML = `
    <div class="page-header-row">
      <h1 class="page-title">全部工具</h1>
    </div>
    <div class="dash-grid">
      ${items
        .map(
          (it) => `
        <div class="nb-card clickable" data-go="${it.id}" style="margin-bottom:0; min-height:86px; display:flex; flex-direction:column; justify-content:center;">
          <div style="font-weight:700; font-size:15px;">${it.title}</div>
          <div style="font-size:11.5px; color:var(--ink-muted); margin-top:4px;">${it.desc}</div>
        </div>
      `
        )
        .join('')}
    </div>
  `;

  container.querySelectorAll('[data-go]').forEach((el) => {
    el.onclick = () => navigate(el.dataset.go);
  });
}

export function renderSettings(container, ctx) {
  const { state, refresh, showToast } = ctx;
  const s = state.settings;
  const syncCfg = getSyncConfig();
  const syncSt = getSyncStatus();

  container.innerHTML = `
    <div class="page-header-row">
      <h1 class="page-title">设置与同步</h1>
    </div>

    <div class="seg-control">
      <button class="seg-btn ${settingsTab === 'sync' ? 'active' : ''}" data-settab="sync">云同步与更新</button>
      <button class="seg-btn ${settingsTab === 'goals' ? 'active' : ''}" data-settab="goals">考试与目标</button>
      <button class="seg-btn ${settingsTab === 'theme' ? 'active' : ''}" data-settab="theme">院校主题</button>
    </div>

    ${
      settingsTab === 'sync'
        ? `
      <div class="nb-card">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
          <span style="font-weight:700; font-size:15px;">多设备自动云同步</span>
          <span class="badge ${syncSt.state === 'ok' ? 'badge-ok' : syncSt.state === 'error' ? 'badge-high' : ''}" id="sync-status-badge">${escapeHtml(syncSt.text)}</span>
        </div>
        <div style="font-size:12px; color:var(--ink-muted); margin-bottom:12px;">
          手机和平板填写同一个「个人专属同步口令」，即可自动同步全部打卡、规划、错题和专注记录。
        </div>
        <div class="field-group">
          <label class="field-label">个人专属同步口令</label>
          <input id="sync-pass" class="input" placeholder="例如：cufe431-你的名字-2027" value="${escapeHtml(syncCfg.syncKey)}" />
        </div>
        <details style="margin-bottom:12px;">
          <summary style="font-size:12px; color:var(--ink-muted); cursor:pointer; user-select:none;">高级配置（Supabase URL / Key 已自动预填）</summary>
          <div style="margin-top:8px;">
            <div class="field-group">
              <label class="field-label">Project URL</label>
              <input id="sync-url" class="input" value="${escapeHtml(syncCfg.url)}" />
            </div>
            <div class="field-group" style="margin-bottom:4px;">
              <label class="field-label">Publishable / Anon Key</label>
              <input id="sync-key" type="password" class="input" value="${escapeHtml(syncCfg.anonKey)}" />
            </div>
          </div>
        </details>
        <div style="display:flex; gap:8px; margin-bottom:8px;">
          <button class="btn btn-primary" id="btn-save-sync" style="flex:1;">保存并同步</button>
          <button class="btn" id="btn-sync-now">立即同步</button>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button class="btn btn-sm" id="btn-copy-cfg">复制配置给平板</button>
          <button class="btn btn-sm" id="btn-paste-cfg">粘贴导入配置</button>
          <button class="btn btn-sm" id="btn-copy-sql">建表 SQL</button>
        </div>
      </div>

      <div class="nb-card">
        <div style="font-weight:700; font-size:15px; margin-bottom:6px;">本地备份与应用更新</div>
        <div style="display:flex; gap:8px; margin-bottom:8px;">
          <button class="btn btn-soft" id="btn-export-json" style="flex:1;">导出 JSON 备份</button>
          <label class="btn" style="flex:1; cursor:pointer;">
            导入备份
            <input type="file" id="input-import-json" accept="application/json" style="display:none;" />
          </label>
        </div>
        <button class="btn btn-block" id="btn-check-update">检查并拉取应用更新</button>
      </div>
    `
        : settingsTab === 'goals'
        ? `
      <div class="nb-card">
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
          <div class="field-group">
            <label class="field-label">初试日期</label>
            <input type="date" id="set-exam-date" class="input" value="${s.examDate}" />
          </div>
          <div class="field-group">
            <label class="field-label">开始备考日期</label>
            <input type="date" id="set-start-date" class="input" value="${s.startDate}" />
          </div>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
          ${SUBJECTS.map(
            (subj) => `
            <div class="field-group">
              <label class="field-label">${subj.shortName} 目标（满分${subj.fullScore}）</label>
              <input type="number" class="input" data-target-subj="${subj.id}" value="${s.targets[subj.id] ?? subj.defaultTarget}" min="0" max="${subj.fullScore}" />
            </div>
          `
          ).join('')}
        </div>
        <div class="field-group">
          <label class="field-label">每日专注目标（分钟）</label>
          <input type="number" id="set-daily-mins" class="input" value="${s.dailyGoalMinutes}" min="30" max="960" />
        </div>
        <button class="btn btn-primary btn-block" id="btn-save-settings">保存目标设置</button>
      </div>
    `
        : `
      <div class="nb-card">
        <div style="font-size:12px; color:var(--ink-muted); margin-bottom:10px;">切换目标院校，全站配色与校徽自动联动</div>
        ${SCHOOL_THEMES.map((t) => {
          const active = s.themeId === t.id;
          return `
            <div class="theme-option" data-theme="${t.id}" style="background:linear-gradient(135deg, ${t.primary}, ${t.primaryDark});">
              <div>
                <div class="theme-option-name">${t.name}</div>
                <div class="theme-option-motto">${t.motto}${active ? ' · 当前使用' : ''}</div>
              </div>
              <div class="theme-option-badge ${t.emblemUrl ? 'has-img' : ''}">
                ${t.emblemUrl ? `<img src="${t.emblemUrl}" class="emblem-img" alt="${t.name}校徽" />` : t.shortName}
              </div>
            </div>
          `;
        }).join('')}
        <div style="display:flex; gap:8px; margin-top:10px;">
          <label class="btn btn-sm" style="cursor:pointer;">
            自定义照片封面
            <input type="file" id="input-custom-bg" accept="image/*" style="display:none;" />
          </label>
          ${s.customBg ? `<button class="btn btn-sm" id="btn-clear-bg">恢复默认封面</button>` : ''}
        </div>
      </div>
    `
    }
  `;

  container.querySelectorAll('[data-settab]').forEach((el) => {
    el.onclick = () => {
      settingsTab = el.dataset.settab;
      renderSettings(container, ctx);
    };
  });

  // Sync handlers
  container.querySelector('#btn-save-sync')?.addEventListener('click', async () => {
    const url = (container.querySelector('#sync-url')?.value || syncCfg.url).trim();
    const anonKey = (container.querySelector('#sync-key')?.value || syncCfg.anonKey).trim();
    const syncKey = container.querySelector('#sync-pass').value.trim();
    if (!url || !anonKey || !syncKey) {
      saveSyncConfig({ url, anonKey, syncKey });
      showToast('已关闭云同步');
      return refresh();
    }
    saveSyncConfig({ url, anonKey, syncKey });
    showToast('正在连接云端同步…');
    try {
      const res = await syncNow({ silent: false, onPulled: refresh });
      if (res.ok) showToast(res.action === 'pulled' ? '已从云端拉取最新资料 ✓' : '已成功同步到云端 ✓');
      await refresh();
    } catch (err) {
      showToast('连接失败：' + (err?.message || '请检查配置'));
      await refresh();
    }
  });

  container.querySelector('#btn-sync-now')?.addEventListener('click', async () => {
    if (!getSyncConfig().enabled) return showToast('请先填写同步口令并保存');
    showToast('正在同步…');
    try {
      const res = await syncNow({ silent: false, onPulled: refresh });
      if (res.ok) {
        const msgMap = { pushed: '已上传最新修改 ✓', pulled: '已拉取云端最新数据 ✓', 'up-to-date': '已是最新 ✓' };
        showToast(msgMap[res.action] || '同步完成 ✓');
      }
      await refresh();
    } catch (err) {
      showToast('同步失败：' + (err?.message || '网络异常'));
      await refresh();
    }
  });

  container.querySelector('#btn-copy-sql')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_INIT_SQL);
      showToast('建表 SQL 已复制');
    } catch {
      showToast('复制失败');
    }
  });

  container.querySelector('#btn-copy-cfg')?.addEventListener('click', async () => {
    const cur = getSyncConfig();
    if (!cur.enabled) return showToast('请先保存有效的同步口令');
    const token = btoa(unescape(encodeURIComponent(JSON.stringify({ u: cur.url, k: cur.anonKey, p: cur.syncKey }))));
    try {
      await navigator.clipboard.writeText(token);
      showToast('配置口令已复制，在平板点「粘贴导入配置」即可');
    } catch {
      showToast('复制失败');
    }
  });

  container.querySelector('#btn-paste-cfg')?.addEventListener('click', () => {
    ctx.openModal(`
      <h3 style="margin:0 0 8px;">粘贴导入配置</h3>
      <textarea id="inp-cfg-token" class="textarea" rows="4" placeholder="粘贴手机复制的配置口令…"></textarea>
      <div style="display:flex; gap:8px; margin-top:10px;">
        <button class="btn" id="btn-imp-cfg-cancel" style="flex:1;">取消</button>
        <button class="btn btn-primary" id="btn-imp-cfg-ok" style="flex:1;">导入并同步</button>
      </div>
    `);
    document.getElementById('btn-imp-cfg-cancel').onclick = ctx.closeModal;
    document.getElementById('btn-imp-cfg-ok').onclick = async () => {
      try {
        const raw = document.getElementById('inp-cfg-token').value.trim();
        const obj = JSON.parse(decodeURIComponent(escape(atob(raw))));
        if (!obj.u || !obj.k || !obj.p) throw new Error('bad');
        saveSyncConfig({ url: obj.u, anonKey: obj.k, syncKey: obj.p });
        ctx.closeModal();
        showToast('已导入，正在拉取云端数据…');
        await syncNow({ silent: true, onPulled: refresh });
        await refresh();
      } catch {
        showToast('口令格式无效');
      }
    };
  });

  container.querySelector('#btn-check-update')?.addEventListener('click', async () => {
    showToast('正在拉取最新版本…');
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) await reg.update();
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      location.reload();
    } catch {
      location.reload();
    }
  });

  container.querySelector('#btn-export-json')?.addEventListener('click', async () => {
    const data = await db.exportAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `中财431考研工作台备份_${todayStr()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('备份已导出 ✓');
  });

  container.querySelector('#input-import-json')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      await db.importAll(parsed);
      showToast('备份导入成功 ✓');
      await refresh();
    } catch {
      showToast('导入失败：文件格式无效');
    }
  });

  // Goals handlers
  container.querySelector('#btn-save-settings')?.addEventListener('click', async () => {
    const targets = { ...s.targets };
    container.querySelectorAll('[data-target-subj]').forEach((inp) => {
      targets[inp.dataset.targetSubj] = parseInt(inp.value, 10) || 0;
    });
    await db.saveSettings({
      ...s,
      examDate: container.querySelector('#set-exam-date').value || s.examDate,
      startDate: container.querySelector('#set-start-date').value || s.startDate,
      dailyGoalMinutes: parseInt(container.querySelector('#set-daily-mins').value, 10) || 480,
      targets
    });
    showToast('目标设置已保存 ✓');
    await refresh();
  });

  // Theme handlers
  container.querySelectorAll('[data-theme]').forEach((el) => {
    el.onclick = async () => {
      const id = el.dataset.theme;
      const t = SCHOOL_THEMES.find((x) => x.id === id);
      await db.saveSettings({ ...s, themeId: id });
      showToast(`已切换为「${t.name}」`);
      await refresh();
    };
  });

  container.querySelector('#input-custom-bg')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await compressImageFile(file, 900, 0.75);
    await db.saveSettings({ ...s, customBg: dataUrl });
    showToast('已更新自定义封面 ✓');
    await refresh();
  });

  container.querySelector('#btn-clear-bg')?.addEventListener('click', async () => {
    await db.saveSettings({ ...s, customBg: '' });
    showToast('已恢复默认封面');
    await refresh();
  });
}

export function openAddPaperModal(ctx) {
  const { openModal, closeModal, refresh, showToast } = ctx;
  openModal(`
    <h3 style="margin:0 0 12px;">记一套真题 / 模拟卷</h3>
    <div class="field-group">
      <label class="field-label">科目</label>
      <select id="pp-subj" class="select">
        ${SUBJECTS.map((s) => `<option value="${s.id}">${s.name}</option>`).join('')}
      </select>
    </div>
    <div class="field-group">
      <label class="field-label">试卷名称</label>
      <input id="pp-name" class="input" placeholder="例如：2024年央财431真题 / 数三2023真题" />
    </div>
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
      <div class="field-group">
        <label class="field-label">实得分数</label>
        <input id="pp-score" type="number" class="input" placeholder="如 118" />
      </div>
      <div class="field-group">
        <label class="field-label">用时（分钟）</label>
        <input id="pp-mins" type="number" class="input" value="180" />
      </div>
    </div>
    <div class="field-group">
      <label class="field-label">复盘备注</label>
      <textarea id="pp-note" class="textarea" rows="2" placeholder="失分大头、时间分配感受…"></textarea>
    </div>
    <div style="display:flex; gap:8px;">
      <button class="btn" id="pp-cancel" style="flex:1;">取消</button>
      <button class="btn btn-primary" id="pp-save" style="flex:1;">保存记录</button>
    </div>
  `);
  document.getElementById('pp-cancel').onclick = closeModal;
  document.getElementById('pp-save').onclick = async () => {
    const name = document.getElementById('pp-name').value.trim();
    const score = parseFloat(document.getElementById('pp-score').value);
    if (!name || isNaN(score)) return showToast('请填写试卷名称和分数');
    await db.put('papers', {
      id: uid('paper'),
      subjectId: document.getElementById('pp-subj').value,
      name,
      score,
      minutes: parseInt(document.getElementById('pp-mins').value, 10) || 180,
      note: document.getElementById('pp-note').value.trim(),
      date: todayStr(),
      createdAt: Date.now()
    });
    closeModal();
    showToast('套卷成绩已记录 ✓');
    await refresh();
  };
}

export function renderPapers(container, ctx) {
  const { state, refresh, showToast } = ctx;
  const list = [...state.papers].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  container.innerHTML = `
    <div class="page-header-row">
      <h1 class="page-title">真题套卷</h1>
      <button class="btn btn-primary btn-sm" id="btn-add-paper">+ 记一套卷</button>
    </div>
    ${
      list.length === 0
        ? `<div class="nb-card"><div class="empty-hand">做完真题或模拟卷后，在这里记录成绩走势</div></div>`
        : list
            .map(
              (p) => `
          <div class="nb-card">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <div>
                <span class="todo-tag">${SUBJECT_MAP[p.subjectId]?.shortName || ''}</span>
                <strong>${escapeHtml(p.name)}</strong>
              </div>
              <span style="font-size:19px; font-weight:800; color:var(--theme-primary);">${p.score} 分</span>
            </div>
            <div style="font-size:11.5px; color:var(--ink-muted); margin-top:4px;">${p.date} · 用时 ${p.minutes} 分钟</div>
            ${p.note ? `<div style="font-size:13px; color:var(--ink-secondary); margin-top:6px;">${escapeHtml(p.note)}</div>` : ''}
            <div style="text-align:right; margin-top:6px;">
              <button class="btn btn-sm" data-del-paper="${p.id}" style="color:var(--state-weak);">删除</button>
            </div>
          </div>
        `
            )
            .join('')
    }
  `;

  container.querySelector('#btn-add-paper').onclick = () => openAddPaperModal(ctx);
  container.querySelectorAll('[data-del-paper]').forEach((el) => {
    el.onclick = async () => {
      await db.delete('papers', el.dataset.delPaper);
      showToast('已删除');
      await refresh();
    };
  });
}

export function renderReport(container, ctx) {
  const { state, showToast } = ctx;
  const week = getWeekRange();
  const weekSessions = state.focusSessions.filter((s) => s.date >= week.start && s.date <= week.end);
  const weekMins = weekSessions.reduce((sum, s) => sum + (s.minutes || 0), 0);
  const weekMistakes = state.mistakes.filter((m) => m.date >= week.start && m.date <= week.end).length;
  const est = computeEstimates(state.masteryMap, state.settings.targets);

  const bySubj = SUBJECTS.map((s) => {
    const mins = weekSessions.filter((x) => x.subjectId === s.id).reduce((a, b) => a + (b.minutes || 0), 0);
    return `${s.shortName} ${formatMinutesToHours(mins)}h`;
  }).join(' / ');

  const reportText = `【中财431 考研周报 ${week.label}】\n- 本周专注：${formatMinutesToHours(weekMins)} 小时（${bySubj}）\n- 本周新增错题：${weekMistakes} 道\n- 知识库进度：${est.totalLearned}/${est.totalPoints} 个已学\n- 当前预估总分：${est.totalEst} / 目标 ${est.totalTarget} 分`;

  container.innerHTML = `
    <div class="page-header-row">
      <h1 class="page-title">每周周报</h1>
      <button class="btn btn-primary btn-sm" id="btn-copy-report">复制周报</button>
    </div>
    <div class="nb-card">
      <div style="font-size:12px; color:var(--ink-muted); margin-bottom:8px;">周期：${week.label}</div>
      <pre style="white-space:pre-wrap; font-family:inherit; margin:0; font-size:13.5px; line-height:1.75;">${escapeHtml(reportText)}</pre>
    </div>
  `;

  container.querySelector('#btn-copy-report').onclick = async () => {
    try {
      await navigator.clipboard.writeText(reportText);
      showToast('周报已复制 ✓');
    } catch {
      showToast('复制失败');
    }
  };
}

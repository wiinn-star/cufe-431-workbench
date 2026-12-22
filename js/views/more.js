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

export function renderMore(container, ctx) {
  const { state, navigate } = ctx;
  const unmastered = state.mistakes.filter((m) => !m.mastered).length;

  const items = [
    { id: 'plan', title: '规划与考情', desc: '数三全年规划 · 431近5年真题规律' },
    { id: 'today', title: '今天', desc: '待办、打卡和复习' },
    { id: 'report', title: '周报', desc: '本周学了什么，一键复制复盘' },
    { id: 'progress-kp', title: '知识库', desc: '标记每个知识点的掌握状态' },
    { id: 'mistakes', title: '错题本', desc: `未弄懂 ${unmastered} 道 · 支持导PDF` },
    { id: 'stats', title: '统计与复盘', desc: '时间轴、饼图、热力图、日/周/月/年' },
    { id: 'papers', title: '套卷', desc: `真题和模拟题分数记录 (${state.papers.length}套)` },
    { id: 'settings', title: '设置与学校', desc: '换学校主题、目标分、导出备份' }
  ];

  container.innerHTML = `
    <div class="page-header-row">
      <h1 class="page-title">更多</h1>
    </div>
    <div class="dash-grid">
      ${items
        .map(
          (it) => `
        <div class="nb-card clickable" data-go="${it.id}" style="margin-bottom:0; min-height:92px;">
          <div style="font-weight:900; font-size:16px;">${it.title}</div>
          <div style="font-size:12px; color:var(--ink-muted); margin-top:6px;">${it.desc}</div>
        </div>
      `
        )
        .join('')}
    </div>
  `;

  container.querySelectorAll('[data-go]').forEach((el) => {
    el.onclick = () => {
      const go = el.dataset.go;
      if (go === 'progress-kp') navigate('progress', { scrollToKp: true });
      else navigate(go);
    };
  });
}

export function renderSettings(container, ctx) {
  const { state, refresh, showToast } = ctx;
  const s = state.settings;
  const syncCfg = getSyncConfig();
  const syncSt = getSyncStatus();

  container.innerHTML = `
    <div class="page-header-row">
      <h1 class="page-title">设置与备份</h1>
    </div>

    <div class="nb-card">
      <div style="font-weight:900; font-size:16px;">主题</div>
      <div style="font-size:12.5px; color:var(--ink-muted); margin:4px 0 12px;">选一所院校或「上岸」风格，全站配色和插图跟着变</div>

      ${SCHOOL_THEMES.map((t) => {
        const active = s.themeId === t.id;
        return `
          <div class="theme-option" data-theme="${t.id}" style="background:linear-gradient(135deg, ${t.primary}, ${t.primaryDark});">
            <div>
              <div class="theme-option-name">${t.name}</div>
              <div class="theme-option-motto">${t.motto}${active ? ' · 使用中' : ''}</div>
            </div>
            <div class="theme-option-badge ${t.emblemUrl ? 'has-img' : ''}">
              ${t.emblemUrl ? `<img src="${t.emblemUrl}" class="emblem-img" alt="${t.name}校徽" />` : t.shortName}
            </div>
          </div>
        `;
      }).join('')}

      <div style="display:flex; gap:8px; margin-top:10px;">
        <label class="btn btn-sm" style="cursor:pointer;">
          用自己的照片做封面
          <input type="file" id="input-custom-bg" accept="image/*" style="display:none;" />
        </label>
        ${s.customBg ? `<button class="btn btn-sm" id="btn-clear-bg">清除封面</button>` : ''}
      </div>
    </div>

    <div class="nb-card">
      <div style="font-weight:900; font-size:16px; margin-bottom:12px;">考试与目标</div>
      <div class="field-group">
        <label class="field-label">初试日期</label>
        <input type="date" id="set-exam-date" class="input" value="${s.examDate}" />
      </div>
      <div class="field-group">
        <label class="field-label">开始备考日期</label>
        <input type="date" id="set-start-date" class="input" value="${s.startDate}" />
      </div>
      ${SUBJECTS.map(
        (subj) => `
        <div class="field-group">
          <label class="field-label">${subj.name} 目标分（满分 ${subj.fullScore}）</label>
          <input type="number" class="input" data-target-subj="${subj.id}" value="${s.targets[subj.id] ?? subj.defaultTarget}" min="0" max="${subj.fullScore}" />
        </div>
      `
      ).join('')}
      <div class="field-group">
        <label class="field-label">每日目标学习时长（分钟）</label>
        <input type="number" id="set-daily-mins" class="input" value="${s.dailyGoalMinutes}" min="30" max="960" />
      </div>
      <button class="btn btn-primary btn-block" id="btn-save-settings">保存设置</button>
    </div>

    <div class="nb-card">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
        <span style="font-weight:900; font-size:16px;">多设备自动云同步（Supabase）</span>
        <span class="badge ${syncSt.state === 'ok' ? 'badge-ok' : syncSt.state === 'error' ? 'badge-high' : ''}" id="sync-status-badge">${escapeHtml(syncSt.text)}</span>
      </div>
      <div style="font-size:12.5px; color:var(--ink-muted); margin-bottom:10px;">
        手机、平板和电脑填写同一组配置即可自动双向同步（含错题照片、打卡、规划进度）。配置仅保存在本机，安全不泄露。
      </div>
      <div class="field-group">
        <label class="field-label">Supabase Project URL</label>
        <input id="sync-url" class="input" placeholder="https://xxxxxx.supabase.co" value="${escapeHtml(syncCfg.url)}" />
      </div>
      <div class="field-group">
        <label class="field-label">Supabase Publishable / Anon Key</label>
        <input id="sync-key" type="password" class="input" placeholder="eyJhbGciOi... 或 sb_publishable_..." value="${escapeHtml(syncCfg.anonKey)}" />
      </div>
      <div class="field-group">
        <label class="field-label">个人专属同步口令（手机和平板填一样的）</label>
        <input id="sync-pass" class="input" placeholder="例如：cufe431-wiinn-2027" value="${escapeHtml(syncCfg.syncKey)}" />
      </div>
      <div style="display:flex; gap:8px; margin-bottom:8px;">
        <button class="btn btn-primary" id="btn-save-sync" style="flex:1;">保存并立即同步</button>
        <button class="btn" id="btn-sync-now">手动同步</button>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button class="btn btn-sm" id="btn-copy-sql">复制建表 SQL</button>
        <button class="btn btn-sm" id="btn-copy-cfg">复制本机配置给平板</button>
        <button class="btn btn-sm" id="btn-paste-cfg">粘贴配置快速导入</button>
      </div>
    </div>

    <div class="nb-card">
      <div style="font-weight:900; font-size:16px; margin-bottom:6px;">本地备份与应用更新</div>
      <div style="font-size:12.5px; color:var(--ink-muted); margin-bottom:12px;">
        支持手动导出/导入 JSON 备份（含错题照片）；若电脑端优化了新功能，点「检查应用更新」即可立刻拉取最新版，不丢数据。
      </div>
      <div style="display:flex; gap:8px; margin-bottom:8px;">
        <button class="btn btn-primary" id="btn-export-json" style="flex:1;">导出备份</button>
        <label class="btn" style="flex:1; cursor:pointer;">
          导入备份
          <input type="file" id="input-import-json" accept="application/json" style="display:none;" />
        </label>
      </div>
      <button class="btn btn-block" id="btn-check-update">检查并拉取应用更新</button>
    </div>
  `;

  container.querySelectorAll('[data-theme]').forEach((el) => {
    el.onclick = async () => {
      const id = el.dataset.theme;
      const t = SCHOOL_THEMES.find((x) => x.id === id);
      await db.saveSettings({ ...s, themeId: id });
      showToast(`已切换为「${t.name}」主题`);
      await refresh();
    };
  });

  container.querySelector('#input-custom-bg').onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await compressImageFile(file, 900, 0.75);
    await db.saveSettings({ ...s, customBg: dataUrl });
    showToast('已更新自定义封面');
    await refresh();
  };

  container.querySelector('#btn-clear-bg')?.addEventListener('click', async () => {
    await db.saveSettings({ ...s, customBg: '' });
    showToast('已恢复默认院校背景');
    await refresh();
  });

  container.querySelector('#btn-save-settings').onclick = async () => {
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
    showToast('设置已保存！');
    await refresh();
  };

  container.querySelector('#btn-save-sync').onclick = async () => {
    const url = container.querySelector('#sync-url').value.trim();
    const anonKey = container.querySelector('#sync-key').value.trim();
    const syncKey = container.querySelector('#sync-pass').value.trim();
    if (!url || !anonKey || !syncKey) {
      saveSyncConfig({ url, anonKey, syncKey });
      showToast('已关闭或清空云同步配置');
      return refresh();
    }
    saveSyncConfig({ url, anonKey, syncKey });
    showToast('配置已保存，正在连接云端同步…');
    try {
      const res = await syncNow({ silent: false, onPulled: refresh });
      if (res.ok) showToast(res.action === 'pulled' ? '已从云端拉取最新资料！' : '已成功同步到云端 ✓');
      await refresh();
    } catch (err) {
      showToast('连接失败：' + (err?.message || '请检查 URL/Key 和建表 SQL'));
      await refresh();
    }
  };

  container.querySelector('#btn-sync-now').onclick = async () => {
    if (!getSyncConfig().enabled) return showToast('请先填写并保存云同步配置');
    showToast('正在同步…');
    try {
      const res = await syncNow({ silent: false, onPulled: refresh });
      if (res.ok) {
        const msgMap = { pushed: '已上传最新修改 ✓', pulled: '已拉取云端最新数据 ✓', 'up-to-date': '已是最新，无需同步 ✓' };
        showToast(msgMap[res.action] || '同步完成 ✓');
      }
      await refresh();
    } catch (err) {
      showToast('同步失败：' + (err?.message || '网络异常'));
      await refresh();
    }
  };

  container.querySelector('#btn-copy-sql').onclick = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_INIT_SQL);
      showToast('建表 SQL 已复制！去 Supabase SQL Editor 粘贴运行即可');
    } catch {
      ctx.openModal(`<h3 style="margin:0 0 8px;">复制建表 SQL</h3><textarea class="textarea" rows="8" readonly>${escapeHtml(SUPABASE_INIT_SQL)}</textarea><button class="btn btn-primary btn-block" id="btn-sql-ok" style="margin-top:10px;">关闭</button>`);
      document.getElementById('btn-sql-ok').onclick = ctx.closeModal;
    }
  };

  container.querySelector('#btn-copy-cfg').onclick = async () => {
    const cur = getSyncConfig();
    if (!cur.enabled) return showToast('请先在本机保存有效的云同步配置');
    const token = btoa(unescape(encodeURIComponent(JSON.stringify({ u: cur.url, k: cur.anonKey, p: cur.syncKey }))));
    try {
      await navigator.clipboard.writeText(token);
      showToast('配置口令已复制！在平板点「粘贴配置快速导入」即可');
    } catch {
      showToast('复制失败，请手动记录三项配置');
    }
  };

  container.querySelector('#btn-paste-cfg').onclick = () => {
    ctx.openModal(`
      <h3 style="margin:0 0 8px;">粘贴配置快速导入</h3>
      <div style="font-size:12.5px; color:var(--ink-muted); margin-bottom:8px;">把手机上复制的配置口令粘贴到下方：</div>
      <textarea id="inp-cfg-token" class="textarea" rows="4" placeholder="粘贴一长串配置口令…"></textarea>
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
        showToast('配置已导入，正在拉取云端数据…');
        await syncNow({ silent: true, onPulled: refresh });
        await refresh();
      } catch {
        showToast('配置口令格式无效，请重新复制');
      }
    };
  };

  container.querySelector('#btn-check-update').onclick = async () => {
    showToast('正在检查最新版本…');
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
  };

  container.querySelector('#btn-export-json').onclick = async () => {
    const data = await db.exportAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `中财431考研工作台备份_${todayStr()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('备份已导出');
  };

  container.querySelector('#input-import-json').onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await db.importAll(parsed);
      showToast('备份导入成功！');
      await refresh();
    } catch {
      showToast('导入失败：文件格式无效');
    }
  };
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
    showToast('套卷成绩已记录！');
    await refresh();
  };
}

export function renderPapers(container, ctx) {
  const { state, refresh, showToast } = ctx;
  const list = [...state.papers].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  container.innerHTML = `
    <div class="page-header-row">
      <h1 class="page-title">套卷与真题</h1>
      <button class="btn btn-primary btn-sm" id="btn-add-paper">+ 记一套卷</button>
    </div>
    ${
      list.length === 0
        ? `<div class="nb-card"><div class="empty-hand">还没有套卷记录。做完近5年央财431真题或数三真题后，在这里记录分数走势。</div></div>`
        : list
            .map(
              (p) => `
          <div class="nb-card">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <div>
                <span class="todo-tag">${SUBJECT_MAP[p.subjectId]?.shortName || ''}</span>
                <strong>${escapeHtml(p.name)}</strong>
              </div>
              <span style="font-size:20px; font-weight:900; color:var(--theme-primary);">${p.score} 分</span>
            </div>
            <div style="font-size:12px; color:var(--ink-muted); margin-top:4px;">${p.date} · 用时 ${p.minutes} 分钟</div>
            ${p.note ? `<div style="font-size:13px; margin-top:6px;">${escapeHtml(p.note)}</div>` : ''}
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
      showToast('已删除该套卷记录');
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
      <h1 class="page-title">本周周报</h1>
      <button class="btn btn-primary btn-sm" id="btn-copy-report">复制周报</button>
    </div>
    <div class="nb-card">
      <div style="font-size:12.5px; color:var(--ink-muted); margin-bottom:8px;">周期：${week.label}</div>
      <pre style="white-space:pre-wrap; font-family:inherit; margin:0; font-size:14px; line-height:1.75;">${escapeHtml(reportText)}</pre>
    </div>
  `;

  container.querySelector('#btn-copy-report').onclick = async () => {
    try {
      await navigator.clipboard.writeText(reportText);
      showToast('周报已复制到剪贴板！');
    } catch {
      showToast('复制失败，请手动选中复制');
    }
  };
}

export function renderStats(container, ctx) {
  const { state } = ctx;
  const totalMins = state.focusSessions.reduce((s, x) => s + (x.minutes || 0), 0);

  container.innerHTML = `
    <div class="page-header-row">
      <h1 class="page-title">专注统计</h1>
    </div>
    <div class="nb-card">
      <div style="font-size:13px; color:var(--ink-muted);">累计专注总时长</div>
      <div style="font-size:34px; font-weight:900; color:var(--theme-primary);">${formatMinutesToHours(totalMins)} <span style="font-size:16px;">小时</span></div>
      <div style="font-size:12px; color:var(--ink-muted);">共 ${state.focusSessions.length} 次专注记录</div>
    </div>
    <div class="nb-card">
      <div style="font-weight:800; font-size:15px; margin-bottom:10px;">各科时间分布</div>
      ${SUBJECTS.map((subj) => {
        const mins = state.focusSessions
          .filter((x) => x.subjectId === subj.id)
          .reduce((a, b) => a + (b.minutes || 0), 0);
        const pct = totalMins > 0 ? Math.round((mins / totalMins) * 100) : 0;
        return `
          <div style="margin-bottom:10px;">
            <div style="display:flex; justify-content:space-between; font-size:13px; margin-bottom:4px;">
              <strong>${subj.name}</strong>
              <span>${formatMinutesToHours(mins)} h (${pct}%)</span>
            </div>
            <div class="subject-bar-track">
              <div style="width:${pct}%; background:var(--theme-primary);"></div>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

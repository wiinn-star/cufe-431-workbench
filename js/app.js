import { SCHOOL_THEMES } from './data/themes.js';
import { db, setDbWriteHook } from './db.js';
import { ICONS } from './icons.js';
import { getSyncStatus, markLocalDirty, onSyncStatusChange, syncNow } from './sync.js';
import { renderFocus } from './views/focus.js';
import { openAddMistakeModal, renderMistakes } from './views/mistakes.js';
import {
  openAddPaperModal,
  renderMore,
  renderPapers,
  renderReport,
  renderSettings
} from './views/more.js';
import { renderOverview } from './views/overview.js';
import { renderPlan } from './views/plan.js';
import { renderProgress } from './views/progress.js';
import { renderStats } from './views/stats.js';
import { renderToday } from './views/today.js';

let currentRoute = 'overview';
let currentRouteOpts = {};
let toastTimer = null;

const state = {
  settings: null,
  masteryMap: {},
  planChecks: {},
  todos: [],
  focusSessions: [],
  mistakes: [],
  papers: []
};

function applyTheme(settings) {
  const theme = SCHOOL_THEMES.find((t) => t.id === settings.themeId) || SCHOOL_THEMES[0];
  const root = document.documentElement;
  root.style.setProperty('--theme-primary', theme.primary);
  root.style.setProperty('--theme-primary-dark', theme.primaryDark);
  root.style.setProperty('--theme-primary-light', theme.primaryLight);
  root.style.setProperty('--theme-accent', theme.accent);

  document.getElementById('meta-theme-color')?.setAttribute('content', theme.primary);
  const emblemEl = document.getElementById('header-emblem');
  if (theme.emblemUrl) {
    emblemEl.classList.add('has-img');
    emblemEl.innerHTML = `<img src="${theme.emblemUrl}" class="emblem-img" alt="${theme.name}校徽" />`;
  } else {
    emblemEl.classList.remove('has-img');
    emblemEl.textContent = theme.shortName;
  }
  const syncSt = getSyncStatus();
  const syncSuffix = syncSt.state !== 'off' ? ` · ${syncSt.text}` : '';
  document.getElementById('header-subtitle').textContent = `目标 · ${theme.name} 431${syncSuffix}`;
  return theme;
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2200);
}

function openModal(html) {
  const backdrop = document.getElementById('modal-backdrop');
  const box = document.getElementById('modal-box');
  box.innerHTML = html;
  backdrop.classList.remove('hidden');
}

function closeModal() {
  document.getElementById('modal-backdrop').classList.add('hidden');
}

function closeQuickSheet() {
  document.getElementById('quick-sheet-backdrop').classList.add('hidden');
}

async function loadState() {
  const [settings, masteryMap, planChecks, todos, focusSessions, mistakes, papers] = await Promise.all([
    db.getSettings(),
    db.getMasteryMap(),
    db.getPlanChecks(),
    db.getAll('todos'),
    db.getAll('focusSessions'),
    db.getAll('mistakes'),
    db.getAll('papers')
  ]);
  state.settings = settings;
  state.masteryMap = masteryMap;
  state.planChecks = planChecks;
  state.todos = todos;
  state.focusSessions = focusSessions;
  state.mistakes = mistakes;
  state.papers = papers;
}

function render() {
  const theme = applyTheme(state.settings);
  const main = document.getElementById('app-main');
  main.classList.toggle('focus-mode', currentRoute === 'focus');

  // Highlight active bottom nav
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === currentRoute);
  });

  const ctx = {
    state,
    theme,
    navigate,
    refresh,
    showToast,
    openModal,
    closeModal
  };

  switch (currentRoute) {
    case 'overview':
      renderOverview(main, ctx);
      break;
    case 'today':
      renderToday(main, ctx);
      break;
    case 'focus':
      renderFocus(main, ctx, currentRouteOpts);
      break;
    case 'progress':
      renderProgress(main, ctx, currentRouteOpts);
      break;
    case 'mistakes':
      renderMistakes(main, ctx);
      break;
    case 'more':
      renderMore(main, ctx);
      break;
    case 'settings':
      renderSettings(main, ctx);
      break;
    case 'papers':
      renderPapers(main, ctx);
      break;
    case 'report':
      renderReport(main, ctx);
      break;
    case 'stats':
      renderStats(main, ctx);
      break;
    case 'plan':
      renderPlan(main, ctx, currentRouteOpts);
      break;
    default:
      renderOverview(main, ctx);
  }
}

function navigate(route, opts = {}) {
  currentRoute = route;
  currentRouteOpts = opts;
  document.getElementById('app-main').scrollTop = 0;
  render();
}

async function refresh() {
  await loadState();
  render();
}

function initUI() {
  // Inject bottom nav icons
  document.querySelectorAll('[data-icon]').forEach((el) => {
    el.innerHTML = ICONS[el.dataset.icon] || '';
  });

  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.onclick = () => navigate(btn.dataset.tab);
  });

  document.getElementById('header-brand').onclick = () => navigate('overview');
  document.getElementById('btn-header-more').onclick = () => navigate('more');

  // Quick Record Sheet
  const sheetBackdrop = document.getElementById('quick-sheet-backdrop');
  document.getElementById('btn-quick-record').onclick = () => sheetBackdrop.classList.remove('hidden');
  document.getElementById('btn-close-quick-sheet').onclick = closeQuickSheet;
  sheetBackdrop.onclick = (e) => {
    if (e.target === sheetBackdrop) closeQuickSheet();
  };

  document.querySelectorAll('[data-quick]').forEach((btn) => {
    btn.onclick = () => {
      closeQuickSheet();
      const ctx = {
        state,
        theme: applyTheme(state.settings),
        navigate,
        refresh,
        showToast,
        openModal,
        closeModal
      };
      const act = btn.dataset.quick;
      if (act === 'add-mistake') openAddMistakeModal(ctx);
      else if (act === 'start-focus') navigate('focus');
      else if (act === 'add-paper') openAddPaperModal(ctx);
      else if (act === 'view-mistakes') navigate('mistakes');
    };
  });

  // Modal backdrop click close
  const modalBackdrop = document.getElementById('modal-backdrop');
  modalBackdrop.onclick = (e) => {
    if (e.target === modalBackdrop) closeModal();
  };

  // Register Service Worker for PWA
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

async function boot() {
  initUI();
  setDbWriteHook(markLocalDirty);
  onSyncStatusChange(() => {
    if (state.settings) applyTheme(state.settings);
    const badge = document.getElementById('sync-status-badge');
    if (badge) {
      const st = getSyncStatus();
      badge.textContent = st.text;
    }
  });
  await loadState();
  render();

  // Auto-sync on startup, reconnect, and app resume
  const triggerSync = () => syncNow({ silent: true, onPulled: refresh });
  triggerSync();
  window.addEventListener('online', triggerSync);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') triggerSync();
  });
}

boot();

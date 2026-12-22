import { db } from './db.js';

const CFG_KEY = 'cufe_431_sync_config_v1';
const META_KEY = 'cufe_431_sync_meta_v1';

// Pre-configured CUFE 431 Supabase endpoint (public client URL + anon key; personal data is isolated by syncKey)
const DEFAULT_SUPABASE_URL = 'https://gtvmgrwgumtsqpjcsvjm.supabase.co';
const DEFAULT_SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd0dm1ncndndW10c3FwamNzdmptIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc5NDI2NjIsImV4cCI6MjExMzUxODY2Mn0.9L3Xp8KldhlpadxFAkO8Q8ihDHHUrORJgYUoh6FkV0w';

let pushTimer = null;
let isSyncing = false;
let statusListener = null;

export const SUPABASE_INIT_SQL = `create table if not exists workbench_sync (
  sync_key text primary key,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

alter table workbench_sync enable row level security;

drop policy if exists "allow_workbench_sync" on workbench_sync;
create policy "allow_workbench_sync" on workbench_sync
  for all using (true) with check (true);`;

export function getSyncConfig() {
  try {
    const raw = localStorage.getItem(CFG_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return { url: DEFAULT_SUPABASE_URL, anonKey: DEFAULT_SUPABASE_KEY, syncKey: '', enabled: false };
}

export function saveSyncConfig(cfg) {
  const clean = {
    url: (cfg.url || '').trim().replace(/\/+$/, ''),
    anonKey: (cfg.anonKey || '').trim(),
    syncKey: (cfg.syncKey || '').trim(),
    enabled: !!(cfg.url && cfg.anonKey && cfg.syncKey)
  };
  localStorage.setItem(CFG_KEY, JSON.stringify(clean));
  return clean;
}

export function getSyncMeta() {
  try {
    const raw = localStorage.getItem(META_KEY);
    return raw ? JSON.parse(raw) : { localUpdatedAt: 0, lastSyncedAt: 0, pendingPush: false, lastError: '' };
  } catch {
    return { localUpdatedAt: 0, lastSyncedAt: 0, pendingPush: false, lastError: '' };
  }
}

function saveSyncMeta(patch) {
  const next = { ...getSyncMeta(), ...patch };
  localStorage.setItem(META_KEY, JSON.stringify(next));
  if (statusListener) statusListener(getSyncStatus());
  return next;
}

export function onSyncStatusChange(fn) {
  statusListener = fn;
}

export function getSyncStatus() {
  const cfg = getSyncConfig();
  const meta = getSyncMeta();
  if (!cfg.enabled) return { state: 'off', text: '未开启云同步' };
  if (isSyncing) return { state: 'syncing', text: '正在同步…' };
  if (!navigator.onLine) return { state: 'offline', text: meta.pendingPush ? '离线（有待同步修改）' : '离线模式' };
  if (meta.lastError) return { state: 'error', text: '同步异常：' + meta.lastError };
  if (meta.pendingPush) return { state: 'pending', text: '等待自动上传…' };
  if (meta.lastSyncedAt) {
    const d = new Date(meta.lastSyncedAt);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return { state: 'ok', text: `已同步 · ${hh}:${mm}` };
  }
  return { state: 'ready', text: '已配置，等待首次同步' };
}

export function markLocalDirty() {
  const now = Date.now();
  saveSyncMeta({ localUpdatedAt: now, pendingPush: true, lastError: '' });
  const cfg = getSyncConfig();
  if (!cfg.enabled) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    syncNow({ silent: true });
  }, 2200);
}

function buildAuthHeaders(cfg, extra = {}) {
  const headers = { apikey: cfg.anonKey, ...extra };
  if (cfg.anonKey.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${cfg.anonKey}`;
  }
  return headers;
}

async function fetchCloudRow(cfg) {
  const endpoint = `${cfg.url}/rest/v1/workbench_sync?sync_key=eq.${encodeURIComponent(cfg.syncKey)}&select=payload,updated_at`;
  const res = await fetch(endpoint, {
    headers: buildAuthHeaders(cfg, { Accept: 'application/json' })
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} ${txt.slice(0, 60)}`);
  }
  const rows = await res.json();
  return rows[0] || null;
}

async function upsertCloudRow(cfg, payload, updatedAtIso) {
  const endpoint = `${cfg.url}/rest/v1/workbench_sync`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: buildAuthHeaders(cfg, {
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates'
    }),
    body: JSON.stringify({
      sync_key: cfg.syncKey,
      payload,
      updated_at: updatedAtIso
    })
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} ${txt.slice(0, 60)}`);
  }
}

export async function syncNow({ silent = false, onPulled = null } = {}) {
  const cfg = getSyncConfig();
  if (!cfg.enabled) return { ok: false, reason: 'disabled' };
  if (!navigator.onLine) {
    if (statusListener) statusListener(getSyncStatus());
    return { ok: false, reason: 'offline' };
  }
  if (isSyncing) return { ok: false, reason: 'busy' };

  isSyncing = true;
  if (statusListener) statusListener(getSyncStatus());

  try {
    const meta = getSyncMeta();
    const cloud = await fetchCloudRow(cfg);
    const cloudMs = cloud?.updated_at ? Date.parse(cloud.updated_at) : 0;

    let action = 'noop';
    if (!cloud || (meta.pendingPush && meta.localUpdatedAt >= cloudMs)) {
      // Push local snapshot to cloud
      const snapshot = await db.exportAll();
      const nowMs = Date.now();
      await upsertCloudRow(cfg, snapshot, new Date(nowMs).toISOString());
      saveSyncMeta({ lastSyncedAt: nowMs, localUpdatedAt: nowMs, pendingPush: false, lastError: '' });
      action = 'pushed';
    } else if (cloudMs > meta.lastSyncedAt) {
      // Pull newer cloud snapshot into IndexedDB (suppress dirty flag during import)
      await db.importAll(cloud.payload, { silent: true });
      const nowMs = Date.now();
      saveSyncMeta({ lastSyncedAt: Math.max(nowMs, cloudMs), localUpdatedAt: cloudMs, pendingPush: false, lastError: '' });
      action = 'pulled';
      if (onPulled) await onPulled();
    } else {
      saveSyncMeta({ lastSyncedAt: Date.now(), pendingPush: false, lastError: '' });
      action = 'up-to-date';
    }

    isSyncing = false;
    if (statusListener) statusListener(getSyncStatus());
    return { ok: true, action };
  } catch (err) {
    isSyncing = false;
    saveSyncMeta({ lastError: err?.message || '网络错误' });
    if (!silent) throw err;
    return { ok: false, error: err?.message };
  }
}

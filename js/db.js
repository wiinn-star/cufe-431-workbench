const DB_NAME = 'cufe_431_workbench_db';
const DB_VERSION = 1;

let onWriteCallback = null;
export function setDbWriteHook(fn) {
  onWriteCallback = fn;
}
function notifyWrite(silent) {
  if (!silent && onWriteCallback) onWriteCallback();
}

const DEFAULT_SETTINGS = {
  themeId: 'cufe',
  customBg: '',
  examDate: '2027-12-25',
  startDate: '2026-12-21',
  dailyGoalMinutes: 480,
  targets: {
    math3: 120,
    finance431: 120,
    english1: 75,
    politics: 75
  },
  checkins: [
    { id: 'vocab', title: '背单词', dates: [] },
    { id: 'politics', title: '政治/431背诵', dates: [] }
  ]
};

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('kv')) {
        db.createObjectStore('kv', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('todos')) {
        db.createObjectStore('todos', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('focusSessions')) {
        db.createObjectStore('focusSessions', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('mistakes')) {
        db.createObjectStore('mistakes', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('papers')) {
        db.createObjectStore('papers', { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function txStore(storeName, mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const result = fn(store);
    tx.oncomplete = () => resolve(result?.result !== undefined ? result.result : result);
    tx.onerror = () => reject(tx.error);
  });
}

export const db = {
  async getKV(key, fallback = null) {
    const row = await txStore('kv', 'readonly', (s) => s.get(key));
    return row ? row.value : fallback;
  },
  async setKV(key, value, opts = {}) {
    const res = await txStore('kv', 'readwrite', (s) => s.put({ key, value }));
    notifyWrite(opts.silent);
    return res;
  },
  async getSettings() {
    const saved = await this.getKV('settings', null);
    return saved
      ? {
          ...DEFAULT_SETTINGS,
          ...saved,
          targets: { ...DEFAULT_SETTINGS.targets, ...(saved.targets || {}) },
          checkins: saved.checkins || DEFAULT_SETTINGS.checkins
        }
      : { ...DEFAULT_SETTINGS };
  },
  async saveSettings(settings, opts = {}) {
    return this.setKV('settings', settings, opts);
  },
  async getMasteryMap() {
    return (await this.getKV('masteryMap', {})) || {};
  },
  async saveMasteryMap(map, opts = {}) {
    return this.setKV('masteryMap', map, opts);
  },
  async getPlanChecks() {
    return (await this.getKV('planChecks', {})) || {};
  },
  async savePlanChecks(map, opts = {}) {
    return this.setKV('planChecks', map, opts);
  },
  async getAll(storeName) {
    return (await txStore(storeName, 'readonly', (s) => s.getAll())) || [];
  },
  async put(storeName, item, opts = {}) {
    const res = await txStore(storeName, 'readwrite', (s) => s.put(item));
    notifyWrite(opts.silent);
    return res;
  },
  async delete(storeName, id, opts = {}) {
    const res = await txStore(storeName, 'readwrite', (s) => s.delete(id));
    notifyWrite(opts.silent);
    return res;
  },
  async exportAll() {
    const [settings, masteryMap, planChecks, todos, focusSessions, mistakes, papers] = await Promise.all([
      this.getSettings(),
      this.getMasteryMap(),
      this.getPlanChecks(),
      this.getAll('todos'),
      this.getAll('focusSessions'),
      this.getAll('mistakes'),
      this.getAll('papers')
    ]);
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      settings,
      masteryMap,
      planChecks,
      todos,
      focusSessions,
      mistakes,
      papers
    };
  },
  async importAll(payload, opts = {}) {
    if (!payload || typeof payload !== 'object') throw new Error('备份文件格式不正确');
    if (payload.settings) await this.saveSettings(payload.settings, { silent: true });
    if (payload.masteryMap) {
      const current = await this.getMasteryMap();
      await this.saveMasteryMap({ ...current, ...payload.masteryMap }, { silent: true });
    }
    if (payload.planChecks) {
      const currentChecks = await this.getPlanChecks();
      await this.savePlanChecks({ ...currentChecks, ...payload.planChecks }, { silent: true });
    }
    const stores = ['todos', 'focusSessions', 'mistakes', 'papers'];
    for (const name of stores) {
      if (Array.isArray(payload[name])) {
        for (const item of payload[name]) {
          if (item && item.id) await this.put(name, item, { silent: true });
        }
      }
    }
    notifyWrite(opts.silent);
  }
};

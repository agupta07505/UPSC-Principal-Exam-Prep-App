import type {
  AppSettings,
  ExamAttempt,
  Folder,
  InProgressSession,
  MistakeRecord,
  Notebook,
  SavedQuestionRecord,
} from '../types/schema';
import { db, DEFAULT_SETTINGS } from './database';

export interface MongoHealth {
  reachable: boolean;
  connected: boolean;
  dbName?: string;
  reason?: string;
}

interface RemoteStatePayload {
  notebooks: Notebook[];
  folders: Folder[];
  savedQuestions: SavedQuestionRecord[];
  mistakes: MistakeRecord[];
  attempts: ExamAttempt[];
  inProgress: InProgressSession[];
  settings: AppSettings | null;
}

const DIRTY_KEY = 'prepnotes_mongo_dirty';
let cachedConnected = false;

function markDirty(val: boolean) {
  try {
    if (val) localStorage.setItem(DIRTY_KEY, '1');
    else localStorage.removeItem(DIRTY_KEY);
  } catch {
    // ignore storage quota errors
  }
}

function isDirty(): boolean {
  try {
    return localStorage.getItem(DIRTY_KEY) === '1';
  } catch {
    return false;
  }
}

export async function checkMongoHealth(): Promise<MongoHealth> {
  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    if (!res.ok) {
      cachedConnected = false;
      return { reachable: true, connected: false, reason: `HTTP ${res.status}` };
    }
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) {
      cachedConnected = false;
      return { reachable: false, connected: false, reason: 'API endpoint not available' };
    }
    const data = (await res.json()) as {
      mongoConnected?: boolean;
      dbName?: string;
      reason?: string;
    };
    cachedConnected = Boolean(data.mongoConnected);
    return {
      reachable: true,
      connected: cachedConnected,
      dbName: data.dbName,
      reason: data.reason,
    };
  } catch {
    cachedConnected = false;
    return {
      reachable: false,
      connected: false,
      reason: 'Offline — using local storage',
    };
  }
}

/**
 * Push all local Dexie records to MongoDB in safe chunked requests
 * (avoids Vercel's 4.5 MB serverless request body cap!).
 */
export async function pushAllLocalToMongo(): Promise<{
  ok: boolean;
  message: string;
}> {
  const health = await checkMongoHealth();
  if (!health.connected) {
    markDirty(true);
    return {
      ok: false,
      message: health.reason || 'MongoDB not connected.',
    };
  }

  try {
    const [notebooks, folders, savedQuestions, mistakes, attempts, inProgress, settings] =
      await Promise.all([
        db.notebooks.toArray(),
        db.folders.toArray(),
        db.savedQuestions.toArray(),
        db.mistakes.toArray(),
        db.attempts.toArray(),
        db.inProgress.toArray(),
        db.settings.get('default'),
      ]);

    // Upload each notebook individually so payload stays far below 4.5 MB
    for (const nb of notebooks) {
      const r = await fetch(`/api/notebooks/${encodeURIComponent(nb.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nb),
      });
      if (!r.ok) {
        const err = await r.json().catch(() => ({}));
        markDirty(true);
        return { ok: false, message: err?.error || `Notebook sync failed (${r.status})` };
      }
    }

    // Upload user progress collections together (and inProgress individually to stay tiny)
    const metaRes = await fetch('/api/sync/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        folders,
        savedQuestions,
        mistakes,
        settings: settings ? { ...settings, geminiApiKey: '' } : undefined,
      }),
    });
    if (!metaRes.ok) {
      const err = await metaRes.json().catch(() => ({}));
      markDirty(true);
      return { ok: false, message: err?.error || `Sync failed (${metaRes.status})` };
    }

    for (const att of attempts) {
      const r = await fetch(`/api/attempts/${encodeURIComponent(att.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(att),
      });
      if (!r.ok) markDirty(true);
    }

    for (const sess of inProgress) {
      const r = await fetch(`/api/in-progress/${encodeURIComponent(sess.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sess),
      });
      if (!r.ok) markDirty(true);
    }

    cachedConnected = true;
    markDirty(false);
    return {
      ok: true,
      message: `Synced ${notebooks.length} papers, ${savedQuestions.length} saved & ${mistakes.length} mistakes to MongoDB.`,
    };
  } catch (err) {
    markDirty(true);
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Sync failed',
    };
  }
}

/**
 * True two-way timestamp-aware merge between local Dexie and MongoDB Atlas:
 * - Newer record wins on both sides
 * - Missing records on either side are copied to the other side
 * - Local Gemini API key is ALWAYS preserved per device
 */
export async function syncStartupWithMongo(): Promise<MongoHealth> {
  const health = await checkMongoHealth();
  if (!health.connected) return health;

  try {
    const res = await fetch('/api/sync/state', { cache: 'no-store' });
    if (!res.ok) return health;
    const remote = (await res.json()) as RemoteStatePayload;

    const [
      localNotebooks,
      localFolders,
      localSaved,
      localMistakes,
      localAttempts,
      localInProgress,
      localSettings,
    ] = await Promise.all([
      db.notebooks.toArray(),
      db.folders.toArray(),
      db.savedQuestions.toArray(),
      db.mistakes.toArray(),
      db.attempts.toArray(),
      db.inProgress.toArray(),
      db.settings.get('default'),
    ]);

    // First-time seed if Atlas is completely empty
    if (
      remote.notebooks.length === 0 &&
      remote.folders.length === 0 &&
      remote.savedQuestions.length === 0 &&
      remote.mistakes.length === 0 &&
      remote.attempts.length === 0
    ) {
      await pushAllLocalToMongo();
      return health;
    }

    // 1. Folders (newer updatedAt wins)
    const remoteFolderMap = new Map(remote.folders.map((f) => [f.id, f]));
    const localFolderMap = new Map(localFolders.map((f) => [f.id, f]));
    const foldersToPush: Folder[] = [];
    const foldersToPull: Folder[] = [];
    for (const lf of localFolders) {
      const rf = remoteFolderMap.get(lf.id);
      if (!rf || lf.updatedAt > rf.updatedAt) foldersToPush.push(lf);
    }
    for (const rf of remote.folders) {
      const lf = localFolderMap.get(rf.id);
      if (!lf || rf.updatedAt >= lf.updatedAt) foldersToPull.push(rf);
    }

    // 2. Notebooks (newer updatedAt wins; push individually to stay < 4.5 MB)
    const remoteNbMap = new Map(remote.notebooks.map((n) => [n.id, n]));
    const localNbMap = new Map(localNotebooks.map((n) => [n.id, n]));
    const nbsToPush: Notebook[] = [];
    const nbsToPull: Notebook[] = [];
    for (const ln of localNotebooks) {
      const rn = remoteNbMap.get(ln.id);
      if (!rn || ln.updatedAt > rn.updatedAt) nbsToPush.push(ln);
    }
    for (const rn of remote.notebooks) {
      const ln = localNbMap.get(rn.id);
      if (!ln || rn.updatedAt >= ln.updatedAt) nbsToPull.push(rn);
    }

    // 3. Saved questions (newer savedAt wins)
    const remoteSavedMap = new Map(remote.savedQuestions.map((s) => [s.key, s]));
    const localSavedMap = new Map(localSaved.map((s) => [s.key, s]));
    const savedToPush: SavedQuestionRecord[] = [];
    const savedToPull: SavedQuestionRecord[] = [];
    for (const ls of localSaved) {
      const rs = remoteSavedMap.get(ls.key);
      if (!rs || ls.savedAt > rs.savedAt) savedToPush.push(ls);
    }
    for (const rs of remote.savedQuestions) {
      const ls = localSavedMap.get(rs.key);
      if (!ls || rs.savedAt >= ls.savedAt) savedToPull.push(rs);
    }

    // 4. Mistakes (latest lastAttemptAt wins, preserve max wrongCount)
    const remoteMistakeMap = new Map(remote.mistakes.map((m) => [m.key, m]));
    const localMistakeMap = new Map(localMistakes.map((m) => [m.key, m]));
    const mistakesToPush: MistakeRecord[] = [];
    const mistakesToPull: MistakeRecord[] = [];
    for (const lm of localMistakes) {
      const rm = remoteMistakeMap.get(lm.key);
      if (!rm || lm.lastAttemptAt > rm.lastAttemptAt) {
        mistakesToPush.push(
          rm
            ? {
                ...lm,
                wrongCount: Math.max(lm.wrongCount, rm.wrongCount),
                rightAfterWrongCount: Math.max(
                  lm.rightAfterWrongCount,
                  rm.rightAfterWrongCount
                ),
              }
            : lm
        );
      }
    }
    for (const rm of remote.mistakes) {
      const lm = localMistakeMap.get(rm.key);
      if (!lm || rm.lastAttemptAt >= lm.lastAttemptAt) {
        mistakesToPull.push(
          lm
            ? {
                ...rm,
                wrongCount: Math.max(rm.wrongCount, lm.wrongCount),
                rightAfterWrongCount: Math.max(
                  rm.rightAfterWrongCount,
                  lm.rightAfterWrongCount
                ),
              }
            : rm
        );
      }
    }

    // 5. Attempts (union by id)
    const remoteAttIds = new Set(remote.attempts.map((a) => a.id));
    const localAttIds = new Set(localAttempts.map((a) => a.id));
    const attemptsToPush = localAttempts.filter((a) => !remoteAttIds.has(a.id));
    const attemptsToPull = remote.attempts.filter((a) => !localAttIds.has(a.id));

    // 6. Per-paper in-progress sessions (newer updatedAt wins)
    const remoteProgMap = new Map(remote.inProgress.map((p) => [p.id, p]));
    const localProgMap = new Map(localInProgress.map((p) => [p.id, p]));
    const progToPush: InProgressSession[] = [];
    const progToPull: InProgressSession[] = [];
    for (const lp of localInProgress) {
      const rp = remoteProgMap.get(lp.id);
      if (!rp || lp.updatedAt > rp.updatedAt) progToPush.push(lp);
    }
    for (const rp of remote.inProgress) {
      const lp = localProgMap.get(rp.id);
      if (!lp || rp.updatedAt >= lp.updatedAt) progToPull.push(rp);
    }

    // Apply pulls into local Dexie
    if (foldersToPull.length) await db.folders.bulkPut(foldersToPull);
    if (nbsToPull.length) await db.notebooks.bulkPut(nbsToPull);
    if (savedToPull.length) await db.savedQuestions.bulkPut(savedToPull);
    if (mistakesToPull.length) await db.mistakes.bulkPut(mistakesToPull);
    if (attemptsToPull.length) await db.attempts.bulkPut(attemptsToPull);
    if (progToPull.length) await db.inProgress.bulkPut(progToPull);

    if (remote.settings) {
      const current = localSettings ?? DEFAULT_SETTINGS;
      await db.settings.put({
        ...current,
        ...remote.settings,
        studentName: 'Surya Nath',
        defaultLanguage: 'en',
        hasOnboardedName: true,
        geminiApiKey: current.geminiApiKey,
      });
    }

    // Push missing/newer local updates to MongoDB
    if (foldersToPush.length || savedToPush.length || mistakesToPush.length || !remote.settings) {
      await fetch('/api/sync/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          folders: foldersToPush,
          savedQuestions: savedToPush,
          mistakes: mistakesToPush,
          settings:
            !remote.settings && localSettings
              ? { ...localSettings, geminiApiKey: '' }
              : undefined,
        }),
      });
    }
    for (const nb of nbsToPush) {
      await fetch(`/api/notebooks/${encodeURIComponent(nb.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nb),
      });
    }
    for (const att of attemptsToPush) {
      await fetch(`/api/attempts/${encodeURIComponent(att.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(att),
      });
    }
    for (const sess of progToPush) {
      await fetch(`/api/in-progress/${encodeURIComponent(sess.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sess),
      });
    }

    cachedConnected = true;
    markDirty(false);
  } catch {
    markDirty(true);
  }

  return health;
}

/** Always attempts the API call (never silently drops on a cold-start blip!) */
function sendBg(url: string, init: RequestInit) {
  void fetch(url, init)
    .then((res) => {
      if (res.ok) {
        cachedConnected = true;
        if (isDirty()) {
          void pushAllLocalToMongo();
        }
      } else {
        markDirty(true);
      }
    })
    .catch(() => {
      cachedConnected = false;
      markDirty(true);
    });
}

// Auto-flush pending local changes when browser regains connectivity or focus
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    void syncStartupWithMongo();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && (!cachedConnected || isDirty())) {
      void syncStartupWithMongo();
    }
  });
}

export const mongoSync = {
  putNotebook(nb: Notebook) {
    sendBg(`/api/notebooks/${encodeURIComponent(nb.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(nb),
    });
  },
  deleteNotebook(id: string) {
    sendBg(`/api/notebooks/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  putFolder(folder: Folder) {
    sendBg(`/api/folders/${encodeURIComponent(folder.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(folder),
    });
  },
  deleteFolder(id: string) {
    sendBg(`/api/folders/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  putSaved(rec: SavedQuestionRecord) {
    sendBg(`/api/saved/${encodeURIComponent(rec.key)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(rec),
    });
  },
  deleteSaved(key: string) {
    sendBg(`/api/saved/${encodeURIComponent(key)}`, { method: 'DELETE' });
  },
  putMistake(rec: MistakeRecord) {
    sendBg(`/api/mistakes/${encodeURIComponent(rec.key)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(rec),
    });
  },
  deleteMistake(key: string) {
    sendBg(`/api/mistakes/${encodeURIComponent(key)}`, { method: 'DELETE' });
  },
  putAttempt(att: ExamAttempt) {
    sendBg(`/api/attempts/${encodeURIComponent(att.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(att),
    });
  },
  deleteAttempt(id: string) {
    sendBg(`/api/attempts/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  putInProgress(sess: InProgressSession) {
    sendBg(`/api/in-progress/${encodeURIComponent(sess.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sess),
    });
  },
  deleteInProgress(id: string) {
    sendBg(`/api/in-progress/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  clearInProgress() {
    sendBg('/api/in-progress', { method: 'DELETE' });
  },
  putSettings(settings: AppSettings) {
    sendBg('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...settings, geminiApiKey: '' }),
    });
  },
};

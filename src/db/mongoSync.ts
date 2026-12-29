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

let cachedConnected = false;

export async function checkMongoHealth(): Promise<MongoHealth> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) {
      cachedConnected = false;
      return { reachable: true, connected: false, reason: `HTTP ${res.status}` };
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
      reason: 'API server not running',
    };
  }
}

export async function pushAllLocalToMongo(): Promise<{
  ok: boolean;
  message: string;
}> {
  const health = await checkMongoHealth();
  if (!health.connected) {
    return {
      ok: false,
      message: health.reason || 'MongoDB not connected.',
    };
  }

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

  const res = await fetch('/api/sync/state', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      notebooks,
      folders,
      savedQuestions,
      mistakes,
      attempts,
      inProgress,
      settings: settings ? { ...settings, geminiApiKey: '' } : undefined,
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    return {
      ok: false,
      message: err?.error || `Sync failed (${res.status})`,
    };
  }

  return {
    ok: true,
    message: `Synced ${notebooks.length} papers to MongoDB (${health.dbName || 'prepnotes'}).`,
  };
}

/**
 * On startup, if MongoDB is connected:
 * - Pull remote state and hydrate Dexie.
 * - Upload any local/bundled papers missing from MongoDB (auto-seeds on first run!).
 */
export async function syncStartupWithMongo(): Promise<MongoHealth> {
  const health = await checkMongoHealth();
  if (!health.connected) return health;

  try {
    const res = await fetch('/api/sync/state');
    if (!res.ok) return health;
    const remote = (await res.json()) as RemoteStatePayload;

    const localNotebooks = await db.notebooks.toArray();
    const remoteNbIds = new Set(remote.notebooks.map((n) => n.id));
    const missingInRemote = localNotebooks.filter((n) => !remoteNbIds.has(n.id));

    if (remote.notebooks.length === 0 && remote.folders.length === 0) {
      await pushAllLocalToMongo();
      return health;
    }

    // Hydrate local Dexie from MongoDB (keeping local Gemini API key)
    if (remote.folders.length) await db.folders.bulkPut(remote.folders);
    if (remote.notebooks.length) await db.notebooks.bulkPut(remote.notebooks);
    if (remote.savedQuestions.length) await db.savedQuestions.bulkPut(remote.savedQuestions);
    if (remote.mistakes.length) await db.mistakes.bulkPut(remote.mistakes);
    if (remote.attempts.length) await db.attempts.bulkPut(remote.attempts);
    if (remote.inProgress.length) {
      await db.inProgress.clear();
      await db.inProgress.bulkPut(remote.inProgress);
    }
    if (remote.settings) {
      const current = (await db.settings.get('default')) ?? DEFAULT_SETTINGS;
      await db.settings.put({
        ...current,
        ...remote.settings,
        studentName: 'Surya Nath',
        defaultLanguage: 'en',
        hasOnboardedName: true,
        geminiApiKey: current.geminiApiKey,
      });
    }

    // Push newly added local/bundled papers not yet in MongoDB
    if (missingInRemote.length > 0) {
      await fetch('/api/sync/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notebooks: missingInRemote }),
      });
    }
  } catch {
    // stay functional offline
  }

  return health;
}

function sendBg(url: string, init: RequestInit) {
  if (!cachedConnected) return;
  void fetch(url, init).catch(() => {
    // keep offline-first UX uninterrupted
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

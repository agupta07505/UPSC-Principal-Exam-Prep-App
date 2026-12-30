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

interface SyncDeletion {
  collection:
    | 'notebooks'
    | 'folders'
    | 'saved_questions'
    | 'mistakes'
    | 'attempts'
    | 'in_progress';
  id: string;
  deletedAt: number;
}

interface RemoteStatePayload {
  notebooks: Notebook[];
  folders: Folder[];
  savedQuestions: SavedQuestionRecord[];
  mistakes: MistakeRecord[];
  attempts: ExamAttempt[];
  inProgress: InProgressSession[];
  settings: AppSettings | null;
  deletions?: SyncDeletion[];
}

const DIRTY_KEY = 'prepnotes_mongo_dirty';
const PENDING_DELETES_KEY = 'prepnotes_pending_deletes';

let cachedConnected = false;
let onUnauthorizedCb: (() => void) | null = null;
let onSyncedCb: (() => void) | null = null;
let syncInFlight: Promise<MongoHealth> | null = null;

export function configureSyncCallbacks(opts: {
  onUnauthorized?: () => void;
  onSynced?: () => void;
}) {
  onUnauthorizedCb = opts.onUnauthorized ?? null;
  onSyncedCb = opts.onSynced ?? null;
}

function markDirty(val: boolean) {
  try {
    if (val) localStorage.setItem(DIRTY_KEY, '1');
    else localStorage.removeItem(DIRTY_KEY);
  } catch {
    // ignore storage errors
  }
}

function isDirty(): boolean {
  try {
    return localStorage.getItem(DIRTY_KEY) === '1';
  } catch {
    return false;
  }
}

function loadPendingDeletes(): SyncDeletion[] {
  try {
    const raw = localStorage.getItem(PENDING_DELETES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePendingDeletes(list: SyncDeletion[]) {
  try {
    if (list.length === 0) localStorage.removeItem(PENDING_DELETES_KEY);
    else localStorage.setItem(PENDING_DELETES_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

function queuePendingDelete(collection: SyncDeletion['collection'], id: string) {
  const list = loadPendingDeletes().filter(
    (d) => !(d.collection === collection && d.id === id)
  );
  list.push({ collection, id, deletedAt: Date.now() });
  savePendingDeletes(list);
}

function removePendingDelete(collection: SyncDeletion['collection'], id: string) {
  const list = loadPendingDeletes().filter(
    (d) => !(d.collection === collection && d.id === id)
  );
  savePendingDeletes(list);
}

function deleteEndpoint(d: SyncDeletion): string {
  const enc = encodeURIComponent(d.id);
  switch (d.collection) {
    case 'notebooks':
      return `/api/notebooks/${enc}`;
    case 'folders':
      return `/api/folders/${enc}`;
    case 'saved_questions':
      return `/api/saved/${enc}`;
    case 'mistakes':
      return `/api/mistakes/${enc}`;
    case 'attempts':
      return `/api/attempts/${enc}`;
    case 'in_progress':
      return `/api/in-progress/${enc}`;
  }
}

async function apiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    credentials: 'include',
    cache: 'no-store',
  });
  if (res.status === 401 && !url.startsWith('/api/auth/')) {
    onUnauthorizedCb?.();
  }
  return res;
}

// ---------- Auth Helpers ----------

export async function checkAuthSession(): Promise<{
  authenticated: boolean;
  userId?: string;
  apiAvailable: boolean;
}> {
  try {
    const res = await apiFetch('/api/auth/me');
    const ct = res.headers.get('content-type') || '';
    if (!res.ok || !ct.includes('application/json')) {
      return { authenticated: false, apiAvailable: false };
    }
    const data = (await res.json()) as { authenticated?: boolean; userId?: string };
    return {
      authenticated: Boolean(data.authenticated),
      userId: data.userId,
      apiAvailable: true,
    };
  } catch {
    return { authenticated: false, apiAvailable: false };
  }
}

export async function loginWithCredentials(
  userId: string,
  password: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await apiFetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, password }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Invalid user ID or password.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not reach server. Please try again.' };
  }
}

export async function logoutSession(): Promise<void> {
  try {
    await apiFetch('/api/auth/logout', { method: 'POST' });
  } catch {
    // ignore network error on logout
  }
}

// ---------- MongoDB Health & Sync ----------

export async function checkMongoHealth(): Promise<MongoHealth> {
  try {
    const res = await apiFetch('/api/health');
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

async function flushPendingDeletes(): Promise<void> {
  const pending = loadPendingDeletes();
  if (pending.length === 0) return;

  const remaining: SyncDeletion[] = [];
  for (const d of pending) {
    try {
      const r = await apiFetch(deleteEndpoint(d), { method: 'DELETE' });
      if (!r.ok && r.status !== 404) {
        remaining.push(d);
      }
    } catch {
      remaining.push(d);
    }
  }
  savePendingDeletes(remaining);
}

/**
 * Push all local Dexie records to MongoDB (respecting pending deletes and
 * uploading notebooks/attempts/sessions individually to stay < 4.5 MB).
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
    await flushPendingDeletes();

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

    for (const nb of notebooks) {
      // Safety invariant: never overwrite Atlas questions with an unloaded metadata shell
      if (!nb.questions || nb.questions.length === 0) continue;
      const r = await apiFetch(`/api/notebooks/${encodeURIComponent(nb.id)}`, {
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

    const metaRes = await apiFetch('/api/sync/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        folders,
        savedQuestions,
        mistakes,
        settings: settings
          ? { ...settings, updatedAt: settings.updatedAt ?? Date.now() }
          : undefined,
      }),
    });
    if (!metaRes.ok) {
      const err = await metaRes.json().catch(() => ({}));
      markDirty(true);
      return { ok: false, message: err?.error || `Sync failed (${metaRes.status})` };
    }

    for (const att of attempts) {
      if (!att.questionSnapshots?.length) continue;
      const r = await apiFetch(`/api/attempts/${encodeURIComponent(att.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(att),
      });
      if (!r.ok) markDirty(true);
    }

    for (const sess of inProgress) {
      if (!sess.questionRefs?.length) continue;
      const r = await apiFetch(`/api/in-progress/${encodeURIComponent(sess.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sess),
      });
      if (!r.ok) markDirty(true);
    }

    cachedConnected = true;
    markDirty(loadPendingDeletes().length > 0);
    return {
      ok: true,
      message: `Synced ${notebooks.length} papers, ${savedQuestions.length} saved & ${mistakes.length} mistakes.`,
    };
  } catch (err) {
    markDirty(true);
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Sync failed',
    };
  }
}

function makeTombstoneMap(deletions: SyncDeletion[] = []): Map<string, number> {
  const map = new Map<string, number>();
  for (const d of deletions) {
    const k = `${d.collection}::${d.id}`;
    const prev = map.get(k) ?? 0;
    if (d.deletedAt > prev) map.set(k, d.deletedAt);
  }
  return map;
}

/**
 * True two-way tombstone-aware sync between local Dexie and MongoDB Atlas:
 * - Replays any local offline deletes first
 * - Deletes any local record killed by a remote tombstone (prevents zombie resurrection!)
 * - Merges remaining items by timestamp (newer wins)
 * - Syncs ALL settings including geminiApiKey, model, batchSize, and examDate
 */
export async function syncStartupWithMongo(): Promise<MongoHealth> {
  if (syncInFlight) return syncInFlight;

  syncInFlight = (async () => {
    const health = await checkMongoHealth();
    if (!health.connected) return health;

    try {
      // 1. Replay offline deletes first so deleted items aren't pulled back
      await flushPendingDeletes();

      // Use lightweight /api/sync/meta (~2 KB instead of ~2.5 MB!)
      const res = await apiFetch('/api/sync/meta');
      if (!res.ok) return health;
      const remote = (await res.json()) as RemoteStatePayload;
      const remoteTombstones = makeTombstoneMap(remote.deletions);
      const localPendingDeletes = makeTombstoneMap(loadPendingDeletes());

      const isDeletedRemotely = (
        coll: SyncDeletion['collection'],
        id: string,
        itemTs: number
      ) => {
        const delTs = remoteTombstones.get(`${coll}::${id}`);
        return delTs !== undefined && itemTs <= delTs;
      };
      const isPendingLocalDelete = (coll: SyncDeletion['collection'], id: string) =>
        localPendingDeletes.has(`${coll}::${id}`);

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

      // Apply remote tombstones to local Dexie first
      const foldersToDeleteLocal: string[] = [];
      for (const f of localFolders) {
        if (isDeletedRemotely('folders', f.id, f.updatedAt)) {
          foldersToDeleteLocal.push(f.id);
        }
      }
      const nbsToDeleteLocal: string[] = [];
      for (const n of localNotebooks) {
        if (isDeletedRemotely('notebooks', n.id, n.updatedAt)) {
          nbsToDeleteLocal.push(n.id);
        }
      }
      const savedToDeleteLocal: string[] = [];
      for (const s of localSaved) {
        if (isDeletedRemotely('saved_questions', s.key, s.savedAt)) {
          savedToDeleteLocal.push(s.key);
        }
      }
      const mistakesToDeleteLocal: string[] = [];
      for (const m of localMistakes) {
        if (isDeletedRemotely('mistakes', m.key, m.lastAttemptAt)) {
          mistakesToDeleteLocal.push(m.key);
        }
      }
      const attemptsToDeleteLocal: string[] = [];
      for (const a of localAttempts) {
        if (isDeletedRemotely('attempts', a.id, a.completedAt ?? a.startedAt)) {
          attemptsToDeleteLocal.push(a.id);
        }
      }
      const progToDeleteLocal: string[] = [];
      for (const p of localInProgress) {
        if (isDeletedRemotely('in_progress', p.id, p.updatedAt)) {
          progToDeleteLocal.push(p.id);
        }
      }

      if (foldersToDeleteLocal.length) await db.folders.bulkDelete(foldersToDeleteLocal);
      if (nbsToDeleteLocal.length) await db.notebooks.bulkDelete(nbsToDeleteLocal);
      if (savedToDeleteLocal.length) await db.savedQuestions.bulkDelete(savedToDeleteLocal);
      if (mistakesToDeleteLocal.length) await db.mistakes.bulkDelete(mistakesToDeleteLocal);
      if (attemptsToDeleteLocal.length) await db.attempts.bulkDelete(attemptsToDeleteLocal);
      if (progToDeleteLocal.length) await db.inProgress.bulkDelete(progToDeleteLocal);

      // Re-read surviving local lists after applying tombstones
      const survFolders = localFolders.filter((f) => !foldersToDeleteLocal.includes(f.id));
      const survNotebooks = localNotebooks.filter((n) => !nbsToDeleteLocal.includes(n.id));
      const survSaved = localSaved.filter((s) => !savedToDeleteLocal.includes(s.key));
      const survMistakes = localMistakes.filter((m) => !mistakesToDeleteLocal.includes(m.key));
      const survAttempts = localAttempts.filter((a) => !attemptsToDeleteLocal.includes(a.id));
      const survProg = localInProgress.filter((p) => !progToDeleteLocal.includes(p.id));

      // First-time seed only if remote is completely empty AND has zero tombstones
      if (
        remote.notebooks.length === 0 &&
        remote.folders.length === 0 &&
        remote.savedQuestions.length === 0 &&
        remote.mistakes.length === 0 &&
        remote.attempts.length === 0 &&
        (remote.deletions?.length ?? 0) === 0
      ) {
        await pushAllLocalToMongo();
        onSyncedCb?.();
        return health;
      }

      // 1. Folders
      const remoteFolderMap = new Map(remote.folders.map((f) => [f.id, f]));
      const localFolderMap = new Map(survFolders.map((f) => [f.id, f]));
      const foldersToPush = survFolders.filter((lf) => {
        if (isPendingLocalDelete('folders', lf.id)) return false;
        const rf = remoteFolderMap.get(lf.id);
        return !rf || lf.updatedAt > rf.updatedAt;
      });
      const foldersToPull = remote.folders.filter((rf) => {
        if (isPendingLocalDelete('folders', rf.id)) return false;
        const lf = localFolderMap.get(rf.id);
        return !lf || rf.updatedAt > lf.updatedAt;
      });

      // 2. Notebooks (merge metadata ONLY without clobbering cached full questions!)
      const remoteNbMap = new Map(remote.notebooks.map((n) => [n.id, n]));
      const localNbMap = new Map(survNotebooks.map((n) => [n.id, n]));
      const nbsToPush = survNotebooks.filter((ln) => {
        if (isPendingLocalDelete('notebooks', ln.id)) return false;
        if (!ln.questions || ln.questions.length === 0) return false;
        const rn = remoteNbMap.get(ln.id);
        return !rn || ln.updatedAt > rn.updatedAt;
      });
      const nbsToPull: Notebook[] = remote.notebooks
        .filter((rn) => {
          if (isPendingLocalDelete('notebooks', rn.id)) return false;
          const ln = localNbMap.get(rn.id);
          return !ln || rn.updatedAt > ln.updatedAt;
        })
        .map((rn) => {
          const ln = localNbMap.get(rn.id);
          const remoteQuestions = Array.isArray(rn.questions) ? rn.questions : [];
          const keptQuestions =
            remoteQuestions.length > 0 ? remoteQuestions : (ln?.questions ?? []);
          return {
            ...rn,
            questions: keptQuestions,
            questionCount:
              rn.questionCount ??
              (keptQuestions.length > 0 ? keptQuestions.length : ln?.questionCount ?? 0),
          };
        });

      // 3. Saved questions
      const remoteSavedMap = new Map(remote.savedQuestions.map((s) => [s.key, s]));
      const localSavedMap = new Map(survSaved.map((s) => [s.key, s]));
      const savedToPush = survSaved.filter((ls) => {
        if (isPendingLocalDelete('saved_questions', ls.key)) return false;
        const rs = remoteSavedMap.get(ls.key);
        return !rs || ls.savedAt > rs.savedAt;
      });
      const savedToPull = remote.savedQuestions.filter((rs) => {
        if (isPendingLocalDelete('saved_questions', rs.key)) return false;
        const ls = localSavedMap.get(rs.key);
        return !ls || rs.savedAt > ls.savedAt;
      });

      // 4. Mistakes (latest lastAttemptAt wins; preserve max counters)
      const remoteMistakeMap = new Map(remote.mistakes.map((m) => [m.key, m]));
      const localMistakeMap = new Map(survMistakes.map((m) => [m.key, m]));
      const mistakesToPush: MistakeRecord[] = [];
      const mistakesToPull: MistakeRecord[] = [];
      for (const lm of survMistakes) {
        if (isPendingLocalDelete('mistakes', lm.key)) continue;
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
        if (isPendingLocalDelete('mistakes', rm.key)) continue;
        const lm = localMistakeMap.get(rm.key);
        if (!lm || rm.lastAttemptAt > lm.lastAttemptAt) {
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

      // 5. Attempts (union by id minus tombstones; never clobber cached snapshots)
      const remoteAttIds = new Set(remote.attempts.map((a) => a.id));
      const localAttIds = new Set(survAttempts.map((a) => a.id));
      const attemptsToPush = survAttempts.filter(
        (a) =>
          !remoteAttIds.has(a.id) &&
          !isPendingLocalDelete('attempts', a.id) &&
          Boolean(a.questionSnapshots?.length)
      );
      const attemptsToPull = remote.attempts.filter(
        (a) => !localAttIds.has(a.id) && !isPendingLocalDelete('attempts', a.id)
      );

      // 6. Per-paper in-progress sessions (preserve cached questionRefs/answers)
      const remoteProgMap = new Map(remote.inProgress.map((p) => [p.id, p]));
      const localProgMap = new Map(survProg.map((p) => [p.id, p]));
      const progToPush = survProg.filter((lp) => {
        if (isPendingLocalDelete('in_progress', lp.id)) return false;
        if (!lp.questionRefs?.length) return false;
        const rp = remoteProgMap.get(lp.id);
        return !rp || lp.updatedAt > rp.updatedAt;
      });
      const progToPull: InProgressSession[] = remote.inProgress
        .filter((rp) => {
          if (isPendingLocalDelete('in_progress', rp.id)) return false;
          const lp = localProgMap.get(rp.id);
          return !lp || rp.updatedAt > lp.updatedAt;
        })
        .map((rp) => {
          const lp = localProgMap.get(rp.id);
          return {
            ...rp,
            questionRefs: rp.questionRefs?.length ? rp.questionRefs : (lp?.questionRefs ?? []),
            answers: rp.answers ?? lp?.answers ?? {},
            totalQuestions:
              rp.totalQuestions ??
              lp?.totalQuestions ??
              lp?.questionRefs?.length ??
              0,
            answeredCount:
              rp.answeredCount ??
              lp?.answeredCount ??
              Object.values(lp?.answers ?? {}).filter((a) => a?.selectedOptionId).length,
          };
        });

      // Apply pulls into local Dexie
      if (foldersToPull.length) await db.folders.bulkPut(foldersToPull);
      if (nbsToPull.length) await db.notebooks.bulkPut(nbsToPull);
      if (savedToPull.length) await db.savedQuestions.bulkPut(savedToPull);
      if (mistakesToPull.length) await db.mistakes.bulkPut(mistakesToPull);
      if (attemptsToPull.length) await db.attempts.bulkPut(attemptsToPull);
      if (progToPull.length) await db.inProgress.bulkPut(progToPull);

      // 7. Settings (syncs geminiApiKey, model, batchSize, examDate by updatedAt)
      let settingsToPush: AppSettings | undefined;
      const curSettings = localSettings ?? DEFAULT_SETTINGS;
      const remSettings = remote.settings;
      if (!remSettings) {
        settingsToPush = {
          ...curSettings,
          updatedAt: curSettings.updatedAt ?? Date.now(),
        };
      } else {
        const localTs = curSettings.updatedAt ?? 0;
        const remoteTs = remSettings.updatedAt ?? 0;
        const localHasKey = Boolean(curSettings.geminiApiKey?.trim());
        const remoteHasKey = Boolean(remSettings.geminiApiKey?.trim());

        if (remoteTs > localTs || (!localHasKey && remoteHasKey)) {
          await db.settings.put({
            ...curSettings,
            ...remSettings,
            studentName: 'Surya Nath',
            defaultLanguage: 'en',
            hasOnboardedName: true,
            geminiApiKey: remSettings.geminiApiKey || curSettings.geminiApiKey,
          });
        } else if (localTs > remoteTs || (localHasKey && !remoteHasKey)) {
          settingsToPush = {
            ...curSettings,
            updatedAt: localTs || Date.now(),
          };
        }
      }

      // Push missing/newer local updates to MongoDB
      if (
        foldersToPush.length ||
        savedToPush.length ||
        mistakesToPush.length ||
        settingsToPush
      ) {
        await apiFetch('/api/sync/state', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            folders: foldersToPush,
            savedQuestions: savedToPush,
            mistakes: mistakesToPush,
            settings: settingsToPush,
          }),
        });
      }
      for (const nb of nbsToPush) {
        await apiFetch(`/api/notebooks/${encodeURIComponent(nb.id)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(nb),
        });
      }
      for (const att of attemptsToPush) {
        await apiFetch(`/api/attempts/${encodeURIComponent(att.id)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(att),
        });
      }
      for (const sess of progToPush) {
        await apiFetch(`/api/in-progress/${encodeURIComponent(sess.id)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(sess),
        });
      }

      cachedConnected = true;
      markDirty(loadPendingDeletes().length > 0);
      onSyncedCb?.();
    } catch {
      markDirty(true);
    }

    return health;
  })().finally(() => {
    syncInFlight = null;
  });

  return syncInFlight;
}

function sendPutBg(
  collection: SyncDeletion['collection'] | 'settings',
  id: string | null,
  url: string,
  body: unknown
) {
  if (collection !== 'settings' && id) {
    removePendingDelete(collection, id);
  }
  void apiFetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
    .then((res) => {
      if (res.ok) {
        cachedConnected = true;
        if (isDirty() || loadPendingDeletes().length > 0) {
          void syncStartupWithMongo();
        }
      } else if (res.status !== 401) {
        markDirty(true);
      }
    })
    .catch(() => {
      cachedConnected = false;
      markDirty(true);
    });
}

function sendDeleteBg(collection: SyncDeletion['collection'], id: string, url: string) {
  queuePendingDelete(collection, id);
  void apiFetch(url, { method: 'DELETE' })
    .then((res) => {
      if (res.ok || res.status === 404) {
        removePendingDelete(collection, id);
        cachedConnected = true;
      } else if (res.status !== 401) {
        markDirty(true);
      }
    })
    .catch(() => {
      cachedConnected = false;
      markDirty(true);
    });
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    void syncStartupWithMongo();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void syncStartupWithMongo();
    }
  });
}

export const mongoSync = {
  putNotebook(nb: Notebook) {
    // Safety invariant: never overwrite Atlas questions with an empty metadata shell
    if (!nb.questions || nb.questions.length === 0) return;
    sendPutBg('notebooks', nb.id, `/api/notebooks/${encodeURIComponent(nb.id)}`, nb);
  },
  deleteNotebook(id: string) {
    sendDeleteBg('notebooks', id, `/api/notebooks/${encodeURIComponent(id)}`);
  },
  putFolder(folder: Folder) {
    sendPutBg('folders', folder.id, `/api/folders/${encodeURIComponent(folder.id)}`, folder);
  },
  deleteFolder(id: string) {
    sendDeleteBg('folders', id, `/api/folders/${encodeURIComponent(id)}`);
  },
  putSaved(rec: SavedQuestionRecord) {
    sendPutBg('saved_questions', rec.key, `/api/saved/${encodeURIComponent(rec.key)}`, rec);
  },
  deleteSaved(key: string) {
    sendDeleteBg('saved_questions', key, `/api/saved/${encodeURIComponent(key)}`);
  },
  putMistake(rec: MistakeRecord) {
    sendPutBg('mistakes', rec.key, `/api/mistakes/${encodeURIComponent(rec.key)}`, rec);
  },
  deleteMistake(key: string) {
    sendDeleteBg('mistakes', key, `/api/mistakes/${encodeURIComponent(key)}`);
  },
  putAttempt(att: ExamAttempt) {
    sendPutBg('attempts', att.id, `/api/attempts/${encodeURIComponent(att.id)}`, att);
  },
  deleteAttempt(id: string) {
    sendDeleteBg('attempts', id, `/api/attempts/${encodeURIComponent(id)}`);
  },
  putInProgress(sess: InProgressSession) {
    sendPutBg(
      'in_progress',
      sess.id,
      `/api/in-progress/${encodeURIComponent(sess.id)}`,
      sess
    );
  },
  deleteInProgress(id: string) {
    sendDeleteBg('in_progress', id, `/api/in-progress/${encodeURIComponent(id)}`);
  },
  clearInProgress() {
    void apiFetch('/api/in-progress', { method: 'DELETE' }).catch(() => {
      markDirty(true);
    });
  },
  putSettings(settings: AppSettings) {
    sendPutBg('settings', null, '/api/settings', {
      ...settings,
      studentName: 'Surya Nath',
      defaultLanguage: 'en',
      hasOnboardedName: true,
      updatedAt: settings.updatedAt ?? Date.now(),
    });
  },
};

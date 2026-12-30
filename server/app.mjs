import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import { connectMongo, getDbName, getLastError, stripMongoId } from './db.mjs';

const app = express();

const COOKIE_NAME = 'prepnotes_session';
const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function getAuthCredentials() {
  return {
    username: (process.env.AUTH_USER || 'suryanath').trim(),
    password: process.env.AUTH_PASS || 'nath1480',
  };
}

function getSigningSecret() {
  if (process.env.AUTH_SECRET?.trim()) {
    return process.env.AUTH_SECRET.trim();
  }
  const { username, password } = getAuthCredentials();
  // Deterministic across Vercel serverless lambdas without extra env setup
  return crypto
    .createHash('sha256')
    .update(`prepnotes-v1:${process.env.MONGODB_URI || 'local'}:${username}:${password}`)
    .digest('hex');
}

function safeEqualString(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signSession(username) {
  const payload = Buffer.from(
    JSON.stringify({ u: username, exp: Date.now() + SESSION_MAX_AGE_MS })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifySession(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');
  if (!safeEqualString(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed.u !== 'string' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    out[k] = decodeURIComponent(v);
  }
  return out;
}

function getAuthenticatedUser(req) {
  const cookies = parseCookies(req.headers.cookie);
  const tokenFromCookie = cookies[COOKIE_NAME];
  const authHeader = req.headers.authorization || '';
  const tokenFromHeader = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : '';
  return verifySession(tokenFromCookie || tokenFromHeader);
}

function setSessionCookie(req, res, token) {
  const isHttps =
    req.headers['x-forwarded-proto'] === 'https' ||
    Boolean(req.secure) ||
    Boolean(process.env.VERCEL);
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(SESSION_MAX_AGE_MS / 1000)}`,
  ];
  if (isHttps) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req, res) {
  const isHttps =
    req.headers['x-forwarded-proto'] === 'https' ||
    Boolean(req.secure) ||
    Boolean(process.env.VERCEL);
  const parts = [`${COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (isHttps) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

const defaultOrigins = [
  'https://suryanath.vercel.app',
  'http://127.0.0.1:5173',
  'http://localhost:5173',
];
const envOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const allowedOrigins = new Set([...defaultOrigins, ...envOrigins]);

app.use(
  cors({
    origin: (origin, callback) => {
      if (
        !origin ||
        allowedOrigins.has(origin) ||
        origin.endsWith('.vercel.app')
      ) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '25mb' }));

function sanitizeSettings(settings) {
  if (!settings || typeof settings !== 'object') return null;
  return {
    ...settings,
    id: 'default',
    studentName: 'Surya Nath',
    defaultLanguage: 'en',
    hasOnboardedName: true,
    geminiApiKey: typeof settings.geminiApiKey === 'string' ? settings.geminiApiKey.trim() : '',
    updatedAt: typeof settings.updatedAt === 'number' ? settings.updatedAt : Date.now(),
  };
}

async function requireDb(res) {
  const db = await connectMongo();
  if (!db) {
    res.status(503).json({
      error: getLastError() || 'MongoDB is not connected',
    });
    return null;
  }
  return db;
}

function requireAuth(req, res, next) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  req.user = user;
  next();
}

async function recordTombstone(db, collection, id, deletedAt = Date.now()) {
  if (!id) return;
  await db.collection('sync_deletions').replaceOne(
    { collection, id },
    { collection, id, deletedAt },
    { upsert: true }
  );
}

async function clearTombstone(db, collection, id) {
  if (!id) return;
  await db.collection('sync_deletions').deleteOne({ collection, id });
}

async function bulkUpsertByField(db, collName, docs, field) {
  if (!Array.isArray(docs) || docs.length === 0) return;
  const collection = db.collection(collName);
  const validDocs = docs
    .filter(
      (doc) =>
        doc &&
        typeof doc === 'object' &&
        typeof doc[field] === 'string' &&
        doc[field]
    )
    .map(stripMongoId);

  if (validDocs.length === 0) return;

  const ops = validDocs.map((clean) => ({
    replaceOne: {
      filter: { [field]: clean[field] },
      replacement: clean,
      upsert: true,
    },
  }));
  await collection.bulkWrite(ops, { ordered: false });

  // Clear any old tombstones for items explicitly re-upserted
  const ids = validDocs.map((d) => d[field]);
  await db.collection('sync_deletions').deleteMany({
    collection: collName,
    id: { $in: ids },
  });
}

// ---------- Public Auth & Health Endpoints ----------

app.get('/api/health', async (_req, res) => {
  const db = await connectMongo();
  if (!db) {
    res.json({
      ok: true,
      mongoConnected: false,
      dbName: getDbName(),
      reason: getLastError() || 'MONGODB_URI not configured',
    });
    return;
  }
  try {
    await db.command({ ping: 1 });
    res.json({
      ok: true,
      mongoConnected: true,
      dbName: getDbName(),
    });
  } catch (err) {
    res.json({
      ok: true,
      mongoConnected: false,
      dbName: getDbName(),
      reason: err instanceof Error ? err.message : String(err),
    });
  }
});

app.get('/api/auth/me', (req, res) => {
  const user = getAuthenticatedUser(req);
  if (!user) {
    res.json({ authenticated: false });
    return;
  }
  res.json({ authenticated: true, userId: user.u });
});

app.post('/api/auth/login', (req, res) => {
  const { userId, password } = req.body ?? {};
  const expected = getAuthCredentials();
  const userOk = safeEqualString(String(userId ?? '').trim().toLowerCase(), expected.username.toLowerCase());
  const passOk = safeEqualString(String(password ?? ''), expected.password);

  if (!userOk || !passOk) {
    res.status(401).json({ error: 'Invalid user ID or password.' });
    return;
  }

  const token = signSession(expected.username);
  setSessionCookie(req, res, token);
  res.json({ ok: true, userId: expected.username });
});

app.post('/api/auth/logout', (req, res) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

// ---------- Protected Data Endpoints ----------

// Lightweight startup metadata (excludes bulky question arrays / snapshots!)
app.get('/api/sync/meta', requireAuth, async (_req, res) => {
  const db = await requireDb(res);
  if (!db) return;

  try {
    const [
      notebooks,
      folders,
      savedQuestions,
      mistakes,
      attempts,
      inProgress,
      settingsDoc,
      deletions,
    ] = await Promise.all([
      db
        .collection('notebooks')
        .aggregate([
          {
            $addFields: {
              questionCount: {
                $ifNull: [
                  '$questionCount',
                  { $size: { $ifNull: ['$questions', []] } },
                ],
              },
            },
          },
          { $project: { _id: 0, questions: 0 } },
        ])
        .toArray(),
      db.collection('folders').find({}, { projection: { _id: 0 } }).toArray(),
      db.collection('saved_questions').find({}, { projection: { _id: 0 } }).toArray(),
      db.collection('mistakes').find({}, { projection: { _id: 0 } }).toArray(),
      db
        .collection('attempts')
        .find({}, { projection: { _id: 0, questionSnapshots: 0 } })
        .toArray(),
      db
        .collection('in_progress')
        .aggregate([
          {
            $addFields: {
              totalQuestions: {
                $ifNull: [
                  '$totalQuestions',
                  { $size: { $ifNull: ['$questionRefs', []] } },
                ],
              },
              answeredCount: {
                $size: {
                  $filter: {
                    input: { $objectToArray: { $ifNull: ['$answers', {}] } },
                    as: 'a',
                    cond: { $ne: ['$$a.v.selectedOptionId', null] },
                  },
                },
              },
            },
          },
          { $project: { _id: 0, questionRefs: 0, answers: 0 } },
        ])
        .toArray(),
      db.collection('settings').findOne({ id: 'default' }, { projection: { _id: 0 } }),
      db.collection('sync_deletions').find({}, { projection: { _id: 0 } }).toArray(),
    ]);

    res.json({
      notebooks,
      folders,
      savedQuestions,
      mistakes,
      attempts,
      inProgress,
      settings: settingsDoc ? sanitizeSettings(settingsDoc) : null,
      deletions,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// Single-item lazy fetch endpoints
app.get('/api/notebooks/:id', requireAuth, async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    const doc = await db.collection('notebooks').findOne({ id: req.params.id });
    if (!doc) {
      res.status(404).json({ error: 'Notebook not found' });
      return;
    }
    res.json(stripMongoId(doc));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.get('/api/attempts/:id', requireAuth, async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    const doc = await db.collection('attempts').findOne({ id: req.params.id });
    if (!doc) {
      res.status(404).json({ error: 'Attempt not found' });
      return;
    }
    res.json(stripMongoId(doc));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.get('/api/in-progress/:id', requireAuth, async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    const doc = await db.collection('in_progress').findOne({ id: req.params.id });
    if (!doc) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }
    res.json(stripMongoId(doc));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.get('/api/sync/state', requireAuth, async (_req, res) => {
  const db = await requireDb(res);
  if (!db) return;

  try {
    const [
      notebooks,
      folders,
      savedQuestions,
      mistakes,
      attempts,
      inProgress,
      settingsDoc,
      deletions,
    ] = await Promise.all([
      db.collection('notebooks').find({}).toArray(),
      db.collection('folders').find({}).toArray(),
      db.collection('saved_questions').find({}).toArray(),
      db.collection('mistakes').find({}).toArray(),
      db.collection('attempts').find({}).toArray(),
      db.collection('in_progress').find({}).toArray(),
      db.collection('settings').findOne({ id: 'default' }),
      db.collection('sync_deletions').find({}).toArray(),
    ]);

    res.json({
      notebooks: notebooks.map(stripMongoId),
      folders: folders.map(stripMongoId),
      savedQuestions: savedQuestions.map(stripMongoId),
      mistakes: mistakes.map(stripMongoId),
      attempts: attempts.map(stripMongoId),
      inProgress: inProgress.map(stripMongoId),
      settings: settingsDoc ? sanitizeSettings(stripMongoId(settingsDoc)) : null,
      deletions: deletions.map(stripMongoId),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.post('/api/sync/state', requireAuth, async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;

  try {
    const body = req.body ?? {};
    await Promise.all([
      bulkUpsertByField(db, 'folders', body.folders, 'id'),
      bulkUpsertByField(db, 'notebooks', body.notebooks, 'id'),
      bulkUpsertByField(db, 'saved_questions', body.savedQuestions, 'key'),
      bulkUpsertByField(db, 'mistakes', body.mistakes, 'key'),
      bulkUpsertByField(db, 'attempts', body.attempts, 'id'),
      bulkUpsertByField(db, 'in_progress', body.inProgress, 'id'),
    ]);
    if (body.settings) {
      const safe = sanitizeSettings(body.settings);
      await db.collection('settings').replaceOne({ id: 'default' }, safe, { upsert: true });
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// Notebooks CRUD
app.put('/api/notebooks/:id', requireAuth, async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    const raw = stripMongoId(req.body);
    const doc = {
      ...raw,
      id: req.params.id,
      questionCount: Array.isArray(raw.questions)
        ? raw.questions.length
        : raw.questionCount ?? 0,
    };
    await Promise.all([
      db.collection('notebooks').replaceOne({ id: req.params.id }, doc, { upsert: true }),
      clearTombstone(db, 'notebooks', req.params.id),
    ]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.delete('/api/notebooks/:id', requireAuth, async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    const id = req.params.id;
    const now = Date.now();
    const [savedDocs, mistakeDocs, progDocs] = await Promise.all([
      db.collection('saved_questions').find({ notebookId: id }, { projection: { key: 1 } }).toArray(),
      db.collection('mistakes').find({ notebookId: id }, { projection: { key: 1 } }).toArray(),
      db.collection('in_progress').find({ notebookId: id }, { projection: { id: 1 } }).toArray(),
    ]);
    await Promise.all([
      db.collection('notebooks').deleteOne({ id }),
      db.collection('saved_questions').deleteMany({ notebookId: id }),
      db.collection('mistakes').deleteMany({ notebookId: id }),
      db.collection('in_progress').deleteMany({ notebookId: id }),
      recordTombstone(db, 'notebooks', id, now),
      ...savedDocs.map((d) => recordTombstone(db, 'saved_questions', d.key, now)),
      ...mistakeDocs.map((d) => recordTombstone(db, 'mistakes', d.key, now)),
      ...progDocs.map((d) => recordTombstone(db, 'in_progress', d.id, now)),
    ]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// Folders CRUD
app.put('/api/folders/:id', requireAuth, async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    const doc = { ...stripMongoId(req.body), id: req.params.id };
    await Promise.all([
      db.collection('folders').replaceOne({ id: req.params.id }, doc, { upsert: true }),
      clearTombstone(db, 'folders', req.params.id),
    ]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.delete('/api/folders/:id', requireAuth, async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    const id = req.params.id;
    const now = Date.now();
    await Promise.all([
      db.collection('notebooks').updateMany({ folderId: id }, { $set: { folderId: null, updatedAt: now } }),
      db.collection('folders').deleteOne({ id }),
      recordTombstone(db, 'folders', id, now),
    ]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// Saved questions CRUD
app.put('/api/saved/:key', requireAuth, async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    const doc = { ...stripMongoId(req.body), key: req.params.key };
    await Promise.all([
      db.collection('saved_questions').replaceOne({ key: req.params.key }, doc, { upsert: true }),
      clearTombstone(db, 'saved_questions', req.params.key),
    ]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.delete('/api/saved/:key', requireAuth, async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    await Promise.all([
      db.collection('saved_questions').deleteOne({ key: req.params.key }),
      recordTombstone(db, 'saved_questions', req.params.key),
    ]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// Mistakes CRUD
app.put('/api/mistakes/:key', requireAuth, async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    const doc = { ...stripMongoId(req.body), key: req.params.key };
    await Promise.all([
      db.collection('mistakes').replaceOne({ key: req.params.key }, doc, { upsert: true }),
      clearTombstone(db, 'mistakes', req.params.key),
    ]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.delete('/api/mistakes/:key', requireAuth, async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    await Promise.all([
      db.collection('mistakes').deleteOne({ key: req.params.key }),
      recordTombstone(db, 'mistakes', req.params.key),
    ]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// Attempts CRUD
app.put('/api/attempts/:id', requireAuth, async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    const doc = { ...stripMongoId(req.body), id: req.params.id };
    await Promise.all([
      db.collection('attempts').replaceOne({ id: req.params.id }, doc, { upsert: true }),
      clearTombstone(db, 'attempts', req.params.id),
    ]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.delete('/api/attempts/:id', requireAuth, async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    await Promise.all([
      db.collection('attempts').deleteOne({ id: req.params.id }),
      recordTombstone(db, 'attempts', req.params.id),
    ]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// In-progress sessions CRUD
app.put('/api/in-progress/:id', requireAuth, async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    const raw = stripMongoId(req.body);
    const doc = {
      ...raw,
      id: req.params.id,
      totalQuestions: Array.isArray(raw.questionRefs)
        ? raw.questionRefs.length
        : raw.totalQuestions ?? 0,
    };
    await Promise.all([
      db.collection('in_progress').replaceOne({ id: req.params.id }, doc, { upsert: true }),
      clearTombstone(db, 'in_progress', req.params.id),
    ]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.delete('/api/in-progress/:id', requireAuth, async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    await Promise.all([
      db.collection('in_progress').deleteOne({ id: req.params.id }),
      recordTombstone(db, 'in_progress', req.params.id),
    ]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.delete('/api/in-progress', requireAuth, async (_req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    const existing = await db.collection('in_progress').find({}, { projection: { id: 1 } }).toArray();
    const now = Date.now();
    await Promise.all([
      db.collection('in_progress').deleteMany({}),
      ...existing.map((d) => recordTombstone(db, 'in_progress', d.id, now)),
    ]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// Settings (syncs geminiApiKey, model, batch size, examDate — protected by requireAuth!)
app.put('/api/settings', requireAuth, async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    const safe = sanitizeSettings(req.body);
    await db.collection('settings').replaceOne({ id: 'default' }, safe, { upsert: true });
    res.json({ ok: true, settings: safe });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// Express 5-safe API 404 handler
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found' });
});

export default app;

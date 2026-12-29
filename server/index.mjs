import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { closeMongo, connectMongo, getDbName, getLastError, stripMongoId } from './db.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../dist');
const PORT = Number(process.env.PORT) || 4000;

const app = express();

const allowedOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins.length > 0 ? allowedOrigins : true,
  })
);
app.use(express.json({ limit: '25mb' }));

function sanitizeSettings(settings) {
  if (!settings || typeof settings !== 'object') return null;
  // Never store raw Gemini API key in MongoDB
  return {
    ...settings,
    id: 'default',
    studentName: 'Surya Nath',
    defaultLanguage: 'en',
    hasOnboardedName: true,
    geminiApiKey: '',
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

async function bulkUpsertByField(collection, docs, field) {
  if (!Array.isArray(docs) || docs.length === 0) return;
  const ops = docs
    .filter((doc) => doc && typeof doc === 'object' && typeof doc[field] === 'string' && doc[field])
    .map((doc) => {
      const clean = stripMongoId(doc);
      return {
        replaceOne: {
          filter: { [field]: clean[field] },
          replacement: clean,
          upsert: true,
        },
      };
    });
  if (ops.length > 0) {
    await collection.bulkWrite(ops, { ordered: false });
  }
}

// Health check (always returns 200 so clients detect offline cleanly)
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

// Pull complete state from MongoDB
app.get('/api/sync/state', async (_req, res) => {
  const db = await requireDb(res);
  if (!db) return;

  try {
    const [notebooks, folders, savedQuestions, mistakes, attempts, inProgress, settingsDoc] =
      await Promise.all([
        db.collection('notebooks').find({}).toArray(),
        db.collection('folders').find({}).toArray(),
        db.collection('saved_questions').find({}).toArray(),
        db.collection('mistakes').find({}).toArray(),
        db.collection('attempts').find({}).toArray(),
        db.collection('in_progress').find({}).toArray(),
        db.collection('settings').findOne({ id: 'default' }),
      ]);

    res.json({
      notebooks: notebooks.map(stripMongoId),
      folders: folders.map(stripMongoId),
      savedQuestions: savedQuestions.map(stripMongoId),
      mistakes: mistakes.map(stripMongoId),
      attempts: attempts.map(stripMongoId),
      inProgress: inProgress.map(stripMongoId),
      settings: settingsDoc ? sanitizeSettings(stripMongoId(settingsDoc)) : null,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// Bulk upsert full state into MongoDB
app.post('/api/sync/state', async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;

  try {
    const body = req.body ?? {};
    await Promise.all([
      bulkUpsertByField(db.collection('folders'), body.folders, 'id'),
      bulkUpsertByField(db.collection('notebooks'), body.notebooks, 'id'),
      bulkUpsertByField(db.collection('saved_questions'), body.savedQuestions, 'key'),
      bulkUpsertByField(db.collection('mistakes'), body.mistakes, 'key'),
      bulkUpsertByField(db.collection('attempts'), body.attempts, 'id'),
      bulkUpsertByField(db.collection('in_progress'), body.inProgress, 'id'),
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
app.put('/api/notebooks/:id', async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    const doc = { ...stripMongoId(req.body), id: req.params.id };
    await db.collection('notebooks').replaceOne({ id: req.params.id }, doc, { upsert: true });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.delete('/api/notebooks/:id', async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    const id = req.params.id;
    await Promise.all([
      db.collection('notebooks').deleteOne({ id }),
      db.collection('saved_questions').deleteMany({ notebookId: id }),
      db.collection('mistakes').deleteMany({ notebookId: id }),
      db.collection('in_progress').deleteMany({ notebookId: id }),
    ]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// Folders CRUD
app.put('/api/folders/:id', async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    const doc = { ...stripMongoId(req.body), id: req.params.id };
    await db.collection('folders').replaceOne({ id: req.params.id }, doc, { upsert: true });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.delete('/api/folders/:id', async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    const id = req.params.id;
    await Promise.all([
      db.collection('notebooks').updateMany({ folderId: id }, { $set: { folderId: null } }),
      db.collection('folders').deleteOne({ id }),
    ]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// Saved questions CRUD
app.put('/api/saved/:key', async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    const doc = { ...stripMongoId(req.body), key: req.params.key };
    await db.collection('saved_questions').replaceOne({ key: req.params.key }, doc, { upsert: true });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.delete('/api/saved/:key', async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    await db.collection('saved_questions').deleteOne({ key: req.params.key });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// Mistakes CRUD
app.put('/api/mistakes/:key', async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    const doc = { ...stripMongoId(req.body), key: req.params.key };
    await db.collection('mistakes').replaceOne({ key: req.params.key }, doc, { upsert: true });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.delete('/api/mistakes/:key', async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    await db.collection('mistakes').deleteOne({ key: req.params.key });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// Attempts CRUD
app.put('/api/attempts/:id', async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    const doc = { ...stripMongoId(req.body), id: req.params.id };
    await db.collection('attempts').replaceOne({ id: req.params.id }, doc, { upsert: true });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.delete('/api/attempts/:id', async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    await db.collection('attempts').deleteOne({ id: req.params.id });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// In-progress session CRUD
app.put('/api/in-progress/:id', async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    const doc = { ...stripMongoId(req.body), id: req.params.id };
    await db.collection('in_progress').replaceOne({ id: req.params.id }, doc, { upsert: true });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.delete('/api/in-progress/:id', async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    await db.collection('in_progress').deleteOne({ id: req.params.id });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.delete('/api/in-progress', async (_req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    await db.collection('in_progress').deleteMany({});
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// Settings (never stores Gemini API key)
app.put('/api/settings', async (req, res) => {
  const db = await requireDb(res);
  if (!db) return;
  try {
    const safe = sanitizeSettings(req.body);
    await db.collection('settings').replaceOne({ id: 'default' }, safe, { upsert: true });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// Serve built frontend in production when dist/ exists
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

const HOST = process.env.HOST || '0.0.0.0';

const server = app.listen(PORT, HOST, async () => {
  const db = await connectMongo();
  if (db) {
    console.log(`PrepNotes API listening on http://${HOST}:${PORT} (MongoDB connected: ${getDbName()})`);
  } else {
    console.log(
      `PrepNotes API listening on http://${HOST}:${PORT} (MongoDB disconnected: ${getLastError() || 'MONGODB_URI not set'})`
    );
  }
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => {
    server.close();
    await closeMongo();
    process.exit(0);
  });
}

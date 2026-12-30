import { MongoClient } from 'mongodb';

const globalCache = globalThis;
if (!globalCache.__prepnotesMongo) {
  globalCache.__prepnotesMongo = {
    clientPromise: null,
    indexesPromise: null,
    lastError: null,
  };
}

export function getDbName() {
  const raw = process.env.MONGODB_DB_NAME?.trim() || 'upsc_exam_prep';
  return raw.replace(/\s+/g, '_');
}

export function getLastError() {
  return globalCache.__prepnotesMongo.lastError;
}

export async function connectMongo() {
  const cache = globalCache.__prepnotesMongo;
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    cache.lastError = 'MONGODB_URI is not set';
    return null;
  }

  try {
    if (!cache.clientPromise) {
      const client = new MongoClient(uri, {
        maxPoolSize: 5,
        serverSelectionTimeoutMS: 5000,
        connectTimeoutMS: 5000,
        socketTimeoutMS: 25000,
      });
      cache.clientPromise = client.connect();
    }

    const client = await cache.clientPromise;
    const db = client.db(getDbName());
    cache.lastError = null;

    if (!cache.indexesPromise) {
      cache.indexesPromise = Promise.all([
        db.collection('notebooks').createIndex({ id: 1 }, { unique: true }),
        db.collection('folders').createIndex({ id: 1 }, { unique: true }),
        db.collection('saved_questions').createIndex({ key: 1 }, { unique: true }),
        db.collection('mistakes').createIndex({ key: 1 }, { unique: true }),
        db.collection('attempts').createIndex({ id: 1 }, { unique: true }),
        db.collection('in_progress').createIndex({ id: 1 }, { unique: true }),
        db.collection('settings').createIndex({ id: 1 }, { unique: true }),
        db.collection('sync_deletions').createIndex(
          { collection: 1, id: 1 },
          { unique: true }
        ),
      ]).catch(() => {
        // Retry index creation on next request if transient
        cache.indexesPromise = null;
      });
    }
    await cache.indexesPromise;

    return db;
  } catch (err) {
    cache.lastError = err instanceof Error ? err.message : String(err);
    // Reset cached promise so the next request retries cleanly
    if (cache.clientPromise) {
      cache.clientPromise.then((c) => c.close()).catch(() => {});
    }
    cache.clientPromise = null;
    cache.indexesPromise = null;
    return null;
  }
}

export function stripMongoId(doc) {
  if (!doc || typeof doc !== 'object') return doc;
  const { _id: _ignored, ...rest } = doc;
  return rest;
}

export async function closeMongo() {
  const cache = globalCache.__prepnotesMongo;
  if (cache.clientPromise) {
    try {
      const client = await cache.clientPromise;
      await client.close();
    } catch {
      // ignore close errors
    }
    cache.clientPromise = null;
    cache.indexesPromise = null;
  }
}

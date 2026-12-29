import { MongoClient } from 'mongodb';

let client = null;
let dbInstance = null;
let indexesReady = false;
let lastError = null;

export function getDbName() {
  const raw = process.env.MONGODB_DB_NAME?.trim() || 'upsc_exam_prep';
  return raw.replace(/\s+/g, '_');
}

export function getLastError() {
  return lastError;
}

export async function connectMongo() {
  if (dbInstance) return dbInstance;

  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    lastError = 'MONGODB_URI is not set in .env';
    return null;
  }

  try {
    client = new MongoClient(uri, {
      serverSelectionTimeoutMS: 5000,
    });
    await client.connect();
    dbInstance = client.db(getDbName());
    lastError = null;

    if (!indexesReady) {
      await Promise.all([
        dbInstance.collection('notebooks').createIndex({ id: 1 }, { unique: true }),
        dbInstance.collection('folders').createIndex({ id: 1 }, { unique: true }),
        dbInstance.collection('saved_questions').createIndex({ key: 1 }, { unique: true }),
        dbInstance.collection('mistakes').createIndex({ key: 1 }, { unique: true }),
        dbInstance.collection('attempts').createIndex({ id: 1 }, { unique: true }),
        dbInstance.collection('in_progress').createIndex({ id: 1 }, { unique: true }),
        dbInstance.collection('settings').createIndex({ id: 1 }, { unique: true }),
      ]);
      indexesReady = true;
    }

    return dbInstance;
  } catch (err) {
    lastError = err instanceof Error ? err.message : String(err);
    try {
      await client?.close();
    } catch {
      // ignore close error
    }
    client = null;
    dbInstance = null;
    return null;
  }
}

export function stripMongoId(doc) {
  if (!doc || typeof doc !== 'object') return doc;
  const { _id: _ignored, ...rest } = doc;
  return rest;
}

export async function closeMongo() {
  if (client) {
    await client.close();
    client = null;
    dbInstance = null;
    indexesReady = false;
  }
}

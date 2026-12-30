import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import app from './app.mjs';
import { closeMongo, connectMongo, getDbName, getLastError } from './db.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../dist');
const PORT = Number(process.env.PORT) || 4000;
const HOST = process.env.HOST || '0.0.0.0';

// Serve built frontend in local / VPS production mode when dist/ exists
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

const server = app.listen(PORT, HOST, async () => {
  const db = await connectMongo();
  if (db) {
    console.log(
      `PrepNotes API listening on http://${HOST}:${PORT} (MongoDB connected: ${getDbName()})`
    );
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

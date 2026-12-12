import { connectToDatabase } from './lib/db.js';
import crypto from 'crypto';

// Hash function to protect user privacy (MD5 is fast and sufficient for hashing IP)
function hashIp(ip) {
  return crypto.createHash('md5').update(ip).digest('hex');
}

function getTodayStr() {
  return new Date().toISOString().slice(0, 10); // "YYYY-MM-DD"
}

// Built once per warm serverless instance, not on every request. The unique
// index guarantees one document per hashed IP per day, even if a device clears
// its localStorage. createIndex is idempotent, so this is safe to call per
// instance and concurrently.
let indexPromise;
function ensureVisitIndex(collection) {
  if (!indexPromise) {
    indexPromise = collection.createIndex({ hash: 1, date: 1 }, { unique: true }).catch(err => {
      // Code 11000: legacy duplicates prevent the index. Skip it permanently
      // and rely on the filter-based upsert for deduplication instead.
      indexPromise = err.code === 11000 ? Promise.resolve(null) : null;
      if (err.code !== 11000) throw err;
    });
  }
  return indexPromise;
}

export default async function handler(req, res) {
  // CORS headers — the API handlers are the single source of truth now
  // (vercel.json no longer duplicates these for /api/*).
  const allowedOrigins = [
    'https://namma-ugneet-portal.vercel.app',
    'http://localhost:8080', // vite.config.js dev server
    'http://localhost:5173',
    'http://localhost:3000',
  ];
  const origin = req.headers.origin;
  if (allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  } else {
    res.setHeader('Access-Control-Allow-Origin', 'https://namma-ugneet-portal.vercel.app');
  }
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    const { db } = await connectToDatabase();
    const visitsCollection = db.collection('visits');

    const clientIp = req.headers['x-forwarded-for']?.split(',')?.pop()?.trim() || req.socket?.remoteAddress || 'unknown';
    const today = getTodayStr();

    if (req.method === 'POST') {
      const hash = hashIp(clientIp);

      await ensureVisitIndex(visitsCollection);

      await visitsCollection.updateOne(
        { hash, date: today },
        { $setOnInsert: { hash, date: today, createdAt: new Date() } },
        { upsert: true }
      );

      return res.status(200).json({ success: true });
    }

    if (req.method === 'GET') {
      // distinct() stays accurate even if legacy duplicate rows exist.
      const [hashes, todayCount] = await Promise.all([
        visitsCollection.distinct('hash'),
        visitsCollection.countDocuments({ date: today }),
      ]);

      return res.status(200).json({
        total: hashes.length,
        today: todayCount,
      });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('API /api/visits error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

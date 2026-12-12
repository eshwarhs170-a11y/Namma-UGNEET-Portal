/**
 * api/stats.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Returns distinct values for dropdowns (years, categories, streams, etc.)
 * so the frontend can populate its filters without loading all the data.
 *
 * GET /api/stats?dataset=KEA
 */

import { connectToDatabase } from './lib/db.js';

export default async function handler(req, res) {
  // CORS headers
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
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { db } = await connectToDatabase();
    const collection = db.collection('colleges');

    const dataset = req.query.dataset || 'KEA';
    if (dataset !== 'KEA' && dataset !== 'AIQ') {
      return res.status(400).json({ error: 'Dataset must be KEA or AIQ' });
    }

    // Cache the stats for 10 seconds to force a cache bust
    res.setHeader('Cache-Control', 's-maxage=10, stale-while-revalidate=60');

    // Fetch distinct values for dropdowns in parallel
    const [years, allStreams, categories, rounds, quotas, colleges, totalRecords,
           medicalColleges, dentalColleges, ayushColleges] = await Promise.all([
      collection.distinct('year', { dataset }),
      collection.distinct('stream', { dataset }),
      collection.distinct('category', { dataset }),
      collection.distinct('round', { dataset }),
      dataset === 'AIQ' ? collection.distinct('quota', { dataset }) : Promise.resolve([]),
      collection.distinct('collegeName', { dataset }),
      collection.countDocuments({ dataset }),
      collection.distinct('collegeName', { dataset, stream: 'MEDICAL' }),
      collection.distinct('collegeName', { dataset, stream: 'DENTAL' }),
      collection.distinct('collegeName', { dataset, stream: 'AYUSH' }),
    ]);

    return res.status(200).json({
      years: years.filter(Boolean).sort(),
      streams: allStreams.filter(Boolean).sort(),
      categories: categories.filter(Boolean).sort(),
      rounds: rounds.filter(r => r).sort(),
      quotas: quotas.filter(Boolean).sort(),
      colleges: colleges.filter(Boolean).sort(),
      // Per-stream college lists for autocomplete filtering
      collegesByStream: {
        MEDICAL: medicalColleges.filter(Boolean).sort(),
        DENTAL: dentalColleges.filter(Boolean).sort(),
        AYUSH: ayushColleges.filter(Boolean).sort(),
      },
      totalRecords,
    });
  } catch (err) {
    console.error('API /api/stats error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
};


/**
 * One-off repair for known errors in the compiled KEA dataset.
 *
 * - corrects 4 records whose course/category/fees came from the following row
 * - restores 2 rows dropped by the old multi-line parser
 * - keeps all stray vacancy variants unified under round: 'STRAY' while storing the exact subRound label
 * - adds `dataset: 'KEA'` to static records so they match the API schema
 *
 * Patches public/data/compiled_allotments.json and, when MONGODB_URI is
 * available, the `colleges` collection too. Safe to re-run (idempotent).
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const JSON_PATH = path.join(ROOT, 'public', 'data', 'compiled_allotments.json');
const DATA_DIR = path.join(__dirname);

const CORRECTIONS = [
  {
    year: '2025', round: 'R1', stream: 'MEDICAL', serialNo: '8129', collegeCode: 'M084MG', rank: 553011,
    set: {
      collegeName: 'Chikkaballapura Institute of Medical Science,,Chikkaballapura',
      courseDetails: 'MBBS-GOVT. S-G', category: 'GM', fees: 64350,
    },
  },
  {
    year: '2025', round: 'R2', stream: 'MEDICAL', serialNo: '8959', collegeCode: 'M084MG', rank: 553011,
    set: {
      collegeName: 'Chikkaballapura Institute of Medical Science,,Chikkaballapura',
      courseDetails: 'MBBS-GOVT. S-G', category: 'GM', fees: 64350,
    },
  },
  {
    year: '2024', round: 'R1', stream: 'MEDICAL', serialNo: '8066', collegeCode: 'M075MG', rank: 987270,
    set: {
      collegeName: 'Chamarajanagar Institute of Medical Science,SURVEY NO 124, YADAPURA,CHAMARAJANAGAR',
      courseDetails: 'MBBS-GOVT. S-G', category: 'GM', fees: 65100,
    },
  },
  {
    year: '2024', round: 'R2', stream: 'MEDICAL', serialNo: '8716', collegeCode: 'M075MG', rank: 987270,
    set: {
      collegeName: 'Chamarajanagar Institute of Medical Science,SURVEY NO 124, YADAPURA,CHAMARAJANAGAR',
      courseDetails: 'MBBS-GOVT. S-G', category: 'GM', fees: 65100,
    },
  },
];

const RESTORED = [
  {
    dataset: 'KEA', year: '2025', round: 'R1', stream: 'MEDICAL', serialNo: '8130',
    rank: 557468, collegeCode: 'M090MN',
    collegeName: 'Siddaganga Medical College and Research Institute,,Tumakuru',
    courseDetails: 'MBBS-NRI', category: 'NRI', fees: 2861950,
  },
  {
    dataset: 'KEA', year: '2025', round: 'R2', stream: 'MEDICAL', serialNo: '8960',
    rank: 555458, collegeCode: 'M002MQ',
    collegeName: 'Dr. B.R. Ambedkar Medical College,Kadugondanahalli,,Bangalore',
    courseDetails: 'MBBS-OTHERS', category: 'OTH', fees: 3511950,
  },
];

function keyOf(r) { return `${r.year}|${r.stream}|${r.round}|${r.rank}|${r.collegeCode}`; }
function match(r, c) {
  return String(r.year) === c.year && r.stream === c.stream && r.round === c.round &&
    Number(r.rank) === c.rank && r.collegeCode === c.collegeCode &&
    (c.serialNo === undefined || String(r.serialNo) === c.serialNo);
}

function normalizeSubRound(header) {
  const h = header.replace(/UGNEET\s*-?\s*\d{4}/i, '').replace(/SEAT ALLOTMENT LIST/i, '')
    .replace(/FINAL/gi, '').replace(/ROUND/gi, '').replace(/\[[^\]]*\]/g, '').replace(/\([^)]*\)/g, '')
    .replace(/\s+/g, ' ').trim().toUpperCase();
  if (/SPECIAL.*EXTEND/i.test(h)) return { round: 'SPECIAL_STRAY_EXT', subRound: 'SPECIAL STRAY EXTENDED' };
  if (/SPECIAL.*(STRAY|STARY).*3/i.test(h)) return { round: 'SPECIAL_STRAY3', subRound: 'SPECIAL STRAY - 3' };
  if (/SPECIAL.*(STRAY|STARY).*4/i.test(h)) return { round: 'SPECIAL_STRAY4', subRound: 'SPECIAL STRAY - 4' };
  if (/SPECIAL.*(STRAY|STARY).*5/i.test(h)) return { round: 'SPECIAL_STRAY5', subRound: 'SPECIAL STRAY - 5' };
  if (/SPECIAL/i.test(h)) return { round: 'SPECIAL_STRAY', subRound: 'SPECIAL STRAY' };
  const n = h.match(/STRAY\s*([2-9])/i);
  if (n) return { round: `STRAY${n[1]}`, subRound: `STRAY ${n[1]}` };
  return { round: 'STRAY', subRound: 'STRAY' };
}

// Build rank|code -> sub-round from the official extracted text files.
function buildStrayMap() {
  const map = new Map();
  for (const year of ['2024', '2025', '2026']) {
    const dir = path.join(DATA_DIR, year);
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir).filter(f => /stray/i.test(f) && f.endsWith('.txt'))) {
      const stream = /dental/i.test(file) ? 'DENTAL' : /ayush/i.test(file) ? 'AYUSH' : 'MEDICAL';
      let label = null;
      for (const line of fs.readFileSync(path.join(dir, file), 'utf8').split(/\r?\n/)) {
        if (/UGNEET\s*-?\s*\d{4}.*(STRAY|STARY)/i.test(line)) {
          label = normalizeSubRound(line);
          continue;
        }
        const m = line.match(/^\s*(\d+)\s+(\d+)\s+([MDI]\d{3}[A-Z0-9]*)/);
        if (m && label) map.set(`${year}|${stream}|${m[2]}|${m[3]}`, label);
      }
    }
  }
  return map;
}

const STRAY_ROUND_NAMES = new Set([
  'STRAY', 'STRAY2', 'STRAY3', 'STRAY4',
  'SPECIAL_STRAY', 'SPECIAL_STRAY3', 'SPECIAL_STRAY4', 'SPECIAL_STRAY5', 'SPECIAL_STRAY_EXT',
]);

async function patchMongo(records) {
  const envFiles = ['.env.local', '.env.production', '.env'];
  let uri = process.env.MONGODB_URI;
  for (const f of envFiles) {
    if (uri) break;
    const p = path.join(ROOT, f);
    if (!fs.existsSync(p)) continue;
    const m = fs.readFileSync(p, 'utf8').match(/^MONGODB_URI\s*=\s*"?([^"\r\n]+)"?/m);
    if (m) uri = m[1].trim();
  }
  if (!uri) { console.log('MongoDB: no URI found — skipped (static JSON still patched).'); return; }
  let MongoClient;
  try { ({ MongoClient } = require(path.join(ROOT, 'node_modules', 'mongodb'))); }
  catch { console.log('MongoDB driver unavailable — skipped.'); return; }
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  try {
    await client.connect();
    const col = client.db('nammaugneet').collection('colleges');
    let fixed = 0, added = 0, split = 0;
    for (const c of CORRECTIONS) {
      const r = await col.updateOne(match(c), { $set: c.set });
      fixed += r.modifiedCount;
    }
    for (const rec of RESTORED) {
      const r = await col.updateOne(
        { dataset: 'KEA', year: rec.year, stream: rec.stream, round: rec.round, rank: rec.rank, collegeCode: rec.collegeCode },
        { $setOnInsert: rec }, { upsert: true }
      );
      added += r.upsertedCount;
    }
    const resetRes = await col.updateMany(
      { dataset: 'KEA', round: { $in: [...STRAY_ROUND_NAMES].filter(r => r !== 'STRAY') } },
      { $set: { round: 'STRAY' } }
    );
    split += resetRes.modifiedCount;
    for (const [key, label] of records) {
      const [year, stream, rank, collegeCode] = key.split('|');
      const r = await col.updateMany(
        { dataset: 'KEA', year, stream, round: 'STRAY', rank: Number(rank), collegeCode },
        { $set: { round: 'STRAY', subRound: label.subRound } }
      );
      split += r.modifiedCount;
    }
    console.log(`MongoDB: corrected ${fixed}, restored ${added}, re-labelled ${split} stray rows.`);
  } catch (err) {
    console.log(`MongoDB update skipped: ${err.message}`);
  } finally {
    await client.close();
  }
}

async function main() {
  const data = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8'));
  let corrected = 0;
  for (const c of CORRECTIONS) {
    const rec = data.find(r => match(r, c));
    if (rec) { Object.assign(rec, c.set); corrected++; }
  }

  let restored = 0;
  for (const rec of RESTORED) {
    if (!data.some(r => keyOf(r) === keyOf(rec))) { data.push(rec); restored++; }
  }

  let tagged = 0;
  for (const r of data) if (!r.dataset) { r.dataset = 'KEA'; tagged++; }

  const strayMap = buildStrayMap();
  let unifiedStray = 0;
  for (const r of data) {
    if (!STRAY_ROUND_NAMES.has(r.round)) continue;
    if (r.round !== 'STRAY') {
      r.round = 'STRAY';
      unifiedStray++;
    }
    const label = strayMap.get(`${r.year}|${r.stream}|${r.rank}|${r.collegeCode}`);
    if (label && !r.subRound) {
      r.subRound = label.subRound;
    }
  }

  fs.writeFileSync(JSON_PATH, JSON.stringify(data));
  console.log(`Static JSON: corrected ${corrected}, restored ${restored}, dataset-tagged ${tagged}, stray unified ${unifiedStray}, total ${data.length}.`);
  await patchMongo(strayMap);
}

main().catch(err => { console.error(err); process.exit(1); });

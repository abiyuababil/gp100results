const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = process.env.PORT || 3824;
const EVENT_ID = '3824';
const EVENT_TOKEN = 'RNsD4aWPht';
const FEIBOT_RESULTS_URL = `https://time.feibot.com/display-score/${EVENT_ID}/${EVENT_TOKEN}`;
const FEIBOT_DETAIL_BASE = 'https://time.feibot.com/live-wire/scores/detail/';

const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const CACHE_FILE = path.join(DATA_DIR, 'gp100-cache.json');

const CACHE_TTL_MS = 5 * 60 * 1000;
let memoryCache = {
  timestamp: 0,
  payload: null
};
const runnerDetailCache = new Map();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon'
};

function fetchText(urlString, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 5) {
      return reject(new Error('Too many redirects'));
    }
    const req = https.get(
      urlString,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
        },
        timeout: 20000
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          const nextUrl = new URL(res.headers.location, urlString).toString();
          res.resume();
          return resolve(fetchText(nextUrl, redirects + 1));
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`Upstream returned HTTP ${res.statusCode}`));
        }
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timed out'));
    });
  });
}

function decodeHtmlEntities(str) {
  return str
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function extractBalancedArray(source, startIndex) {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = startIndex; i < source.length; i++) {
    const ch = source[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '[') {
      depth++;
    } else if (ch === ']') {
      depth--;
      if (depth === 0) {
        return source.slice(startIndex, i + 1);
      }
    }
  }
  return null;
}

function parseFeibotResultsHtml(html) {
  const titleMatch = html.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i) || html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const eventTitle = titleMatch ? decodeHtmlEntities(titleMatch[1].replace(/<[^>]+>/g, '').trim()) : 'Gede Pangrango 100';

  const decoded = decodeHtmlEntities(html);
  const scoresKeyIdx = decoded.indexOf('scores:[');
  const altScoresKeyIdx = decoded.indexOf('"scores":[');
  let arrayStart = -1;

  if (scoresKeyIdx !== -1) {
    arrayStart = scoresKeyIdx + 'scores:'.length;
  } else if (altScoresKeyIdx !== -1) {
    arrayStart = altScoresKeyIdx + '"scores":'.length;
  }

  if (arrayStart === -1) {
    throw new Error('Could not locate embedded scores dataset in Feibot HTML');
  }

  const rawArray = extractBalancedArray(decoded, arrayStart);
  if (!rawArray) {
    throw new Error('Could not extract balanced scores JSON array');
  }

  const rawScores = JSON.parse(rawArray);

  const distanceOrder = (label) => {
    const m = String(label || '').match(/(\d+(?:\.\d+)?)/);
    return m ? parseFloat(m[1]) : 9999;
  };

  const categoryMap = new Map();
  const ageGroupSet = new Set();

  const scores = rawScores.map((row) => {
    const category = row.item && row.item.title ? String(row.item.title).trim() : 'Unknown';
    const rawSex = String(row.sex || '').trim().toUpperCase();
    const gender = rawSex === 'M' || rawSex === 'MALE' ? 'M' : rawSex === 'F' || rawSex === 'FEMALE' ? 'F' : rawSex || '-';
    const finCode = Number(row.finisher);
    const hasStart = Boolean(row.start_time && String(row.start_time).trim());
    const invUpper = String(row.invalid || '').trim().toUpperCase();

    let statusCode = 'DNS';
    let statusLabel = 'DNS';
    if (finCode === 1) {
      statusCode = 'FINISHER';
      statusLabel = 'Finisher';
    } else if (finCode === -2 || invUpper === 'DQ') {
      statusCode = 'DQ';
      statusLabel = 'DQ';
    } else if (finCode === -3 || invUpper === 'DNF') {
      statusCode = 'DNF';
      statusLabel = 'DNF';
    } else if (finCode === -4 || invUpper === 'DNS') {
      statusCode = 'DNS';
      statusLabel = 'DNS';
    } else if (hasStart) {
      statusCode = 'DNF';
      statusLabel = 'DNF';
    } else {
      statusCode = 'DNS';
      statusLabel = 'DNS';
    }
    const isFinisher = statusCode === 'FINISHER';

    const ageGroup = row.age_group ? String(row.age_group).trim() : '';
    if (ageGroup) ageGroupSet.add(ageGroup);

    if (!categoryMap.has(category)) {
      categoryMap.set(category, { name: category, total: 0, finishers: 0, dnf: 0, dns: 0 });
    }
    const catStats = categoryMap.get(category);
    catStats.total += 1;
    if (isFinisher) catStats.finishers += 1;
    else if (statusCode === 'DNF') catStats.dnf += 1;
    else if (statusCode === 'DNS') catStats.dns += 1;

    return {
      id: row.id,
      bib: String(row.bib || '').trim(),
      name: String(row.name || '').trim(),
      gender,
      ageGroup,
      country: String(row.country || '').trim(),
      city: String(row.city || '').trim(),
      category,
      itemId: row.item_id || (row.item && row.item.id) || null,
      statusCode,
      status: statusLabel,
      isFinisher,
      gunTime: row.total_score ? String(row.total_score).trim() : '',
      netTime: row.net_score ? String(row.net_score).trim() : '',
      startTime: row.start_time ? String(row.start_time).trim() : '',
      overallGunRank: row.item_total_ranking ?? null,
      overallNetRank: row.item_net_ranking ?? null,
      genderGunRank: row.total_ranking ?? null,
      genderNetRank: row.net_ranking ?? null,
      ageGunRank: row.age_total_ranking ?? null,
      ageNetRank: row.age_net_ranking ?? null
    };
  });

  const categories = Array.from(categoryMap.values()).sort((a, b) => distanceOrder(b.name) - distanceOrder(a.name));
  const ageGroups = Array.from(ageGroupSet).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  // Compute exact group finisher & participant counts for PickMyRace-style "Rank of Total" rings
  const catFinishers = new Map();
  const catGenderFinishers = new Map();
  const catAgeFinishers = new Map();
  for (const s of scores) {
    if (!s.isFinisher) continue;
    catFinishers.set(s.category, (catFinishers.get(s.category) || 0) + 1);
    const gKey = `${s.category}|${s.gender}`;
    catGenderFinishers.set(gKey, (catGenderFinishers.get(gKey) || 0) + 1);
    const aKey = `${s.category}|${s.ageGroup}`;
    catAgeFinishers.set(aKey, (catAgeFinishers.get(aKey) || 0) + 1);
  }
  for (const s of scores) {
    s.overallTotal = catFinishers.get(s.category) || categoryMap.get(s.category)?.total || 0;
    s.genderTotal = catGenderFinishers.get(`${s.category}|${s.gender}`) || 0;
    s.ageGroupTotal = catAgeFinishers.get(`${s.category}|${s.ageGroup}`) || 0;
  }

  const totalRunners = scores.length;
  const totalFinishers = scores.filter((s) => s.statusCode === 'FINISHER').length;
  const totalDnf = scores.filter((s) => s.statusCode === 'DNF').length;
  const totalDns = scores.filter((s) => s.statusCode === 'DNS').length;

  return {
    event: {
      id: EVENT_ID,
      token: EVENT_TOKEN,
      title: eventTitle,
      sourceUrl: FEIBOT_RESULTS_URL
    },
    fetchedAt: new Date().toISOString(),
    stats: {
      totalRunners,
      totalFinishers,
      totalDnf,
      totalDns,
      finishRate: totalRunners > 0 ? Number(((totalFinishers / totalRunners) * 100).toFixed(1)) : 0
    },
    categories,
    ageGroups,
    scores
  };
}

function stripTags(html) {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
}

function parseTableRows(tableHtml) {
  const headers = [];
  const rows = [];
  const theadMatch = tableHtml.match(/<thead[^>]*>([\s\S]*?)<\/thead>/i);
  if (theadMatch) {
    const thMatches = theadMatch[1].match(/<th[^>]*>([\s\S]*?)<\/th>/gi) || [];
    for (const th of thMatches) headers.push(stripTags(th));
  }
  const tbodyMatch = tableHtml.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i);
  const bodySource = tbodyMatch ? tbodyMatch[1] : tableHtml;
  const trMatches = bodySource.match(/<tr[^>]*>([\s\S]*?)<\/tr>/gi) || [];
  for (const tr of trMatches) {
    const tdMatches = tr.match(/<td[^>]*>([\s\S]*?)<\/td>/gi);
    if (!tdMatches || tdMatches.length === 0) continue;
    rows.push(tdMatches.map((td) => stripTags(td)));
  }
  return { headers, rows };
}

function parseFeibotDetailHtml(html, scoreId) {
  const decoded = decodeHtmlEntities(html);
  let checkpoints = [];
  let laps = [];

  // 1. Parse cp_score JSON array from Livewire initial-data
  const cpIdx = decoded.indexOf('"cp_score":[');
  if (cpIdx !== -1) {
    const rawCp = extractBalancedArray(decoded, cpIdx + '"cp_score":'.length);
    if (rawCp) {
      try {
        const parsedCp = JSON.parse(rawCp);
        checkpoints = parsedCp.map((cp) => ({
          point: cp.point || '',
          distance: cp.distance ? `${cp.distance}` : '-',
          time: cp.time || '-',
          legTime: cp.section || '-',
          pace: cp.pace || '-'
        }));
      } catch (_) {
        // Ignore malformed JSON
      }
    }
  }

  // 2. Parse Lap rows from Bootstrap flex grid after "Lap Pace"
  const lapHeaderIdx = html.indexOf('Lap Pace');
  if (lapHeaderIdx !== -1) {
    const lapSection = html.slice(lapHeaderIdx);
    const blocks = lapSection.split(/<div[^>]*class="[^"]*d-flex[^"]*justify-content-evenly[^"]*"[^>]*>/i).slice(1);
    for (const block of blocks) {
      const cols = [];
      const colRegex = /<div[^>]*class="[^"]*col[^"]*"[^>]*>([\s\S]*?)<\/div>/gi;
      let cm;
      while ((cm = colRegex.exec(block)) !== null) {
        cols.push(stripTags(cm[1]));
        if (cols.length === 4) break;
      }
      if (cols.length >= 3 && /^\d+$/.test(cols[0])) {
        laps.push({
          lap: cols[0],
          lapPoint: cols[1] || '-',
          lapTime: cols[2] || '-',
          lapPace: cols[3] || '-'
        });
      }
    }
  }

  return {
    scoreId: String(scoreId),
    detailUrl: `${FEIBOT_DETAIL_BASE}${scoreId}`,
    printUrl: `https://time.feibot.com/print-score/${EVENT_ID}/${scoreId}`,
    checkpoints,
    laps,
    fetchedAt: new Date().toISOString()
  };
}

async function getResultsData(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && memoryCache.payload && now - memoryCache.timestamp < CACHE_TTL_MS) {
    return { ...memoryCache.payload, cacheStatus: 'memory' };
  }

  try {
    const html = await fetchText(FEIBOT_RESULTS_URL);
    const payload = parseFeibotResultsHtml(html);
    memoryCache = { timestamp: now, payload };
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(CACHE_FILE, JSON.stringify(payload), 'utf8');
    } catch (_) {
      // Non-fatal if disk write fails
    }
    return { ...payload, cacheStatus: 'live' };
  } catch (err) {
    if (memoryCache.payload) {
      return { ...memoryCache.payload, cacheStatus: 'stale-memory', warning: err.message };
    }
    if (fs.existsSync(CACHE_FILE)) {
      const diskPayload = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
      memoryCache = { timestamp: now, payload: diskPayload };
      return { ...diskPayload, cacheStatus: 'disk-fallback', warning: err.message };
    }
    throw err;
  }
}

async function getRunnerDetail(scoreId) {
  const key = String(scoreId);
  const cached = runnerDetailCache.get(key);
  if (cached && Date.now() - cached.timestamp < 10 * 60 * 1000) {
    return cached.data;
  }
  const html = await fetchText(`${FEIBOT_DETAIL_BASE}${encodeURIComponent(key)}`);
  const data = parseFeibotDetailHtml(html, key);
  runnerDetailCache.set(key, { timestamp: Date.now(), data });
  return data;
}

function sendJson(res, statusCode, body) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-cache'
  });
  res.end(JSON.stringify(body));
}

function serveStatic(reqPath, res) {
  let cleanPath = reqPath === '/' ? '/index.html' : reqPath;
  cleanPath = path.normalize(cleanPath).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(PUBLIC_DIR, cleanPath);

  if (!fullPath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(fullPath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not found');
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = parsedUrl.pathname;

  if (pathname === '/favicon.ico') {
    res.writeHead(204);
    return res.end();
  }

  if (pathname === '/api/results') {
    try {
      const force = parsedUrl.searchParams.get('refresh') === '1';
      const data = await getResultsData(force);
      return sendJson(res, 200, data);
    } catch (err) {
      return sendJson(res, 502, {
        error: 'Gagal mengambil data hasil dari Feibot',
        detail: err.message
      });
    }
  }

  if (pathname.startsWith('/api/runner/')) {
    const scoreId = pathname.replace('/api/runner/', '').replace(/[^0-9]/g, '');
    if (!scoreId) {
      return sendJson(res, 400, { error: 'Score ID tidak valid' });
    }
    try {
      const detail = await getRunnerDetail(scoreId);
      return sendJson(res, 200, detail);
    } catch (err) {
      return sendJson(res, 502, {
        error: 'Gagal mengambil detail split/checkpoint dari Feibot',
        detail: err.message
      });
    }
  }

  return serveStatic(pathname, res);
});

server.listen(PORT, () => {
  console.log(`GP100 Results & Certificate Portal running at http://localhost:${PORT}`);
});

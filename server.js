/**
 * osu! Rank Guesser - Backend Server
 * Uses osu! API v2 to fetch player data for the guessing game
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

// Load env from .env if it exists
try {
  const envPath = path.join(__dirname, '.env');
  if (fs.existsSync(envPath)) {
    const env = fs.readFileSync(envPath, 'utf8');
    env.split('\n').forEach(line => {
      const match = line.match(/^([^=]+)=(.*)$/);
      if (match) process.env[match[1].trim()] = match[2].trim();
    });
  }
} catch (_) {}

const PORT = process.env.PORT || 3000;
const OSU_CLIENT_ID = process.env.OSU_CLIENT_ID;
const OSU_CLIENT_SECRET = process.env.OSU_CLIENT_SECRET;

let accessToken = null;
let tokenExpiry = 0;

async function getAccessToken() {
  if (accessToken && Date.now() < tokenExpiry - 60000) return accessToken;
  if (!OSU_CLIENT_ID || !OSU_CLIENT_SECRET) {
    throw new Error('Missing OSU_CLIENT_ID or OSU_CLIENT_SECRET in .env');
  }
  const body = new URLSearchParams({
    client_id: OSU_CLIENT_ID,
    client_secret: OSU_CLIENT_SECRET,
    grant_type: 'client_credentials',
    scope: 'public',
  }).toString();
  const res = await fetch('https://osu.ppy.sh/oauth/token', {
    method: 'POST',
    headers: {
      'Accept': 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
      'Content-Length': Buffer.byteLength(body),
    },
    body,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error_description || 'Failed to get token');
  accessToken = data.access_token;
  tokenExpiry = Date.now() + (data.expires_in || 86400) * 1000;
  return accessToken;
}

async function osuApi(path, token) {
  const res = await fetch(`https://osu.ppy.sh/api/v2${path}`, {
    headers: {
      'Accept': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(err || `API error ${res.status}`);
  }
  return res.json();
}

// In-memory store for current round (for demo - use Redis/DB in production)
const sessions = new Map();

async function handleGetRandomPlayer(req, res) {
  try {
    const token = await getAccessToken();
    // Fetch rankings from a random page to get variety (page 1 = top 50, etc.)
    const maxPage = 800; // ~40k players in top ranks
    const page = Math.floor(Math.random() * maxPage) + 1;
    const data = await osuApi(`/rankings/osu/performance?page=${page}`, token);
    const ranking = data.ranking || [];
    if (ranking.length === 0) {
      return serveJson(res, 500, { error: 'No players in ranking' });
    }
    const picked = ranking[Math.floor(Math.random() * ranking.length)];
    const user = picked.user;
    const stats = picked;
    const actualRank = stats.global_rank;

    const sessionId = Math.random().toString(36).slice(2);
    sessions.set(sessionId, {
      actualRank,
      userId: user.id,
      expiry: Date.now() + 300000, // 5 min
    });

    // Return user info WITHOUT rank or pp (to make guessing fair - pp correlates with rank)
    const publicData = {
      sessionId,
      user: {
        id: user.id,
        username: user.username,
        avatar_url: user.avatar_url,
        country: user.country,
        country_code: user.country_code,
      },
      stats: {
        level: stats.level,
        play_count: stats.play_count,
        hit_accuracy: stats.hit_accuracy,
        total_hits: stats.total_hits,
        maximum_combo: stats.maximum_combo,
        grade_counts: stats.grade_counts,
      },
      // Hint tiers - we show "accuracy", "playstyle" cues but NOT rank/pp
    };

    serveJson(res, 200, publicData);
  } catch (e) {
    console.error(e);
    serveJson(res, 500, { error: e.message || 'Failed to fetch player' });
  }
}

async function handleVerifyGuess(req, res) {
  let body = '';
  for await (const chunk of req) body += chunk;
  let data;
  try {
    data = JSON.parse(body || '{}');
  } catch (_) {
    return serveJson(res, 400, { error: 'Invalid JSON' });
  }
  const { sessionId, guess } = data;
  const guessNum = parseInt(guess, 10);
  if (!sessionId || isNaN(guessNum) || guessNum < 1) {
    return serveJson(res, 400, { error: 'Invalid session or guess' });
  }
  const session = sessions.get(sessionId);
  if (!session || Date.now() > session.expiry) {
    return serveJson(res, 400, { error: 'Session expired' });
  }
  sessions.delete(sessionId);
  const actualRank = session.actualRank;
  const diff = Math.abs(guessNum - actualRank);
  const maxRank = 2000000;
  // Score: 1000 base, minus penalty for distance (log scale)
  const score = Math.max(0, Math.round(1000 - Math.log10(Math.max(diff, 1)) * 200));
  serveJson(res, 200, {
    actualRank,
    yourGuess: guessNum,
    difference: diff,
    score,
    correct: diff === 0,
  });
}

function serveFile(filePath, contentType, res) {
  const fullPath = path.join(__dirname, filePath);
  if (!fs.existsSync(fullPath)) {
    res.writeHead(404);
    res.end();
    return;
  }
  const content = fs.readFileSync(fullPath);
  res.writeHead(200, { 'Content-Type': contentType });
  res.end(content);
}

function serveJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(JSON.stringify(data));
}

const MIME = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.ico': 'image/x-icon',
};

const server = http.createServer((req, res) => {
  const u = new URL(req.url || '/', `http://localhost:${PORT}`);
  const pathname = u.pathname;

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  if (pathname === '/api/random-player' && req.method === 'GET') {
    return handleGetRandomPlayer(req, res);
  }
  if (pathname === '/api/verify' && req.method === 'POST') {
    return handleVerifyGuess(req, res);
  }

  // Static files
  let file = pathname === '/' ? '/index.html' : pathname;
  file = path.join('public', file);
  const ext = path.extname(file);
  const contentType = MIME[ext] || 'application/octet-stream';
  serveFile(file, contentType, res);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`osu! Rank Guesser running at http://localhost:${PORT} (network: http://<your-ip>:${PORT})`);
  if (!OSU_CLIENT_ID || !OSU_CLIENT_SECRET) {
    console.warn('WARNING: Add OSU_CLIENT_ID and OSU_CLIENT_SECRET to .env to use the osu! API');
  }
});

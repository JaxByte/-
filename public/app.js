const $ = (id) => document.getElementById(id);
const hide = (el) => el?.classList.add('hidden');
const show = (el) => el?.classList.remove('hidden');

const screens = {
  start: $('startScreen'),
  loading: $('loadingScreen'),
  guess: $('guessScreen'),
  result: $('resultScreen'),
};

function showScreen(name) {
  Object.values(screens).forEach((s) => s && hide(s));
  const target = screens[name];
  if (target) show(target);
}

function formatNum(n) {
  return new Intl.NumberFormat().format(n);
}

function showError(msg) {
  const toast = $('errorToast');
  if (!toast) return;
  toast.textContent = msg;
  show(toast);
  setTimeout(() => hide(toast), 4000);
}

let totalScore = 0;
let roundNum = 0;

function updateScoreUI() {
  const scoreEl = $('totalScore');
  const roundEl = $('roundNum');
  if (scoreEl) scoreEl.textContent = formatNum(totalScore);
  if (roundEl) roundEl.textContent = roundNum;
}

// Slider <-> input sync
const rankSlider = $('rankSlider');
const rankInput = $('rankInput');
const rankPreview = $('rankPreview');

function syncRank(value) {
  const v = Math.max(1, Math.min(2000000, parseInt(value, 10) || 1));
  if (rankSlider) rankSlider.value = v;
  if (rankInput) rankInput.value = v;
  if (rankPreview) rankPreview.textContent = formatNum(v);
}

if (rankSlider) {
  rankSlider.addEventListener('input', () => syncRank(rankSlider.value));
}
if (rankInput) {
  rankInput.addEventListener('input', () => syncRank(rankInput.value));
}

// Start
$('startBtn')?.addEventListener('click', () => {
  showScreen('loading');
  fetchPlayer();
});

async function fetchPlayer() {
  try {
    const res = await fetch('/api/random-player');
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load player');
    displayPlayer(data);
    showScreen('guess');
    syncRank(rankInput?.value || 100000);
  } catch (e) {
    showError(e.message || 'Could not fetch player. Add OSU_CLIENT_ID and OSU_CLIENT_SECRET to .env');
    showScreen('start');
  }
}

function displayPlayer(data) {
  currentSessionId = data.sessionId;
  const u = data.user;
  const s = data.stats;

  const baseUrl = 'https://osu.ppy.sh';
  const avatar = $('playerAvatar');
  if (avatar) avatar.src = u.avatar_url?.startsWith('http') ? u.avatar_url : `${baseUrl}${u.avatar_url}`;

  const name = $('playerName');
  if (name) name.textContent = u.username || '???';

  const flag = $('playerCountry');
  if (flag) flag.textContent = u.country_code ? countryFlag(u.country_code) : '';

  const countryName = $('playerCountryName');
  if (countryName) countryName.textContent = u.country?.name || '';

  const lv = $('statLevel');
  if (lv) lv.textContent = s.level?.current ?? s.level ?? 0;

  const plays = $('statPlays');
  if (plays) plays.textContent = formatNum(s.play_count ?? 0);

  const acc = $('statAcc');
  if (acc) acc.textContent = (s.hit_accuracy ?? 0).toFixed(2) + '%';

  const hits = $('statHits');
  if (hits) hits.textContent = formatNum(s.total_hits ?? 0);

  const combo = $('statCombo');
  if (combo) combo.textContent = formatNum(s.maximum_combo ?? 0);

  const grades = s.grade_counts || {};
  const gss = $('gradeSS');
  if (gss) gss.textContent = (grades.ssh ?? 0) + (grades.ss ?? 0);
  const gs = $('gradeS');
  if (gs) gs.textContent = (grades.sh ?? 0) + (grades.s ?? 0);
  const ga = $('gradeA');
  if (ga) ga.textContent = grades.a ?? 0;
}

function countryFlag(code) {
  if (!code || code.length !== 2) return '';
  const a = 127397;
  return String.fromCodePoint(...[...code.toUpperCase()].map((c) => a + c.charCodeAt(0)));
}

let currentSessionId = null;

$('submitGuess')?.addEventListener('click', submitGuess);

async function submitGuess() {
  const guess = rankInput?.value;
  if (!currentSessionId || !guess) return;
  const guessNum = parseInt(guess, 10);
  if (isNaN(guessNum) || guessNum < 1) {
    showError('Enter a valid rank (1 - 2,000,000)');
    return;
  }

  try {
    const res = await fetch('/api/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: currentSessionId, guess: guessNum }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Verification failed');
    showResult(data);
  } catch (e) {
    showError(e.message || 'Could not verify guess');
  }
}

function showResult(data) {
  totalScore += data.score;
  roundNum += 1;
  updateScoreUI();

  const title = $('resultTitle');
  if (title) title.textContent = data.correct ? '🎯 Exact!' : (data.difference <= 100 ? 'So close!' : 'Result');

  const actual = $('actualRank');
  if (actual) actual.textContent = '#' + formatNum(data.actualRank);

  const your = $('yourGuess');
  if (your) your.textContent = '#' + formatNum(data.yourGuess);

  const diff = $('difference');
  if (diff) diff.textContent = formatNum(data.difference) + (data.difference === 1 ? ' rank' : ' ranks');

  const pts = $('pointsEarned');
  if (pts) pts.textContent = formatNum(data.score);

  showScreen('result');
}

$('nextRound')?.addEventListener('click', () => {
  showScreen('loading');
  fetchPlayer();
});
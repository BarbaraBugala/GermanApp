const POOL_SIZE = 10;                    // cards in rotation at once
const GRADUATE_AT = 2;                   // correct in a row to leave the pool
const INTERVALS = [0, 1, 3, 7, 14, 30];  // review gap in days, per box
const DAY = 86400000;
const KEY = 'german-state-v1';

let cards = [];      // content from sentences.json
let state = {};      // progress per card id: {status, streak, box, due}
let current = null;

const $ = id => document.getElementById(id);

async function init() {
  cards = await (await fetch('sentences.json')).json();
  state = JSON.parse(localStorage.getItem(KEY) || '{}');
  for (const c of cards) {
    state[c.id] ??= { status: 'new', streak: 0, box: 0, due: 0 };
  }
  refillPool();
  next();
}

const save = () => localStorage.setItem(KEY, JSON.stringify(state));
const withStatus = s => cards.filter(c => state[c.id].status === s);

function refillPool() {
  let pool = withStatus('pool').length;
  const fresh = withStatus('new');
  while (pool < POOL_SIZE && fresh.length) {
    const i = Math.floor(Math.random() * fresh.length);
    state[fresh.splice(i, 1)[0].id].status = 'pool';
    pool++;
  }
}

function next() {
  const now = Date.now();
  const due = withStatus('learned').filter(c => state[c.id].due <= now);
  let candidates = withStatus('pool').concat(due);
  if (candidates.length > 1) candidates = candidates.filter(c => c !== current);
  current = candidates[Math.floor(Math.random() * candidates.length)];
  render();
}

function render() {
  const learned = withStatus('learned').length;
  $('stats').textContent = `${learned} of ${cards.length} learned`;

  if (!current) {
    $('card').textContent = 'Nothing due right now. Come back later.';
    $('revealRow').style.display = 'none';
    $('rate').style.display = 'none';
    return;
  }

  $('badge').style.display = state[current.id].status === 'learned' ? 'inline-block' : 'none';

  // dir "en": English prompt, German answer. dir "de": German prompt, English answer.
  const from = current.dir, to = from === 'en' ? 'de' : 'en';
  $('card').innerHTML = '';
  for (const p of current.pairs) {
    const div = document.createElement('div');
    div.className = 'pair';
    div.innerHTML = `<div class="prompt"></div><div class="answer"></div>`;
    div.children[0].textContent = p[from];
    div.children[1].textContent = p[to];
    div.onclick = () => div.classList.toggle('open');  // tap to peek at one sentence
    $('card').appendChild(div);
  }
  $('hint').style.display = from === 'de' ? 'block' : 'none';
  $('revealRow').style.display = 'flex';
  $('rate').style.display = 'none';
}

$('reveal').onclick = () => {
  document.querySelectorAll('.pair').forEach(p => p.classList.add('open'));
  $('revealRow').style.display = 'none';
  $('rate').style.display = 'flex';
};

function answer(correct) {
  const s = state[current.id];
  if (s.status === 'pool') {
    if (correct) {
      s.streak++;
      if (s.streak >= GRADUATE_AT) {       // graduate: leaves pool, review in 1 day
        s.status = 'learned'; s.box = 1; s.due = Date.now() + INTERVALS[1] * DAY;
        refillPool();
      }
    } else s.streak = 0;                   // stays in the pool
  } else {                                 // a reminder
    if (correct) {
      s.box = Math.min(s.box + 1, INTERVALS.length - 1);
      s.due = Date.now() + INTERVALS[s.box] * DAY;
    } else {                               // forgotten: back into the pool
      s.status = 'pool'; s.streak = 0; s.box = 1;
    }
  }
  save();
  next();
}
$('good').onclick = () => answer(true);
$('bad').onclick = () => answer(false);

init();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

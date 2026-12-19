import '@fontsource/jersey-15';
import '@fontsource/vt323';
import './style.css';
import { WORDS, SENTENCES } from './words.js';
import { setUpScores } from './scores.js';
import { setUpSound } from './sound.js';

const $ = id => document.getElementById(id);
const input = $('typed'), text = $('text');
const num = n => n.toFixed(1).replace('.', ',');
// Sličica iz src/ui; w i h su u pikselima grafike.
const images = import.meta.glob('./ui/*.png', { eager: true, import: 'default' });
const sprite = (name, w, h) => `<img src="${images[`./ui/${name}.png`]}" alt="" style="width:calc(${w}*var(--p));height:calc(${h}*var(--p))">`;

// Podešavanja i rekordi ostaju u ovom browseru.
let saved = { mode: 'speed', seconds: 45, marks: false, rival: 'easy', best: {}, sentences: {}, letters: {}, sound: true, music: 3, effects: 4 };
try { saved = { ...saved, ...JSON.parse(localStorage.getItem('brzo-kucanje')) }; } catch {}
if (![45, 90].includes(saved.seconds)) saved.seconds = 45;   // ranije je trajalo 60 ili 120 sekundi
const save = () => { try { localStorage.setItem('brzo-kucanje', JSON.stringify(saved)); } catch {} };

const sound = setUpSound(saved);

// Delovi igre, redom. Svaki se otključava uspehom u prethodnom.
// timed: kuca se do isteka vremena; count: kuca se toliko reči, a greške moraju da se isprave.
const PARTS = {
  speed: { name: 'Brzina', icon: 'brzina', timed: true, open: () => true },
  fall: { name: 'Reči koje padaju', icon: 'padanje', button: 'drop', need: '1,5 slova/s', open: () => Object.values(saved.best).some(b => Math.round(b * 10) / 10 >= 1.5),
    how: 'Reči koje padaju se otključavaju na 1,5 slova u sekundi.' },
  race: { name: 'Trka', icon: 'trka', need: '5. nivo', count: 30, open: () => saved.level >= 5, how: 'Trka se otključava na 5. nivou reči koje padaju.' },
  weak: { name: 'Slaba slova', icon: 'slova', need: 'pobeda u trci', count: 30, open: () => !!saved.won, how: 'Slaba slova se otključavaju pobedom u trci na bilo kojoj težini.' },
  sentences: { name: 'Rečenice', icon: 'recenice', need: 'vežba 90%', timed: true, open: () => !!saved.drilled, how: 'Rečenice se otključavaju vežbom slabih slova sa bar 90% tačnosti.' },
};
const opened = () => Object.keys(PARTS).filter(p => PARTS[p].open());

// Protivnici u trci: brzina u slovima po sekundi.
const RIVALS = { easy: [1.5, 2], mid: [2.5, 3.5], hard: [4.5, 6] };

let mode, part, state, focused = false;            // state: ready | running | done
let words, startedAt, endTime, timer, last, good, bad;
let queue, weak, pool, streak, rivals;             // rečenice, slaba slova, trka
let news;                                          // deo koji je upravo otključan
let drops, buffer, level, points, lives, cleared, nextDrop, lastFrame, raf, hitTimer;   // reči koje padaju

const plain = w => w.replace(/đ/g, 'dj').replace(/Đ/g, 'Dj').replace(/[čć]/g, 'c').replace(/[ČĆ]/g, 'C')
  .replace(/š/g, 's').replace(/Š/g, 'S').replace(/ž/g, 'z').replace(/Ž/g, 'Z');
const spell = w => saved.marks ? w : plain(w);
const pick = list => list[Math.floor(Math.random() * list.length)];
const randomWord = () => spell(pick(WORDS));

// --- Statistika po slovima, za vežbanje slabih slova ---

function count(letter, ok) {
  ok ? good++ : bad++;
  letter = letter?.toLowerCase();
  if (!letter || !/\p{L}/u.test(letter)) return;
  const s = saved.letters[letter] ??= [0, 0];
  s[ok ? 0 : 1]++;
  if (s[0] + s[1] > 100) { s[0] /= 2; s[1] /= 2; }   // skorašnje kucanje vredi više
  streak[letter] = ok ? (streak[letter] ?? 0) + 1 : 0;
}

function weakLetters() {
  const all = WORDS.map(spell).join('');
  return Object.entries(saved.letters).filter(([c, [, b]]) => b > 0 && all.includes(c))
    .map(([c, [g, b]]) => [c, b / (g + b + 10)]).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([c]) => c);
}

// --- Prekucavanje teksta: brzina, trka, slaba slova, rečenice ---

function nextWord() {
  if (mode === 'sentences') {
    if (!queue.length) {
      const bag = [...SENTENCES];
      while (bag.length) queue.push(...spell(bag.splice(Math.floor(Math.random() * bag.length), 1)[0]).split(' '));
    }
    return queue.shift();
  }
  let w;
  do w = mode === 'weak' ? pick(pool) : randomWord(); while (w === words.at(-1));
  return w;
}

function addWords(n) {
  while (n--) {
    words.push(nextWord());
    text.append(document.createElement('span'));
    drawWord(words.length - 1, []);
  }
}

function drawWord(i, typed) {
  const target = words[i], t = typed[i] ?? '', cur = Math.max(typed.length - 1, 0);
  const letters = [];
  for (let j = 0; j < Math.max(target.length, t.length); j++) {
    const s = document.createElement('span');
    s.textContent = target[j] ?? t[j];
    if (j < t.length) s.className = t[j] === target[j] ? 'ok' : 'bad';
    else if (i < cur) s.className = 'miss';
    if (i === cur && j === t.length) s.classList.add('cur');
    letters.push(s);
  }
  if (i === cur && t.length >= target.length) letters.at(-1).classList.add('end');
  text.children[i].replaceChildren(...letters);
}

function correctLetters() {
  let n = 0;
  last.split(' ').forEach((t, i) => { for (let j = 0; j < t.length; j++) if (t[j] === words[i][j]) n++; });
  return n;
}

function scrollToWord(i) {
  // Red koji se kuca je drugi na papiru, a u trci, gde su vidljiva samo dva, prvi: sledeći mora da se vidi.
  const above = mode === 'race' ? 0 : parseFloat(getComputedStyle($('view')).lineHeight);
  text.style.transform = `translateY(${-Math.max(0, text.children[i].offsetTop - above)}px)`;
}

const elapsed = () => state === 'ready' ? 0 : state === 'done' ? endTime : (performance.now() - startedAt) / 1000;
const accuracy = () => good + bad ? Math.round(100 * good / (good + bad)) : 0;

function typeText() {
  if (state === 'running' && part.timed && elapsed() >= saved.seconds) return finish();

  // Bez duplih razmaka i najviše 6 slova viška po reči. Velika slova se gledaju samo u rečenicama.
  let v = input.value.replace(/^ +/, '').replace(/ {2,}/g, ' ')
    .split(' ').map((t, i) => t.slice(0, (words[i]?.length ?? 0) + 6)).join(' ');
  if (mode !== 'sentences') v = v.toLowerCase();
  if (part.count && v.split(' ').slice(0, -1).some((t, i) => t !== words[i])) {   // nema dalje dok reč nije tačna
    if (v.length > last.length) { bad++; sound.play('error'); }
    v = last;
  }
  if (v !== input.value) input.value = v;
  if (v === last) return;

  if (state === 'ready') { state = 'running'; startedAt = performance.now(); timer = setInterval(tick, 100); }

  // Svaki novi otkucaj je tačan ili pogrešan, i kad se kasnije ispravi.
  let k = 0;
  while (k < v.length && v[k] === last[k]) k++;
  for (let p = k; p < v.length; p++) {
    const before = v.slice(0, p).split(' '), i = before.length - 1, t = before[i], target = words[i];
    const ok = v[p] === ' ' ? t.length >= target.length : v[p] === target[t.length];
    count(v[p] === ' ' ? null : target[t.length], ok);
    if (p === v.length - 1) sound.play(!ok ? 'error' : v[p] === ' ' ? 'space' : 'key');
  }

  const typed = v.split(' '), was = last.split(' ').length;
  last = v;
  if (!part.count && typed.length > words.length - 50) addWords(100);
  for (let i = Math.min(was, typed.length, v.slice(0, k).split(' ').length) - 1; i < Math.max(was, typed.length); i++) drawWord(i, typed);
  if (part.count && typed.length === words.length && typed.at(-1) === words.at(-1)) return finish();
  scrollToWord(typed.length - 1);
  showStats(); showHint();
}

function tick() {
  if (part.timed && elapsed() >= saved.seconds) finish();
  else showStats();
}

function finish() {
  endTime = part.timed ? saved.seconds : elapsed();
  clearInterval(timer);
  state = 'done'; input.readOnly = true; input.value = last;
  sound.play('bell');
  const letters = correctLetters(), speed = letters / endTime, errors = `Pogrešnih otkucaja: ${bad}.`;

  if (mode === 'race') {
    const place = racePlace();
    showResult(place + '.', 'mesto', `Vreme: ${num(endTime)} s. Brzina: ${num(speed)} slova u sekundi. ${errors}`, () => {
      if (place === 1 && saved.rival !== 'mine') saved.won = true;
      if (speed > (saved.race ?? 0)) return saved.race = speed;
    });
  } else if (mode === 'weak') {
    showResult(accuracy() + '%', 'tačnost', `${weak.length ? `Vežbana slova: ${weak.join(', ')}. ` : ''}Brzina: ${num(speed)} slova u sekundi. ${errors}`, () => {
      if (accuracy() >= 90) saved.drilled = true;
    });
  } else {
    const best = mode === 'speed' ? saved.best : saved.sentences, unit = mode === 'speed' ? 'slova' : 'znakova';
    showResult(num(speed), unit + ' u sekundi', `Tačnih ${unit}: ${letters}. ${errors}`, () => {
      if (speed > (best[saved.seconds] ?? 0)) return best[saved.seconds] = speed;
    });
  }
}

// --- Trka ---

const progress = i => i ? Math.min(1, rivals[i - 1].speed * elapsed() / words.join('').length) : correctLetters() / words.join('').length;
const racePlace = () => 1 + rivals.filter((r, i) => progress(i + 1) > progress(0) || (state === 'done' && progress(i + 1) >= 1)).length;

function setUpRace() {
  if (saved.rival === 'mine' && !saved.race) saved.rival = 'easy';
  rivals = saved.rival === 'mine' ? [{ name: 'Moj rekord', speed: saved.race }]
    : RIVALS[saved.rival].map((speed, i) => ({ name: ['Fića', 'Stojadin'][i], speed }));
  const cars = { Ti: ['ti', 29, 12], Fića: ['fica', 20, 14], Stojadin: ['stojadin', 27, 14], 'Moj rekord': ['rekord', 28, 12] };
  $('track').innerHTML = ['Ti', ...rivals.map(r => r.name)].map(name => {
    const [car, w, h] = cars[name];
    return `<div class="lane"><span>${name}</span><div>${sprite('auto-' + car, w, h)}</div></div>`;
  }).join('');
}

function moveCars() {
  $('track').querySelectorAll('img').forEach((car, i) => {
    const p = progress(i) * 100;
    car.style.left = p + '%';
    car.style.transform = `translateX(${-p}%)`;
  });
}

// --- Reči koje padaju ---

// Reči na papiru uvek počinju različitim slovom, pa prvo slovo bira reč.
function dropWord() {
  let word;
  do word = randomWord(); while (drops.some(d => d.word[0] === word[0]));
  const d = { word, el: document.createElement('span'), x: Math.random(), y: 0 };
  $('fall').append(d.el);
  drops.push(d);
  drawDrop(d); placeDrop(d);
}

function drawDrop(d) {
  const n = buffer && d.word.startsWith(buffer) ? buffer.length : 0, typed = document.createElement('b');
  typed.textContent = d.word.slice(0, n);
  d.el.replaceChildren(typed, d.word.slice(n));
  d.el.className = n ? 'lock' : '';
}

function placeDrop(d) {   // x i y idu od 0 do 1
  d.el.style.left = d.x * 100 + '%';
  d.el.style.transform = `translate(${-d.x * 100}%, ${d.y * ($('fall').clientHeight - d.el.offsetHeight)}px)`;
}

function frame(now) {
  raf = requestAnimationFrame(frame);
  const dt = Math.min(Math.max(now - lastFrame, 0), 100) / 1000;
  lastFrame = now;
  if (!focused) return;   // pauza

  // Svaki nivo (5 reči) malo ubrzava padanje i skraćuje razmak između reči.
  const fallTime = Math.max(2.2, 8 * .96 ** (level - 1)), gap = Math.max(.4, 2.2 * .945 ** (level - 1));
  for (const d of drops) d.y += dt / fallTime;
  if (drops[0]?.y >= 1) missDrop();
  if (state !== 'running') return;
  nextDrop -= dt;
  if (nextDrop <= 0 || !drops.length) { dropWord(); nextDrop = gap; }
  drops.forEach(placeDrop);
}

function missDrop() {
  const d = drops.shift();
  d.el.remove();
  if (d.word.startsWith(buffer)) input.value = buffer = '';
  lives--;
  sound.play('life');
  $('roller').classList.add('hit');
  clearTimeout(hitTimer);
  hitTimer = setTimeout(() => $('roller').classList.remove('hit'), 350);
  lives ? showStats() : finishFall();
}

function clearDrop(d) {
  drops.splice(drops.indexOf(d), 1);
  d.el.className = 'gone';
  d.el.innerHTML = `<i class="boom"></i>+${d.word.length * level}`;
  setTimeout(() => d.el.remove(), 400);
  points += d.word.length * level;
  const before = level;
  level = 1 + Math.floor(++cleared / 5);
  sound.play(level > before ? 'level' : 'pop');
}

function typeFall() {
  const v = input.value.toLowerCase().replace(/ /g, '');
  if (buffer.startsWith(v)) buffer = v;   // brisanje
  else if (v.startsWith(buffer)) for (const c of v.slice(buffer.length)) {
    const d = drops.find(d => d.word.startsWith(buffer + c));
    if (!d) {
      if (state === 'running') { count(buffer && drops.find(d => d.word.startsWith(buffer))?.word[buffer.length], false); sound.play('error'); }
      continue;
    }
    if (state === 'ready') { state = 'running'; nextDrop = 2.2; lastFrame = performance.now(); raf = requestAnimationFrame(frame); }
    count(c, true);
    sound.play('key');
    buffer += c;
    if (buffer === d.word) { clearDrop(d); buffer = ''; }
  }
  if (input.value !== buffer) input.value = buffer;
  drops.forEach(drawDrop);
  showStats(); showHint();
}

function finishFall() {
  cancelAnimationFrame(raf);
  state = 'done'; input.readOnly = true;
  showResult(points, 'poena', `Nivo: ${level}. Otkucanih reči: ${cleared}. Pogrešnih otkucaja: ${bad}.`, () => {
    saved.level = Math.max(saved.level ?? 1, level);
    if (points > (saved.fall ?? 0)) return saved.fall = points;
  });
}

// --- Prikaz ---

function showStats() {
  let list;
  if (mode === 'fall') {
    const hearts = [1, 2, 3].map(n => n <= lives ? sprite('srce', 16, 13) : sprite('srce-prazno', 15, 12)).join('');
    list = [['nivo', level], ['poeni', points], ['životi', `<span class="lives" role="img" aria-label="${lives} od 3">${hearts}</span>`]];
  } else {
    const left = Math.max(0, Math.ceil(saved.seconds - elapsed()));
    list = [
      mode === 'race' ? ['mesto', state === 'ready' ? '–' : racePlace() + '.']
        : mode === 'weak' ? ['preostalo reči', words.length - (state === 'done' ? words.length : last.split(' ').length - 1)]
        : ['preostalo vreme', Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0')],
      [(mode === 'sentences' ? 'znakova' : 'slova') + ' u sekundi', num(correctLetters() / Math.max(elapsed(), 1))],
      ['tačnost', good + bad ? accuracy() + '%' : '–'],
    ];
    if (mode === 'race') moveCars();
    if (mode === 'weak') $('keys').innerHTML = weak.length
      ? '<span>Vežbaš slova</span>' + weak.map(c => `<i${streak[c] >= 5 ? ' class="done"' : ''}>${c}</i>`).join('') : '';
  }
  // Na telefonu nema mesta za cele nazive.
  const short = { 'preostalo vreme': 'vreme', 'preostalo reči': 'još reči', 'slova u sekundi': 'slova/s', 'znakova u sekundi': 'znakova/s' };
  $('stats').innerHTML = list.map(([label, value]) => `<div><dt><span class="long">${label}</span><span class="short">${short[label] ?? label}</span></dt><dd>${value}</dd></div>`).join('');
}

function hint() {

  if (!focused) return mode === 'fall' && state === 'running' ? 'Pauza. Klikni na papir.' : 'Klikni na papir pa kucaj.';
  if (state === 'running' && part.count) {
    const typed = last.split(' ');
    if (!words[typed.length - 1].startsWith(typed.at(-1))) return 'Ispravi grešku (Backspace).';
  }
  if (mode === 'weak') return weak.length ? '' : 'Još nema grešaka, pa vežbaš sva slova.';
  return state === 'ready' ? { fall: 'Otkucaj reč za početak.', race: 'Trka kreće s prvim slovom.' }[mode] ?? 'Vreme kreće s prvim slovom.' : '';
}
function showHint() {
  document.body.dataset.state = state;   // po ovome telefon sklanja sve što ne treba tokom kucanja
  $('hint').textContent = hint();
}

function showBest() {
  const time = `${saved.seconds} sekundi`, best = { speed: saved.best, sentences: saved.sentences }[mode]?.[saved.seconds];
  const [label, value] = mode === 'fall' ? ['Rekord', saved.fall && `${saved.fall} poena`]
    : mode === 'race' ? ['Najbrža trka', saved.race && `${num(saved.race)} slova u sekundi`]
    : mode === 'weak' ? ['Cilj vežbe', 'bar 90% tačnosti']
    : [`Rekord za ${time}`, best && `${num(best)} ${mode === 'speed' ? 'slova' : 'znakova'} u sekundi`];
  $('best').innerHTML = `<span class="name">${part.name}</span><span>${label}</span><b>${value || 'još nema'}</b>`;
}

function showButtons() {
  for (const [p, { button = p, open, name, icon, need }] of Object.entries(PARTS)) {
    const locked = !open();
    $(button).setAttribute('aria-pressed', mode === p);
    $(button).setAttribute('aria-label', locked ? `${name}, zaključano: ${need}` : name);
    $(button).disabled = locked;
    $(button).innerHTML = sprite('ikona-' + (locked ? 'katanac' : mode === p && p !== 'race' ? icon + '-tamna' : icon), 15, 14)
      + `<span>${name}${locked ? `<small>${need}</small>` : ''}</span>`;
  }
  const next = Object.values(PARTS).find(p => !p.open());
  $('lock').hidden = !next;
  $('lock').textContent = next?.how ?? '';
  for (const [id, seconds] of [['min1', 45], ['min2', 90]]) {
    $(id).hidden = !part.timed;
    $(id).setAttribute('aria-pressed', saved.seconds === seconds);
  }
  for (const id of ['easy', 'mid', 'hard', 'mine']) {
    $(id).hidden = mode !== 'race';
    $(id).setAttribute('aria-pressed', saved.rival === id);
  }
  $('mine').disabled = !saved.race;
  $('marks').setAttribute('aria-pressed', saved.marks);
}

const showAll = () => { showButtons(); showStats(); showBest(); showHint(); };

// update upisuje rezultat i vraća nešto ako je rekord.
function showResult(value, unit, summary, update) {
  const before = opened(), record = update();
  save();
  if (record) { scores.sync(); sound.play('stamp'); }
  news = opened().find(p => !before.includes(p));
  if (news) sound.play('unlock');
  $('score').textContent = value;
  $('unit').textContent = unit;
  $('summary').textContent = summary;
  $('stamp').hidden = !record;
  $('news').hidden = !news;
  $('news').firstElementChild.textContent = news ? `Otključano: ${PARTS[news].name}` : '';
  showAll();
  for (const id of ['view', 'fall', 'track', 'top']) $(id).hidden = true;
  $('result').hidden = false;
}

function reset() {
  clearInterval(timer); cancelAnimationFrame(raf);
  mode = PARTS[saved.mode]?.open() ? saved.mode : 'speed';
  part = PARTS[mode];
  document.body.className = mode;
  $('view').hidden = mode === 'fall';
  $('fall').hidden = mode !== 'fall';
  $('track').hidden = mode !== 'race';
  $('keys').hidden = mode !== 'weak';
  $('top').hidden = false;
  $('result').hidden = true;

  state = 'ready'; last = ''; good = bad = 0;
  words = []; queue = []; streak = {};
  drops = []; buffer = ''; level = 1; points = cleared = 0; lives = 3;
  input.value = ''; input.readOnly = false;
  text.replaceChildren(); text.style.transform = ''; $('fall').replaceChildren();

  if (mode === 'weak') {
    const all = WORDS.map(spell);
    weak = weakLetters();
    pool = weak.length ? all.filter(w => weak.some(c => w.includes(c))) : all;
    while (pool.length < 10) pool.push(pick(all));
  }
  if (mode === 'race') setUpRace();
  mode === 'fall' ? dropWord() : addWords(part.count ?? 150);

  input.focus({ preventScroll: true });
  showAll();
}

// --- Događaji ---

input.addEventListener('input', () => { if (state !== 'done') mode === 'fall' ? typeFall() : typeText(); });

// Kucanje ide samo na kraj: bez lepljenja i pomeranja kursora.
input.addEventListener('beforeinput', e => { if (/Paste|Drop/.test(e.inputType)) e.preventDefault(); });
input.addEventListener('keydown', e => { if (/^(Arrow|Home|End|Page)/.test(e.key) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a')) e.preventDefault(); });
for (const type of ['click', 'select', 'focus']) input.addEventListener(type, () => input.setSelectionRange(input.value.length, input.value.length));
for (const type of ['focus', 'blur']) input.addEventListener(type, () => { focused = type === 'focus'; showHint(); });

addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !$('menu').hidden) return;
  e.preventDefault();
  document.querySelector('main').hidden ? show('menu') : reset();
});
addEventListener('resize', () => mode === 'fall' ? drops.forEach(placeDrop) : scrollToWord(last.split(' ').length - 1));
const setting = (id, change) => $(id).addEventListener('click', () => { Object.assign(saved, change()); save(); reset(); });
for (const [p, { button = p }] of Object.entries(PARTS)) setting(button, () => ({ mode: p }));
for (const rival of ['easy', 'mid', 'hard', 'mine']) setting(rival, () => ({ rival }));
setting('min1', () => ({ seconds: 45 }));
setting('min2', () => ({ seconds: 90 }));
setting('marks', () => ({ marks: !saved.marks }));
setting('next', () => ({ mode: news }));
$('again').addEventListener('click', reset);

// --- Glavni meni i ostali ekrani ---

const scores = setUpScores(saved, save);
$('scores').disabled = !scores.enabled;

// window.desktop postoji samo u Windows verziji (electron/preload.cjs); stranica u browseru ne može sama da se ugasi.
$('quit').hidden = !window.desktop;
$('quit').addEventListener('click', () => window.desktop.quit());
for (const [id, icon, label, note] of [['play', 'igraj', 'Igraj'], ['scores', 'pehar', 'Najbolji rezultati', scores.enabled ? '' : 'uskoro'], ['settings', 'podesavanja', 'Podešavanja'], ['quit', 'izlaz', 'Ugasi igru']]) {
  $(id).innerHTML = sprite('ikona-' + icon, 15, 14) + `<span>${label}${note ? `<small>${note}</small>` : ''}</span>`;
}

function show(screen) {
  reset();   // izlazak iz igre je prekida, a ulazak počinje novu
  input.blur();
  $('menu').hidden = screen !== 'menu';
  $('scoresScreen').hidden = screen !== 'scores';
  $('settingsScreen').hidden = screen !== 'settings';
  document.querySelector('main').hidden = screen !== 'game';
  if (screen === 'game') reset();
  if (screen === 'scores') { scores.open(); $('scoresBack').focus(); }
  if (screen === 'settings') $('settingsBack').focus();
  if (screen === 'menu') {
    $('progress').textContent = `Otključano delova: ${opened().length} od ${Object.keys(PARTS).length}`;
    $('play').focus();
  }
}

$('play').addEventListener('click', () => show('game'));
$('scores').addEventListener('click', () => show('scores'));
$('settings').addEventListener('click', () => show('settings'));
for (const id of ['openMenu', 'scoresBack', 'settingsBack']) $(id).addEventListener('click', () => show('menu'));
$('menu').addEventListener('keydown', e => {
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const list = [...$('menuButtons').children].filter(b => !b.disabled && !b.hidden);
  list[(list.indexOf(document.activeElement) + step + list.length) % list.length].focus();
});

// --- Zvuk i podešavanja ---

function showSettings() {
  for (const b of document.querySelectorAll('.soundToggle')) {
    b.innerHTML = sprite(saved.sound ? 'ikona-zvuk' : 'ikona-bez-zvuka', 15, 14);
    b.setAttribute('aria-label', 'Zvuk');
    b.setAttribute('aria-pressed', saved.sound);
    b.title = saved.sound ? 'Isključi zvuk' : 'Uključi zvuk';
  }
  $('soundSwitch').textContent = saved.sound ? 'Uključen' : 'Isključen';
  $('soundSwitch').setAttribute('aria-pressed', saved.sound);
  for (const id of ['music', 'effects']) {
    $(id).value = saved[id];
    $(id).parentElement.style.setProperty('--on', saved[id]);
  }
}

function changeSettings(change) {
  Object.assign(saved, change);
  save();
  sound.update();
  showSettings();
}

for (const b of [...document.querySelectorAll('.soundToggle'), $('soundSwitch')]) {
  b.addEventListener('mousedown', e => e.preventDefault());   // tastatura ostaje u igri, pa se ona ne pauzira
  b.addEventListener('click', () => changeSettings({ sound: !saved.sound }));
}
for (const id of ['music', 'effects']) {
  const set = value => { changeSettings({ [id]: value }); sound.play('key'); };
  $(id).addEventListener('input', () => set(+$(id).value));   // strelice na tastaturi
  $(id).parentElement.addEventListener('click', e => {
    const box = e.currentTarget.getBoundingClientRect(), step = Math.ceil((e.clientX - box.left) / box.width * 5);
    $(id).focus();
    set(step === 1 && saved[id] === 1 ? 0 : Math.min(5, Math.max(1, step)));   // klik na jedinu upaljenu dirku stišava do kraja
  });
}
document.addEventListener('click', e => { if (e.target.closest('button')) sound.play('click'); });

for (const label of document.querySelectorAll('[data-icon]')) label.insertAdjacentHTML('afterbegin', sprite('ikona-' + label.dataset.icon, 15, 14));
$('displayRow').hidden = !window.desktop;
if (window.desktop) {
  $('display').addEventListener('click', () => window.desktop.toggleFullscreen());
  window.desktop.onFullscreen(full => { $('display').textContent = full ? 'Ceo ekran' : 'Prozor'; });
}

showSettings();
show('menu');
scores.sync();   // ako neki rekord nije poslat zbog interneta

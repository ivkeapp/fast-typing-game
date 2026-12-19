import { enabled, submit, top } from './online.js';

const $ = id => document.getElementById(id);
const speed = n => n.toFixed(1).replace('.', ',') + ' slova/s';

const BOARDS = {
  speed45: { name: '45 sekundi', best: saved => saved.best[45], show: speed },
  speed90: { name: '90 sekundi', best: saved => saved.best[90], show: speed },
  fall: { name: 'Reči koje padaju', best: saved => saved.fall, show: n => n + ' poena' },
};

// saved su podešavanja i rekordi iz main.js; nick je nadimak, a sent ono što je već na listi.
export function setUpScores(saved, save) {
  let board = 'speed45', request = 0, syncing;

  // Šalje samo rekorde kojih još nema na listi, i samo ako je igrač upisao nadimak.
  function sync() {
    if (!enabled || !saved.nick) return Promise.resolve();
    return syncing ??= (async () => {
      saved.sent ??= {};
      for (const [id, { best }] of Object.entries(BOARDS)) {
        const score = Math.round((best(saved) ?? 0) * 100) / 100, mark = `${score} ${saved.nick}`;
        if (!score || saved.sent[id] === mark) continue;
        await submit(id, saved.nick, score);
        saved.sent[id] = mark;
        save();
      }
    })().finally(() => { syncing = null; });
  }

  async function load() {
    const mine = ++request;   // ako igrač u međuvremenu pređe na drugu listu, ovaj odgovor se zanemaruje
    for (const id of Object.keys(BOARDS)) $('board-' + id).setAttribute('aria-pressed', id === board);
    $('list').replaceChildren();
    $('listStatus').textContent = 'Učitavam...';
    let rows, status = '';
    try {
      await sync().catch(error => { console.warn('Rekord nije poslat:', error); status = 'Tvoj rekord još nije poslat. Pokušaćemo ponovo.'; });
      rows = await top(board);
      if (!rows.length) status = 'Još nema rezultata. Budi prvi!';
    } catch (error) {
      console.warn('Lista nije učitana:', error);
      rows = []; status = 'Lista trenutno nije dostupna. Proveri internet pa pokušaj ponovo.';
    }
    if (mine !== request) return;
    $('list').replaceChildren(...rows.map(r => {
      const li = document.createElement('li');
      if (r.mine) li.className = 'mine';
      for (const value of [r.place + '.', r.name, BOARDS[board].show(r.score)]) {
        const span = document.createElement('span');
        span.textContent = value;   // nadimke pišu drugi igrači, pa su uvek samo tekst
        li.append(span);
      }
      return li;
    }));
    $('listStatus').textContent = status;
  }

  for (const [id, { name }] of Object.entries(BOARDS)) {
    $('board-' + id).textContent = name;
    $('board-' + id).addEventListener('click', () => { board = id; load(); });
  }

  $('nickForm').addEventListener('submit', event => {
    event.preventDefault();
    const nick = $('nick').value.trim().replace(/\s+/g, ' ');
    $('nick').value = nick;
    if (nick.length < 2) { $('nickNote').textContent = 'Nadimak mora da ima bar 2 znaka.'; return; }
    saved.nick = nick;
    save();
    showNote();
    load();
  });

  function showNote() {
    $('nickNote').textContent = saved.nick ? 'Nadimak i rekordi su javni na ovoj listi.' : 'Upiši nadimak da tvoji rekordi odu na ovu javnu listu.';
  }

  return {
    enabled,
    sync: () => sync().catch(error => console.warn('Rekord nije poslat:', error)),   // poslaće se sledeći put
    open() { $('nick').value = saved.nick ?? ''; showNote(); load(); },
  };
}

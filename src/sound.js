import musicUrl from './audio/muzika.ogg';

// Zvučni efekti se prave u kodu: svaki je kratak spoj tonova i šuma. out je izlaz na koji se vezuju.
export function makeEffects(ctx, out) {
  const hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  // Jačina naglo skoči, pa se stiša do kraja zvuka.
  function envelope(at, len, vol) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(vol, at + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + len);
    gain.connect(out);
    return gain;
  }
  function tone(freq, { at = 0, len = 0.1, vol = 0.2, type = 'sine', to = freq } = {}) {
    const start = ctx.currentTime + at, osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    osc.frequency.exponentialRampToValueAtTime(to, start + len);
    osc.connect(envelope(start, len, vol));
    osc.start(start); osc.stop(start + len);
  }
  function noise(freq, { at = 0, len = 0.03, vol = 0.3, q = 1, type = 'bandpass' } = {}) {
    const start = ctx.currentTime + at, source = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    source.buffer = hiss;
    filter.type = type; filter.frequency.value = freq; filter.Q.value = q;
    source.connect(filter).connect(envelope(start, len, vol));
    source.start(start, Math.random() * 0.8); source.stop(start + len);
  }
  const melody = (notes, step, options) => notes.forEach((freq, i) => tone(freq, { ...options, at: (options.at ?? 0) + i * step }));

  return {
    key() {   // udar čekića o papir, svaki put malo drugačiji
      const pitch = 0.88 + Math.random() * 0.24;
      noise(2600 * pitch, { len: 0.035, vol: 0.5, q: 1.4 });
      noise(5200 * pitch, { len: 0.012, vol: 0.25 });
      tone(190 * pitch, { len: 0.05, vol: 0.22, to: 110 });
    },
    space() { noise(900, { len: 0.05, vol: 0.35 }); tone(120, { len: 0.07, vol: 0.28, to: 80 }); },
    error() { tone(150, { len: 0.12, vol: 0.14, type: 'square', to: 95 }); noise(500, { len: 0.06, vol: 0.2 }); },
    click() { noise(1800, { len: 0.025, vol: 0.35, q: 2 }); tone(320, { len: 0.05, vol: 0.15, to: 240 }); },
    pop() { melody([660, 990], 0.05, { len: 0.12, vol: 0.12, type: 'triangle' }); noise(3800, { len: 0.1, vol: 0.12 }); },
    level() { melody([523, 659, 784, 1047], 0.07, { len: 0.16, vol: 0.13, type: 'triangle' }); },
    life() { tone(330, { len: 0.35, vol: 0.2, type: 'triangle', to: 82 }); noise(220, { len: 0.16, vol: 0.5, type: 'lowpass' }); },
    bell() {   // zvonce pisaće mašine na kraju reda
      for (const [freq, vol, len] of [[2093, 0.2, 1.3], [4240, 0.09, 0.8], [6310, 0.04, 0.4]]) tone(freq, { len, vol });
      noise(6000, { len: 0.02, vol: 0.2 });
    },
    stamp() { noise(180, { at: 0.35, len: 0.14, vol: 0.9, type: 'lowpass' }); tone(95, { at: 0.35, len: 0.18, vol: 0.4, to: 50 }); },
    unlock() { melody([392, 523, 659, 784, 1047], 0.1, { at: 0.75, len: 0.3, vol: 0.13, type: 'triangle' }); },
  };
}

// saved su podešavanja iz main.js: sound (uključen ili ne), music i effects (jačina od 0 do 5).
export function setUpSound(saved) {
  let ctx, master, music, effects, play;
  const volume = step => (step / 5) ** 2;   // uho jačinu ne čuje ravnomerno

  function start() {
    if (!saved.sound) return;
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain(); music = ctx.createGain(); effects = ctx.createGain();
      master.gain.value = 0;
      music.connect(master); effects.connect(master); master.connect(ctx.destination);
      play = makeEffects(ctx, effects);
      playMusic();
    }
    if (!document.hidden) ctx.resume();
    apply();
  }

  async function playMusic() {
    try {
      const source = ctx.createBufferSource();
      source.buffer = await ctx.decodeAudioData(await (await fetch(musicUrl)).arrayBuffer());
      source.loop = true;
      source.connect(music);
      source.start();
    } catch (error) { console.warn('Muzika nije učitana:', error); }
  }

  function apply() {
    if (!ctx) return;
    master.gain.setTargetAtTime(saved.sound ? 1 : 0, ctx.currentTime, 0.05);
    music.gain.setTargetAtTime(volume(saved.music) * 0.6, ctx.currentTime, 0.1);
    effects.gain.setTargetAtTime(volume(saved.effects), ctx.currentTime, 0.02);
  }

  // Browser dozvoljava zvuk tek posle prvog klika ili tastera; Windows verzija ga pušta odmah.
  if (window.desktop) start();
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, start, { once: true, capture: true });
  document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });

  return {
    play(name) { if (saved.sound && ctx?.state === 'running') play[name](); },
    update() { start(); apply(); },   // posle promene podešavanja
  };
}

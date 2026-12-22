// Hintergrundmusik „Teehaus“, für diese App im Browser erzeugt, ohne Audiodateien: Koto-Muster in der Yo-Tonleiter, die
// sich wiederholen und langsam verändern, dazu eine Bassstimme. Die Koto-Saiten werden als gezupfte Saite gerechnet
// (Karplus-Strong), einmal je Ton und vorab in kleinen Portionen, damit das Spiel nicht ruckelt.
// Ausprobiert und ausgewählt auf musik-test.html, Stück 5.

const YO = [0, 2, 5, 7, 9]; // Halbtonschritte über dem Grundton D
const MELODY = notes(62, 86);
const BASS = [[50, 57], [50, 55], [47, 54], [45, 52]];
const EIGHTH = 60 / 84 / 2; // Sekunden
const AHEAD = .8; // so weit im Voraus wird geplant
const REVERB = .36;

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const chance = (p) => Math.random() < p;
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

function notes(lo, hi) {
  const out = [];
  for (let m = lo; m <= hi; m++) if (YO.includes((m - 62 + 120) % 12)) out.push(m);
  return out;
}

// Gezupfte Saite: ein gefilterter Rauschimpuls läuft durch eine Verzögerung mit Mittelwertfilter
function pluck(ctx, midi, bright) {
  const sr = ctx.sampleRate, freq = mtof(midi);
  const t60 = Math.max(1.2, 4.2 - (midi - 48) * .07);
  const n = Math.floor(sr * Math.min(t60 + .4, 5)), buf = ctx.createBuffer(1, n, sr), y = buf.getChannelData(0);
  const P = sr / freq - .5, g = Math.pow(.001, 1 / (freq * t60));
  const exLen = Math.round(sr / freq), ex = new Float32Array(exLen), a = .2 + .75 * bright;
  let lp = 0;
  for (let i = 0; i < exLen; i++) { lp += a * ((Math.random() * 2 - 1) - lp); ex[i] = lp; }
  const pos = Math.max(1, Math.round(exLen * .12)); // nahe am Steg gezupft: heller, etwas hohl
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const x = i < exLen ? ex[i] - (i >= pos ? ex[i - pos] : 0) : 0;
    let fb = 0;
    const r = i - P;
    if (r >= 2) {
      const i0 = Math.floor(r), f = r - i0;
      fb = g * .5 * (y[i0] + (y[i0 + 1] - y[i0]) * f + y[i0 - 1] + (y[i0] - y[i0 - 1]) * f);
    }
    y[i] = x + fb;
    peak = Math.max(peak, Math.abs(y[i]));
  }
  const fade = Math.floor(sr * .08);
  for (let i = 0; i < n; i++) y[i] = y[i] / peak * .8 * (i > n - fade ? (n - i) / fade : 1);
  return buf;
}

function impulse(ctx, seconds) {
  const sr = ctx.sampleRate, n = Math.floor(sr * seconds), buf = ctx.createBuffer(2, n, sr), pre = Math.floor(sr * .02);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let lp = 0;
    for (let i = pre; i < n; i++) {
      const t = (i - pre) / (n - pre);
      lp += (.25 + .5 * (1 - t)) * ((Math.random() * 2 - 1) - lp); // wird mit der Zeit dunkler
      d[i] = lp * (1 - t) ** 3;
    }
  }
  return buf;
}

const idle = () => new Promise((done) => (window.requestIdleCallback ? requestIdleCallback(done, { timeout: 300 }) : setTimeout(done, 16)));

// Was einmal gerechnet ist, bleibt für das nächste Einschalten
let made = null; // { ctx, strings: Map "ton|hell" → Puffer, room }
async function instruments(ctx) {
  if (made?.ctx === ctx) return made;
  const strings = new Map(), want = [...MELODY.map((m) => [m, .7]), ...BASS.flat().map((m) => [m, .3])];
  for (const [m, bright] of want) {
    await idle();
    strings.set(`${m}|${bright}`, pluck(ctx, m, bright));
  }
  await idle();
  made = { ctx, strings, room: impulse(ctx, 3.4) };
  return made;
}

// Spielt in destination, bis stop() es ausblendet
export function startMusic(ctx, destination) {
  const out = ctx.createGain(), bus = ctx.createGain(), verb = ctx.createConvolver(), wet = ctx.createGain();
  out.gain.value = 0;
  out.connect(destination);
  bus.connect(out);
  bus.connect(verb).connect(wet).connect(out);
  wet.gain.value = REVERB;
  let timer = null, stopped = false, strings = null;

  function koto(time, midi, vel, bright) {
    const src = ctx.createBufferSource(), body = ctx.createBiquadFilter(), level = ctx.createGain(), pan = ctx.createStereoPanner();
    src.buffer = strings.get(`${midi}|${bright}`);
    body.type = "peaking";
    body.frequency.value = 420;
    body.gain.value = 4;
    level.gain.value = vel;
    pan.pan.value = Math.max(-.6, Math.min(.6, (midi - 64) / 30));
    src.connect(body).connect(level).connect(pan).connect(bus);
    src.start(time);
  }

  // Melodie als Weg über die Tonleiter, meist in kleinen Schritten
  function walk(start) {
    let i = MELODY.indexOf(start);
    return () => { i = Math.max(0, Math.min(MELODY.length - 1, i + pick([-2, -1, -1, 1, 1, 2]))); return MELODY[i]; };
  }

  // Zwei Stimmen, jede eine Warteschlange aus [Wartezeit danach, Spielen]
  let motif = [], rounds = 0;
  const melody = (q) => {
    if (rounds++ % 4 === 0) { const step = walk(pick([69, 74, 71])); motif = Array.from({ length: 8 }, () => (chance(.2) ? null : step())); }
    else motif[Math.floor(Math.random() * 8)] = chance(.3) ? null : pick(MELODY);
    motif.forEach((m, i) => q.push([EIGHTH, (t) => { if (m) koto(t, m, i % 2 ? .32 : .45, .7); }]));
    if (rounds % 8 === 0) q.push([EIGHTH * 8, () => {}]); // ab und zu ein Takt Pause
  };
  const bass = (q) => { for (const m of pick(BASS)) q.push([EIGHTH * 4, (t) => koto(t, m, .38, .3)]); };
  const voices = [melody, bass].map((fill) => ({ fill, queue: [], at: 0 }));

  function schedule() {
    const now = ctx.currentTime;
    for (const v of voices) {
      if (v.at < now) v.at = now + .05; // die Seite hing: nicht alles nachholen
      while (v.at < now + AHEAD) {
        if (!v.queue.length) v.fill(v.queue);
        const [wait, play] = v.queue.shift();
        play(v.at);
        v.at += wait;
      }
    }
  }

  instruments(ctx).then((m) => {
    if (stopped) return;
    strings = m.strings;
    verb.buffer = m.room;
    out.gain.setValueAtTime(0, ctx.currentTime);
    out.gain.linearRampToValueAtTime(1, ctx.currentTime + 2);
    schedule();
    timer = setInterval(schedule, 100);
  });

  return {
    stop(fade = 1.5) {
      stopped = true;
      clearInterval(timer);
      const now = ctx.currentTime;
      out.gain.cancelScheduledValues(now);
      out.gain.setValueAtTime(out.gain.value, now);
      out.gain.linearRampToValueAtTime(0, now + fade);
      setTimeout(() => out.disconnect(), (fade + AHEAD + 5) * 1000); // bis die geplanten Töne verklungen sind
    },
  };
}

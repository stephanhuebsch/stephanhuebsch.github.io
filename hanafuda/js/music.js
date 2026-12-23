// Hintergrundmusik „Teehaus“, für diese App im Browser erzeugt, ohne Audiodateien: Koto-Muster in der Yo-Tonleiter, die
// sich wiederholen und langsam verändern, dazu eine Bassstimme. Die Saiten und den Hall rechnet js/koto.js, einmal und vorab.

const YO = [0, 2, 5, 7, 9]; // Halbtonschritte über dem Grundton D
const MELODY = notes(62, 86);
const BASS = [[50, 57], [50, 55], [47, 54], [45, 52]];
const EIGHTH = 60 / 84 / 2; // Sekunden
const AHEAD = .8; // so weit im Voraus wird geplant
const ROOM = 2; // Sekunden Hall. Er rechnet mit, solange Musik läuft: 3,4 Sekunden kosteten fast doppelt so viel
const REVERB = .47;

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const chance = (p) => Math.random() < p;

function notes(lo, hi) {
  const out = [];
  for (let m = lo; m <= hi; m++) if (YO.includes((m - 62 + 120) % 12)) out.push(m);
  return out;
}

const buffer = (ctx, ...channels) => {
  const b = ctx.createBuffer(channels.length, channels[0].length, ctx.sampleRate);
  channels.forEach((values, i) => b.copyToChannel(values, i));
  return b;
};

// Was einmal gerechnet ist, bleibt für das nächste Einschalten
const nameOf = (midi, bright) => `${midi}|${bright}`;
let ready = null; // Versprechen auf { strings: Map nameOf() → Puffer, room }
function instruments(ctx) {
  ready ??= new Promise((done, failed) => {
    const worker = new Worker(import.meta.resolve("./koto.js")); // resolve: samt ?v= aus der Import Map
    worker.onmessage = ({ data }) => {
      worker.terminate();
      done({ strings: new Map(data.strings.map(([tone, values]) => [tone, buffer(ctx, values)])), room: buffer(ctx, ...data.room) });
    };
    worker.onerror = failed;
    const tones = new Set([...MELODY.map((m) => nameOf(m, .7)), ...BASS.flat().map((m) => nameOf(m, .3))]);
    worker.postMessage({ rate: ctx.sampleRate, tones: [...tones], room: ROOM });
  });
  ready.catch(() => { ready = null; }); // nicht geladen: beim nächsten Einschalten noch einmal
  return ready;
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
    src.buffer = strings.get(nameOf(midi, bright));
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
  }).catch(() => {}); // ohne die Töne bleibt es still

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

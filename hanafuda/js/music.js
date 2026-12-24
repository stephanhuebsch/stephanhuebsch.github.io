// Hintergrundmusik, für diese App im Browser erzeugt, ohne Audiodateien: kurze Muster in japanischen Tonleitern, die sich wiederholen
// und dabei langsam verändern, so endet kein Stück und klingt nie zweimal gleich. Gezupftes, Geschlagenes und den Hall rechnet
// js/koto.js vorab; Flöte und tiefe Dauertöne entstehen beim Spielen. Welches Stück läuft, sagt js/sound.js.

const AHEAD = .8; // so weit im Voraus wird geplant, in Sekunden
const ROOM = 2; // Sekunden Hall. Er rechnet mit, solange Musik läuft: 3,4 Sekunden kosteten fast doppelt so viel

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const chance = (p) => Math.random() < p;
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

// ---------- Tonleitern, Halbtonschritte über dem Grundton D ----------
const YO = [0, 2, 5, 7, 9]; // hell und offen
const IN = [0, 1, 5, 7, 8]; // dunkel
const RITSU = [0, 3, 5, 7, 10]; // wie Moll
const scale = (steps, lo, hi) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).filter((m) => steps.includes((m - 62 + 120) % 12));

// Melodie als Weg über die Tonleiter, meist in kleinen Schritten
function walk(notes, from, moves = [-2, -1, -1, 1, 1, 2]) {
  let i = notes.indexOf(from);
  return () => { i = Math.max(0, Math.min(notes.length - 1, i + pick(moves))); return notes[i]; };
}
// Ein Muster aus length Tönen, null ist eine Pause (rest: wie oft). Jede Wiederholung ändert einen davon, jede vierte ist ganz neu
function motif(notes, froms, length, rest, restLater = rest) {
  let tones = [], n = 0;
  return () => {
    if (n++ % 4 === 0) { const step = walk(notes, pick(froms)); tones = Array.from({ length }, () => (chance(rest) ? null : step())); }
    else tones[Math.floor(Math.random() * length)] = chance(restLater) ? null : pick(notes);
    return tones;
  };
}

// ---------- Die Stücke ----------
// tones: was js/koto.js dafür rechnet · room: Hall · level: Lautstärke · body: voller klingende Koto · voices: die Stimmen. Jede füllt
// ihre Warteschlange q mit [Wartezeit danach, Spielen(zeit)]; ohne Spielen ist es eine Pause
const kotos = (notes, bright) => notes.map((m) => `koto|${m}|${bright}`);
const PIECES = {
  // Hauptmenü
  teehaus: (() => {
    const eighth = 60 / 84 / 2, notes = scale(YO, 62, 86), bass = [[50, 57], [50, 55], [47, 54], [45, 52]];
    return { room: .47, body: true, tones: [...kotos(notes, .7), ...kotos(bass.flat(), .3)], voices({ koto }) {
      const next = motif(notes, [69, 74, 71], 8, .2, .3);
      let n = 0;
      return [
        (q) => {
          next().forEach((m, i) => q.push([eighth, m && ((t) => koto(t, m, i % 2 ? .32 : .45))]));
          if (++n % 8 === 0) q.push([eighth * 8]); // ab und zu ein Takt Pause
        },
        (q) => { for (const m of pick(bass)) q.push([eighth * 4, (t) => koto(t, m, .38, .3)]); },
      ];
    } };
  })(),
  // Gegnerwahl, „Nebel am Fluss“: lange Töne einer Shakuhachi, darunter eine tiefe Koto, viel Stille
  nebel: (() => {
    const beat = 60 / 50, high = scale(IN, 67, 81), roots = [50, 50, 55, 51], chord = (r) => [r, r + (r === 51 ? 6 : 7), r + 12];
    return { room: .8, level: .42, tones: [...kotos(roots.flatMap(chord), .3), "wood|820", "air"], voices({ koto, flute, drone, wood }) {
      const step = walk(high, 74);
      return [
        (q) => {
          q.push([beat * 2]);
          for (let i = pick([2, 3, 3]); i--;) { const m = step(), long = pick([2, 3, 4]); q.push([beat * long, (t) => flute(t, m, .15, beat * long * .96)]); }
          q.push([beat * pick([2, 4])]);
        },
        (q) => { for (const m of chord(pick(roots))) q.push([beat * .5, (t) => koto(t, m, .32, .3)]); q.push([beat * 4.5]); },
        (q) => q.push([beat * 8, (t) => drone(t, 38, .13, beat * 8.5)]),
        (q) => { // ein Klangholz, das immer schneller schlägt, wie im Theater
          q.push([beat * 11]);
          for (let wait = .62; wait > .09; wait *= .82) { const vel = .05 + (.62 - wait) * .1; q.push([wait, (t) => wood(t, vel, 820)]); }
        },
      ];
    } };
  })(),
  // Spiel, „Flinke Finger“: das Teehaus, nur wacher
  finger: (() => {
    const s = 60 / 100 / 4, notes = scale(YO, 62, 88), chords = [[50, 57, 62, 57], [47, 54, 59, 54], [43, 50, 55, 50], [45, 52, 57, 52]];
    return { room: .32, tones: [...kotos(notes, .7), ...kotos(chords.flat(), .3), "wood|1150"], voices({ koto, wood }) {
      const next = motif(notes, [69, 74, 76], 16, .36);
      let n = 0, bar = 0;
      return [
        (q) => { next().forEach((m, i) => q.push([s, m && ((t) => koto(t, m, i % 4 ? .24 : .4))])); if (++n % 8 === 0) q.push([s * 16]); },
        (q) => chords[bar++ % 4].forEach((m, i) => q.push([s * (i % 2 ? 5 : 3), (t) => koto(t, m, i ? .26 : .4, .3)])),
        (q) => { for (const c of "..3...2...3..22.") q.push([s, c !== "." && ((t) => wood(t, c / 9 * .22, 1150))]); },
      ];
    } };
  })(),
  // Spiel, „Fest im Viertel“: Shamisen, Trommeln und ein Glöckchen, leicht schwingend
  fest: (() => {
    const s = 60 / 108 / 4, swing = (i) => s * 2 * (i % 2 ? .86 : 1.14), notes = scale(YO, 57, 79), low = (m) => (m - 12 < 50 ? m : m - 12), bass = [[50, 57], [55, 50], [52, 57]];
    return { room: .38, tones: [...notes.flatMap((m) => [m, low(m)]).map((m) => `shami|${m}`), ...kotos(bass.flat(), .3), "taiko|62|.9", "taiko|150|.3", "bell|1480"], voices({ koto, shami, taiko, bell }) {
      const next = motif(notes, [62, 64, 69], 8, .22);
      let n = 0;
      return [
        (q) => {
          const tones = next();
          if (++n % 6 === 0) return q.push([s * 16]);
          tones.forEach((m, i) => q.push([swing(i), m && ((t) => { shami(t, m, i % 2 ? .3 : .42); if (i === 0) shami(t + .02, low(m), .2); })]));
        },
        (q) => [..."7..35.3."].forEach((c, i) => q.push([swing(i), c !== "." && ((t) => (i ? taiko(t, c / 9 * .32, 150, .3) : taiko(t, c / 9 * .5, 62, .9)))])),
        (q) => [..."..4...43"].forEach((c, i) => q.push([swing(i), c !== "." && ((t) => bell(t, c / 9 * .13, 1480))])),
        (q) => { for (const m of pick(bass)) q.push([s * 8, (t) => koto(t, m, .32, .3)]); },
      ];
    } };
  })(),
  // Spiel, „Zwei Strömungen“: Die zweite Koto spielt der ersten nach, einen halben Takt später und eine Oktave tiefer
  stroemungen: (() => {
    const eighth = 60 / 94 / 2, notes = scale(RITSU, 67, 86), roots = [50, 46, 48, 45], figure = (r) => [r, r + 7, r + 12, r + 7];
    return { room: .5, tones: [...kotos(notes, .7), ...kotos(notes.map((m) => m - 12), .5), ...kotos(roots.flatMap(figure), .3)], voices({ koto }) {
      const next = motif(notes, [74, 72, 77], 8, .18), line = [];
      let bar = 0, late = false;
      return [
        (q) => { const tones = [...next()]; line.push(tones); tones.forEach((m, i) => q.push([eighth, m && ((t) => koto(t, m, i % 4 ? .3 : .42))])); },
        (q) => {
          if (!late) { late = true; return q.push([eighth * 4]); }
          line.shift().forEach((m, i) => q.push([eighth, m && ((t) => koto(t, m - 12, i % 4 ? .18 : .26, .5))]));
        },
        (q) => { const r = roots[Math.floor(bar++ / 2) % 4]; for (const m of figure(r)) q.push([eighth * 2, (t) => koto(t, m, m === r ? .34 : .2, .3)]); },
      ];
    } };
  })(),
};
const PLACES = { menue: ["teehaus"], wahl: ["nebel"], spiel: ["finger", "fest", "stroemungen"] };

// Ein Stück für diesen Ort; gibt es mehrere, nie zweimal hintereinander dasselbe
const last = {};
export function pieceFor(place) {
  const others = PLACES[place].filter((id) => id !== last[place]);
  return last[place] = pick(others.length ? others : PLACES[place]);
}

// ---------- Töne ----------
const buffer = (ctx, ...channels) => {
  const b = ctx.createBuffer(channels.length, channels[0].length, ctx.sampleRate);
  channels.forEach((values, i) => b.copyToChannel(values, i));
  return b;
};
// Was gerechnet ist, bleibt liegen, bis ein anderes Stück es nicht braucht: Alle Töne zusammen wären einige Dutzend MB
const sounds = new Map(); // Ton → Puffer
let room = null;
function instruments(ctx, tones) {
  const keep = new Set([...tones, ...PIECES.teehaus.tones]);
  for (const tone of sounds.keys()) if (!keep.has(tone)) sounds.delete(tone);
  const missing = [...new Set(tones)].filter((tone) => !sounds.has(tone));
  if (!missing.length && room) return Promise.resolve(new Map(sounds));
  return new Promise((done, failed) => {
    const worker = new Worker(import.meta.resolve("./koto.js")); // resolve: samt ?v= aus der Import Map
    worker.onmessage = ({ data }) => {
      worker.terminate();
      for (const [tone, values] of data.tones) sounds.set(tone, buffer(ctx, values));
      if (data.room) room = buffer(ctx, ...data.room);
      done(new Map(sounds)); // eine eigene Liste: Das nächste Stück räumt hier auf
    };
    worker.onerror = (e) => { worker.terminate(); failed(e); };
    worker.postMessage({ rate: ctx.sampleRate, tones: missing, room: room ? 0 : ROOM });
  });
}

// Die Instrumente eines Stücks; vel: Lautstärke, long: Sekunden
function band(ctx, bus, buffers, body) {
  const hit = (tone, time, vel, side) => {
    const src = ctx.createBufferSource(), level = ctx.createGain(), pan = ctx.createStereoPanner();
    src.buffer = buffers.get(tone);
    level.gain.value = vel;
    pan.pan.value = side;
    src.connect(level).connect(pan).connect(bus);
    src.start(time);
  };
  const full = body ? Object.assign(ctx.createBiquadFilter(), { type: "peaking" }) : null;
  if (full) {
    full.frequency.value = 420;
    full.gain.value = 4;
    full.connect(bus);
    bus = full;
  }
  return {
    koto: (time, midi, vel, bright = .7) => hit(`koto|${midi}|${bright}`, time, vel, Math.max(-.6, Math.min(.6, (midi - 64) / 30))),
    shami: (time, midi, vel) => hit(`shami|${midi}`, time, vel, .18),
    taiko: (time, vel, freq, long) => hit(`taiko|${freq}|${`${long}`.replace("0.", ".")}`, time, vel, freq < 80 ? 0 : -.25),
    wood: (time, vel, freq) => hit(`wood|${freq}`, time, vel, .35),
    bell: (time, vel, freq) => hit(`bell|${freq}`, time, vel, -.35),
    // Tiefer Dauerton, der an- und abschwillt
    drone(time, midi, vel, long) {
      const level = ctx.createGain(), low = ctx.createBiquadFilter();
      low.frequency.value = 340;
      level.gain.setValueAtTime(0, time);
      level.gain.linearRampToValueAtTime(vel, time + long * .45);
      level.gain.linearRampToValueAtTime(0, time + long);
      for (const cents of [-5, 5]) {
        const o = ctx.createOscillator();
        o.type = "triangle";
        o.frequency.value = mtof(midi);
        o.detune.value = cents;
        o.connect(low);
        o.start(time);
        o.stop(time + long + .05);
      }
      low.connect(level).connect(bus);
    },
    // Shakuhachi: Grundton mit zwei Obertönen und Atem, von unten angeblasen, gegen Ende mit Vibrato
    flute(time, midi, vel, long) {
      const level = ctx.createGain(), freq = mtof(midi), vibrato = ctx.createOscillator(), depth = ctx.createGain();
      level.gain.setValueAtTime(0, time);
      level.gain.linearRampToValueAtTime(vel, time + .25);
      level.gain.linearRampToValueAtTime(vel * .75, time + long * .7);
      level.gain.linearRampToValueAtTime(0, time + long);
      vibrato.frequency.value = 4.6;
      depth.gain.setValueAtTime(0, time);
      depth.gain.linearRampToValueAtTime(20, time + long * .8);
      vibrato.connect(depth);
      for (const [times, share] of [[1, 1], [2, .22], [3, .07]]) {
        const o = ctx.createOscillator(), part = ctx.createGain();
        o.frequency.value = freq * times;
        part.gain.value = share;
        o.detune.setValueAtTime(-90, time);
        o.detune.linearRampToValueAtTime(0, time + .22);
        depth.connect(o.detune);
        o.connect(part).connect(level);
        o.start(time);
        o.stop(time + long);
      }
      const air = ctx.createBufferSource(), narrow = ctx.createBiquadFilter(), breath = ctx.createGain();
      air.buffer = buffers.get("air");
      air.loop = true;
      narrow.type = "bandpass";
      narrow.frequency.value = freq * 2;
      narrow.Q.value = 2.5;
      breath.gain.value = .14;
      air.connect(narrow).connect(breath).connect(level);
      for (const source of [vibrato, air]) { source.start(time); source.stop(time + long); }
      level.connect(bus);
    },
  };
}

// Spielt das Stück in destination, bis stop() es ausblendet
export function startMusic(ctx, destination, id) {
  const piece = PIECES[id], out = ctx.createGain(), bus = ctx.createGain(), verb = ctx.createConvolver(), wet = ctx.createGain();
  out.gain.value = 0;
  out.connect(destination);
  bus.connect(out);
  bus.connect(verb).connect(wet).connect(out);
  wet.gain.value = piece.room;
  let timer = null, stopped = false, voices = [];

  function schedule() {
    const now = ctx.currentTime, late = now + .05 - Math.min(...voices.map((v) => v.at));
    if (late > .05) for (const v of voices) v.at += late; // die Seite hing: nicht alles nachholen, aber im Takt bleiben
    for (const v of voices) {
      while (v.at < now + AHEAD) {
        if (!v.queue.length) v.fill(v.queue);
        const [wait, play] = v.queue.shift();
        if (play) play(v.at);
        v.at += wait;
      }
    }
  }

  instruments(ctx, piece.tones).then((buffers) => {
    if (stopped) return;
    verb.buffer = room;
    out.gain.setValueAtTime(0, ctx.currentTime);
    out.gain.linearRampToValueAtTime(piece.level || 1, ctx.currentTime + 2);
    voices = piece.voices(band(ctx, bus, buffers, piece.body)).map((fill) => ({ fill, queue: [], at: ctx.currentTime + .05 }));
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

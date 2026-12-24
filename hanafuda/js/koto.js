// Rechnet die Töne der Hintergrundmusik (js/music.js) in einem eigenen Thread (Worker), damit die App dabei nicht ruckelt:
// Saiten als gezupfte Saite (Karplus-Strong), Trommeln, Hölzer, Glöckchen, den Atem der Flöte und den Hall des Raums.
// Hinein: { rate: Abtastrate, tones: ["art|zahl|zahl", …], room: Sekunden oder 0 }, die Arten stehen unten in KINDS
// Heraus: { tones: [[ton, Werte], …], room: [links, rechts] oder null }

const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

// Gezupfte Saite: ein gefilterter Rauschimpuls läuft durch eine Verzögerung mit Mittelwertfilter. t60: Nachklang in Sekunden
function pluck(sr, midi, bright, t60 = Math.max(1.2, 4.2 - (midi - 48) * .07)) {
  const freq = mtof(midi);
  const n = Math.floor(sr * Math.min(t60 + .4, 5)), y = new Float32Array(n);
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
  return y;
}

// Klingt in der ersten Sekunde wie ein Raum mit 3,4 Sekunden Hall, ist danach aber schneller still
function impulse(sr, seconds) {
  const n = Math.floor(sr * seconds), pre = Math.floor(sr * .02);
  return [0, 1].map(() => {
    const d = new Float32Array(n);
    let lp = 0;
    for (let i = pre; i < n; i++) {
      lp += (.75 - .5 * (i - pre) / (sr * 3.4)) * ((Math.random() * 2 - 1) - lp); // wird mit der Zeit dunkler
      d[i] = lp * (1 - (i - pre) / (n - pre)) ** 1.7;
    }
    return d;
  });
}

const { PI, exp, min, random, sin } = Math;
const sound = (sr, seconds, at) => Float32Array.from({ length: sr * seconds }, (_, i) => at(i / sr));
const KINDS = {
  koto: pluck, // Ton, Helligkeit
  shami: (sr, midi) => pluck(sr, midi, 1, .7), // Shamisen: hell und kurz
  // Trommel: ein Ton, der schnell ein wenig absinkt, und das Schlagen auf das Fell. Tonhöhe, Dauer
  taiko: (sr, freq, long) => sound(sr, long * 1.6, (t) => (sin(2 * PI * (freq * t + freq * .06 * (1 - exp(-t * 18)))) * exp(-t * 4.6 / long)
    + (random() * 2 - 1) * .16 * exp(-t * 70)) * min(1, t * 700) * .9 * min(1, (long * 1.6 - t) * 20)),
  // Klangholz und Glöckchen: wenige Töne, die nicht zueinander passen
  wood: (sr, freq) => sound(sr, .14, (t) => (sin(2 * PI * freq * t) + .5 * sin(2 * PI * freq * 2.71 * t)) * exp(-t * 48) * min(1, t * 2000) * .5),
  bell: (sr, freq) => sound(sr, 1.6, (t) => [1, 2.41, 3.9, 5.2].reduce((sum, r, k) => sum + sin(2 * PI * freq * r * t) * exp(-t * (3 + k * 2.6)) / (k + 1.4), 0)
    * .4 * min(1, t * 1500) * min(1, (1.6 - t) * 10)),
  air: (sr) => sound(sr, 2, () => random() * 2 - 1),
};

onmessage = ({ data: { rate, tones, room } }) => {
  const done = tones.map((tone) => { const [kind, ...values] = tone.split("|"); return [tone, KINDS[kind](rate, ...values.map(Number))]; });
  const walls = room ? impulse(rate, room) : null;
  postMessage({ tones: done, room: walls }, [...done.map(([, y]) => y.buffer), ...(walls || []).map((d) => d.buffer)]);
};

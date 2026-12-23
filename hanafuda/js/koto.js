// Rechnet die Töne der Hintergrundmusik (js/music.js) in einem eigenen Thread (Worker), damit die App dabei nicht ruckelt:
// die Koto-Saiten als gezupfte Saite (Karplus-Strong) und den Hall des Raums. Läuft einmal je Start der App.
// Hinein: { rate: Abtastrate, tones: ["ton|hell", …], room: Sekunden } · heraus: { strings: [[ton, Werte], …], room: [links, rechts] }

const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

// Gezupfte Saite: ein gefilterter Rauschimpuls läuft durch eine Verzögerung mit Mittelwertfilter
function pluck(sr, midi, bright) {
  const freq = mtof(midi), t60 = Math.max(1.2, 4.2 - (midi - 48) * .07);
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

onmessage = ({ data: { rate, tones, room } }) => {
  const strings = tones.map((tone) => [tone, pluck(rate, ...tone.split("|").map(Number))]), walls = impulse(rate, room);
  postMessage({ strings, room: walls }, [...strings.map(([, y]) => y.buffer), ...walls.map((d) => d.buffer)]);
};

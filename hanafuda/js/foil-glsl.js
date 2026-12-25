// Die Veredelungen als Shader (GLSL) für js/foil.js: Goldrand, Milchstraße, Kintsugi. Hier steht nur, wie sie aussehen.
// Dazu live(): verbiegt das Kartenbild im animierten Design, mit und ohne Veredelung.
//
// Gerechnet wird in den Achsen der Karte, eine Kartenbreite ist 1. Lampe und Raum stehen still, die Karte dreht sich: Darum
// wandern Glanz und Farben beim Neigen so wie bei einer echten Folie. Jede Veredelung ist eine Funktion design(); sie liefert
// Farbe und Deckkraft. Das Kartenbild liegt über der Folie, die Linien der Zeichnung bleiben deshalb scharf und dunkel.
export const VERTEX = `#version 300 es
in vec2 at; out vec2 uv; void main() { uv = vec2(at.x, 1. - at.y); gl_Position = vec4(at * 2. - 1., 0, 1); }`;

const COMMON = `#version 300 es
precision highp float;
in vec2 uv;                 // 0..1, y nach unten
out vec4 result;
uniform sampler2D art;      // das Kartenbild
uniform sampler2D info;     // s. study() in js/foil.js. R: Relief des Gedruckten · G: Hof um alles Dunkle · B: 1 = Hintergrund, auch unter den Linien, 0 = Motiv · A: ohne die Linien
uniform vec2 tilt;          // Neigung im Bogenmaß: nach rechts, nach unten
uniform vec4 site[16];      // Bruchstücke für Kintsugi: Mitte, dazu zwei Zufallszahlen
uniform float seed;         // je Karte anders
uniform float edge;         // Breite des Rahmens
uniform float dark;         // 1 = Kartendesign mit dunklem Papier
uniform float glow;         // 1 = dunkle Linien leuchten vor dem Nachthimmel
uniform float painted;      // 1 = Gemälde: ohne Flächen und Umrisse, bleibt als Ganzes stehen; 2 = heller Druck, das Bild kommt stärker durch
uniform float px;           // Größe eines Bildpunkts
uniform vec4 zone[64];      // Bewegungen im animierten Design, je vier Vektoren, s. pose() in js/alive.js
uniform int zones;          // wie viele
uniform float flash;        // Blitz
const float TALL = 1.63867, PI = 3.14159265;
vec2 src;                   // diese Stelle im Kartenbild, s. live()
vec2 p; vec3 V, L, H;       // Stelle auf der Karte; Richtung zum Auge, zur Lampe, dazwischen

float hash(vec2 q) { q = fract(q * vec2(123.34, 456.21)); q += dot(q, q + 45.32); return fract(q.x * q.y); }
vec2 hash2(vec2 q) { return vec2(hash(q), hash(q + 17.17)); }
float noise(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
vec2 dir(float a) { return vec2(cos(a), sin(a)); }

// Welche Stelle des Bildes hier zu sehen ist: macht die Bewegungen rückwärts, die äußerste zuerst. Am Rahmen steht alles still
vec2 live(vec2 at) {
  if (zones == 0) return at;
  vec2 c = vec2(at.x, at.y * TALL), from = c, k = min(c, vec2(1., TALL) - c); float free = smoothstep(.052, .125, min(k.x, k.y));
  if (free <= 0.) return at;
  for (int i = 0; i < zones; i++) {
    vec4 a = zone[i * 4], b = zone[i * 4 + 1], m = zone[i * 4 + 2], n = zone[i * 4 + 3];
    if (b.w == 1.) {                                              // biegen
      vec2 way = a.zw - a.xy; float l = length(way); way /= l; vec2 d = c - a.xy, side = vec2(-way.y, way.x);
      float s = dot(d, way) / l, w = abs(dot(d, side)) / b.x; if (s <= 0. || w >= 1.) continue;
      s = s < 1. ? s * s * (1.6 - .6 * s) : max(0., 1. - (s - 1.) * l / (b.x * 1.6)); s = s > 0. ? s : 0.;
      c -= side * m.x * s * (1. - smoothstep(.45, 1., w));
    } else {
      vec2 d = c - a.xy, e = b.w == 0. ? vec2(b.x * d.x + b.y * d.y, -b.y * d.x + b.x * d.y) : d; float r = length(e / a.zw); if (r >= 1.) continue;
      if (b.w == 3.) {                                            // zudrücken: innen gestaucht, dafür außen gedehnt, so reißt nichts
        vec2 u = d / a.zw; float s = mix(n.w, 1., smoothstep(.5, 1., r)), y = abs(u.y), k = .6;
        c.y = a.y + sign(u.y) * a.w * (y < k * s ? y / s : k + (y - k * s) * (1. - k) / (1. - k * s)); continue;
      }
      float force = 1. - smoothstep(b.z, 1., r);
      if (b.w == 2.) { c -= m.xy * sin(dot(d, b.xy) - m.z) * force; continue; } // Wellen
      vec2 q = c - m.xy - n.xy; float s = sin(m.z), o = cos(m.z); // drehen, wachsen, verschieben
      q = vec2(o * q.x + s * q.y, -s * q.x + o * q.y); q = vec2(b.x * q.x + b.y * q.y, -b.y * q.x + b.x * q.y) / n.zw;
      c = mix(c, m.xy + vec2(b.x * q.x - b.y * q.y, b.y * q.x + b.x * q.y), force);
    }
  }
  c = clamp(mix(from, c, free), min(from, vec2(.059)), max(from, vec2(.941, TALL - .059))); // nichts vom Rahmen hereinziehen
  return vec2(c.x, c.y / TALL);
}
vec3 picture(vec2 at) {
  vec3 c = texture(art, at).rgb;
  return flash > 0. ? mix(c, vec3(1., .95, .62), flash * .8 * smoothstep(.25, .6, c.r - c.b)) : c;
}

vec3 toCard(vec3 w) { float c = cos(tilt.x), s = sin(tilt.x); w = vec3(c * w.x - s * w.z, w.y, s * w.x + c * w.z); c = cos(tilt.y); s = sin(tilt.y); return vec3(w.x, c * w.y - s * w.z, s * w.y + c * w.z); }
vec3 toRoom(vec3 k) { float c = cos(tilt.y), s = sin(tilt.y); k = vec3(k.x, c * k.y + s * k.z, -s * k.y + c * k.z); c = cos(tilt.x); s = sin(tilt.x); return vec3(c * k.x + s * k.z, k.y, -s * k.x + c * k.z); }
float shine(vec3 n, float k) { return pow(max(dot(H, n), 0.), k); }
// Wie hell der Raum dort ist, wohin eine Fläche mit dieser Normale spiegelt: oben heller, dazu zwei schräge Lichtbänder
float room(vec3 n) {
  vec3 r = toRoom(reflect(-V, n)); float a = r.x * .62 + r.y * .78;
  return .22 + .38 * smoothstep(.7, -.8, r.y) + 1.05 * smoothstep(.20, .04, abs(a + .30)) + .55 * smoothstep(.09, .02, abs(a - .22));
}
// Poliertes Gold. Metall hat keine eigene Farbe, es färbt nur, was sich darin spiegelt: helle Fenster fast weiß, dunkle Ecken
// tiefbraun, weil das Licht dort mehrmals zwischen den Kanten hin und her geht. Dieser Kontrast macht es aus, nicht das Gelb
vec3 gold(vec3 n) {
  vec3 r = toRoom(reflect(-V, n)); float a = r.x * .60 + r.y * .80;
  float s = .10 + .40 * smoothstep(.60, -.70, r.y);
  s += 1.90 * smoothstep(.24, .02, abs(a + .30)) + .75 * smoothstep(.16, .02, abs(a - .30)) + .35 * smoothstep(.55, .95, a);
  s *= .52 + .48 * smoothstep(.0, .20, abs(a - .02));             // zwischen den Fenstern ist die Wand dunkel
  vec3 c = pow(vec3(1., .66, .20), vec3(1. + .75 * exp(-s * 1.8))) * s;
  c += vec3(1., .90, .66) * shine(n, 240.) * 1.8;
  return pow(1. - exp(-c * 1.9), vec3(1. / 2.2));
}
// Beugung an feinen Rillen: welche Farben in dieser Richtung hell werden (u: Gangunterschied, d: Abstand der Rillen)
float bump(float l, float c, float w) { l = (l - c) / w; return exp(-l * l); }
vec3 spectral(float l) { return vec3(bump(l, .615, .06) + .22 * bump(l, .42, .03), bump(l, .54, .052), bump(l, .455, .04)); }
vec3 diffract(float u, float d) { u = abs(u) * d; vec3 c = vec3(0); for (int n = 1; n < 6; n++) c += spectral(u / float(n)) / (.75 + .25 * float(n)); return c; }

// Was das Kartenbild an dieser Stelle ist, erkennt es an der Farbe: Linie, dunkle Fläche, Farbe oder Papier
vec3 pic; float ink, fill_, colour, paper;
void classify(vec3 c) {
  float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
  ink = 1. - smoothstep(.22, .5, hi); fill_ = ink * smoothstep(.06, .17, hi);
  colour = smoothstep(.18, .36, (hi - lo) / max(hi, .2)) * (1. - ink); paper = (1. - ink) * (1. - colour);
}
float inside() { vec2 b = min(p, vec2(1., TALL) - p); return min(b.x, b.y); } // Abstand zum Rand der Karte
`;

const MAIN = `
void main() {
  p = vec2(uv.x, uv.y * TALL);
  vec3 q = vec3(p - vec2(.5, TALL * .5), 0.);
  V = normalize(toCard(vec3(0, 0, 2.7)) - q); L = normalize(toCard(vec3(-.9, -1.7, 2.3)) - q); H = normalize(L + V);
  src = live(uv);
  vec4 c = design();
  if (zones > 0) c = vec4(mix(picture(src), c.rgb, c.a), 1.);     // sonst sähe man durch den Goldrand das unbewegte Bild
  c.rgb = clamp(c.rgb, 0., 1.); result = vec4(c.rgb * c.a, c.a);
}`;
// Ein Hauch Lack über der ganzen Karte
const GLOSS = "vec3 gloss(vec3 c) { return mix(c, vec3(1), .10 * pow(max(dot(reflect(-L, vec3(0, 0, 1)), V), 0.), 30.)); }\n";

// ---- Goldrand: eine gegossene Leiste mit abgeschrägten Kanten, auf Gehrung gesetzt, dazwischen ein flaches, von Hand poliertes
// Feld mit einer feinen Rille. Innen wirft sie einen Schatten auf das Bild; der Rest bleibt durchsichtig
const GOLD = `
vec4 design() {
  vec2 size = vec2(1., TALL), c = p - size * .5, s = sign(c), b = min(p, size - p);
  float e = inside(), w = edge;
  vec2 away = b.x < b.y ? vec2(s.x, 0) : vec2(0, s.y);            // zur nächsten Kante hin, an den Ecken auf Gehrung
  vec2 k = abs(c) - size * .5 + .05; float round_ = length(max(k, 0.)) + min(max(k.x, k.y), 0.) - .05; // runde Außenecken
  vec2 out_ = k.x > 0. && k.y > 0. ? normalize(k) * s : away; float o = -round_;
  if (e > w + .03) return vec4(0);
  float x = e / w;                                                // 0 außen, 1 innen
  float outer = smoothstep(.26, .10, o / w), inner_ = smoothstep(.74, .90, x), mid = 1. - max(outer, inner_);
  float groove = smoothstep(.055, .0, abs(x - .50)) * mid;
  vec2 wave = vec2(noise(p * 3.2 + seed), noise(p * 3.2 + seed + 31.)) - .5, fine = vec2(noise(p * 11.), noise(p * 11. + 9.)) - .5;
  vec2 n = wave * .30 + fine * .035;                              // nie ganz eben, so läuft das Licht wie auf echtem Metall
  n += out_ * outer * .62 - away * inner_ * .62 + away * groove * sign(x - .50) * .45;
  float fade = smoothstep(.012, .004, px), along = b.x < b.y ? p.y : p.x, over = b.x < b.y ? p.x : p.y;
  n += away * (noise(vec2(over * 700., along * 5.)) - .5) * .05 * fade * mid; // längs poliert
  vec3 g = gold(normalize(vec3(n, 1.)));
  g *= 1. - .45 * smoothstep(.030, .0, abs(x - .50)) * fade;
  g *= mix(.55, 1., smoothstep(.0, .06, o / w)) * mix(.45, 1., smoothstep(1., .955, x)); // dunkle Kanten
  float a = smoothstep(px * .7, -px * .7, e - w), d = max(e - w, 0.);
  float lit = .5 + .5 * dot(away, normalize(vec2(-.9, -1.7)));    // oben und links steht die Leiste vor dem Licht
  float shade = (.20 + .42 * lit) * exp(-d / (.004 + .007 * lit));
  return vec4(g * a, 1.) * vec4(vec3(1. / max(a + shade * (1. - a), .001)), a + shade * (1. - a));
}`;

// ---- Milchstraße: Hinter dem Motiv liegt der Nachthimmel. Nebel und Sterne sind verschieden tief und wandern verschieden weit
const GALAXY = `
float fbm(vec2 q) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * noise(q); q = mat2(1.6, 1.2, -1.2, 1.6) * q; a *= .5; } return s; }
vec3 stars(vec2 q, float size, float density, float cut) {
  vec2 c = floor(q); vec3 s = vec3(0);
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
    vec2 o = c + vec2(x, y), h = hash2(o + cut + seed); if (hash(o + 4.4 + cut + seed) > density) continue;
    vec2 d = q - o - .2 - .6 * h; float big = pow(h.x, 5.), r = length(d) / (size * (.5 + 1.6 * big));
    float glitter = .35 + 1.3 * pow(.5 + .5 * sin(h.y * 40. + dot(V.xy, dir(h.x * 6.3)) * 16.), 3.);
    float ray = big * (exp(-abs(d.x) * 42.) * exp(-abs(d.y) * 5.) + exp(-abs(d.y) * 42.) * exp(-abs(d.x) * 5.));
    s += glitter * (exp(-r * r * 2.) + ray * .9) * mix(vec3(.75, .86, 1.), vec3(1., .86, .68), h.y);
  }
  return s;
}
${GLOSS}
vec4 design() {
  const vec3 DEEP = vec3(.022, .024, .06);
  vec2 par = V.xy / V.z, close = p - par * .07; float e = inside(), frame = 1. - smoothstep(edge - .006, edge - .002, e);
  vec3 border = DEEP; if (frame > 0.) border += stars(close * 16., .05, .4, 7.) * .5;
  border = mix(border, vec3(.80, .86, 1.) * (.35 + .75 * room(vec3(0, 0, 1))), smoothstep(.0030, .0012, abs(e - edge + .008)));
  if (frame >= 1.) return vec4(gloss(border), 1.);

  pic = picture(src); classify(pic); vec4 k = texture(info, src); float sky = k.b;
  vec2 far = p - par * .26, mid = p - par * .15;
  vec2 along = normalize(vec2(.55, -1.)), across = vec2(-along.y, along.x);
  float warp = fbm(far * 2.6 + seed), band = dot(far - vec2(.52, .74), across) + (warp - .5) * .42;
  float cloud = exp(-band * band * 17.) * (.45 + 1.1 * fbm(far * 5. + warp * 2.));
  float rift = smoothstep(.42, .66, fbm(far * 6.5 + 11.)) * exp(-band * band * 60.);
  vec3 night = mix(vec3(.035, .05, .17), vec3(.13, .07, .27), smoothstep(-.3, .9, far.y + warp * .4));
  night += cloud * mix(vec3(.34, .40, .92), vec3(.98, .60, .80), smoothstep(.30, .72, fbm(far * 3.3 + 5.))) * .95;
  night += cloud * cloud * vec3(.30, .24, .16); night *= 1. - .62 * rift; night /= 1. + .55 * max(night.r, max(night.g, night.b));
  // Folie: Beim Neigen schimmern im Nebel Regenbogenfarben auf, dazu ein paar runde Lichter wie bei alten Sammelkarten
  vec3 veil = diffract(dot((L + V).xy, dir(fbm(mid * 2.2) * 9.)) + mid.y * .12, 2.2);
  night += veil * (.05 + .30 * cloud);
  for (int i = 0; i < 9; i++) {
    vec2 h = hash2(vec2(float(i), seed)); float R = .025 + .07 * hash(h * 9.), d = distance(mid, vec2(h.x, h.y * TALL)) / R; if (d > 1.) continue;
    night += diffract(dot((L + V).xy, dir(h.x * 20.)) + d * .10, 2.6) * smoothstep(1., .93, d) * (.10 + .30 * smoothstep(.55, 1., d));
  }
  vec3 dots = stars(far * 21., .075, .55, 1.) * .7 + stars(mid * 12., .055, .45, 2.) * .95 + stars(close * 6.5, .034, .40, 3.) * 1.25;
  night += dots + k.g * vec3(.42, .52, 1.) * .26 * (1. - dark);   // um das Motiv ein Lichtsaum

  colour *= 1. - k.a;                                             // farbiges Papier ist auch Himmel
  vec3 up = vec3(0, 0, 1), white = vec3(1., .975, .90) * (.90 + .10 * noise(p * 14.)) * (.86 + .20 * room(up)) + veil * .08;
  if (dark > .5) white = pic * (.80 + .30 * room(up)) + veil * .10;
  vec2 u = vec2(1. / 256., 0.); vec2 slope = vec2(texture(info, src + u).r - texture(info, src - u).r, texture(info, src + u.yx * .61).r - texture(info, src - u.yx * .61).r);
  vec3 n = normalize(vec3(-slope * 1.2, 1.)); float rim = pow(clamp(length(slope) * 1.3, 0., 1.), 1.5);
  // Farbige Flächen sind wie Glas: Nebel und Sterne scheinen durch
  vec3 glass = pic * (.62 + .22 * room(n) + .75 * cloud) + dots * .55 + pic * veil * .35 * cloud;
  float bright = glow * smoothstep(.04, .22, textureLod(info, src, 3.5).b) * (1. - smoothstep(.45, .80, k.g)); // nur Dünnes im Himmel
  vec3 shade = DEEP + vec3(.35, .45, .95) * rim * .30 + fill_ * vec3(.05, .06, .13);
  shade = mix(shade, vec3(.86, .90, 1.) * (.80 + .35 * room(n)), bright);
  glass = mix(glass, glass * 1.25 + .10, bright);                 // farbige Schrift heller
  vec3 c;
  if (painted > .5) c = pic * (painted > 1.5 ? night * 1.15 + .50 : night * 1.55 + .20) + dots * .7 + k.g * .04; // liegt im Licht der Nacht
  else if (dark > .5) { c = mix(white, glass, colour); c = mix(c, shade + pic * .5, ink); c = mix(c, night, sky * ink); }
  else { c = mix(white, night, sky); c = mix(c, glass, colour); c = mix(c, shade, ink); }
  return vec4(gloss(mix(c, border, frame)), 1.);
}`;

// ---- Kintsugi: Die Karte ist zerbrochen und mit Gold geflickt. Jedes Stück sitzt ein wenig anders und spiegelt anders
const KINTSUGI = `
${GLOSS}
vec4 design() {
  vec2 w = p + .020 * (vec2(noise(p * 6. + seed), noise(p * 6. + seed + 40.)) - .5) + .007 * (vec2(noise(p * 27.), noise(p * 27. + 9.)) - .5);
  float best = 9.; int id = 0;
  for (int i = 0; i < 16; i++) { float d = distance(w, site[i].xy); if (d < best) { best = d; id = i; } }
  vec2 me = site[id].xy, side = vec2(1, 0); float gap = 9., soft = 0.;
  for (int i = 0; i < 16; i++) if (i != id) { vec2 o = site[i].xy; float d = dot(.5 * (me + o) - w, normalize(o - me)); soft += exp(-d * 95.); if (d < gap) { gap = d; side = normalize(o - me); } }
  gap = max(min(gap, -log(soft) / 95.), 0.);                      // an den Kreuzungen läuft das Gold zusammen
  vec2 r = site[id].zw - .5; float a = r.x * .030;
  vec2 q = me + mat2(cos(a), sin(a), -sin(a), cos(a)) * (p - me) + r.yx * .010;
  vec2 there = live(vec2(q.x, q.y / TALL)); pic = picture(there); classify(pic);
  // Splitterfolie: in jedem Stück kleine Facetten, alle anders geneigt
  vec2 g = w * 8.5, c = floor(g), cell = c; float near = 9., second = 9.;
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 o = c + vec2(x, y); float d = distance(g, o + .15 + .7 * hash2(o + seed)); if (d < near) { second = near; near = d; cell = o; } else second = min(second, d); }
  vec2 h = hash2(cell + 5.5) - .5; vec3 n = normalize(vec3(h * .34 + r * .5, 1.));
  vec3 rainbow = diffract(dot((L + V).xy + n.xy * 1.6, dir((r.x + h.x * .5) * 6.3)), 2.3); float flash = shine(n, 55.);
  vec3 foil = vec3(.70 + .10 * room(n)) + rainbow * .30 + flash * (.10 + rainbow * .7); foil *= 1. - .10 * smoothstep(.10, .0, second - near);
  // Der Hintergrund glitzert, helle Flächen im Motiv schimmern nur, so bleiben auch weiße Vögel zu sehen
  float sky = texture(info, there).a; colour *= 1. - .75 * sky; paper = (1. - ink) * (1. - colour);
  vec3 calm = pic * (.86 + .12 * foil) + flash * rainbow * .30;
  vec3 col = mix(pic, dark > .5 ? pic * (.8 + .2 * foil) + rainbow * .12 : mix(calm, foil * mix(vec3(1), pic, .35), max(sky, .25)), paper * (.95 - .45 * min(painted, 1.)));
  col = mix(col, pic * (.72 + .3 * foil + rainbow * .18) + flash * rainbow * .25, colour);
  col = mix(col, pic + flash * rainbow * .10 + .05 * room(n) + dark * (rainbow * .16 + flash * rainbow * .35), ink);
  // Die Nähte
  float wide = .0065 + .0065 * noise(p * 8. + seed), x = gap / wide, soften = px / wide;
  col *= 1. - .45 * smoothstep(2.6, .9, x);
  vec3 m = normalize(vec3(side * 1.15 * smoothstep(0., 1., x) + (vec2(noise(p * 40.), noise(p * 40. + 5.)) - .5) * .30, 1.));
  return vec4(mix(gold(m), gloss(col), smoothstep(1. - max(.08, soften), 1. + max(.10, soften), x)), 1.);
}`;

// ---- Ohne Veredelung: nur das bewegte Bild, s. js/alive.js
const PLAIN = "vec4 design() { return vec4(0); }";

export const FRAGMENTS = Object.fromEntries(Object.entries({ plain: PLAIN, gold: GOLD, holo: GALAXY, kintsugi: KINTSUGI }).map(([id, code]) => [id, COMMON + code + MAIN]));

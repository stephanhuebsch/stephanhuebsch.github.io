// Kurze Einblendung oben am Bildschirm, wenn ein Erfolg geschafft ist. Um das Symbol schließt sich ein Kreis; ist er zu,
// verschwindet sie von selbst. Ein Klick darauf führt gleich zum Erfolg, die Maus darauf hält
// den Kreis an. Mehrere kommen nacheinander.
// Sie liegt als Popover auch über offenen Dialogen. Ein modaler Dialog sperrt aber alles außerhalb von ihm, auch das, was über
// ihm liegt; darum hängt sie immer im obersten.
import { icon } from "./designs.js";
import { t } from "./i18n.js";
import { play } from "./sound.js";

const SHOWN = 5000; // Millisekunden, die sie stehen bleibt; so lange braucht der Kreis
const calm = matchMedia("(prefers-reduced-motion: reduce)");

const el = (tag, className, ...content) => {
  const e = document.createElement(tag);
  e.className = className;
  e.append(...content);
  return e;
};

const box = el("button", "notice");
box.type = "button";
box.hidden = true;
box.popover = "manual";
const spoken = el("p", "unseen"); // zum Vorlesen
spoken.setAttribute("role", "status");

let closing = null; // Animation des Kreises
// Nur mit der Maus: Ein Finger verlässt den Banner nicht, ohne ihn anzutippen
function hold(on) {
  if (on && closing?.playState === "running") closing.pause();
  if (!on && closing?.playState === "paused") closing.play();
}
// Die Maus muss sich bewegen: Erscheint der Banner unter einer, die dort nur liegt, bliebe er sonst für immer stehen
box.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && (e.movementX || e.movementY)) hold(true); });
box.addEventListener("pointerleave", () => hold(false));

const queue = [];
let running = false;

let dialogs = []; // offene, zuletzt der oberste
function place() {
  const home = dialogs.findLast((d) => d.isConnected && d.matches(":modal")) || document.body;
  if (box.parentNode !== home) home.append(box);
  if (!box.showPopover) return; // alte Browser
  if (box.matches(":popover-open")) box.hidePopover(); // nur so kommt sie über einen Dialog, der erst danach aufging
  box.showPopover();
  if (!box.matches(":hover")) hold(false); // beim Umhängen kommt nicht immer ein pointerleave
}
new MutationObserver((changes) => {
  for (const { target: d } of changes) if (d.localName === "dialog") dialogs = [...dialogs.filter((x) => x !== d), ...(d.open ? [d] : [])];
  if (!box.hidden) place();
}).observe(document.body, { subtree: true, attributeFilter: ["open"] });

const visible = () => new Promise((done) => {
  if (!document.hidden) return done();
  document.addEventListener("visibilitychange", function back() {
    if (document.hidden) return;
    document.removeEventListener("visibilitychange", back);
    done();
  });
});

// Der Kreis beginnt oben und läuft im Uhrzeigersinn
function timer() {
  const ring = el("span", "notice-ring");
  ring.innerHTML = '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="22"/><circle cx="24" cy="24" r="22" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/></svg>';
  return ring;
}

async function show({ icon: sign, name, open }) {
  await visible();
  const ring = timer();
  ring.append(icon(sign));
  box.replaceChildren(ring, el("span", "notice-text", el("small", "", t("noticeTitle")), el("strong", "", name)));
  spoken.textContent = `${t("noticeTitle")}: ${name}`;
  box.hidden = false;
  place();
  play("erfolg");
  const away = calm.matches ? "none" : "translateY(-24px) scale(.94)";
  box.animate({ opacity: [0, 1], transform: [away, "none"] }, { duration: 320, easing: "cubic-bezier(.2, 1.3, .4, 1)" });
  closing = ring.querySelector("circle + circle").animate({ strokeDashoffset: [100, 0] }, { duration: SHOWN, fill: "forwards" });
  box.onclick = () => { box.onclick = null; closing.finish(); open(); };
  await closing.finished;
  box.onclick = null;
  await box.animate({ opacity: [1, 0], transform: ["none", away] }, { duration: 220, easing: "ease-in", fill: "forwards" }).finished.then((fade) => {
    box.hidden = true;
    if (box.hidePopover) box.hidePopover();
    fade.cancel();
  });
}

// item: { icon, name, open() }; open: was ein Klick darauf öffnet
export async function notify(item) {
  if (!spoken.isConnected) document.body.append(spoken);
  queue.push(item);
  if (running) return;
  running = true;
  while (queue.length) await show(queue.shift());
  running = false;
}

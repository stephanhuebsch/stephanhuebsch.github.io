// Testseite physik.html: zwei Physik-Engines hinter derselben Schnittstelle, damit alles andere für beide gleich ist.
// Außen zählen Längen in Kartenbreiten: x nach rechts, y nach unten, z vom Tisch zum Betrachter. Der Tisch liegt bei z = 0.
// Innen ist eine Karte SCALE Einheiten breit, denn die Engines rechnen mit Toleranzen von Millimetern bei Körpern um einen Meter.
export const RATIO = 839 / 512;
const SCALE = 5;
// Beide Engines federn Kontakte mit 30 Hz ab. Für 48 Karten übereinander ist das zu weich, der Stapel sackt zusammen. Härter
// einstellen lässt sich das nur bei Rapier; darum läuft die Zeit in beiden um rush schneller, bei entsprechend weniger Schwerkraft.
// Mehr als substeps · Schritte je Sekunde / 120 vertragen die Kontakte nicht.
export const STEP = 1 / 120; // Sekunden je Schritt
const rushOf = (substeps) => substeps * (1 / STEP) / 120;

export const ENGINES = {
  rapier: { name: "Rapier", make: makeRapier },
  box3d: { name: "Box3D", make: makeBox3d },
};

// Karten legt add(lage, parked) an und liefert ihre Nummer; parked: im Stapel, unbeweglich bis unpark(i). pose(i) = { x, y, z, qx, qy, qz, qw }
// steer(i, v, w): Tempo und Drehung einer gehaltenen Karte (ohne Schwerkraft) · free(i): loslassen
async function makeRapier({ thick, friction, gravity, substeps, size }) {
  const rush = rushOf(substeps), speed = SCALE / rush;
  const R = (await import("./rapier.mjs")).default;
  await R.init();
  const world = new R.World({ x: 0, y: 0, z: -gravity * SCALE / rush ** 2 });
  world.lengthUnit = SCALE;
  world.integrationParameters.numSolverIterations = substeps;
  const solid = (desc, skin = 0) => desc.setFriction(friction).setRestitution(0).setContactSkin(skin);
  for (const w of walls(size)) world.createCollider(solid(R.ColliderDesc.cuboid(...w.half.map((v) => v * SCALE))).setTranslation(...w.at.map((v) => v * SCALE)));
  const bodies = [];
  return {
    add(p, parked = false) {
      const b = world.createRigidBody((parked ? R.RigidBodyDesc.fixed() : R.RigidBodyDesc.dynamic()).setTranslation(p.x * SCALE, p.y * SCALE, p.z * SCALE).setRotation({ x: p.qx, y: p.qy, z: p.qz, w: p.qw }).setCcdEnabled(true));
      world.createCollider(solid(R.ColliderDesc.cuboid(SCALE / 2, SCALE * RATIO / 2, thick * SCALE / 2)).setDensity(1), b);
      return bodies.push(b) - 1;
    },
    unpark(i) { bodies[i].setBodyType(R.RigidBodyType.Dynamic, true); },
    step() { world.timestep = STEP * rush; world.step(); },
    pose(i) { const p = bodies[i].translation(), q = bodies[i].rotation(); return { x: p.x / SCALE, y: p.y / SCALE, z: p.z / SCALE, qx: q.x, qy: q.y, qz: q.z, qw: q.w }; },
    speed(i) { const v = bodies[i].linvel(), w = bodies[i].angvel(); return { x: v.x / speed, y: v.y / speed, z: v.z / speed, wx: w.x * rush, wy: w.y * rush, wz: w.z * rush }; },
    steer(i, v, w) {
      if (!sound(v, w)) return;
      const b = bodies[i];
      b.setGravityScale(0, true);
      b.setLinvel({ x: v.x * speed, y: v.y * speed, z: v.z * speed }, true);
      b.setAngvel({ x: w.x / rush, y: w.y / rush, z: w.z / rush }, true);
    },
    free(i) { bodies[i].setGravityScale(1, true); },
    asleep: (i) => bodies[i].isSleeping(),
    destroy() { world.free(); },
  };
}

async function makeBox3d({ thick, friction, gravity, substeps, size }) {
  const rush = rushOf(substeps), speed = SCALE / rush;
  const { default: Box3D } = await import("./box3d.mjs");
  const b3 = await (makeBox3d.module ||= Box3D());
  const world = new b3.World({ gravity: { x: 0, y: 0, z: -gravity * SCALE / rush ** 2 }, enableSleep: true, enableContinuous: true });
  const vec = ([x, y, z]) => ({ x: x * SCALE, y: y * SCALE, z: z * SCALE });
  for (const w of walls(size)) world.createBody({ type: "static", position: vec(w.at) }).createBox({ halfExtents: vec(w.half), friction, restitution: 0 });
  const bodies = [];
  return {
    add(p, parked = false) {
      const b = world.createBody({ type: parked ? "static" : "dynamic", position: vec([p.x, p.y, p.z]), rotation: { x: p.qx, y: p.qy, z: p.qz, w: p.qw } });
      b.createBox({ halfExtents: vec([.5, RATIO / 2, thick / 2]), density: 1, friction, restitution: 0 });
      return bodies.push(b) - 1;
    },
    unpark(i) { bodies[i].setType("dynamic"); bodies[i].applyMassFromShapes(); bodies[i].setAwake(true); },
    step() { world.step(STEP * rush, substeps); },
    pose(i) { const p = bodies[i].getPosition(), q = bodies[i].getRotation(); return { x: p.x / SCALE, y: p.y / SCALE, z: p.z / SCALE, qx: q.x, qy: q.y, qz: q.z, qw: q.w }; },
    speed(i) { const v = bodies[i].getLinearVelocity(), w = bodies[i].getAngularVelocity(); return { x: v.x / speed, y: v.y / speed, z: v.z / speed, wx: w.x * rush, wy: w.y * rush, wz: w.z * rush }; },
    steer(i, v, w) {
      if (!sound(v, w)) return;
      const b = bodies[i];
      b.setAwake(true);
      b.setGravityScale(0);
      b.setLinearVelocity({ x: v.x * speed, y: v.y * speed, z: v.z * speed });
      b.setAngularVelocity({ x: w.x / rush, y: w.y / rush, z: w.z / rush });
    },
    free(i) { bodies[i].setGravityScale(1); bodies[i].setAwake(true); },
    asleep: (i) => !bodies[i].isAwake(),
    destroy() { world.destroy(); world.delete(); },
  };
}

// Mit einer ungültigen Zahl rechnet Box3D endlos
const sound = (v, w) => [v.x, v.y, v.z, w.x, w.y, w.z].every(Number.isFinite);

// Tischplatte und vier Wände am Bildschirmrand; size = { w, h } in Kartenbreiten, die Mitte des Tisches ist 0, 0
function walls({ w, h }) {
  const far = 40, d = 2;
  return [
    { at: [0, 0, -d], half: [far, far, d] },
    { at: [-w / 2 - d, 0, 0], half: [d, far, far] }, { at: [w / 2 + d, 0, 0], half: [d, far, far] },
    { at: [0, -h / 2 - d, 0], half: [far, d, far] }, { at: [0, h / 2 + d, 0], half: [far, d, far] },
  ];
}

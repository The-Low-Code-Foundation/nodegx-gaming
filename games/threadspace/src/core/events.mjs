// The ship's event bus: a system says what happened, and whoever cares listens. Damage control does not call the
// career when a job ends; it says `job-end`, and the career (and the integrity, which mends the room) hear it. This is
// what keeps the systems from knowing each other, and `main.mjs` from wiring every one to every other
// (design/ROADMAP.md, phase 2).
//
// Listeners run at once, in the order they were added, inside `emit`: a system that emits can rely on everyone having
// heard before its next line. `C.bus` is the ship's bus (main.mjs makes it), so every system that has the ship has it.
//
// What is said today, and by whom (the payload in braces):
//
//   job        damage.mjs     a damage control job is raised            { job }
//   job-end    damage.mjs     it ended, done or lost                    { job, ok }
//   raid       integrity.mjs  action stations for a raider: send one    { from }   (weapons.mjs answers it)
//   condition  integrity.mjs  condition one set, or stood down          { on }
//   raider-turnover weapons/raid.mjs  a raider seen coming flips to brake  { late }   (contacts.mjs calls it)
//   raider-overshoot weapons/raid.mjs  it could not stop, and went past     { speed }  (m/s past her)
//   raider-arrived weapons/raid.mjs  at its first pass point: the passes begin {}
//   hit        integrity.mjs  a shell struck the ship                   { room, from, holed }
//   breach     integrity.mjs  a hole in the plating                     { room, area }
//   fire       weapons.mjs    a gun big enough to push her fired        { at, impulse }   (world position, N·s)
//   jolt       integrity.mjs  a hit kicked her structure                { at, dir, kind }  (ship frame; 'kick', 'shell', 'glance')
//   brace      weapons.mjs    a torpedo is seconds out, or no longer    { on }
//   weapons-state firecontrol.mjs the gunners' weapons state changed       { state, was, by, target }  ('hold', 'tight', 'free'; by 'auto' or who ordered it)
//   designate  firecontrol.mjs fire control's designated target changed  { target, kind, ref, was, by }  (target: its label, or null)
//   fighter-down weapons.mjs  your fighter is shot dead in space        {}
//   fighter-contact collide.mjs your fighter touched the ship (a scrape or a crash) { what, kind, speed, damage, hole }
//   launch     fighter.mjs    a fighter starts her launch run           { pad }
//   landed     fighter.mjs    back on her pad, turned round             { pad, manual }
//   rescue     rescue.mjs     a tanker or tug: launch, fuel, tow, home, stowed { kind, state, why? }
//   talk       career.mjs     you spoke to one of the officers          { who }
//   task       life.mjs       you finished a room's task                { room, id, T }  (crew-life.mjs credits whoever you are in)
//   crew       crew-life.mjs  the crew changed: a room bought, a recruit given a job, someone named { what, … }
//   call       everyone       the ship makes a call                     { id, room?, z?, …its slots }
//                             (content/announcements/<id>.json; src/core/announcer.mjs decides who hears it)
//
// Add a name here when you add one, with who says it. Requests that want an answer (`hooks.rescue(room, done)`, the
// layout's uses, `routine.onMuster` which says whether it spoke) stay as hooks: an event says what happened, it does
// not ask for anything back.

export class Bus {
  constructor() {
    this.map = new Map();
  }

  /** Listens for `type`. Returns a function that stops listening. */
  on(type, fn) {
    if (!this.map.has(type)) this.map.set(type, []);
    this.map.get(type).push(fn);
    return () => this.off(type, fn);
  }

  off(type, fn) {
    const l = this.map.get(type);
    const i = l ? l.indexOf(fn) : -1;
    if (i >= 0) l.splice(i, 1);
  }

  /** Listens for the next `type` only. */
  once(type, fn) {
    const off = this.on(type, (e) => {
      off();
      fn(e);
    });
    return off;
  }

  /** Whether anyone listens for `type`. */
  has(type) {
    return !!this.map.get(type)?.length;
  }

  emit(type, e = {}) {
    const l = this.map.get(type);
    if (l) for (const fn of [...l]) fn(e);
  }
}

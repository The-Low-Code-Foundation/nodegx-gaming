// Who does what aboard a small ship: her crew's jobs, and what the one at the helm is to fly (design/ROADMAP.md, "The
// new course": the cutter's crew work with you, and you can choose your own job without running between stations).
//
// The crew are the layout's stations that name a person (`stations[].person`, with its `post`): on the cutter the
// commander, the gunner and the engineer. Each has a job: `helm` (only one), `gun` (one per turret), `repair` or
// `standby`. By their posts they start at the helm, on the gun and on repairs. Where you sit is your job: at the helm
// you have her and the commander stands by; in the turret, the gunner does.
//
//   - helm:   the crew's pilot (pilot.mjs) flies the helm's order while you are not at the helm. Orders: `auto` (fight
//             a raider when one comes, else leave her be: the default), `fight` (bring the contact, raider or drill
//             target, onto the turret and hold her steady), `evade` (the same, and slide her about so its guns miss),
//             `hold` (hold her here), `home` (fly her home to her berth), `none` (hands off). A plan somebody else
//             gave the pilot (the career's, or J at the helm) is left alone; so is she while her berth carries her.
//   - gun:    the turret's crew lays and fires it (weapons/turrets.mjs) under fire control; with nobody on the gun it
//             is silent unless you are in it.
//   - repair: the hand mends what a hit wrecked, most urgent first (mend.mjs), and works damage control jobs.
//
//   - eva:    out on a space walk (eva.mjs, design/COMMAND.md phase 8): 9 sends a hand on repairs or standing by (the
//             engineer first) out through her airlock on the lanyard, to bring in what is adrift near her; 9 again calls
//             them in. While anyone is outside, or the lock is cycling, the hand on the helm only holds her: nobody
//             manoeuvres with someone on the line.
//
// O shows the orders card (it stays up until O again): 1, 2, 3 change a hand's job, 4 to 8 the helm's order, 9 a walk. The
// crew's line (`#c-crew`) shows what each is doing. `G.orders`, `__carrier.orders`.

import { fetchJson } from '../core/ship.mjs';

const JOBS = ['helm', 'gun', 'repair', 'standby'];
const JOB_WORD = { helm: 'Helm', gun: 'Gun', repair: 'Repairs', standby: 'Standing by', eva: 'Space walk' };
export const HELM_ORDERS = [
  { id: 'fight', key: 'Digit4', word: 'Fight', say: 'bring the contact onto the guns, hold her steady' },
  { id: 'evade', key: 'Digit5', word: 'Evade', say: 'guns on the contact, and jink so its rounds miss' },
  { id: 'hold', key: 'Digit6', word: 'Hold', say: 'hold her here, as she lies' },
  { id: 'home', key: 'Digit7', word: 'Home', say: 'fly her home to her berth' },
  { id: 'auto', key: 'Digit8', word: 'As needed', say: 'fight a raider when one comes, else leave her be' },
  // A prize alongside (design/COMMAND.md phase 9, docking.mjs): flown by docking mode, not the pilot's plans. Docked, 0
  // casts off.
  { id: 'dock', key: 'Digit0', word: 'Dock', say: 'dock with the prize, port to port' }
];

/** "Lieutenant Hart" → "Lt Hart". */
const short = (name) => name.replace(/^Lieutenant Commander /, 'Lt Cdr ').replace(/^Lieutenant /, 'Lt ').replace(/^Petty Officer /, 'PO ').replace(/^Chief Petty Officer /, 'CPO ').replace(/^Leading Hand /, 'LH ');

export class CrewOrders {
  /** `G`: the game in hand (main.mjs), with `pilot`, `guns`, `mend` and maybe `berth`. */
  constructor(G) {
    this.G = G;
    // The named hands (the cutter's); a frigate's hands are her posts, unnamed (tools/heron.mjs, tools/shrike.mjs).
    const posts = G.L.class === 'frigate';
    this.crew = (G.L.stations ?? [])
      .map((s, k) => ({ s, k }))
      .filter(({ s }) => s.post && !s.hostile && !s.surrender && (s.person || posts))
      .map(({ s, k }) => {
        const post = s.post;
        const job = /command|captain|cox/i.test(post) ? 'helm' : /gun/i.test(post) ? 'gun' : 'repair';
        return { id: s.person ?? `post:${k}`, person: !!s.person, post, who: post, job };
      });
    this.helmOrder = 'auto';
    this.open = false;
    this.flying = null; // the plan the pilot flies for us, while it does
    this.said = '';
    this.el = document.getElementById('c-orders');
    this.line = document.getElementById('c-crew');
    // Their names, when their files have come (the posts until then).
    for (const c of this.crew) if (c.person) fetchJson(`content/people/${c.id}.json`).then((p) => p?.name && (c.who = short(p.name))).catch(() => {});
  }

  /** The crew member on `job`, or null. */
  on(job) {
    return this.crew.find((c) => c.job === job) ?? null;
  }

  /** Gives hand `c` the next job; a job only one may have (helm, gun) swaps with whoever had it. */
  cycle(c) {
    if (c.job === 'eva') return this.tell(`${c.who} is out on the lanyard: 9 calls them in first.`);
    const next = JOBS[(JOBS.indexOf(c.job) + 1) % JOBS.length];
    const had = (next === 'helm' || next === 'gun') && this.crew.find((x) => x !== c && x.job === next);
    if (had) had.job = c.job === 'helm' || c.job === 'gun' ? c.job : 'standby';
    c.job = next;
    this.tell(`${c.who}: ${JOB_WORD[next].toLowerCase()}${had ? `. ${had.who}: ${JOB_WORD[had.job].toLowerCase()}` : ''}.`);
  }

  /** The helm's order. */
  order(id) {
    const o = HELM_ORDERS.find((x) => x.id === id);
    if (!o) return;
    if (id === 'home' && !this.G.berth) return this.tell('She has no berth to go home to from here.');
    if (id === 'dock' && !this.G.docking) return this.tell('There is nothing here to dock with.');
    if (id === 'dock' && this.G.docking.rigid) return this.G.docking.castOff(), (this.helmOrder = 'hold');
    if (id !== 'hold' && id !== 'auto' && this.walking()) return this.tell('Not with someone outside on the lanyard: she holds where she is until they are in (9 calls them in).');
    this.helmOrder = id;
    const h = this.on('helm');
    this.tell(h ? `${h.who}, at the helm: ${o.say}.` : `Helm order: ${o.say}. Nobody is on the helm: give someone the helm (1 to 3), or take it yourself.`);
  }

  tell(t) {
    this.said = t;
    this.G.helmSight?.say(t, 4);
    this.G.dc?.say(null, t, 0, 4);
  }

  /** A key, from any seat (main.mjs, before the seat's own). Returns true when it was an order. */
  key(code, mode) {
    if (code === 'KeyO') return (this.open = !this.open), this.draw(mode), true;
    if (!this.open) return false;
    const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(code);
    if (i >= 0 && this.crew[i]) return this.cycle(this.crew[i]), this.draw(mode), true;
    const o = HELM_ORDERS.find((x) => x.key === code);
    if (o) return this.order(o.id), this.draw(mode), true;
    if (code === 'Digit9') return this.walk(), this.draw(mode), true;
    return false;
  }

  /** Whether someone is outside on a space walk, or the lock is cycling for one (eva.mjs). */
  walking() {
    const E = this.G.eva;
    return !!(E && (E.w || E.cycling));
  }

  /** 9: a hand out on a space walk (eva.mjs), or the one out called in. The engineer first, then whoever is standing
   *  by; never the one on the helm or the gun. */
  walk() {
    const E = this.G.eva;
    if (!E) return this.tell('She has no airlock to walk from.');
    const out = E.w?.c;
    if (out && E.w.ai) return E.send(out);
    if (E.w) return this.tell('You are the one outside: E at her door comes back in.');
    const c = this.crew.find((x) => x.job === 'repair') ?? this.crew.find((x) => x.job === 'standby');
    if (!c) return this.tell('Nobody free to go out: put a hand on repairs or standing by first (1 to 3).');
    if (this.G.possession?.cur?.e?.person === c.id) return this.tell(`You are ${c.who}: go out yourself, by E at her docking port.`);
    return E.send(c);
  }

  /** What the helm's order wants flown now: a plan for the pilot, or null for hands off. */
  want() {
    const R = this.G.guns?.raider, live = R && !R.gone && !R.dead;
    if (this.walking()) return this.on('helm') && this.helmOrder !== 'none' ? 'hold' : null; // nobody manoeuvres with a hand on the line
    switch (this.helmOrder) {
      case 'auto': return live && !R.target ? 'fight' : null;
      case 'none': return null;
      case 'dock': return null; // docking.mjs flies it
      default: return this.helmOrder;
    }
  }

  /** The space map's order, carried across when you went into one of her crew (fleet.mjs `crossTo`, `orderFor`):
   *  `order` home, hold, fight or goto (`at`, a point in the host's frame; `what`, what it is for, in words). */
  fromMap(order, at = null, what = '') {
    if (order === 'goto' && at?.length === 3 && at.every(Number.isFinite)) (this.helmOrder = 'goto'), (this.gotoAt = at), (this.gotoWhat = what);
    else if (['home', 'hold', 'fight'].includes(order)) this.helmOrder = order;
    else return;
    this.fromMapStop = true;
    const h = this.on('helm'), says = { home: 'bringing her home', hold: 'holding her here', fight: 'on the contact', goto: what || 'on our way to the map\'s point' };
    if (h) this.tell(`${h.who}, at the helm: the map's orders, ${says[this.helmOrder]}.`);
  }

  /** Each frame, before the pilot's (main.mjs `tick`): starts or stops the pilot's plan for the order, tells the gun
   *  whether its crew is on it, and draws the card and the crew's line. */
  frame(dt, mode) {
    const { pilot, berth, guns } = this.G;
    // The gun: crewed while a hand is on it (or you are in it).
    for (const t of guns?.turrets ?? []) t.unmanned = !this.on('gun');
    // The helm: the hand on it flies the order while you are not at the helm and she is free to fly.
    const h = this.on('helm');
    const free = !berth || berth.phase === 'out';
    const want = h && mode !== 'helm' && free ? this.want() : null;
    const ours = pilot && this.flying && pilot.busy && pilot.plan === this.flying.plan;
    const key = want && `${want}:${this.helmOrder}${want === 'goto' ? `:${this.gotoAt}` : ''}`;
    if (ours && (!want || this.flying.key !== key)) {
      pilot.abort(want ? 'a new order' : mode === 'helm' ? 'you have the helm' : 'stood down');
      this.flying = null;
    }
    if (want && pilot && !pilot.busy) {
      // Handed her in flight from the map: stop her first, whatever the order (pilot.mjs `fly_stop`).
      const first = this.fromMapStop ? [{ do: 'stop', max: Infinity }] : [];
      this.fromMapStop = false;
      const plan = first.concat(want === 'home' ? [{ do: 'recover', max: Infinity }]
        : want === 'goto' ? [{ do: 'goto', at: this.gotoAt, max: Infinity }, { do: 'hold', secs: Infinity, max: Infinity }]
        : [{ do: want === 'hold' ? 'hold' : 'fight', evade: want === 'evade', secs: Infinity, max: Infinity }]);
      pilot.fly(plan, { who: h.who });
      this.flying = { plan: pilot.plan, key };
    }
    if (this.flying && !pilot?.busy) {
      // It ended by itself (home: she is on her cradle): the order is done.
      if (this.helmOrder === 'home') this.helmOrder = 'auto';
      this.flying = null;
    }
    this.draw(mode);
  }

  /** What hand `c` is doing now, in a few words. */
  doing(c, mode) {
    const { pilot, mend } = this.G;
    if (c.job === 'helm') {
      if (mode === 'helm') return 'standing by: you have the helm';
      if (pilot?.busy) return pilot.plan === this.flying?.plan ? pilot.phase || 'flying' : `flying · ${pilot.phase}`;
      return this.want() ? 'taking the helm' : 'at the helm, hands off';
    }
    const ev = this.G.eva?.doing(c);
    if (ev) return ev;
    if (c.job === 'gun') return mode === 'gun' ? 'standing by: you are on the gun' : this.G.guns?.turrets?.[0]?.layed ? 'on the gun · laid on' : 'on the gun';
    if (c.job === 'repair') {
      const d = mend?.doing(c.id);
      return d ? `${d.going ? 'going to' : 'mending'} the ${d.label} · ${d.pct}%` : 'repairs · nothing to mend';
    }
    return 'standing by';
  }

  draw(mode) {
    if (this.line) {
      const show = mode !== 'cutaway' && this.crew.length > 0; // a prize's page has none of ours
      this.line.hidden = !show;
      if (show) {
        // Something wrecked and nobody on repairs: say so, and how to put it right.
        const top = !this.on('repair') && this.G.mend?.jobs().find((j) => j.kind === 'node');
        const need = top ? `<div class="o-need">The ${top.label} needs mending (${top.pct}%) and nobody is on repairs: O, then a hand's number, or mend it yourself with a tool kit (the ${this.G.C.rooms.get(top.room)?.name.toLowerCase()}).</div>` : '';
        const html = `<div class="o-head">Crew <span>O: orders</span></div>` + this.crew.map((c) => `<div><b>${c.who}</b> <i>${JOB_WORD[c.job]}</i> ${this.doing(c, mode)}</div>`).join('') + need;
        if (html !== this.lineHtml) (this.line.innerHTML = html), (this.lineHtml = html);
      }
    }
    if (!this.el) return;
    this.el.hidden = !this.open;
    if (!this.open) return;
    const order = HELM_ORDERS.find((o) => o.id === this.helmOrder);
    const html =
      `<div class="o-head">Orders <span>O to close</span></div>` +
      this.crew.map((c, i) => `<div class="o-row"><code>${i + 1}</code><b>${c.who}</b> <span class="o-post">${c.post}</span><i>${JOB_WORD[c.job]}</i></div>`).join('') +
      `<div class="o-sub">The helm${this.on('helm') ? ` (${this.on('helm').who})` : ': nobody'}: <b>${order?.word ?? 'Hands off'}</b></div>` +
      HELM_ORDERS.filter((o) => (o.id !== 'home' || this.G.berth) && (o.id !== 'dock' || this.G.docking)).map((o) => `<div class="o-row${o.id === this.helmOrder ? ' on' : ''}"><code>${o.key.slice(5)}</code><b>${o.word}</b> <span>${o.say}</span></div>`).join('') +
      `<div class="o-note">Where you sit is your job: at the helm you fly her, in the turret you fire. 1 to 3 change a hand's job (helm and gun swap). 9 sends a hand out on the lanyard for what is adrift near her${this.walking() ? ', or calls them in' : ''}.</div>` +
      (this.said ? `<div class="o-said">${this.said}</div>` : '');
    if (html !== this.cardHtml) (this.el.innerHTML = html), (this.cardHtml = html);
  }
}

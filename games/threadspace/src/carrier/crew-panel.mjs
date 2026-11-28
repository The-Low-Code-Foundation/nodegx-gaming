// The crew panel in the ship view (design/COMMAND.md phase 6): the crew as Sims, at the scale of the ship.
//
// Four tabs over crew-life.mjs's sim (src/core/crew/sim.mjs):
// - **Departments**: each department's numbers (aboard against its complement, how tired, how happy, how trained),
//   by watch section, and the whole crew's needs.
// - **Jobs**: where the ship is short: the departments short of hands or of training, the rooms too full for those
//   who want them, the needs nothing aboard meets well, and what to buy for each.
// - **Recruits**: the recruits waiting (they come aboard on the long burn between missions, missions.mjs; R brings three
//   aboard only outside a mission, `recruitBlock`), each
//   given a department, a job (a post on the watch bill or general duties) and a watch section.
// - **Rooms**: the resources, the kinds of room you can buy into the drums' spare rooms, and the ones bought.
// It also writes the needs, mood, traits and history onto a person's card (ship-view.mjs `extra`).
//
// C in the ship view opens and shuts it; R brings recruits aboard. It changes the crew only through crew-life.mjs's
// verbs (`buy`, the sim's `recruit` and `assign`).

import { bars } from './crew-life.mjs';
import { NEEDS } from '../core/crew/needs.mjs';
import { DEPTS } from './crew.mjs';
import { TRAITS } from '../core/crew/traits.mjs';
import { BOUGHT } from '../core/crew/offers.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const pc = (v) => `${Math.round(v)}%`;
const TABS = [['depts', 'Departments'], ['jobs', 'Jobs'], ['recruits', 'Recruits'], ['rooms', 'Rooms']];
const SEC = { red: 'Red', white: 'White', blue: 'Blue', day: 'Day work' };

export class CrewPanel {
  constructor(G, crew, { shipView, say }) {
    Object.assign(this, { G, crew, shipView, say });
    this.el = document.getElementById('c-sims');
    this.tab = 'depts';
    this.open = false;
    this.t = 0;
    this.pick = {}; // recruit id → { dept, job, section } chosen so far
    this.spare = null; // the spare room chosen on the Rooms tab
    this.el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-do]');
      if (!b) return;
      const d = b.dataset.do;
      if (d === 'tab') this.tab = b.dataset.tab;
      else if (d === 'close') return this.toggle(false);
      else if (d === 'recruit') this.recruit();
      else if (d === 'assign') this.assign(b.dataset.id);
      else if (d === 'buy') this.buy(b.dataset.kind);
      else if (d === 'goto-rooms') this.tab = 'rooms';
      else if (d === 'goto-recruits') this.tab = 'recruits';
      this.draw(true);
    });
    this.el.addEventListener('change', (e) => {
      const s = e.target.closest('select[data-id]');
      if (s) {
        const p = (this.pick[s.dataset.id] ??= {});
        p[s.dataset.f] = s.value;
        if (s.dataset.f === 'dept') p.job = null;
        this.draw(true);
      } else if (e.target.id === 'cr-spare') this.spare = e.target.value;
    });
    shipView.extra = (e) => this.card(e);
    // C and R in the ship view, heard here as the space map hears its own keys (input.mjs keeps C and R as held keys
    // for the helm and the fighter, so they are not actions).
    addEventListener('keydown', (e) => {
      if (!this.shipView.on || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (this.key(e.code)) e.preventDefault();
    });
  }

  get sim() {
    return this.crew.sim;
  }

  toggle(on = !this.open) {
    this.open = on;
    this.el.hidden = !on || !this.shipView.on;
    if (on) this.draw(true);
  }

  /** C and R in the ship view. */
  key(code) {
    if (code === 'KeyC') return this.toggle(), true;
    if (code === 'KeyR') return this.recruit(), true;
    return false;
  }

  recruit() {
    // In a mission, recruits come aboard on the long burn between missions (missions.mjs sets `recruitBlock`).
    const why = this.recruitBlock?.();
    if (why) return this.say(why);
    const got = this.sim.recruit();
    this.say(`${got.length} recruits come aboard: ${got.map((r) => r.name).join(', ')}. The jobs board has them.`);
    this.tab = 'recruits';
    this.toggle(true);
  }

  assign(id) {
    const r = this.sim.s.recruits.find((x) => x.id === id), p = this.pick[id] ?? {};
    const dept = p.dept ?? r?.suits;
    const out = this.sim.assign(id, dept, p.job ?? null, p.section || null);
    if (typeof out === 'string') return this.say(out);
    this.say(`${out.name} joins ${this.sim.D.departments[dept].name.toLowerCase()} as ${out.job.toLowerCase()}, ${SEC[out.section]?.toLowerCase() ?? out.section}${out.section === 'day' ? '' : ' watch'}.`);
    this.crew.save();
    this.G.C.bus?.emit('crew', { what: 'assigned', id: out.id });
  }

  buy(kind) {
    const why = this.crew.buy(kind, this.spare || null);
    if (why) return this.say(why);
    const b = this.sim.s.bought.at(-1);
    this.spare = null;
    this.say(`Bought: the ${this.G.C.rooms.get(b.room).name.toLowerCase()}, in ${this.crew.roomName(b.room).split(' · ').slice(1).join(', ').toLowerCase()} (what was ${this.G.C.rooms.get(b.room).spare ?? 'a spare room'}).`);
  }

  frame(dt) {
    if (!this.open || !this.shipView.on) {
      if (!this.el.hidden) this.el.hidden = true;
      return;
    }
    this.el.hidden = false;
    if ((this.t -= dt) <= 0) this.draw();
  }

  draw(now = false) {
    this.t = 1;
    if (!this.open) return;
    const head = `<div class="cr-head"><b>Crew</b><span>${this.sim.aboard} aboard · ${Math.floor(this.sim.s.resources)} resources</span><button data-do="close" title="Close (C)">×</button></div>
      <div class="cr-tabs">${TABS.map(([id, t]) => `<button data-do="tab" data-tab="${id}" class="${id === this.tab ? 'on' : ''}">${t}${id === 'recruits' && this.sim.s.recruits.length ? ` (${this.sim.s.recruits.length})` : ''}</button>`).join('')}</div>`;
    const html = head + `<div class="cr-body">${this[this.tab]()}</div>`;
    if (now || this.el.innerHTML !== html) {
      const sc = this.el.querySelector('.cr-body')?.scrollTop ?? 0;
      this.el.innerHTML = html;
      const b = this.el.querySelector('.cr-body');
      if (b) b.scrollTop = sc;
    }
  }

  // --- the tabs ---

  depts() {
    const rows = Object.keys(this.sim.D.departments).map((id) => {
      const d = this.sim.dept(id);
      const hurt = (n) => (n ? `<em>${Math.round(n)}</em>` : '–');
      const secs = Object.entries(d.sections).map(([s, x]) => `<tr class="sec"><td>${SEC[s] ?? s}</td><td>${x.n}${x.named ? ` <i>${x.named} named</i>` : ''}</td><td>${pc(x.tired)}</td><td>${pc(x.happy)}</td><td>${pc(x.trained)}</td><td>${hurt(x.hurt)}</td></tr>`).join('');
      return `<tr class="dept" style="--c:${DEPTS[d.collar] ?? DEPTS.crew}"><td><b>${esc(d.name)}</b></td><td>${d.n}${d.away ? `+${d.away}` : ''} / ${d.complement}${d.short ? ` <em>${d.short} short</em>` : ''}</td><td>${pc(d.tired)}</td><td>${pc(d.happy)}</td><td>${pc(d.trained)}</td><td>${hurt(d.hurt)}</td></tr>${secs}`;
    }).join('');
    const hurtAll = this.sim.hurt;
    return `<table class="cr-t"><tr><th></th><th>Aboard</th><th>Tired</th><th>Happy</th><th>Trained</th><th>Hurt</th></tr>${rows}</table>
      ${hurtAll ? `<p class="cr-note">${Math.round(hurtAll)} hurt in the fighting, waiting on the sick bay: it sees to them as it has room (the medical department, and a bigger sick bay, see to more at once).</p>` : ''}
      <div class="cr-sub">What their training does</div>${this.training()}
      <div class="cr-sub">The whole crew's needs</div>${bars(this.sim.needsAll())}
      <p class="cr-note">Counted by department and watch section; the named crew are on the list and their cards. A section on watch gets tired; off watch it goes where the ship has room for what it needs.</p>`;
  }

  /** What each department's training does aboard (crew-life.mjs `feel`), in steps of ten points from where it began. */
  training() {
    const S = this.sim, T = (id) => S.trainingOf(id), pct = (k) => `${k < 1 ? '−' : '+'}${Math.round(Math.abs(1 - k) * 100)}%`;
    const line = (id, what) => {
      const t = T(id);
      if (!S.D.departments[id]) return '';
      return `<div class="cr-row"><b>${esc(S.D.departments[id].name)}</b><span>${t.q ? what(t) : 'as she began'} · trained ${pc(t.now)}</span></div>`;
    };
    return [
      line('weapons', (t) => `the guns' spread ${pct(t.k)}`),
      line('engineering', (t) => `repairs ${pct(1 / t.k)} faster`),
      line('flight', (t) => `a fighter turned round in ${Math.round(25 * t.k)} s`),
      line('command', () => `the helmsman's hands ${Math.round(this.crew.helmSkill() * 100)}%`)
    ].join('') + '<p class="cr-note">Training counts in steps of ten points: a gym, a training room or a library makes it climb.</p>';
  }

  jobs() {
    const S = this.sim, out = [];
    const short = S.jobs().filter((d) => d.short > 0);
    if (short.length) out.push(`<div class="cr-sub">Short of hands</div>` + short.map((d) => `<div class="cr-row"><b>${esc(d.name)}</b><span>${d.short} short of ${d.complement}</span></div>`).join('') + (S.s.recruits.length ? `<button data-do="goto-recruits">${S.s.recruits.length} recruits waiting for a job</button>` : this.recruitBlock?.() ? '<div class="cr-tip">Recruits come aboard on the long burn between missions.</div>' : `<button data-do="recruit">Bring recruits aboard <kbd>R</kbd></button>`));
    const green = S.jobs().filter((d) => d.trained < 55).sort((a, b) => a.trained - b.trained);
    if (green.length) out.push(`<div class="cr-sub">Short of training</div>` + green.map((d) => `<div class="cr-row"><b>${esc(d.name)}</b><span>trained ${pc(d.trained)}</span></div>`).join('') + this.suggest(['train', 'study']));
    const full = S.shortages();
    if (full.length) out.push(`<div class="cr-sub">Rooms too full for those who want them</div>` + full.slice(0, 6).map((s) => `<div class="cr-row"><b>${esc(s.label)}</b><span>${pc(s.share * 100)} get to · ${s.needs.map((n) => NEEDS.find((x) => x.id === n)?.label).join(', ')}${s.kinds.length ? ` · buy: ${s.kinds.map((k) => esc(k.name.toLowerCase())).join(' or ')}` : ''}</span></div>`).join(''));
    const all = S.needsAll(), low = NEEDS.filter((n) => all[n.id] < 60).sort((a, b) => all[a.id] - all[b.id]);
    if (low.length) out.push(`<div class="cr-sub">What the crew is short of</div>` + low.map((n) => `<div class="cr-row"><b>${n.icon} ${n.label}</b><span>${Math.round(all[n.id])} on average${this.forNeed(n.id)}</span></div>`).join(''));
    const lonely = this.sim.named.filter((p) => p.keeps && !S.s.bought.some((b) => b.kind === p.keeps));
    if (lonely.length) out.push(`<div class="cr-sub">Without a room of their own</div>` + lonely.map((p) => `<div class="cr-row"><b>${esc(p.name)}</b><span>${esc(p.job)}: no ${esc(S.kinds.get(p.keeps)?.buy.name.toLowerCase())} yet</span></div>`).join('') + `<button data-do="goto-rooms">Rooms you can buy</button>`);
    return out.join('') || '<p class="cr-note">Nothing short: every department is up to strength and every room has room.</p>';
  }

  /** The kinds of room to buy for offers `ids`. */
  suggest(ids) {
    const ks = [...this.sim.kinds].filter(([k]) => ids.some((id) => (KIND_OFFERS[k] ?? []).includes(id)));
    return ks.length ? `<div class="cr-tip">A ${ks.map(([, T]) => esc(T.buy.name.toLowerCase())).join(' or a ')} would help.</div>` : '';
  }

  forNeed(need) {
    const ks = [...this.sim.kinds].filter(([k]) => (KIND_GIVES[k] ?? []).includes(need));
    return ks.length ? ` · ${ks.map(([, T]) => esc(T.buy.name.toLowerCase())).join(', ')}` : '';
  }

  recruits() {
    const S = this.sim, D = S.D.departments;
    const list = S.s.recruits.map((r) => {
      const p = this.pick[r.id] ?? {}, dept = p.dept ?? r.suits, d = D[dept];
      const jobs = [...d.posts.map((x) => [x, `${x} (a post on the watch bill)`]), ...d.jobs.map((x) => [x, x])];
      const job = p.job ?? jobs[0][0];
      const secs = Object.keys(d.aboard);
      const sec = p.section ?? '';
      const posted = d.posts.includes(job);
      return `<div class="cr-rec"><div class="cr-row"><b>${esc(r.name)}</b><span>${r.age} · suits ${esc(D[r.suits].name.toLowerCase())}</span></div>
        <div class="cr-hist">${esc(r.history)}</div>
        <div class="cr-traits">${r.traits.map((t) => `<i title="${esc(TRAITS[t]?.does ?? '')}">${esc(TRAITS[t]?.label ?? t)}</i>`).join('')}</div>
        <div class="cr-pick">
          <select data-id="${r.id}" data-f="dept">${Object.entries(D).map(([id, x]) => `<option value="${id}"${id === dept ? ' selected' : ''}>${esc(x.name)}${id === r.suits ? ' ★' : ''} (${S.dept(id).short} short)</option>`).join('')}</select>
          <select data-id="${r.id}" data-f="job">${jobs.map(([v, t]) => `<option value="${esc(v)}"${v === job ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>
          <select data-id="${r.id}" data-f="section"><option value="">${posted ? 'Watch: the leanest' : 'Section: the leanest'}</option>${secs.filter((s) => !posted || s !== 'day').map((s) => `<option value="${s}"${s === sec ? ' selected' : ''}>${SEC[s]}</option>`).join('')}</select>
          <button class="primary" data-do="assign" data-id="${r.id}">Give them the job</button>
        </div></div>`;
    }).join('');
    const blocked = this.recruitBlock?.();
    return (list || `<p class="cr-note">No recruits waiting.${blocked ? ' They come aboard between missions, on the long burn: volunteers for resources, and the survivors you rescue.' : ''}</p>`) + (blocked ? '' : `<button data-do="recruit">Bring recruits aboard <kbd>R</kbd></button>`);
  }

  rooms() {
    const S = this.sim, spares = S.spares();
    const sel = this.spare ?? spares[0]?.id;
    const opts = spares.map((r) => `<option value="${r.id}"${r.id === sel ? ' selected' : ''}>${esc(this.crew.roomName(r.id))}</option>`).join('');
    const kinds = [...S.kinds].map(([k, T]) => {
      const keeper = S.named.find((p) => p.keeps === k), n = S.s.bought.filter((b) => b.kind === k).length;
      const can = S.s.resources >= T.buy.cost && spares.length;
      return `<div class="cr-kind"><div class="cr-row"><b>${esc(T.buy.name)}</b><span>${T.buy.cost}</span></div><div class="cr-hist">${esc(T.buy.blurb)}</div>
        <div class="cr-row"><span>${n ? `${n} aboard` : keeper ? `Kept by ${esc(keeper.name)}` : ''}</span><button data-do="buy" data-kind="${k}"${can ? '' : ' disabled'}>Buy</button></div></div>`;
    }).join('');
    const had = S.s.bought.map((b) => `<div class="cr-row"><b>${esc(this.G.C.rooms.get(b.room)?.name)}</b><span>${esc(this.crew.roomName(b.room).split(' · ').slice(1).join(' · '))}</span></div>`).join('');
    return `<div class="cr-sub">Resources: ${Math.floor(S.s.resources)} <i>(from salvage and the missions' work; they pay for repairs, rounds and recruits too)</i></div>
      <label class="cr-spare">Into <select id="cr-spare">${opts}</select></label>${kinds}${had ? `<div class="cr-sub">Bought</div>${had}` : ''}`;
  }

  // --- a person's card ---

  /** The crew's part of entry `e`'s card (ship-view.mjs): a named person's mood, needs, traits and history; for
   *  someone nameless, their department and section's numbers. */
  card(e) {
    const S = this.sim, p = this.crew.named(e);
    if (p) {
      const P = S.person(p.id, (id) => this.crew.roomName(id));
      const ml = P.moodlets.filter((m) => m.icon).map((m) => `<i title="${esc(m.text)}">${m.icon} ${esc(m.text)}</i>`).join('');
      return `<div class="p-mood">${P.emotion.icon} <b>${esc(P.emotion.text)}</b><span>happy ${pc(P.happy)} · trained ${pc(P.skill)}</span></div>
        ${e.bodiless ? '<div class="p-off">Not drawn aboard just now: the sim keeps their day.</div>' : P.where ? `<div class="p-off">Off watch: ${esc(P.doing)}, ${esc(P.where)}.</div>` : ''}
        ${bars(P.needs)}<div class="p-ml">${ml}</div>
        <div class="cr-traits">${P.traits.map((t) => `<i title="${esc(t.does)}">${esc(t.label)}</i>`).join('')}</div>
        <div class="cr-hist">${esc(p.history)}</div>`;
    }
    if (e.craft || e.ship) return '';
    const dept = Object.entries(S.D.departments).find(([, d]) => d.posts.includes(e.job))?.[0] ?? ({ command: 'command', flight: 'flight', engineering: 'engineering', crew: 'supply' })[e.dept];
    const d = dept && S.dept(dept), x = d?.sections[this.crew.section];
    return x ? `<div class="p-off">One of ${x.n} in ${esc(d.name.toLowerCase())}, ${SEC[this.crew.section].toLowerCase()} watch: tired ${pc(x.tired)}, happy ${pc(x.happy)}, trained ${pc(x.trained)}. Take control of one and they have a name.</div>` : '';
  }
}

/** The offers and the needs each kind of room gives (offers.mjs BOUGHT). */
const KIND_OFFERS = Object.fromEntries(Object.entries(BOUGHT).map(([k, l]) => [k, l.map((o) => o.id)]));
const KIND_GIVES = Object.fromEntries(Object.entries(BOUGHT).map(([k, l]) => [k, [...new Set(l.flatMap((o) => Object.keys(o.gives).filter((n) => o.gives[n] >= 14)))]]));

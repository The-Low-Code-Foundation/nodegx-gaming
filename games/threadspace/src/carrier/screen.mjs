// The screen (design/PLAYABLE.md step 1, "the screen belongs to the world"): what is on screen in each view, and the
// drawers everything else lives in. At most: the top bar (where you are, or the map's time), the card for what is
// picked, its orders, and the mission's current objective. The rest opens from the drawer buttons top right and is
// closed at start: the crew list (N), the ship's status (I), the keys (?). A view's keys show by themselves the first
// time you open it, for a few seconds, and fold away.
//
// It works by classes on <body> (`d-roster`, `d-status`, `d-help`, `help-flash`, `v-<view>`) that carrier.css reads, so
// the modules that own each panel go on showing and hiding them as before and never need to know about drawers.
// `radio(who, text)` is the order's answer on the map (space-map.mjs `send`): a line that stays a few seconds, on the
// wall clock, so it shows while the map is paused.

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const DRAWERS = [
  { id: 'roster', label: 'Crew list', key: 'N', code: 'KeyN', views: ['cutaway'] },
  { id: 'status', label: 'Ship status', key: 'I', code: 'KeyI', views: ['cutaway', 'space'] },
  { id: 'help', label: 'Keys', key: '?', code: 'Slash', views: null }
];
const OVERVIEW = new Set(['cutaway', 'space']);
const FLASH = 9; // seconds a view's keys show the first time

export class Screen {
  /** `G` the game in hand (its `mode()`, `cut`, `crewPanel`, `space`). */
  constructor(G) {
    this.G = G;
    this.open = new Set();
    this.seen = new Set();
    this.view = null;
    this.flashUntil = 0; // performance.now() deadlines: true wall clock at any frame rate
    this.level = -1;
    const stage = document.getElementById('c-stage');
    this.bar = document.createElement('div');
    this.bar.id = 'c-drawers';
    stage.appendChild(this.bar);
    this.band = document.createElement('div');
    this.band.id = 'c-paused';
    this.band.hidden = true;
    stage.appendChild(this.band);
    this.ack = document.createElement('div');
    this.ack.id = 'c-ack';
    this.ack.hidden = true;
    stage.appendChild(this.ack);
    this.ackUntil = 0;
    this.bar.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-d]');
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();
      if (b.dataset.d === 'crew') this.G.crewPanel?.toggle();
      else this.toggle(b.dataset.d);
    });
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (e.target?.closest?.('input, select, textarea')) return;
      const d = DRAWERS.find((x) => x.code === e.code && (!x.views || x.views.includes(this.view)));
      if (!d) return;
      e.preventDefault();
      this.toggle(d.id);
    });
  }

  toggle(id, on = !this.open.has(id)) {
    if (on) this.open.add(id);
    else this.open.delete(id);
    if (id === 'help') this.flashUntil = 0;
    this.classes();
    this.drawBar();
  }

  classes() {
    const b = document.body.classList;
    for (const d of DRAWERS) b.toggle(`d-${d.id}`, this.open.has(d.id));
    b.toggle('help-flash', performance.now() < this.flashUntil);
    for (const c of [...b]) if (c.startsWith('v-') && c !== `v-${this.view}`) b.remove(c);
    if (this.view) b.add(`v-${this.view}`);
    b.toggle('overview', OVERVIEW.has(this.view));
  }

  drawBar() {
    const v = this.view;
    const btn = (id, label, key, on) => `<button data-d="${id}" class="${on ? 'on' : ''}" title="${esc(label)} (${esc(key)})">${esc(label)} <kbd>${esc(key)}</kbd></button>`;
    let html = DRAWERS.filter((d) => !d.views || d.views.includes(v)).map((d) => btn(d.id, d.label, d.key, this.open.has(d.id))).join('');
    if (v === 'cutaway' && this.G.crewPanel) html = btn('crew', 'Crew needs', 'C', this.G.crewPanel.open) + html;
    if (this.bar.innerHTML !== html) this.bar.innerHTML = html;
  }

  /** The order's answer (space-map.mjs): `who` in their colour, then the words, for `secs` of wall clock. */
  radio(who, text, col = '#8fc4ff', secs = 5) {
    this.ack.innerHTML = `<b style="color:${col}">${esc(who)}</b>${esc(text)}`;
    this.ack.hidden = false;
    this.ack.classList.remove('in');
    void this.ack.offsetWidth; // restart the fade-in
    this.ack.classList.add('in');
    this.ackUntil = performance.now() + secs * 1000;
  }

  /** Every frame. */
  frame() {
    const v = this.G.mode?.() ?? null, now = performance.now();
    if (v !== this.view) {
      this.view = v;
      if (v && !this.seen.has(v)) this.seen.add(v), (this.flashUntil = now + FLASH * 1000);
      this.classes();
    }
    if (this.flashUntil && now >= this.flashUntil) (this.flashUntil = 0), this.classes();
    if (!this.ack.hidden && now >= this.ackUntil) this.ack.hidden = true;
    // The map's pause, as a band across the top: nobody can miss that time has stopped.
    const S = this.G.space;
    this.band.hidden = !(OVERVIEW.has(v) && S?.outside() && S.pace <= 0); // (zoomed in on her, cut open, too: one outside view)
    // The cutaway's level picked, for the compact level chip (carrier.css shows only that one until hovered).
    const cut = this.G.cut;
    if (v === 'cutaway' && cut && cut.level !== this.level) {
      this.level = cut.level;
      document.querySelectorAll('#c-cut .c-levels button').forEach((b) => b.classList.toggle('on', +b.dataset.i === cut.level));
    }
    this.drawBar();
  }
}

/* SQUIRM — creatures: the genome (body plan + a real connectome), its parts, its numbers, its mutations, and how it moves
 * and looks. The body crawls the way C. elegans does: the head snakes side to side and the body follows its own trail. */
(function (S) {
  const E = window.WormEngine, GL = window.WormGloss;
  S.BASE = new E.Connectome(window.CONNECTOME);

  // slot: where it sits (each body has only so many places: S.slotsOf). cell: the sensory cell its new neuron is spliced
  // after. max: how many one body carries. down: what it costs you besides DNA. Parts sharing a `group` exclude each other.
  S.PARTS = {
    jaws:   { name: 'Jaws',          slot: 'head', cost: 15, max: 1, cell: 'IL1VL', group: 'mouth', desc: 'Bite other creatures. Lets you eat meat.', down: 'Bacteria and plants are worth half.', latin: 'mordax' },
    filter: { name: 'Filter mouth',  slot: 'head', cost: 8,  max: 1, cell: 'ADFL',  group: 'mouth', desc: 'A sweeping fringe. Bacteria are worth double.', down: 'No jaws, ever: you can never eat meat.', latin: 'colans' },
    eye:    { name: 'Eyespot',       slot: 'head', cost: 10, max: 2, cell: 'AWCL',  desc: 'See and smell from further away.', down: 'The pigment shows: hunters spot you sooner.', latin: 'oculata' },
    cilia:  { name: 'Cilia',         slot: 'body', cost: 10, max: 4, cell: 'AVBL',  desc: 'Rows of beating hairs. Faster.', down: 'Hungry work: you heal slower.', latin: 'velox' },
    spines: { name: 'Spines',        slot: 'body', cost: 12, max: 4, cell: 'PLML',  desc: 'Whatever bites you gets hurt.', down: 'Stiff: you turn slower.', latin: 'spinosa' },
    shell:  { name: 'Cuticle plate', slot: 'body', cost: 12, max: 3, cell: 'ALML',  desc: 'Armour and health.', down: 'Heavy: slower.', latin: 'loricata' },
    glow:   { name: 'Glow organ',    slot: 'tail', cost: 8,  max: 1, cell: 'ASKL',  group: 'tail', desc: 'Lures food to you. Others find you charming.', down: 'Hunters see you from much further.', latin: 'lucida' },
    sting:  { name: 'Stinger',       slot: 'tail', cost: 15, max: 1, cell: 'PVDL',  group: 'tail', desc: 'Bites leave poison that keeps hurting.', down: 'Venom is costly to make: you heal slower.', latin: 'aculeata' },
    legs:   { name: 'Legs',          slot: 'body', cost: 14, max: 3, cell: 'AVBR',  desc: 'A pair of legs. Much faster on land.', down: 'Hungry work: you heal slower.', latin: 'pedata', from: 2 },
    song:   { name: 'Song sac',      slot: 'head', cost: 12, max: 1, cell: 'ASIL',  desc: 'A throat that sings. Charming is easier.', down: 'Fierce creatures hear you coming.', latin: 'cantans', from: 2 },
    horn:   { name: 'Horn',          slot: 'head', cost: 14, max: 1, cell: 'FLPL',  desc: 'A ram. Bites hit harder.', down: 'Front-heavy: slower, and turns slower.', latin: 'cornuta', from: 2 }
  };
  S.PART_ORDER = ['jaws', 'filter', 'eye', 'cilia', 'spines', 'shell', 'glow', 'sting', 'legs', 'song', 'horn'];
  /** Every part already carried makes the next dearer: more nerve cells to wire in. */
  S.PART_TAX = 4;
  /** Growing longer or thicker in the egg costs this much DNA a step. Shrinking is free and pays nothing back. */
  S.GROW_COST = 4;

  /** Body plans: at the first zoom-out the worm's line splits, and the split is for good. `needs`: a stage-1 part that
   *  opens it. `bans`: parts this body has no room for (they are lost when you choose it). `beats`: the plan it bites
   *  harder (S.EDGE), the rock-paper-scissors of the Swarm. `cells`: the new nerve cells the plan grows, spliced after
   *  these real cells. The brain stays the worm's, plus these: the game says so (field note 'plans'). */
  S.PLANS = {
    worm:     { name: 'Roundworm', latin: '', bans: [], desc: 'A nematode, as you began.' },
    crawler:  { name: 'Crawler', latin: 'Myriapodella', needs: ['jaws', 'spines'], bans: ['filter', 'cilia'], beats: 'flatworm', cells: [['Leg ganglion', 'AVBL'], ['Leg ganglion', 'AVBR'], ['Antenna nerve', 'FLPL']],
      desc: 'A jointed body with a pair of legs on every segment and a hard back. Fast on land, armoured, hungry.',
      edge: 'Bites flatworms harder. Snails shut their shells on it.', keyword: 'legs' },
    snail:    { name: 'Snail', latin: 'Cochlea', needs: ['shell'], bans: ['legs', 'cilia', 'spines'], beats: 'crawler', cells: [['Pedal ganglion', 'AVBL'], ['Eye-stalk nerve', 'AWCL']],
      desc: 'One muscular foot under a coiled shell. Slow, very tough, and it can pull in and wait out an attack.',
      edge: 'Shrugs off crawlers. Flatworms hunt snails.', keyword: 'shell' },
    flatworm: { name: 'Flatworm', latin: 'Planariella', needs: ['cilia', 'eye', 'filter'], bans: ['shell', 'horn', 'legs'], beats: 'snail', cells: [['Auricle nerve', 'ADFL'], ['Eye nerve', 'ASJL']],
      desc: 'A flat ribbon gliding on its own cilia. Nimble, keen-sensed, unarmoured, and it regrows what it loses.',
      edge: 'Hunts snails. Crawlers make a meal of it.', keyword: 'cilia' }
  };
  S.PLAN_ORDER = ['crawler', 'snail', 'flatworm'];
  S.planOf = (g) => S.PLANS[g.plan] || S.PLANS.worm;
  /** How much harder a bite lands, plan against plan. */
  S.EDGE = 1.2;
  S.edgeOf = (a, b) => (a && b && S.PLANS[a] && S.PLANS[a].beats === b ? S.EDGE : 1);
  /** Which plans a stage-1 body opens. A body that qualifies for none may take the crawler, the plainest. */
  S.openPlans = function (g) {
    const open = S.PLAN_ORDER.filter((k) => S.PLANS[k].needs.some((p) => S.count(g, p) > 0));
    return open.length ? open : ['crawler'];
  };
  /** Switch a genome to a plan: drop the parts it bans, grow its cells. Returns the names of the parts lost. */
  S.setPlan = function (g, key) {
    const P = S.PLANS[key], lost = [];
    g.plan = key;
    g.parts = g.parts.filter((p) => { if (P.bans.indexOf(p) >= 0) { lost.push(S.PARTS[p].name); return false; } return true; });
    if (g.conn && P.cells) P.cells.forEach(([label, cell]) => S.addCell(g, label, cell));
    return lost;
  };

  /** How many parts fit in each slot. Body places come from length: one per three segments. */
  S.slotsOf = function (g, stage) {
    const plan = g.plan || 'worm';
    return { head: stage >= 2 || plan !== 'worm' ? 3 : 2, body: plan === 'snail' ? 2 : Math.max(1, Math.floor(g.segs / 3)) + (plan === 'flatworm' ? 1 : 0), tail: 1 };
  };
  S.slotUse = (g, slot) => g.parts.filter((p) => S.PARTS[p].slot === slot).length;
  /** Can this body take one more of p? Returns null if so, or the reason it cannot. */
  S.whyNot = function (g, p, stage) {
    const P = S.PARTS[p];
    if (P.from && stage < P.from) return 'Grows from stage ' + P.from + '.';
    if (S.planOf(g).bans.indexOf(p) >= 0) return 'A ' + S.planOf(g).name.toLowerCase() + ' has no room for this.';
    if (S.count(g, p) >= P.max) return 'You carry all ' + P.max + '.';
    if (P.group) { const other = g.parts.find((q) => q !== p && S.PARTS[q].group === P.group); if (other) return 'Not with your ' + S.PARTS[other].name.toLowerCase() + '.'; }
    if (S.slotUse(g, P.slot) >= S.slotsOf(g, stage)[P.slot]) return 'No ' + P.slot + ' place free' + (P.slot === 'body' && g.plan !== 'snail' ? ': grow longer.' : '.');
    return null;
  };
  S.canAdd = (g, p, stage) => !S.whyNot(g, p, stage);
  S.partCost = (g, p) => S.PARTS[p].cost + S.PART_TAX * g.parts.length;
  S.PATTERNS = ['glass', 'plain', 'stripes', 'bands', 'spots'];
  const GENERA = ['Squirmus', 'Vermiculus', 'Glissandra', 'Nemata', 'Wriggla', 'Spirella', 'Twistia', 'Lumbricella', 'Caenorhabdella', 'Sinuosa', 'Undulina', 'Filaria'];

  S.count = (g, type) => g.parts.reduce((n, p) => n + (p === type ? 1 : 0), 0);

  S.makeGenome = function (o) {
    o = o || {};
    const g = {
      name: '', hue: o.hue != null ? o.hue : S.ri(0, 359), hue2: 0, pattern: o.pattern || 'glass',
      segs: o.segs || 7, girth: o.girth || 5, parts: (o.parts || []).slice(), conn: null, cellOf: {}, nextCell: 1, gen: 1, plan: o.plan || 'worm'
    };
    g.hue2 = o.hue2 != null ? o.hue2 : (g.hue + S.pick([40, 150, 180, 200])) % 360;
    if (o.brain) g.conn = S.BASE.clone();
    g.name = o.name || S.speciesName(g);
    return g;
  };
  S.cloneGenome = function (g) {
    const c = JSON.parse(JSON.stringify({ name: g.name, hue: g.hue, hue2: g.hue2, pattern: g.pattern, segs: g.segs, girth: g.girth, parts: g.parts, cellOf: g.cellOf, nextCell: g.nextCell, gen: g.gen, plan: g.plan || 'worm' }));
    c.conn = g.conn ? g.conn.clone() : null;
    return c;
  };
  S.speciesName = function (g) {
    const genus = S.pick(GENERA);
    let best = null, n = 0;
    for (const k of S.PART_ORDER) { const c = S.count(g, k); if (c > n) { n = c; best = k; } }
    return genus + ' ' + (best ? S.PARTS[best].latin : S.pick(['simplex', 'primus', 'vulgaris', 'nudus']));
  };

  /** A new nerve cell for a new part: spliced into one of the part's sensory cell's own synapses, the NEAT way. */
  S.addCell = function (g, label, preName) {
    const c = g.conn; if (!c) return null;
    let pi = c.index[preName];
    if (pi === undefined || !c.rowT[pi].length) { do { pi = S.ri(0, c.neuronCount - 1); } while (!c.rowT[pi].length); }
    const post = c.names[c.rowT[pi][S.ri(0, c.rowT[pi].length - 1)]];
    const name = 'N' + g.nextCell++;
    c.addNeuron(name, c.names[pi], post);
    g.cellOf[name] = label + ' · between ' + c.names[pi] + ' and ' + post;
    return { name, pre: c.names[pi], post };
  };

  /** Numbers the game runs on. stage changes what legs are worth; the body plan (stage 2 on) changes most of it.
   *  graze: what a bacterium or plant is worth. seen: how far off hunters notice you (×). regen: how fast you heal (×).
   *  burn: how fast a swarm creature gets hungry (×). */
  S.statsOf = function (g, stage) {
    const k = (t) => S.count(g, t), plan = g.plan || 'worm';
    const st = {
      speed: 92 - (g.girth - 5) * 4 - Math.max(0, g.segs - 8) * 2 + k('cilia') * 15 - k('shell') * 6 - k('horn') * 8,
      turn: 3.4 - k('spines') * 0.2 - k('horn') * 0.4, hp: 20 + g.segs * 2.5 + g.girth * 2 + k('shell') * 22, armor: k('shell') * 0.13,
      bite: 2 + g.girth * 0.4 + k('jaws') * 8 + k('horn') * 6, meat: k('jaws') > 0, sense: 150 + k('eye') * 70,
      thorns: k('spines') * 3, poison: k('sting') * 3, charm: k('glow') + k('song') * 2, lure: k('glow'), legs: k('legs'),
      graze: k('filter') ? 2 : k('jaws') ? 0.5 : 1, fringe: k('filter'),
      seen: 1 + k('eye') * 0.2 + k('glow') * 0.6 + k('song') * 0.4,
      regen: 1 / (1 + (k('cilia') + k('legs')) * 0.15 + k('sting') * 0.25),
      burn: 0.85 + g.parts.length * 0.035 + (k('cilia') + k('legs')) * 0.05
    };
    if (stage >= 2) { st.speed = st.speed * 0.72 + k('legs') * 26; st.turn = 3 + Math.min(2, k('legs') * 0.6) - k('spines') * 0.2 - k('horn') * 0.4; }
    if (plan === 'crawler') { st.speed += 22; st.armor += 0.1; st.turn += 0.3; st.bite += 1; st.burn += 0.15; }
    else if (plan === 'snail') { st.speed *= 0.85; st.hp *= 1.2; st.armor += 0.08; st.turn -= 0.6; st.regen *= 1.5; st.burn *= 0.5; }   // snails idle on very little food
    else if (plan === 'flatworm') { st.speed += k('cilia') * 15 * 0.28; st.turn += 1.2; st.regen *= 3; st.sense += 25; }
    st.armor = Math.min(0.6, st.armor); st.turn = Math.max(1.4, st.turn);
    st.speed = Math.max(40, st.speed);
    st.hp = Math.round(st.hp); st.bite = Math.round(st.bite * 10) / 10;
    return st;
  };
  const pct = (x) => Math.round(x * 100) + '%';
  S.statLines = (st) => [['speed', Math.round(st.speed)], ['health', st.hp], ['bite', st.bite], ['armour', pct(st.armor)], ['senses', st.sense], ['charm', st.charm], ['spines', st.thorns], ['poison', st.poison],
    ['heals', pct(st.regen)], ['noticed at', pct(st.seen)], ['diet', st.meat ? (st.graze < 1 ? 'meat, some plants' : 'meat + plants') : st.graze > 1 ? 'bacteria ×2' : 'bacteria']];
  /** Stat lines where a bigger number is worse (the editor colours them the other way). */
  S.WORSE_UP = { 'noticed at': 1 };

  /** Nature's roll at hatching: one change nobody chose. Returns { text, tone: 'good' | 'bad' | 'odd' }. */
  S.mutate = function (g, stage) {
    const body = g.parts.filter((p) => S.PARTS[p].slot === 'body');
    const options = [
      { w: 3, ok: () => body.length > 0, run: () => { const p = S.pick(body); if (!S.canAdd(g, p, stage || 1)) return null; g.parts.push(p); return { text: 'A copying slip: a second ' + S.PARTS[p].name.toLowerCase() + ', free.', tone: 'good', part: p }; } },
      { w: 2, ok: () => g.parts.length > 1, run: () => { const i = S.ri(0, g.parts.length - 1), p = g.parts[i]; g.parts.splice(i, 1); return { text: 'A gene broke: the ' + S.PARTS[p].name.toLowerCase() + ' did not grow. Its nerve cell stays, wired to nothing useful.', tone: 'bad' }; } },
      { w: 2, ok: () => g.segs < 12, run: () => { g.segs++; return { text: 'One more segment. Longer, tougher.', tone: 'good' }; } },
      { w: 1, ok: () => g.segs > 5, run: () => { g.segs--; return { text: 'One segment fewer. Shorter, nimbler.', tone: 'odd' }; } },
      { w: 2, ok: () => true, run: () => { const d = S.pick([-50, -30, 30, 50]); g.hue = (g.hue + d + 360) % 360; return { text: 'A pigment drifted ' + (d > 0 ? 'warmer' : 'cooler') + '. Purely cosmetic. Probably.', tone: 'odd' }; } },
      { w: 1, ok: () => true, run: () => { const p = S.pick(S.PATTERNS.filter((x) => x !== g.pattern)); g.pattern = p; return { text: 'A new skin: ' + p + '.', tone: 'odd' }; } },
      { w: 1, ok: () => g.girth < 8, run: () => { g.girth++; return { text: 'Thicker-bodied: more health, a harder bite, a little slower.', tone: 'good' }; } },
      { w: 3, ok: () => !!g.conn, run: () => { const c = S.addCell(g, 'a spare', null); return { text: 'A new nerve cell, ' + c.name + ', grew between ' + c.pre + ' and ' + c.post + '. Watch the brain panel for it.', tone: 'odd' }; } },
      { w: 3, ok: () => !!g.conn, run: () => {
        const c = g.conn, sense = ['ASHL', 'ASHR', 'ADFL', 'AWCL', 'ASKR', 'FLPL', 'PLML', 'ALMR'], targets = ['AVAL', 'AVAR', 'AVBL', 'AVBR', 'AIYL', 'AIZR', 'RIML', 'PVCL'];
        const pre = S.pick(sense), post = S.pick(targets), w = S.pick([-1, 1]) * S.ri(6, 22);
        if (c.index[pre] === undefined || c.index[post] === undefined) return null;
        c.addSynapse(pre, post, w); return { text: 'A new wire: ' + pre + ' (' + GL.words(pre) + ') now ' + (w > 0 ? 'excites' : 'inhibits') + ' ' + post + ' (' + GL.words(post) + ').', tone: 'odd' };
      } }
    ];
    for (let tries = 0; tries < 12; tries++) {
      const live = options.filter((o) => o.ok()), tot = live.reduce((s, o) => s + o.w, 0);
      let r = Math.random() * tot, o = live[0];
      for (const x of live) { r -= x.w; if (r <= 0) { o = x; break; } }
      const res = o.run(); if (res) return res;
    }
    return { text: 'Nothing changed this time.', tone: 'odd' };
  };

  // ─────────────────────────────── the creature ───────────────────────────────
  class Creature {
    constructor(g, x, y, o) {
      o = o || {};
      this.g = g; this.x = x; this.y = y; this.h = o.h != null ? o.h : S.rr(-Math.PI, Math.PI);
      this.v = 0; this.phase = S.rr(0, 6); this.scale = o.scale || 1; this.stage = o.stage || 1;
      this.kind = o.kind || 'npc'; this.team = o.team || 0; this.cd = 0; this.flash = 0; this.poison = 0; this.biteAnim = 0; this.singing = 0; this.hide = 0; this.hideCd = 0;
      this.dead = false; this.spine = []; this.age = 0;
      this.rebuild();
      this.hp = this.st.hp;
    }
    rebuild() {
      const g = this.g; this.st = S.statsOf(g, this.stage); this.plan = g.plan || 'worm';
      this.r = g.girth * this.scale; this.n = (this.plan === 'snail' ? Math.min(g.segs, 6) : g.segs) * 2 + 2; this.gap = this.r * 0.62;
      const s = this.spine;
      while (s.length < this.n) { const last = s[s.length - 1] || { x: this.x, y: this.y }; s.push({ x: last.x - Math.cos(this.h) * this.gap, y: last.y - Math.sin(this.h) * this.gap }); }
      s.length = this.n;
      if (this.hp > this.st.hp) this.hp = this.st.hp;
    }
    get length() { return this.n * this.gap; }
    /** ang: the direction it wants (null keeps its heading). thr: -1..1, negative backs up. */
    steer(dt, ang, thr) {
      if (ang != null) { const d = S.wrap(ang - this.h), m = this.st.turn * dt * (thr < 0 ? 0.6 : 1); this.h += S.clamp(d, -m, m); }
      const slow = this.poison > 0 ? 0.8 : 1;
      const target = this.hide > 0 ? 0 : this.st.speed * S.clamp(thr, -0.5, 1) * slow * (this.boost > 0 ? 1.8 : 1);
      this.v += (target - this.v) * Math.min(1, dt * 5);
    }
    physics(dt) {
      this.age += dt;
      const legs = this.st.legs, A = ({ crawler: 0.1, snail: 0.04, flatworm: 0.15 })[this.plan] || (legs ? 0.18 : 0.62), sp = Math.abs(this.v) / Math.max(1, this.st.speed);
      this.phase += dt * (2 + sp * 9);
      const dir = this.h + Math.sin(this.phase) * A * Math.min(1, sp + 0.1);
      this.x += Math.cos(dir) * this.v * dt; this.y += Math.sin(dir) * this.v * dt;
      const s = this.spine; s[0].x = this.x; s[0].y = this.y;
      for (let i = 1; i < s.length; i++) {
        const dx = s[i].x - s[i - 1].x, dy = s[i].y - s[i - 1].y, d = Math.hypot(dx, dy) || 1;
        if (this.v < 0 && i === 1) { s[i].x = s[0].x - Math.cos(this.h) * this.gap; s[i].y = s[0].y - Math.sin(this.h) * this.gap; continue; }
        s[i].x = s[i - 1].x + (dx / d) * this.gap; s[i].y = s[i - 1].y + (dy / d) * this.gap;
      }
      if (this.cd > 0) this.cd -= dt;
      if (this.flash > 0) this.flash -= dt;
      if (this.biteAnim > 0) this.biteAnim -= dt * 4;
      if (this.singing > 0) this.singing -= dt;
      if (this.boost > 0) this.boost -= dt;
      if (this.hide > 0) this.hide -= dt;
      if (this.hideCd > 0) this.hideCd -= dt;
      if (this.poison > 0) { this.poison -= dt; this.hp -= dt * 2.2; }
    }
    mouth() { return { x: this.x + Math.cos(this.h) * this.r * 1.1, y: this.y + Math.sin(this.h) * this.r * 1.1 }; }
    /** The index of the body point nearest (px, py) when within reach, or -1. */
    touches(px, py, reach) {
      let best = -1, bd = 1e9;
      for (let i = 0; i < this.spine.length; i += 2) { const p = this.spine[i], d = Math.hypot(p.x - px, p.y - py); if (d < bd) { bd = d; best = i; } }
      return bd < this.r * 1.05 + reach ? best : -1;
    }
    teleport(x, y) { this.x = x; this.y = y; this.v = 0; for (const p of this.spine) { p.x = x; p.y = y; } this.spine.length = 0; this.rebuild(); }

    // ── drawing ──
    radiusAt(u) {
      const r = this.r;
      switch (this.plan) {
        case 'crawler': return r * (u < 0.08 ? 0.75 + 3 * u : 1 - 0.3 * u);
        case 'snail': return r * (this.hide > 0 ? 0.45 : 1) * (u < 0.15 ? 0.8 + u * 1.3 : 1 - 0.55 * Math.pow((u - 0.15) / 0.85, 1.5));
        case 'flatworm': return r * 1.3 * (u < 0.12 ? 0.75 + 2 * u : 1 - 0.7 * Math.pow((u - 0.12) / 0.88, 1.6));
        default: return r * (u < 0.18 ? 0.86 + 0.14 * (u / 0.18) : 1 - 0.62 * Math.pow((u - 0.18) / 0.82, 1.25));
      }
    }
    draw(ctx, t, o) {
      o = o || {};
      const g = this.g, s = this.spine, n = s.length, hue = g.hue, alpha = o.alpha == null ? 1 : o.alpha;
      const R = []; for (let i = 0; i < n; i++) R.push(this.radiusAt(i / (n - 1)));
      ctx.save(); ctx.globalAlpha = alpha;
      // halo: dark-field light scattering off the cuticle
      if (!o.flat) {
        ctx.globalCompositeOperation = 'lighter';
        const glow = 0.06 + (S.count(g, 'glow') ? 0.05 : 0);
        ctx.fillStyle = S.hsl(hue, 90, 60, glow);
        for (let i = 0; i < n; i += 2) { ctx.beginPath(); ctx.arc(s[i].x, s[i].y, R[i] * 2.3, 0, 6.283); ctx.fill(); }
        ctx.globalCompositeOperation = 'source-over';
      }
      this.drawPlan(ctx, t, R, 'under');
      this.drawParts(ctx, t, R, 'under');
      // outline then fill: the outline only shows outside the union of circles
      ctx.fillStyle = this.flash > 0 ? '#ff5d73' : S.hsl(hue, 55, o.flat ? 25 : 10, 1);
      for (let i = n - 1; i >= 0; i--) { ctx.beginPath(); ctx.arc(s[i].x, s[i].y, R[i] + Math.max(0.8, this.r * 0.16), 0, 6.283); ctx.fill(); }
      const pat = g.pattern;
      for (let i = n - 1; i >= 0; i--) {
        const u = i / (n - 1); let l = 62 - u * 16, sat = 72, h = hue, a = 1;
        if (pat === 'glass') { a = 0.55; l = 70 - u * 10; sat = 55; }
        else if (pat === 'stripes' && Math.floor(i / 2) % 2) h = g.hue2;
        else if (pat === 'bands' && i % 4 === 2) l -= 26;
        ctx.fillStyle = S.hsl(h, sat, l, a);
        ctx.beginPath(); ctx.arc(s[i].x, s[i].y, R[i], 0, 6.283); ctx.fill();
      }
      if (pat === 'glass') { // the gut: dark-field shows a nematode's insides
        ctx.strokeStyle = S.hsl(g.hue2, 70, 62, 0.75); ctx.lineWidth = this.r * 0.32; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(s[1].x, s[1].y); for (let i = 2; i < n - 2; i++) ctx.lineTo(s[i].x, s[i].y); ctx.stroke();
        ctx.fillStyle = S.hsl(g.hue2, 80, 75, 0.9); ctx.beginPath(); ctx.arc(s[1].x, s[1].y, this.r * 0.32, 0, 6.283); ctx.fill();
      }
      if (pat === 'spots') {
        ctx.fillStyle = S.hsl(g.hue2, 80, 70, 0.95);
        for (let i = 2; i < n - 2; i += 3) { const nx = this.normal(i); const side = i % 2 ? 1 : -1; ctx.beginPath(); ctx.arc(s[i].x + nx.x * R[i] * 0.45 * side, s[i].y + nx.y * R[i] * 0.45 * side, R[i] * 0.28, 0, 6.283); ctx.fill(); }
      }
      // a highlight down one flank
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      for (let i = 0; i < n - 2; i += 2) { const nx = this.normal(i); ctx.beginPath(); ctx.arc(s[i].x + nx.x * R[i] * 0.4, s[i].y + nx.y * R[i] * 0.4, R[i] * 0.32, 0, 6.283); ctx.fill(); }
      this.drawParts(ctx, t, R, 'over');
      this.drawPlan(ctx, t, R, 'over');
      if (this.poison > 0) { ctx.fillStyle = 'rgba(140,255,120,0.5)'; for (let i = 0; i < 3; i++) { const p = s[S.ri(0, n - 1)]; ctx.beginPath(); ctx.arc(p.x + S.rr(-4, 4), p.y + S.rr(-4, 4), 1.5 * this.scale, 0, 6.283); ctx.fill(); } }
      ctx.restore();
    }
    dirAt(i) { const s = this.spine, a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)]; return Math.atan2(a.y - b.y, a.x - b.x) || this.h; }
    normal(i) { const d = this.dirAt(i); return { x: -Math.sin(d), y: Math.cos(d) }; }
    /** Where each part sits: head parts at the front, tail parts at the end, body parts spread down the trunk. */
    partSpots() {
      const g = this.g, n = this.spine.length, body = g.parts.filter((p) => S.PARTS[p].slot === 'body'), out = [];
      let eyes = 0, bi = 0;
      for (const p of g.parts) {
        const slot = S.PARTS[p].slot;
        if (slot === 'head') out.push({ p, i: p === 'song' ? 2 : 0, side: p === 'eye' ? (eyes++ ? -1 : 1) : 0, k: eyes });
        else if (slot === 'tail') out.push({ p, i: n - 1, side: 0 });
        else { const u = 0.22 + ((bi + 0.5) / body.length) * 0.56; out.push({ p, i: Math.round(u * (n - 1)), side: 0, k: bi++ }); }
      }
      return out;
    }
    /** What the body plan adds: a crawler's legs, plates and feelers; a snail's coil and eye-stalks; a flatworm's
     *  ear-flaps, beating fringe and crossed eyes. */
    drawPlan(ctx, t, R, layer) {
      const s = this.spine, n = s.length, r = this.r, g = this.g, dark = S.hsl(g.hue, 50, 18);
      if (this.plan === 'worm') return;
      ctx.lineCap = 'round';
      const at = (i) => { const a = this.dirAt(i); return { P: s[i], a, nx: -Math.sin(a), ny: Math.cos(a), cx: Math.cos(a), cy: Math.sin(a), R: R[i] }; };
      if (this.plan === 'crawler') {
        if (layer === 'under') {
          ctx.strokeStyle = dark; ctx.lineWidth = Math.max(0.7, r * 0.18);
          for (let i = 2, k = 0; i < n - 1; i += 2, k++) {
            const q = at(i);
            for (const sd of [-1, 1]) {
              const sw = Math.sin(this.phase * 2.4 + k * 1.1 + (sd > 0 ? 0 : Math.PI)) * 0.5;
              const hx = q.P.x + q.nx * sd * q.R * 0.7, hy = q.P.y + q.ny * sd * q.R * 0.7;
              const kx = hx + q.nx * sd * r * 1.1 + q.cx * r * sw, ky = hy + q.ny * sd * r * 1.1 + q.cy * r * sw;
              ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(kx, ky); ctx.lineTo(kx + q.nx * sd * r * 0.4 - q.cx * r * 0.5, ky + q.ny * sd * r * 0.4 - q.cy * r * 0.5); ctx.stroke();
            }
          }
        } else {
          ctx.strokeStyle = S.hsl(g.hue, 45, 22, 0.7); ctx.lineWidth = Math.max(0.6, r * 0.14);
          for (let i = 2; i < n - 1; i += 2) { const q = at(i); ctx.beginPath(); ctx.moveTo(q.P.x + q.nx * q.R * 0.95, q.P.y + q.ny * q.R * 0.95); ctx.lineTo(q.P.x - q.nx * q.R * 0.95, q.P.y - q.ny * q.R * 0.95); ctx.stroke(); }
          const h = at(0), sw = Math.sin(t * 3 + this.phase) * 0.2;
          ctx.strokeStyle = dark; ctx.lineWidth = Math.max(0.6, r * 0.12);
          for (const sd of [-1, 1]) {
            const a1 = h.a + sd * (0.5 + sw);
            ctx.beginPath(); ctx.moveTo(h.P.x + h.cx * h.R * 0.6, h.P.y + h.cy * h.R * 0.6);
            ctx.quadraticCurveTo(h.P.x + Math.cos(a1) * r * 2, h.P.y + Math.sin(a1) * r * 2, h.P.x + Math.cos(h.a + sd * 0.9) * r * 3.4, h.P.y + Math.sin(h.a + sd * 0.9) * r * 3.4); ctx.stroke();
          }
        }
      } else if (this.plan === 'snail') {
        if (layer !== 'over') return;
        const h = at(0);
        if (!(this.hide > 0)) {
          ctx.strokeStyle = S.hsl(g.hue, 40, 55); ctx.lineWidth = Math.max(0.7, r * 0.16);
          for (const sd of [-1, 1]) {
            const a1 = h.a + sd * (0.45 + Math.sin(t * 2 + sd) * 0.08), ex = h.P.x + Math.cos(a1) * r * 2.1, ey = h.P.y + Math.sin(a1) * r * 2.1;
            ctx.beginPath(); ctx.moveTo(h.P.x, h.P.y); ctx.lineTo(ex, ey); ctx.stroke();
            ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(ex, ey, Math.max(0.8, r * 0.22), 0, 6.283); ctx.fill();
          }
        }
        const q = at(Math.round(0.42 * (n - 1))), sr = r * (1.9 + 0.3 * S.count(g, 'shell'));
        ctx.save(); ctx.translate(q.P.x, q.P.y); ctx.rotate(q.a);
        ctx.fillStyle = S.hsl(g.hue2, 40, 42); ctx.beginPath(); ctx.arc(0, 0, sr, 0, 6.283); ctx.fill();
        ctx.strokeStyle = S.hsl(g.hue2, 45, 75, 0.9); ctx.lineWidth = Math.max(0.6, sr * 0.09); ctx.beginPath();
        for (let k = 0; k <= 60; k++) { const a = k / 60 * 12.57, rr = sr * (0.95 - k / 60 * 0.85); const x = Math.cos(a) * rr, y = Math.sin(a) * rr; if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
        ctx.stroke();
        ctx.strokeStyle = S.hsl(g.hue2, 40, 20, 0.8); ctx.lineWidth = Math.max(0.6, sr * 0.06); ctx.beginPath(); ctx.arc(0, 0, sr, 0, 6.283); ctx.stroke();
        ctx.restore();
      } else if (this.plan === 'flatworm') {
        const h = at(1);
        if (layer === 'under') {
          ctx.fillStyle = S.hsl(g.hue, 55, 45, 0.9);
          for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(h.P.x + h.nx * sd * h.R * 0.6 + h.cx * h.R * 0.3, h.P.y + h.ny * sd * h.R * 0.6 + h.cy * h.R * 0.3); ctx.lineTo(h.P.x + h.nx * sd * h.R * 1.55 + h.cx * h.R * 0.5, h.P.y + h.ny * sd * h.R * 1.55 + h.cy * h.R * 0.5); ctx.lineTo(h.P.x + h.nx * sd * h.R * 0.8 - h.cx * h.R * 0.5, h.P.y + h.ny * sd * h.R * 0.8 - h.cy * h.R * 0.5); ctx.closePath(); ctx.fill(); }
          ctx.strokeStyle = S.hsl(g.hue, 70, 80, 0.35); ctx.lineWidth = Math.max(0.4, r * 0.06);
          for (let i = 1; i < n - 1; i++) { const q = at(i), w = Math.sin(t * 16 + i) * 0.25; for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(q.P.x + q.nx * sd * q.R, q.P.y + q.ny * sd * q.R); ctx.lineTo(q.P.x + q.nx * sd * q.R * (1.25 + w), q.P.y + q.ny * sd * q.R * (1.25 + w)); ctx.stroke(); } }
        } else {
          for (const sd of [-1, 1]) {
            const ex = h.P.x + h.nx * sd * h.R * 0.3 + h.cx * h.R * 0.2, ey = h.P.y + h.ny * sd * h.R * 0.3 + h.cy * h.R * 0.2;
            ctx.fillStyle = '#f4f0e6'; ctx.beginPath(); ctx.arc(ex, ey, h.R * 0.24, 0, 6.283); ctx.fill();
            ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(ex - h.nx * sd * h.R * 0.08, ey - h.ny * sd * h.R * 0.08, h.R * 0.13, 0, 6.283); ctx.fill();
          }
        }
      }
    }
    drawParts(ctx, t, R, layer) {
      const s = this.spine, hue = this.g.hue, r = this.r, bone = S.hsl(hue, 25, 88), dark = S.hsl(hue, 50, 18);
      for (const sp of this.partSpots()) {
        const P = s[sp.i], a = this.dirAt(sp.i), nx = -Math.sin(a), ny = Math.cos(a), cx = Math.cos(a), cy = Math.sin(a), Ri = R[sp.i];
        ctx.lineCap = 'round';
        switch (sp.p) {
          case 'jaws': if (layer !== 'over') break; {
            const open = 0.35 + Math.max(0, this.biteAnim) * 0.6 + Math.sin(t * 3 + this.phase) * 0.05;
            ctx.strokeStyle = bone; ctx.lineWidth = Math.max(1.2, r * 0.32);
            for (const sd of [-1, 1]) {
              const bx = P.x + cx * Ri * 0.6 + nx * sd * Ri * 0.5, by = P.y + cy * Ri * 0.6 + ny * sd * Ri * 0.5;
              const ang = a + sd * open;
              ctx.beginPath(); ctx.moveTo(bx, by);
              ctx.quadraticCurveTo(bx + Math.cos(ang) * r * 1.3, by + Math.sin(ang) * r * 1.3, bx + Math.cos(a - sd * 0.5) * r * 1.5 + nx * sd * -r * 0.2, by + Math.sin(a - sd * 0.5) * r * 1.5 + ny * sd * -r * 0.2);
              ctx.stroke();
            }
          } break;
          case 'filter': if (layer !== 'under') break;
            ctx.strokeStyle = S.hsl(this.g.hue2, 80, 75, 0.8); ctx.lineWidth = Math.max(0.6, r * 0.1);
            for (let k = -3; k <= 3; k++) { const ang = a + k * 0.28 + Math.sin(t * 9 + k) * 0.1; ctx.beginPath(); ctx.moveTo(P.x + cx * Ri * 0.7, P.y + cy * Ri * 0.7); ctx.lineTo(P.x + Math.cos(ang) * r * 1.9, P.y + Math.sin(ang) * r * 1.9); ctx.stroke(); }
            break;
          case 'eye': if (layer !== 'over') break; {
            const ex = P.x + cx * Ri * 0.25 + nx * sp.side * Ri * 0.55, ey = P.y + cy * Ri * 0.25 + ny * sp.side * Ri * 0.55;
            ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex, ey, Ri * 0.38, 0, 6.283); ctx.fill();
            ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(ex + cx * Ri * 0.12, ey + cy * Ri * 0.12, Ri * 0.2, 0, 6.283); ctx.fill();
          } break;
          case 'cilia': if (layer !== 'under') break;
            ctx.strokeStyle = S.hsl(hue, 70, 78, 0.75); ctx.lineWidth = Math.max(0.5, r * 0.09);
            for (let k = -2; k <= 2; k++) {
              const q = s[S.clamp(sp.i + k, 0, s.length - 1)];
              for (const sd of [-1, 1]) { const w = Math.sin(t * 14 + k + sp.i) * 0.5; const ang = a + sd * (Math.PI / 2 + 0.3 + w * sd); ctx.beginPath(); ctx.moveTo(q.x + nx * sd * Ri * 0.8, q.y + ny * sd * Ri * 0.8); ctx.lineTo(q.x + Math.cos(ang) * Ri * 2.1, q.y + Math.sin(ang) * Ri * 2.1); ctx.stroke(); }
            }
            break;
          case 'spines': if (layer !== 'under') break;
            ctx.fillStyle = bone;
            for (const k of [-1, 1]) {
              const q = s[S.clamp(sp.i + k, 0, s.length - 1)];
              for (const sd of [-1, 1]) {
                const bx = q.x + nx * sd * Ri * 0.7, by = q.y + ny * sd * Ri * 0.7, ang = a + sd * 2.1;
                ctx.beginPath(); ctx.moveTo(bx + cx * Ri * 0.35, by + cy * Ri * 0.35); ctx.lineTo(bx - cx * Ri * 0.35, by - cy * Ri * 0.35); ctx.lineTo(bx + Math.cos(ang) * Ri * 1.5, by + Math.sin(ang) * Ri * 1.5); ctx.closePath(); ctx.fill();
              }
            }
            break;
          case 'shell': if (layer !== 'over' || this.plan === 'snail') break;   // a snail's plates thicken its coil instead
            ctx.fillStyle = S.hsl(this.g.hue2, 35, 38, 0.92); ctx.strokeStyle = S.hsl(this.g.hue2, 40, 70, 0.8); ctx.lineWidth = Math.max(0.6, r * 0.12);
            ctx.save(); ctx.translate(P.x, P.y); ctx.rotate(a); ctx.beginPath(); ctx.ellipse(0, 0, Ri * 1.5, Ri * 1.08, 0, 0, 6.283); ctx.fill(); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(-Ri * 1.2, 0); ctx.lineTo(Ri * 1.2, 0); ctx.stroke(); ctx.restore();
            break;
          case 'glow': if (layer !== 'over') break; {
            const pulse = 0.75 + Math.sin(t * 4 + this.phase) * 0.25;
            ctx.save(); ctx.globalCompositeOperation = 'lighter';
            const gr = ctx.createRadialGradient(P.x, P.y, 0, P.x, P.y, r * 3.2 * pulse);
            gr.addColorStop(0, S.hsl(this.g.hue2, 100, 80, 0.9)); gr.addColorStop(1, S.hsl(this.g.hue2, 100, 60, 0));
            ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(P.x, P.y, r * 3.2 * pulse, 0, 6.283); ctx.fill(); ctx.restore();
            ctx.fillStyle = S.hsl(this.g.hue2, 100, 85); ctx.beginPath(); ctx.arc(P.x, P.y, r * 0.55, 0, 6.283); ctx.fill();
          } break;
          case 'sting': if (layer !== 'under') break;
            ctx.strokeStyle = S.hsl(300, 40, 80); ctx.lineWidth = Math.max(1, r * 0.3);
            ctx.beginPath(); ctx.moveTo(P.x, P.y);
            ctx.quadraticCurveTo(P.x - cx * r * 2.2, P.y - cy * r * 2.2, P.x - cx * r * 1.6 + nx * r * 1.3, P.y - cy * r * 1.6 + ny * r * 1.3); ctx.stroke();
            break;
          case 'legs': if (layer !== 'under') break;
            ctx.strokeStyle = dark; ctx.lineWidth = Math.max(1, r * 0.28);
            for (const sd of [-1, 1]) {
              const sw = Math.sin(this.phase * 2 + sp.k * 1.7 + (sd > 0 ? 0 : Math.PI)) * 0.6;
              const hx = P.x + nx * sd * Ri * 0.6, hy = P.y + ny * sd * Ri * 0.6;
              const kx = hx + nx * sd * r * 1.4 + cx * r * sw, ky = hy + ny * sd * r * 1.4 + cy * r * sw;
              const fx = kx + nx * sd * r * 0.6 + cx * r * (sw - 0.6), fy = ky + ny * sd * r * 0.6 + cy * r * (sw - 0.6);
              ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
            }
            break;
          case 'song': if (layer !== 'over') break; {
            const inflate = this.singing > 0 ? 1 + Math.sin(t * 20) * 0.25 : 0.6;
            ctx.fillStyle = S.hsl(this.g.hue2, 70, 70, 0.7); ctx.beginPath(); ctx.arc(P.x + nx * Ri * 0.6, P.y + ny * Ri * 0.6, Ri * 0.75 * inflate, 0, 6.283); ctx.fill();
          } break;
          case 'horn': if (layer !== 'over') break;
            ctx.fillStyle = bone; ctx.beginPath();
            ctx.moveTo(P.x + nx * Ri * 0.45, P.y + ny * Ri * 0.45); ctx.lineTo(P.x - nx * Ri * 0.45, P.y - ny * Ri * 0.45); ctx.lineTo(P.x + cx * r * 2.3, P.y + cy * r * 2.3); ctx.closePath(); ctx.fill();
            break;
        }
      }
    }
  }
  S.Creature = Creature;

  /** A random species for the world to hold: a body plan and a few parts, no brain. */
  S.randomGenome = function (o) {
    o = o || {};
    const stage = o.stage || 1, budget = o.parts != null ? o.parts : S.ri(1, 4);
    const g = S.makeGenome({ hue: o.hue, segs: o.segs || S.ri(5, 10), girth: o.girth || S.ri(4, 7), parts: [], pattern: S.pick(S.PATTERNS), plan: o.plan });
    if (o.jaws && S.canAdd(g, 'jaws', stage)) g.parts.push('jaws');
    S.fillParts(g, budget, stage);
    g.name = S.speciesName(g);
    return g;
  };
  /** Add random parts that fit (slots, exclusions, the plan) until the body carries n, or nothing more fits. */
  S.fillParts = function (g, n, stage) {
    for (let i = 0; i < 40 && g.parts.length < n; i++) { const p = S.pick(S.PART_ORDER); if (S.canAdd(g, p, stage)) g.parts.push(p); }
    return g;
  };

  /** A portrait of a genome, curled in a small canvas: species lists and the editor use it. */
  S.portrait = function (cv, g, stage) {
    const ctx = cv.getContext('2d'), dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth || cv.width, h = cv.clientHeight || cv.height;
    cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    const c = new Creature(g, 0, 0, { h: 0, stage: stage || 1 });
    const sc = Math.min(w / (c.length * 0.85 + c.r * 7), h / (c.r * 7));   // fill a wide frame as well as a square one
    c.spine.forEach((p, i) => { const u = i / (c.n - 1); p.x = (0.5 - u) * c.length * 0.8; p.y = Math.sin(u * 4) * c.r * 1.2; });
    c.x = c.spine[0].x; c.y = c.spine[0].y; c.h = Math.atan2(c.spine[0].y - c.spine[1].y, c.spine[0].x - c.spine[1].x);
    ctx.translate(w / 2, h / 2); ctx.scale(sc, sc); c.draw(ctx, 0, { flat: true });
  };
})(SQ);

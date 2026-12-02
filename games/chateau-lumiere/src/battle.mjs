// A fight, Final Fantasy style (SCOPE.md §5): she stands on the right, the creatures on the left. On her turn the
// command window offers Magic (the spellbook), Étoile (once a fight, if she has been groomed), Items (free: no turn
// lost) and Run. Every spell is a Rocket School question: a right answer casts it (answered in the first third of the
// time: Brilliant!, half as much again), a wrong answer, or the clock running out, shows the right answer and its
// explanation while the next creature strikes.
//
// Round 4 (the spellbook, data.mjs SPELLS / ABILITIES): spells of different kinds (a bolt, a shield, a heal, a splash
// of paint, two questions in a row, a chain of stars she can stop when she likes), each learnt and strengthened in a
// mini-game; right answers in a row build a streak; every creature has a weak spot (an element), secret until a hit
// finds it or a Colour Splash shows it; a strong creature sometimes gathers darkness (a wrong answer then hurts
// double); Twirl (a timed tap) dodges a strike; a tin soldier or a bubble takes one.
// Ends with 'won' (every creature freed), 'ko' (her health at 0) or 'ran'.
import * as THREE from 'three';
import { makeCreature } from './creatures.mjs';
import { makePegasus, makeSoldier } from './friends.mjs';
import { applyLook } from './pony.mjs';
import { ask, record } from './school/school.mjs';
import { CREATURE_NAMES, DEPTHS, BONK, BRILLIANT, ITEMS, hitFor, SPELLS, ABILITIES, ELEMENTS, WEAK, WEAKNESS, STREAK_STEP, STREAK_MAX, GATHER_DEPTH, GATHER, levelOf, etoileReady } from './data.mjs';
import { sfx } from './audio.mjs';

const $ = (s) => document.querySelector(s);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const LETTERS = ['A', 'B', 'C', 'D'];
// The staff bonk: no magic left, so the staff itself, at a share of a Sparkle.
const BONK_SPELL = { id: 'bonk', name: 'Staff bonk', icon: '🪄', cost: 0, kind: 'bolt', element: null, power: [BONK, BONK, BONK, BONK] };
// What each element's bolt looks like.
const LOOKS = {
  light: { colour: 0xc9a6ff, trail: [0xffffff, 0xffd6f6, 0xb9a3ff] },
  fire: { colour: 0xff8a3a, trail: [0xffe28a, 0xff9a3a, 0xff4a1a], size: 0.2 },
  moon: { colour: 0xcfe0ff, trail: [0xffffff, 0xd8e8ff, 0x9fb8ff], size: 0.3 },
  star: { colour: 0xffe28a, trail: [0xffffff, 0xffe28a, 0xfff2c0], size: 0.18 },
  none: { colour: 0xffd6a0, trail: [0xffd6a0, 0xffffff], size: 0.1 },
  paint: { colour: 0xff7ac8, trail: [0xff5f8a, 0xffd23a, 0x5ad0ff, 0x8a5aff, 0x5adf8a], size: 0.2 }
};

export class Battle {
  // game: the page (camera moves, the heroine's numbers, the bag, the chooser, settings); room: data.mjs ROOMS row.
  constructor(game, place, room) {
    this.game = game;
    this.place = place;
    this.room = room;
    this.hero = game.hero;
    this.fx = game.fx;
    this.foes = [];
    this.over = false;
    this.target = 0;
    this.question = null;
    this.paused = false;
    // Round 4's state for this fight.
    this.streak = 0; // right answers in a row
    this.shield = 0; // hits the bubble will still stop
    this.guard = 0; // tin soldiers standing in front of her
    this.wise = false; // the next question has two answers taken away
    this.sparks = false; // the next spell hits every creature
    this.turn = 0;
    this.gather = null; // the creature gathering darkness, if one is
    this.etoileUsed = false;
    this.spell = null; // the spell being cast
    this.links = 0; // stars fallen so far in a Starfall
    this.first = null; // a Moonbeam's first answer, waiting for its second
  }

  get stats() {
    return this.game.stats();
  }
  get save() {
    return this.game.save;
  }
  level(id) {
    const sp = SPELLS.find((s) => s.id === id) ?? ABILITIES.find((s) => s.id === id);
    return sp ? levelOf(sp, this.save) : 0;
  }
  alive() {
    return this.foes.filter((f) => !f.freed);
  }

  async start() {
    const b = this.place.battle;
    const hero = this.hero;
    this.ui = $('#battle');
    this.ui.hidden = false;
    hero.group.position.set(b.hero[0], 0, b.hero[1]);
    const centre = new THREE.Vector3();
    for (const f of b.foes) centre.add(new THREE.Vector3(f[0], 0, f[1]));
    centre.divideScalar(b.foes.length);
    this.centre = centre;
    // Turned by its yaw alone. `lookAt` can store a turn as (π, y, π), and walking only steers `rotation.y`, so after a
    // won fight she walked mirrored, backwards ("still walks backwards … after clearing them", a play-tester, 11-12).
    hero.group.rotation.set(0, Math.atan2(centre.x - b.hero[0], centre.z - b.hero[1]), 0);
    hero.play('Idle_Loop', { fade: 0.2 });
    this.game.camTo(b.camera, b.look, 1.6);
    // The creatures rise out of the dark, one after another.
    const depth = DEPTHS[this.room.depth];
    for (const [i, kind] of this.room.creatures.entries()) {
      const c = makeCreature(kind, { seed: i });
      const spot = b.foes[i] ?? b.foes[0];
      c.group.position.set(spot[0], 0, spot[1]);
      c.group.lookAt(b.hero[0], 0, b.hero[1]);
      this.place.scene.add(c.group);
      this.foes.push({ c, kind, name: this.room.creatures.length > 1 ? `${CREATURE_NAMES[kind]} ${LETTERS[i]}` : CREATURE_NAMES[kind], hp: this.room.hp ?? depth.hp, max: this.room.hp ?? depth.hp, freed: false, painted: 0 });
    }
    this.renderFoes();
    this.renderParty();
    sfx('creature');
    await Promise.all(this.foes.map((f, i) => wait(i * 350).then(() => f.c.wake())));
    const names = [...new Set(this.foes.map((f) => CREATURE_NAMES[f.kind]))];
    // "2 Dust Bunnies", "A Smudge Sprite and a Sulky Sketchbook", "The Locked Diary wakes up!"
    const many = (n) => (/[^aeiou]y$/.test(n) ? `${n.slice(0, -1)}ies` : `${n}s`);
    const one = (n, cap) => (/^The /.test(n) ? n : `${cap ? 'A' : 'a'}${/^[AEIOU]/.test(n) ? 'n' : ''} ${n}`);
    const line = this.foes.length === 1 ? `${one(names[0], true)} wakes up!` : names.length === 1 ? `${this.foes.length} ${many(names[0])} block the way!` : `${one(names[0], true)} and ${one(names[1])} block the way!`;
    await this.banner(line, 1400);
    this.command();
  }

  update(dt) {
    for (const f of this.foes) f.c.update(dt);
    if (this.bubble) {
      this.bubble.position.copy(this.hero.group.position).setY(0.95);
      this.bubble.rotation.y += dt * 0.6;
      this.bubble.material.opacity = 0.2 + Math.sin(performance.now() / 300) * 0.05;
    }
    this.soldier?.update?.(dt, performance.now() / 1000);
    if (this.gather != null) {
      const f = this.foes[this.gather];
      if (f && !f.freed && Math.random() < dt * 14) this.fx.spray(f.c.core.getWorldPosition(new THREE.Vector3()), { n: 2, colour: [0x6a2aff, 0x2a0a5a, 0xff4a9a], speed: 0.6, life: 0.8, size: 0.1, up: 0.6 });
    }
    if (this.question && this.question.limit && !this.paused && !this.question.answered) {
      this.question.left -= dt;
      const left = Math.max(0, this.question.left / this.question.limit);
      const ring = $('#q-moon circle.left');
      if (ring) ring.style.strokeDashoffset = String(113 * (1 - left));
      $('#q-moon').classList.toggle('late', left < 0.25);
      if (this.question.left <= 0) this.answer(-1);
    }
  }

  // ---- the windows ----
  renderFoes() {
    const el = $('#foes');
    el.innerHTML = '';
    const known = this.save.known ?? {};
    this.foes.forEach((f, i) => {
      if (f.freed) return;
      const row = document.createElement('button');
      row.className = `foe${i === this.target ? ' target' : ''}${this.gather === i ? ' gather' : ''}`;
      const weak = known[f.kind] ? `<span class="tag" title="Weak to ${ELEMENTS[known[f.kind]].name}">weak: ${ELEMENTS[known[f.kind]].icon}</span>` : '<span class="tag dim" title="Its weak spot is a secret">weak: ?</span>';
      row.innerHTML = `<span class="name">${f.name}${f.painted ? ' 🎨' : ''}${this.gather === i ? ' 💢' : ''}</span>${weak}<span class="bar"><i style="width:${(100 * f.hp) / f.max}%"></i></span>`;
      row.onclick = () => {
        this.target = i;
        sfx('click');
        this.renderFoes();
      };
      el.appendChild(row);
    });
  }
  renderParty() {
    const s = this.stats, g = this.save;
    const chips = [];
    if (this.streak > 1) chips.push(`<span class="chip-s streak">🔥 ${this.streak} in a row ×${this.streakMult().toFixed(1)}</span>`);
    if (this.shield) chips.push(`<span class="chip-s">🫧 Bubble${this.shield > 1 ? ` ×${this.shield}` : ''}</span>`);
    if (this.guard) chips.push(`<span class="chip-s">💂 Soldier${this.guard > 1 ? ` ×${this.guard}` : ''}</span>`);
    if (this.wise) chips.push('<span class="chip-s">🦉 Wise</span>');
    if (this.sparks) chips.push('<span class="chip-s">🎇 Sparks</span>');
    $('#party').innerHTML = `<div class="who">${escapeHtml(g.name)}</div>
      <div class="meter hp"><b>HP</b><span class="bar"><i style="width:${(100 * g.hp) / s.maxHp}%"></i></span><em>${Math.ceil(g.hp)}/${s.maxHp}</em></div>
      <div class="meter mp"><b>MP</b><span class="bar"><i style="width:${(100 * g.mp) / s.maxMp}%"></i></span><em>${Math.ceil(g.mp)}/${s.maxMp}</em></div>
      ${chips.length ? `<div class="chips-s">${chips.join('')}</div>` : ''}`;
    this.game.renderHud();
  }
  async banner(text, ms = 1200, kind = '') {
    const el = $('#banner');
    el.className = kind;
    el.textContent = text;
    el.hidden = false;
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    await wait(ms);
    el.hidden = true;
  }
  streakMult() {
    return Math.min(STREAK_MAX, 1 + STREAK_STEP * Math.max(0, this.streak - 1));
  }

  // ---- her turn ----
  async command() {
    if (this.over) return;
    if (this.foes[this.target]?.freed) this.target = this.foes.findIndex((f) => !f.freed);
    this.spell = null;
    this.links = 0;
    this.first = null;
    this.turn++;
    // Every third turn, one of the strong creatures gathers darkness (if none is already).
    if (this.room.depth >= GATHER_DEPTH && this.turn % 3 === 0 && this.gather == null) {
      const alive = this.foes.map((f, i) => [f, i]).filter(([f]) => !f.freed);
      const [f, i] = alive[Math.floor(Math.random() * alive.length)];
      this.gather = i;
      sfx('creature');
      this.fx.flash(f.c.core.getWorldPosition(new THREE.Vector3()), 0x8a3aff, 14, 0.6);
      this.renderFoes();
      await this.banner(`${f.name.replace(/^The /, 'the ').replace(/^./, (c) => c.toUpperCase())} gathers darkness!`, 1300, 'dark');
      $('#hint').textContent = 'A wrong answer now hurts double. A Bubble Shield or a tin soldier would help…';
      if (this.over) return;
    } else $('#hint').textContent = this.alive().length > 1 ? 'Tap a creature’s name to aim at it.' : '';
    this.renderFoes();
    const g = this.save;
    const el = $('#commands');
    const items = Object.entries(g.bag).some(([id, n]) => n > 0 && ITEMS[id]);
    const etoile = this.level('etoile') > 0 && !this.etoileUsed;
    const ready = etoile && etoileReady(g);
    el.innerHTML = `<button data-c="magic">✨ Magic <small>${this.known().length > 1 ? 'Open your spellbook' : 'Cast a spell'}</small></button>${etoile ? `<button data-c="etoile" ${ready ? '' : 'disabled'}>🐴 Call Étoile <small>${ready ? 'She swoops on every creature!' : 'Too tired: groom her in the Stables'}</small></button>` : ''}<button data-c="items" ${items ? '' : 'disabled'}>🧪 Items</button><button data-c="run">🏃 Run away</button>`;
    el.hidden = false;
    el.querySelector('[data-c=magic]').onclick = () => (sfx('click'), this.spells());
    el.querySelector('[data-c=etoile]')?.addEventListener('click', () => (sfx('click'), (el.hidden = true), this.callEtoile()));
    el.querySelector('[data-c=items]').onclick = () => (sfx('click'), this.items());
    el.querySelector('[data-c=run]').onclick = () => (sfx('click'), (el.hidden = true), this.end('ran'));
  }

  // The spells she knows.
  known() {
    return SPELLS.filter((sp) => levelOf(sp, this.save) > 0);
  }
  spells() {
    const el = $('#commands');
    const g = this.save;
    const list = this.known();
    const cheapest = Math.min(...list.map((sp) => sp.cost));
    const rows = list.map((sp) => {
      const l = levelOf(sp, g), max = sp.at?.length ?? 0;
      const stars = max ? ` ${'★'.repeat(l)}${'☆'.repeat(max - l)}` : '';
      return `<button data-s="${sp.id}" ${g.mp >= sp.cost ? '' : 'disabled'}><span>${sp.icon} ${sp.name}<span class="lvl">${stars}</span></span><small>${sp.cost} MP · ${escapeHtml(sp.does(l))}</small></button>`;
    });
    if (g.mp < cheapest) rows.unshift(`<button data-s="bonk">🪄 Staff bonk <small>No magic left: a little bonk with your staff</small></button>`);
    el.innerHTML = `<div class="spell-list">${rows.join('')}</div><button data-s="back">↩ Back</button>`;
    el.classList.add('wide');
    el.querySelectorAll('button').forEach((b) => {
      b.onclick = () => {
        sfx('click');
        el.classList.remove('wide');
        if (b.dataset.s === 'back') return this.command();
        this.choose(b.dataset.s);
      };
    });
  }
  // Pick a spell and ask its question (also the drives' way in: `__game.battle.choose('flame')`).
  choose(id) {
    const sp = id === 'bonk' ? BONK_SPELL : SPELLS.find((s) => s.id === id);
    if (!sp || this.save.mp < sp.cost) return false;
    this.spell = sp;
    $('#commands').hidden = true;
    $('#commands').classList.remove('wide');
    this.ask();
    return true;
  }

  items() {
    const el = $('#commands');
    const g = this.save;
    el.innerHTML =
      Object.entries(ITEMS)
        .filter(([id]) => g.bag[id] > 0)
        .map(([id, it]) => `<button data-i="${id}">${it.icon} ${it.name} ×${g.bag[id]}<small>${it.text}</small></button>`)
        .join('') + '<button data-i="back">↩ Back</button>';
    el.querySelectorAll('button').forEach((b) => {
      b.onclick = () => {
        sfx('click');
        const id = b.dataset.i;
        if (id === 'back') return this.command();
        const it = ITEMS[id];
        if (it.fight) {
          g.bag[id]--;
          this.game.persist();
          sfx('potion');
          const at = this.hero.group.position.clone().setY(2.1);
          if (it.fight === 'guard') this.addSoldier();
          if (it.fight === 'wise') (this.wise = true), this.fx.number(at, 'Wise!', 'word');
          if (it.fight === 'sparks') (this.sparks = true), this.fx.number(at, 'Sparks!', 'word'), this.fx.spray(at.clone().setY(1.2), { n: 50, colour: [0xffe28a, 0xffffff, 0xff9a3a], speed: 2, life: 0.8, size: 0.08 });
        } else this.game.useItem(id);
        this.renderParty();
        this.items();
      };
    });
  }

  ask() {
    let q = ask(this.game.chooserFor());
    // A Wise Tonic: only the right answer and one wrong one are left.
    if (this.wise && q.choices.length > 2) {
      const wrong = q.choices.map((c, i) => i).filter((i) => i !== q.answer);
      const keep = [q.answer, wrong[Math.floor(Math.random() * wrong.length)]].sort((a, b) => a - b);
      q = { ...q, choices: keep.map((i) => q.choices[i]), answer: keep.indexOf(q.answer) };
      this.wise = false;
      this.renderParty();
    }
    const limit = this.game.timerSeconds();
    this.question = { q, limit, left: limit, answered: false };
    const el = $('#question');
    el.hidden = false;
    const sp = this.spell, foe = this.foes[this.target];
    const at = sp.kind === 'heal' || sp.kind === 'shield' ? '' : sp.kind === 'chain' || this.sparks ? ' → every creature' : ` → ${foe.name}`;
    const step = sp.kind === 'chain' ? ` · star ${this.links + 1} of ${sp.chain[levelOf(sp, this.save)]}` : sp.kind === 'double' ? ` · question ${this.first ? 2 : 1} of 2` : '';
    $('#q-spell').textContent = `${sp.icon} ${sp.name}${at}${step}`;
    $('#q-prompt').textContent = q.prompt;
    $('#q-moon').hidden = !limit;
    $('#q-moon').classList.remove('late');
    const ring = $('#q-moon circle.left');
    if (ring) ring.style.strokeDashoffset = '0';
    $('#q-explain').hidden = true;
    const box = $('#q-choices');
    box.innerHTML = '';
    q.choices.forEach((c, i) => {
      const b = document.createElement('button');
      b.innerHTML = `<span class="letter">${LETTERS[i]}</span><span>${escapeHtml(c)}</span>`;
      b.onclick = () => this.answer(i);
      box.appendChild(b);
    });
    this.hero.charge = 0.3;
    sfx('charge');
  }

  async answer(i) {
    const Q = this.question;
    if (!Q || Q.answered) return;
    Q.answered = true;
    const right = i === Q.q.answer;
    const spell = this.spell;
    record(Q.q, right);
    const buttons = [...$('#q-choices').children];
    buttons.forEach((b, k) => {
      b.disabled = true;
      if (k === Q.q.answer) b.classList.add('right');
      else if (k === i) b.classList.add('wrong');
    });
    this.game.log?.({ right, prompt: Q.q.prompt });
    if (right) {
      this.streak++;
      const brilliant = Q.limit > 0 && Q.left > (Q.limit * 2) / 3;
      await wait(450);
      $('#question').hidden = true;
      this.question = null;
      const more = await this.cast(brilliant, spell);
      if (more) return; // the spell asks another question itself (a Moonbeam's second, a Starfall's next star)
    } else {
      sfx('wrong');
      const lost = this.streak > 2;
      this.streak = 0;
      $('#q-explain').hidden = false;
      $('#q-explain').innerHTML = `${i < 0 ? 'Time’s up! ' : ''}The answer was <b>${escapeHtml(Q.q.choices[Q.q.answer])}</b>.${Q.q.explain ? ` <span>${escapeHtml(Q.q.explain)}</span>` : ''}`;
      if (spell?.kind === 'double' && this.first) this.fx.number(this.hero.group.position.clone().setY(2.1), 'Fizzle…', 'word');
      if (lost) this.renderParty();
      await wait(900);
      await this.strike();
      // The explanation stays up until the next command, so there is time to read it.
      await wait(600);
      $('#question').hidden = true;
      this.question = null;
    }
    if (!this.over) this.command();
  }

  // A right answer: the spell goes off. Returns true when it has asked another question of its own.
  async cast(brilliant, sp = this.spell) {
    sp ??= SPELLS[0]; // a right answer with no spell chosen (only a test drive can do it): a Sparkle
    const g = this.save, l = Math.max(1, levelOf(sp, g));
    const hero = this.hero;
    if (brilliant) {
      sfx('brilliant');
      this.fx.number(hero.group.position.clone().setY(2.1), 'Brilliant!', 'word');
    }
    if (sp.kind === 'double' && !this.first) {
      // The first of a Moonbeam's two questions: the moon starts to fill, then straight to the second.
      this.first = { brilliant };
      hero.charge = 0.7;
      this.fx.rise(hero.group.position, [0xcfe0ff, 0xffffff], 30);
      await this.banner('Once more!', 800);
      this.ask();
      return true;
    }
    // Magic is spent when a spell goes off (a Starfall's on its first star).
    if (!(sp.kind === 'chain' && this.links > 0)) g.mp = Math.max(0, g.mp - sp.cost);
    this.renderParty();
    if (sp.kind === 'shield') {
      this.shield += sp.hits[l];
      await this.gesture(() => this.showBubble());
      sfx('reward');
    } else if (sp.kind === 'heal') {
      const s = this.stats, hp0 = g.hp;
      g.hp = Math.min(s.maxHp, g.hp + sp.heal[l] * (brilliant ? BRILLIANT : 1));
      await this.gesture(() => {
        this.fx.rise(hero.group.position, [0xff6f9a, 0xffd0e0, 0x5adf8a, 0xffffff], 90);
        this.fx.spray(hero.group.position.clone().setY(0.2), { n: 60, colour: [0xff4f7a, 0xffb3cc, 0x3f9a4a], speed: 1.6, life: 1.2, size: 0.1, up: 1.2 });
      });
      this.fx.number(hero.group.position.clone().setY(2.0), `+${Math.round(g.hp - hp0)}`, 'heal');
      sfx('potion');
    } else if (sp.kind === 'splash') {
      const targets = this.sparks ? this.alive() : [this.foes[this.target]];
      this.sparks = false;
      await this.shoot(targets, LOOKS.paint);
      for (const f of targets) {
        f.painted = Math.max(f.painted, sp.mult[l] * (brilliant ? 1.1 : 1));
        const p = f.c.core.getWorldPosition(new THREE.Vector3());
        this.fx.spray(p, { n: 70, colour: [0xff5f8a, 0xffd23a, 0x5ad0ff, 0x8a5aff, 0x5adf8a], speed: 2.2, life: 1, size: 0.11 });
        this.discover(f, p);
      }
      await Promise.all(targets.map((f) => f.c.hurt()));
    } else if (sp.kind === 'chain') {
      // A Starfall: a star falls on every creature, then she may ask for another.
      this.links++;
      await this.starfall(sp.power * (brilliant ? BRILLIANT : 1));
      const max = sp.chain[l];
      if (!this.over && this.alive().length && this.links < max) {
        $('#commands').innerHTML = `<button data-c="more">🌠 Another star! <small>Star ${this.links + 1} of ${max}. A wrong answer ends it, and they strike.</small></button><button data-c="stop">✋ That’s enough <small>Keep what you’ve done, safely.</small></button>`;
        $('#commands').hidden = false;
        $('#hint').textContent = '';
        await new Promise((res) => {
          $('#commands [data-c=more]').onclick = () => (sfx('click'), ($('#commands').hidden = true), this.ask(), res());
          $('#commands [data-c=stop]').onclick = () => (sfx('click'), res(this.command()));
        });
        return true;
      }
    } else {
      // A bolt (Sparkle, Hearth Flame, the bonk) or the Moonbeam's beam once both are right.
      const mult = sp.power[l] * (brilliant || this.first?.brilliant ? BRILLIANT : 1);
      const targets = this.sparks ? this.alive() : [this.foes[this.target]];
      this.sparks = false;
      const look = LOOKS[sp.element ?? 'none'];
      await this.shoot(targets, brilliant && sp.element === 'light' ? { colour: 0xffe28a, trail: [0xffffff, 0xffe28a, 0xffb3d9], size: 0.24 } : look);
      await Promise.all(targets.map((f) => this.hit(f, mult, sp.element, brilliant)));
    }
    hero.charge = 0;
    hero.play('Idle_Loop', { fade: 0.3 });
    this.game.camBack(0.6);
    this.renderParty();
    return false;
  }

  // Her casting move, then `then()` at the moment the spell leaves the staff.
  async gesture(then) {
    const hero = this.hero;
    hero.charge = 1;
    hero.play('Spell_Simple_Shoot', { once: true, fade: 0.15 });
    await wait(hero.duration('Spell_Simple_Shoot') * 380);
    sfx('cast');
    then?.();
    await wait(500);
    hero.charge = 0;
  }
  // Bolts from her hand to each target.
  async shoot(targets, look) {
    const hero = this.hero;
    this.game.nudge(targets[0].c.group.position, 0.12, 0.6);
    hero.charge = 1;
    hero.play('Spell_Simple_Shoot', { once: true, fade: 0.15 });
    await wait(hero.duration('Spell_Simple_Shoot') * 380);
    const from = hero.bones.leftHand.getWorldPosition(new THREE.Vector3());
    sfx(look === LOOKS.none ? 'zap' : 'cast');
    await Promise.all(targets.map((f, i) => wait(i * 120).then(() => this.fx.bolt(from, f.c.core, { ...look, size: look.size ?? 0.16, time: 0.5 }))));
    hero.charge = 0;
  }
  // Damage on one creature: her staff's power × the spell's, the streak, its weak spot, its paint.
  async hit(foe, mult, element, brilliant = false) {
    if (foe.freed) return;
    let d = this.stats.power * mult * this.streakMult();
    const weak = !!element && WEAKNESS[foe.kind] === element;
    if (weak) d *= WEAK;
    if (foe.painted) d *= foe.painted;
    const dmg = Math.max(1, Math.round(d));
    this.fx.shake(brilliant || weak ? 0.12 : 0.06);
    foe.hp = Math.max(0, foe.hp - dmg);
    const p = foe.c.core.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.4, 0));
    this.fx.number(p, String(dmg), brilliant || weak ? 'crit' : 'hit');
    if (weak) this.discover(foe, p.clone().add(new THREE.Vector3(0, 0.45, 0)));
    this.renderFoes();
    await foe.c.hurt();
    if (foe.hp <= 0) await this.free(foe);
  }
  // Its weak spot found: said once, then shown on its name for good (the save remembers it).
  discover(foe, p) {
    const el = WEAKNESS[foe.kind];
    if (!el) return;
    this.save.known ??= {};
    const fresh = !this.save.known[foe.kind];
    this.save.known[foe.kind] = el;
    this.fx.number(p, fresh ? `Weak to ${ELEMENTS[el].name}!` : `Weak spot! ${ELEMENTS[el].icon}`, 'word');
    this.renderFoes();
  }
  async starfall(mult) {
    const hero = this.hero;
    hero.charge = 1;
    hero.play('Spell_Simple_Shoot', { once: true, fade: 0.15 });
    await wait(hero.duration('Spell_Simple_Shoot') * 380);
    sfx('brilliant');
    const targets = this.alive();
    await Promise.all(targets.map((f, i) => wait(i * 160).then(() => {
      const to = f.c.core.getWorldPosition(new THREE.Vector3());
      const from = to.clone().add(new THREE.Vector3(1.2, 5.5, 0.6));
      return this.fx.bolt(from, f.c.core, { ...LOOKS.star, size: 0.26, time: 0.45, arc: 0.1 });
    })));
    hero.charge = 0;
    for (const f of targets) this.fx.spray(f.c.core.getWorldPosition(new THREE.Vector3()), { n: 40, colour: [0xffe28a, 0xffffff], speed: 2, life: 0.7, size: 0.09 });
    await Promise.all(targets.map((f) => this.hit(f, mult, 'star')));
  }

  showBubble() {
    if (!this.bubble) {
      const m = new THREE.MeshStandardMaterial({ color: 0x9fe8ff, emissive: 0x5ad0ff, emissiveIntensity: 0.6, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.3, depthWrite: false, side: THREE.DoubleSide });
      this.bubble = new THREE.Mesh(new THREE.SphereGeometry(0.95, 32, 20), m);
      this.place.scene.add(this.bubble);
    }
    this.bubble.position.copy(this.hero.group.position).setY(0.95);
    this.fx.spray(this.bubble.position, { n: 50, colour: [0x9fe8ff, 0xffffff, 0xd8c4ff], speed: 1.4, life: 0.8, size: 0.08 });
  }
  popBubble() {
    if (!this.bubble) return;
    this.fx.spray(this.bubble.position, { n: 80, colour: [0x9fe8ff, 0xffffff, 0xd8c4ff], speed: 3, life: 0.6, size: 0.07 });
    this.bubble.removeFromParent();
    this.bubble.geometry.dispose();
    this.bubble.material.dispose();
    this.bubble = null;
  }
  // A tin soldier marches out in front of her (Captain Buttons's, from the bag).
  addSoldier() {
    this.guard++;
    if (!this.soldier) {
      this.soldier = makeSoldier();
      const h = this.hero.group.position, c = this.centre;
      const dir = new THREE.Vector3(c.x - h.x, 0, c.z - h.z).normalize();
      this.soldier.group.position.copy(h).addScaledVector(dir, 0.75);
      this.soldier.group.rotation.y = Math.atan2(dir.x, dir.z);
      this.soldier.group.scale.setScalar(1.1);
      this.place.scene.add(this.soldier.group);
      this.soldier.mood?.('happy');
    }
    this.fx.rise(this.soldier.group.position, [0xff5f5f, 0xffe28a, 0xffffff], 40);
  }
  dropSoldier() {
    if (--this.guard > 0 || !this.soldier) return;
    this.fx.spray(this.soldier.group.position.clone().setY(0.6), { n: 50, colour: [0xff5f5f, 0xffe28a, 0x3a4ab0], speed: 2, life: 0.7, size: 0.08 });
    this.soldier.group.removeFromParent();
    this.soldier = null;
  }

  // Étoile swoops in over the creatures: once a fight, and only when she has been groomed since the last time.
  async callEtoile() {
    const g = this.save;
    this.etoileUsed = true;
    g.pony.helped = g.pony.flights;
    this.game.persist();
    const peg = makePegasus();
    applyLook(peg, g.pony.look);
    peg.mood('happy');
    peg.group.scale.setScalar(0.95);
    for (const spot of peg.mud) spot.visible = false; // groomed for the occasion
    peg.soar(true);
    this.place.scene.add(peg.group);
    const h = this.hero.group.position, c = this.centre;
    const side = new THREE.Vector3(c.z - h.z, 0, -(c.x - h.x)).normalize();
    // Her feet are her origin and she stands 1.3 m tall: low points, so the camera sees all of her as she swoops.
    const a = h.clone().addScaledVector(side, 3).add(new THREE.Vector3(0, 1.3, 0));
    const b = c.clone().addScaledVector(side, -3.5).add(new THREE.Vector3(0, 1.1, 0));
    const mid = c.clone().add(new THREE.Vector3(0, -0.1, 0));
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    await this.banner('Étoile to the rescue!', 900);
    sfx('brilliant');
    let hitDone = null;
    const lvl = this.level('etoile');
    const power = ABILITIES.find((x) => x.id === 'etoile').power[lvl];
    await new Promise((resolve) => {
      const t0 = performance.now();
      const step = () => {
        const k = Math.min(1, (performance.now() - t0) / 2200);
        const p = curve.getPoint(k), ahead = curve.getPoint(Math.min(1, k + 0.02));
        peg.group.position.copy(p);
        peg.group.rotation.y = Math.atan2(ahead.x - p.x, ahead.z - p.z);
        peg.update(1 / 60, performance.now() / 1000);
        if (Math.random() < 0.7) this.fx.spray(p.clone().add(new THREE.Vector3(0, 0.8, 0)), { n: 3, colour: [0xffe28a, 0xffb3d9, 0xffffff], speed: 0.5, life: 0.9, size: 0.09 });
        if (k > 0.45 && !hitDone) hitDone = Promise.all(this.alive().map((f) => this.hit(f, power, null)));
        if (k < 1) requestAnimationFrame(step);
        else resolve();
      };
      step();
    });
    await hitDone;
    peg.group.removeFromParent();
    peg.dispose(); // not a traverse: her horse's mesh is shared with the Stables' Étoile
    this.renderParty();
    if (!this.over) this.command();
  }

  async free(foe) {
    foe.freed = true;
    if (this.gather === this.foes.indexOf(foe)) this.gather = null;
    sfx('reward');
    await foe.c.free();
    foe.c.group.removeFromParent();
    this.renderFoes();
    if (this.foes.every((f) => f.freed) && !this.over) await this.victory();
  }

  // Twirl (Madame Lune's): a ring closes on a gold circle; a tap as they meet spins her out of the way.
  // Resolves 'perfect' (no hit), 'good' (half) or 'miss'.
  twirl() {
    const l = this.level('twirl');
    if (!l) return Promise.resolve('miss');
    const w = ABILITIES.find((x) => x.id === 'twirl').window[l];
    const el = document.createElement('div');
    el.id = 'twirl';
    el.innerHTML = '<div class="goal"></div><div class="ring"></div><p>Tap as the ring meets the gold!</p>';
    this.ui.appendChild(el);
    const ring = el.querySelector('.ring');
    const T = 1.25, hitAt = 0.95; // seconds: the ring meets the circle at `hitAt`
    const t0 = performance.now();
    return new Promise((resolve) => {
      let done = false;
      const finish = (how) => {
        if (done) return;
        done = true;
        removeEventListener('pointerdown', tap, true);
        removeEventListener('keydown', key, true);
        el.classList.add(how);
        el.querySelector('p').textContent = { perfect: 'Twirl! Perfect!', good: 'Nearly! Half the hit.', miss: 'Missed the beat…' }[how];
        sfx(how === 'miss' ? 'click' : 'potion');
        setTimeout(() => el.remove(), 550);
        resolve(how);
      };
      const tap = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const off = Math.abs((performance.now() - t0) / 1000 - hitAt);
        finish(off <= w ? 'perfect' : off <= w * 2 ? 'good' : 'miss');
      };
      const key = (e) => {
        if (e.code === 'Space' || e.code === 'Enter') tap(e);
      };
      addEventListener('pointerdown', tap, true);
      addEventListener('keydown', key, true);
      this.twirlTap = () => tap({ preventDefault() {}, stopPropagation() {} });
      const step = () => {
        if (done) return;
        const t = (performance.now() - t0) / 1000;
        // From 3× the circle down to it at `hitAt`, and on inside it.
        ring.style.transform = `translate(-50%, -50%) scale(${Math.max(0.2, 3 - (2 * t) / hitAt)})`;
        if (t > T) return finish('miss');
        requestAnimationFrame(step);
      };
      step();
    });
  }

  // The next creature strikes her (the one gathering darkness first, twice as hard).
  async strike() {
    const alive = this.alive();
    if (!alive.length) return;
    const gathering = this.gather != null && !this.foes[this.gather].freed ? this.foes[this.gather] : null;
    const foe = gathering ?? alive[(this.strikes = (this.strikes ?? -1) + 1) % alive.length];
    this.gather = null;
    const hero = this.hero;
    sfx('creature');
    this.game.nudge(hero.group.position, 0.12, 0.6);
    const chest = hero.group.position.clone().setY(1.15);
    let dmg = hitFor(this.room.depth, this.stats) * (gathering ? GATHER : 1);
    // A soldier or a bubble takes it; otherwise she may twirl away.
    let saved = null, twirl = 'miss';
    if (this.guard) saved = 'soldier';
    else if (this.shield) saved = 'bubble';
    else twirl = await this.twirl();
    await foe.c.attack(this.guard && this.soldier ? this.soldier.group.position.clone().setY(0.8) : chest);
    const g = this.save;
    if (saved === 'soldier') {
      this.dropSoldier();
      this.fx.number(chest.clone().setY(2.0), 'Blocked!', 'word');
      sfx('potion');
      this.renderParty();
      this.renderFoes();
      return;
    }
    if (saved === 'bubble') {
      this.shield--;
      if (!this.shield) this.popBubble();
      const sp = SPELLS.find((s) => s.id === 'bubble'), refund = sp.refund[levelOf(sp, g)];
      if (refund) g.mp = Math.min(this.stats.maxMp, g.mp + refund);
      this.fx.number(chest.clone().setY(2.0), refund ? `Pop! +${refund} MP` : 'Pop!', 'word');
      sfx('potion');
      this.renderParty();
      this.renderFoes();
      return;
    }
    if (twirl === 'perfect') {
      await this.spin();
      this.fx.number(chest.clone().setY(2.0), 'Dodged!', 'word');
      this.renderFoes();
      return;
    }
    if (twirl === 'good') {
      dmg = Math.round(dmg / 2);
      this.spin();
    }
    dmg = Math.round(dmg);
    g.hp = Math.max(0, g.hp - dmg);
    sfx('hurt');
    this.fx.shake(0.14, 0.4);
    this.fx.flash(chest, 0xff5f8a, 10, 0.3);
    this.fx.number(chest.clone().setY(2.0), String(dmg), 'hurt');
    $('#battle').classList.add('ouch');
    setTimeout(() => $('#battle').classList.remove('ouch'), 350);
    this.renderParty();
    this.renderFoes();
    if (g.hp <= 0) {
      this.over = true;
      hero.face.mood = 'sad';
      await hero.once('Death01', { fade: 0.1 });
      sfx('knockout');
      await wait(500);
      return this.end('ko');
    }
    hero.face.mood = 'surprised';
    await hero.once('Hit_Chest', { fade: 0.08 });
    hero.face.mood = 'neutral';
    hero.play('Idle_Loop', { fade: 0.3 });
    this.game.camBack(0.6);
  }
  // A twirl: a full turn on the spot with a swirl of stardust.
  spin() {
    const g = this.hero.group, y0 = g.rotation.y, t0 = performance.now();
    this.fx.spray(g.position.clone().setY(0.3), { n: 40, colour: [0xffe28a, 0xffb3d9, 0xb9e0ff, 0xffffff], speed: 1.8, life: 0.7, size: 0.08, up: 0.6 });
    return new Promise((res) => {
      const step = () => {
        const k = Math.min(1, (performance.now() - t0) / 450);
        g.rotation.set(0, y0 + Math.PI * 2 * (k * k * (3 - 2 * k)), 0);
        if (k < 1) requestAnimationFrame(step);
        else (g.rotation.set(0, y0, 0), res());
      };
      step();
    });
  }

  async victory() {
    this.over = true;
    $('#commands').hidden = true;
    sfx('win');
    this.hero.face.mood = 'happy';
    this.hero.play('Dance_Loop', { fade: 0.3 });
    await this.banner('Victory!', 1800, 'victory');
    this.hero.play('Idle_Loop', { fade: 0.4 });
    this.end('won');
  }

  end(how) {
    this.over = true;
    this.question = null;
    $('#question').hidden = true;
    $('#commands').hidden = true;
    $('#commands').classList.remove('wide');
    $('#twirl')?.remove();
    this.popBubble();
    this.soldier?.group.removeFromParent();
    this.soldier = null;
    for (const f of this.foes) {
      if (!f.freed) f.c.group.removeFromParent();
      f.c.dispose?.();
    }
    this.ui.hidden = true;
    this.game.battleOver(how, this);
  }

  // For the drives: answer the current question right or wrong.
  test(right) {
    if (!this.question) return false;
    const q = this.question.q;
    this.answer(right ? q.answer : (q.answer + 1) % q.choices.length);
    return true;
  }
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

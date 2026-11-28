// The cutaway seat (Tab): the ship opened up from outside, a deck at a time (cutaway.mjs draws it), and on it the ship
// view's crew (ship-view.mjs: the dots, the list, the card). Here: its keys (1–9 a level, M side on: port half, then starboard, K the drums held
// still, Esc back out of either, and the ship view's F and L) and its frame (the wheel, wheel.mjs, while a drum is up).

export class CutawaySeat {
  constructor(G) {
    this.G = G;
    addEventListener('keydown', (e) => {
      if (e.code !== 'Escape' || this.G.mode?.() !== 'cutaway' || e.repeat) return;
      const lv = this.G.cut.levels[this.G.cut.level];
      if (this.G.shipView?.roomOpen) return this.G.shipView.showRoom(null);
      if (lv.section || lv.drum) this.G.cut.setLevel(this.G.cut.before);
    });
  }

  key(code) {
    if (this.G.shipView?.key(code)) return;
    const cut = this.G.cut, lv = cut.levels[cut.level];
    const set = (i) => i >= 0 && cut.setLevel(i);
    if (code.startsWith('Digit')) {
      const i = Number(code.slice(5)) - 1;
      if (cut.levels[i]?.key === code.slice(5)) set(i);
    }
    // M: side on, her port half; again, her starboard half; again, back where you were.
    if (code === 'KeyM') {
      if (!lv.section) (cut.side = 1), set(cut.levelOf('section'));
      else if (cut.side > 0) cut.flip();
      else (cut.side = 1), set(cut.before);
    }
    if (code === 'KeyK') {
      // The drums in turn, then back to where you were.
      const drums = cut.levels.map((l, i) => (l.drum ? i : -1)).filter((i) => i >= 0);
      if (!drums.length) return;
      const k = drums.indexOf(cut.level);
      set(k < 0 ? drums[0] : k + 1 < drums.length ? drums[k + 1] : cut.before);
    }
  }

  frame(dt) {
    const { cut, walker, hud, dc, career, shipView, possession } = this.G;
    cut.frame(dt, walker.pos.clone(), this.G.input?.keys);
    const lv = cut.levels[cut.level];
    // "You are here": only when you are someone (in the command's view with nobody taken, there is no you), and not over
    // a drum's plan (the plan marks you itself).
    cut.pin.visible = (!this.G.command || !!possession?.cur) && !lv.drum;
    dc.markScale = career.markScale = cut.pin.scale.x;
    shipView?.frame(dt);
    const who = possession?.who;
    hud.where(`Ship view · ${lv.name}${lv.section ? `, her ${cut.side > 0 ? 'port' : 'starboard'} half (M: the other)` : ''}${who ? ` · controlling ${who.name ?? who.job}` : ''}${this.G.space ? ` · ${this.G.space.paceShort()}` : ''}`);
    hud.use(null);
  }
}

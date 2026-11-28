// The cutaway seat (Tab): the ship opened up from outside, a deck at a time (cutaway.mjs draws it), and on it the ship
// view's crew (ship-view.mjs: the dots, the list, the card). Here: its keys (1–9 a level, M the whole ship, and the
// ship view's F and L) and its frame.

export class CutawaySeat {
  constructor(G) {
    this.G = G;
  }

  key(code) {
    if (this.G.shipView?.key(code)) return;
    const cut = this.G.cut;
    if (code.startsWith('Digit')) cut.setLevel(Number(code.slice(5)) - 1);
    if (code === 'KeyM') cut.setLevel(cut.levels.length - 1);
  }

  frame(dt) {
    const { cut, walker, hud, dc, career, shipView, possession } = this.G;
    cut.frame(dt, walker.pos.clone(), this.G.input?.keys);
    // "You are here": only when you are someone (in the command's view with nobody taken, there is no you).
    cut.pin.visible = !this.G.command || !!possession?.cur;
    dc.markScale = career.markScale = cut.pin.scale.x;
    shipView?.frame(dt);
    const who = possession?.who;
    hud.where(`Ship view · ${cut.levels[cut.level].name}${who ? ` · controlling ${who.name ?? who.job}` : ''}`);
    hud.use(null);
  }
}

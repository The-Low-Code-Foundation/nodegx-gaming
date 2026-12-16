/* SQUIRM — field notes: real biology, found by playing. Each note unlocks the first time something happens in the game
 * (you meet Pristionchus, touch copper, a bird crosses the swarm…), slides in on the eyepiece, and stays in the
 * notebook on the rail across runs. Every fact here is true of the real animals; the game only borrows them.
 *
 * To add a note: add { id, title, text, hint } to S.NOTES, then call S.note('<id>') where it should unlock. */
(function (S) {
  S.NOTES = [
    { id: 'start', title: 'The worm in the eyepiece', hint: 'Start a run.',
      text: '<i>Caenorhabditis elegans</i> is about a millimetre long. The adult hermaphrodite has 959 body cells, and 302 of them are nerve cells. It was the first animal whose whole nervous system was mapped, synapse by synapse, in 1986.' },
    { id: 'bacteria', title: 'Lab food', hint: 'Eat something in the drop.',
      text: 'In labs, <i>C. elegans</i> lives on a dish of agar spread with one strain of the gut bacterium <i>E. coli</i>, called OP50. It sucks the bacteria in with a muscular throat, the pharynx, which has its own little set of nerve cells.' },
    { id: 'pristionchus', title: 'A worm with teeth', hint: 'Get noticed by something bigger.',
      text: '<i>Pristionchus pacificus</i> is a real nematode that can grow a mouth with teeth and kill <i>C. elegans</i> larvae. Whether a young one grows the toothy hunting mouth or a narrow grazing one depends partly on what it ate.' },
    { id: 'copper', title: 'Pain cells', hint: 'Swim into the purple patches.',
      text: 'The worm avoids copper. A pair of nose cells called ASH sense it, along with bitter quinine, strong salt and a hard poke. Biologists call them nociceptors: cells for things that hurt.' },
    { id: 'brain', title: 'A robot with a worm brain', hint: 'Let the brain drive.',
      text: 'In 2014 Timothy Busbice wired this same table of connections into a small Lego robot. Touch and food signals went in, two wheel speeds came out. Nobody wrote rules for how it should move. That is the brain you just handed the controls to.' },
    { id: 'cell', title: 'Named cells', hint: 'Click a cell in the brain panel.',
      text: 'Every worm has the same nerve cells, so each one has a name. AVA and AVB are command cells: AVA drives the worm backwards, AVB forwards. The L or R at the end says which side of the body the cell is on.' },
    { id: 'egg', title: 'One parent', hint: 'Lay an egg.',
      text: 'Almost all <i>C. elegans</i> are hermaphrodites that fertilise their own eggs. One worm can lay about 300 young without a mate. Males do exist, about one in a thousand.' },
    { id: 'lineage', title: 'Same cells, every time', hint: 'Hatch a body with a new part.',
      text: 'A worm grows the same way every time: each of its body cells comes from the same chain of cell divisions. John Sulston traced that chain, cell by cell, under a microscope like this one. It earned a Nobel Prize in 2002.' },
    { id: 'dauer', title: 'Waiting out the drought', hint: 'Leave the drop.',
      text: 'When food runs out or the ground dries, a young worm can become a “dauer”: it stops eating, seals its mouth and waits, sometimes for months, until things get better.' },
    { id: 'song', title: 'Answering a call', hint: 'Sing to another species.',
      text: 'Animals that duet, from bush-crickets to gibbons, recognise each other by answering a call in time. Get the answer wrong, or late, and the caller ignores you.' },
    { id: 'ally', title: 'Living together', hint: 'Win a species over.',
      text: 'Mutualism is two species both gaining from living together. Some ants guard aphids from ladybirds and “milk” them for the sweet honeydew they make.' },
    { id: 'extinct', title: 'Gone', hint: 'Let a species die out.',
      text: 'Over 99% of all the species that have ever lived are extinct. Most never left a fossil, so nobody knows they existed.' },
    { id: 'swarm', title: 'A superorganism', hint: 'Reach the swarm.',
      text: 'An ant or termite colony behaves almost like one body: workers are its cells, the queen is how it breeds. Biologists call it a superorganism.' },
    { id: 'trail', title: 'Roads made of smell', hint: 'Watch the swarm move.',
      text: 'Ants mark the way to food with a pheromone trail. A route that many ants use gets more scent and grows stronger; one nobody uses fades. The faint tracks on the ground here work the same way.' },
    { id: 'newline', title: 'A new branch', hint: 'Wait for a body to change in the swarm.',
      text: 'A line of descent that a change runs down is a lineage. Biologists draw them as branches; a branch together with everything that descends from it is a clade.' },
    { id: 'favour', title: 'Thumb on the scale', hint: 'Favour a lineage.',
      text: 'Choosing who gets to breed is artificial selection. Darwin opened <i>On the Origin of Species</i> with pigeon breeders, to show how much change it can make.' },
    { id: 'plans', title: 'Four branches, not one ladder', hint: 'Choose what your kind becomes.',
      text: 'No snail, flatworm or centipede descends from a nematode: they sit on separate branches of the animal tree. Their nerves differ too. A flatworm has a small brain and two nerve cords joined like a ladder, a snail a ring of ganglia round its gut, a centipede a ganglion in every segment. The brain on the right is still the worm\'s 300 cells, plus the few your new body grew. That part is the game\'s story.' },
    { id: 'snailhunter', title: 'The flatworm that hunts snails', hint: 'Be a snail, or a flatworm.',
      text: 'The New Guinea flatworm, Platydemus manokwari, hunts land snails by following their slime trails. People carried it on potted plants to many countries, where it has wiped out native snails on whole islands.' },
    { id: 'bird', title: 'Shadow overhead', hint: 'Survive long enough in the swarm.',
      text: 'From flies to fiddler crabs, small animals bolt when a dark shape grows above them. It is called the looming response, and it is one of the oldest alarms there is.' }
  ];

  const seen = new Set(S.store.get('notes') || []);
  const queue = [];
  let showing = null, showT = 0;
  S.noteSeen = (id) => seen.has(id);

  /** Unlock a note the first time; show it on the eyepiece and keep it in the notebook. */
  S.note = function (id) {
    if (seen.has(id) || S.attract) return;
    const n = S.NOTES.find((x) => x.id === id); if (!n) return;
    seen.add(id); S.store.set('notes', Array.from(seen));
    queue.push({ n, num: seen.size }); renderPanel();
  };

  const el = document.createElement('div');
  el.className = 'fieldnote'; el.setAttribute('role', 'status'); el.hidden = true;
  S.$('eye').appendChild(el);
  el.addEventListener('click', () => { showT = 0; });

  S.tickNotes = function (dt) {
    if (showing) { showT -= dt; if (showT <= 0) { el.classList.remove('in'); showing = null; setTimeout(() => { if (!showing) el.hidden = true; }, 400); } return; }
    const q = queue.shift(); if (!q) return;
    const n = q.n; showing = n; showT = 9;
    el.innerHTML = '<div class="eyebrow">field note ' + q.num + ' of ' + S.NOTES.length + ' · real</div><b>' + n.title + '</b><p>' + n.text + '</p><span class="fn-close">click to close</span>';
    el.hidden = false; requestAnimationFrame(() => el.classList.add('in'));
    S.sfx.play('dna');
  };

  // the notebook on the rail
  const panel = document.createElement('div');
  panel.className = 'panel'; panel.id = 'notebook';
  S.$('rail').appendChild(panel);
  function renderPanel() {
    S.setHtml(panel, '<h3>Field notes <span>' + seen.size + ' of ' + S.NOTES.length + '</span></h3>' +
      '<div class="note">Real biology, unlocked by playing. Each one is true of the real animals.</div>' +
      '<div class="row"><button class="btn" type="button" id="notebookBtn">Open the notebook</button></div>');
  }
  panel.addEventListener('click', (e) => { if (e.target.closest('#notebookBtn')) openBook(); });
  function openBook() {
    const over = document.createElement('div'); over.className = 'over'; over.id = 'book';
    over.innerHTML = '<div class="card book"><div class="eyebrow">field notes · ' + seen.size + ' of ' + S.NOTES.length + ' found</div><h2>The notebook</h2>' +
      S.NOTES.map((n) => seen.has(n.id)
        ? '<details><summary>' + n.title + '</summary><p>' + n.text + '</p></details>'
        : '<div class="locked">??? <span>' + n.hint + '</span></div>').join('') +
      '<div class="go"><button class="btn big" type="button" data-close="1">Back to the eyepiece</button></div></div>';
    over.addEventListener('click', (e) => { if (e.target === over || e.target.closest('[data-close]')) { over.remove(); S.bookOpen = false; } });
    S.$('eye').appendChild(over); S.bookOpen = true;
    over.querySelector('[data-close]').focus();
  }
  renderPanel();
})(SQ);

// The menu's pictures of the clothes (assets/wardrobe/clothes.jpg): 12 across (the twelve people, in cast order), three
// down (tops, bottoms, shoes). Paste into the console of tools/clothes-lineup.html; it returns the sheet as a data URL.
(async (SIZE = 120) => {
  const sheet = document.createElement('canvas'), g = sheet.getContext('2d'), N = folk.cast.map((c) => c.name);
  (sheet.width = SIZE * 12), (sheet.height = SIZE * 3);
  renderer.setSize(SIZE * 2, SIZE * 2), (camera.aspect = 1), camera.updateProjectionMatrix();
  scene.background = new THREE.Color(0xeef2f5);
  scene.traverse((o) => o.geometry?.type === 'PlaneGeometry' && (o.visible = false));
  const frames = [{ y: 1.22, dist: 1.75, angle: 12 }, { y: 0.5, dist: 2.05, angle: 18 }, { y: 0.06, dist: 0.85, height: 0.4, angle: 40 }];
  for (let j = 0; j < 12; j++) for (let k = 0; k < 3; k++) {
    // On themselves, with someone else's other pieces (so the three come apart), which are then hidden.
    const other = N[j === 5 ? 3 : 5], outfit = { from: k === 0 ? N[j] : other, bottoms: k === 1 ? N[j] : other, shoes: k === 2 ? N[j] : other, colours: [null, null, null] };
    await line([{ who: j, look: { outfit } }]);
    sims()[0].group.traverse((o) => o.isMesh && o.userData.piece !== k && (o.visible = false));
    const im = new Image();
    im.src = shot({ height: frames[k].y, ...frames[k] });
    await im.decode();
    g.drawImage(im, j * SIZE, k * SIZE, SIZE, SIZE);
  }
  return sheet.toDataURL('image/jpeg', 0.86);
})()

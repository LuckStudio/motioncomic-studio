/* Parallax automático de la línea de tiempo por pistas.
   No hay que crear ningún grupo: cada ilustración es un clip normal en su pista (V1, V2…) y la pista decide lo lejos o cerca que está.
   - Una ESCENA son los clips (imágenes y vídeos) que se ven a la vez. La manda el de la pista más baja (el fondo): su inicio y su duración son los del movimiento.
   - Si en la escena hay dos pistas o más, una cámara suave la recorre y cada clip se desplaza según su profundidad. Con una sola imagen no se mueve nada, salvo que se elija un movimiento.
   - En el clip de fondo se guarda el movimiento de la escena: pxMove ('auto' si falta) y pxAmt (intensidad). En cada clip: pxZ (profundidad a mano) y pxOff (quieto).
   Se calcula al dibujar a partir de los clips, así que cortar, mover o cambiar de pista lo actualiza solo. El visor y la exportación usan el mismo cálculo. */
(function () {
  const MC = window.MC;
  const { clamp } = MC;
  const A = (MC.apx = {});

  A.MOVES = [
    { v: 'auto', ic: '✦', es: 'Auto', en: 'Auto' }, { v: 'zoomin', ic: '⊕', es: 'Acercar', en: 'Push in' }, { v: 'zoomout', ic: '⊖', es: 'Alejar', en: 'Pull out' },
    { v: 'left', ic: '←', es: 'Izquierda', en: 'Left' }, { v: 'right', ic: '→', es: 'Derecha', en: 'Right' }, { v: 'up', ic: '↑', es: 'Subir', en: 'Up' }, { v: 'down', ic: '↓', es: 'Bajar', en: 'Down' },
    { v: 'still', ic: '■', es: 'Quieta', en: 'Still' },
  ];
  A.moveOf = (v) => A.MOVES.find((m) => m.v === v) || A.MOVES[0];
  A.on = (p) => p.tl === 'free' && p.autoPx === true;

  const end = (it) => it.start + it.dur;
  const overlap = (a, b) => Math.min(end(a), end(b)) - Math.max(a.start, b.start);
  const usable = (p, it) => !it.pxOff && it.visible !== false && ((p.otracks || [])[it.track] || {}).visible !== false;
  /* clip de fondo que manda en la escena de «it»: el de la pista más baja con el que coincide (si hay varios, con el que más rato coincide) */
  A.baseOf = (p, it) => {
    let cur = it;
    for (let guard = 0; guard < 40; guard++) {
      let best = null;
      (p.overlays || []).forEach((q) => { if (q === cur || q.track >= cur.track || !usable(p, q)) return; const ov = overlap(q, cur); if (ov < 0.05) return; if (!best || q.track < best.track || (q.track === best.track && ov > overlap(best, cur))) best = q; });
      if (!best) return cur; cur = best;
    }
    return cur;
  };
  A.scene = (p, it) => {
    if (!usable(p, it)) return { base: it, members: [it], tracks: [it.track], moving: false, move: 'still', off: true };
    const base = A.baseOf(p, it), id = base.pxCut && base.pxCut.id, same = (q) => q === base || !!(id && q.pxCut && q.pxCut.id === id); /* los trozos de un fondo cortado son la misma escena */
    const members = (p.overlays || []).filter((q) => usable(p, q) && same(A.baseOf(p, q))).sort((a, b) => a.track - b.track || a.start - b.start);
    const tracks = [...new Set(members.map((q) => q.track))].sort((a, b) => a - b), move = base.pxMove || 'auto';
    return { base, members, tracks, move, amt: base.pxAmt == null ? 1 : base.pxAmt, moving: A.on(p) && move !== 'still' && (tracks.length > 1 || !!base.pxMove && base.pxMove !== 'auto') };
  };
  A.scenes = (p) => { const seen = []; (p.overlays || []).filter((q) => usable(p, q)).forEach((q) => { const b = A.baseOf(p, q); if (!seen.includes(b)) seen.push(b); }); return seen.sort((a, b) => a.start - b.start); };
  A.sceneAt = (p, time) => { const it = MC.overlaysAt(p, time).filter((q) => usable(p, q))[0]; return it ? A.scene(p, it) : null; };
  /* profundidad: 0 = lejos, 1 = cerca. Sale del puesto de su pista dentro de la escena. */
  A.zOf = (sc, it) => { if (it.pxZ != null) return it.pxZ; const n = sc.tracks.length, i = Math.max(0, sc.tracks.indexOf(it.track)); return n < 2 ? 0.5 : 0.1 + (0.8 * i) / (n - 1); };
  A.zName = (z) => (z < 0.2 ? MC.t('Fondo', 'Back') : z < 0.4 ? MC.t('Lejos', 'Far') : z < 0.6 ? MC.t('Medio', 'Middle') : z < 0.8 ? MC.t('Cerca', 'Near') : MC.t('Frente', 'Front'));

  /* cámara de la escena como la de un plano: así comparte curvas y fórmulas con el resto del programa */
  A.camera = (p, sc) => {
    const i = sc.amt, K = (x, y, zoom) => ({ x, y, zoom, rot: 0 }); let m = sc.move, side = 1, r;
    if (m === 'auto') side = (p.overlays || []).filter((q) => q.track === sc.base.track && q.start < sc.base.start).length % 2 ? -1 : 1; /* las escenas seguidas alternan de lado para que no se repitan */
    if (sc.base.pxCut) side = sc.base.pxCut.side;
    switch (m) {
      case 'zoomin': r = [K(0, 0, 1), K(0, 0, 1 + 0.28 * i)]; break;
      case 'zoomout': r = [K(0, 0, 1 + 0.28 * i), K(0, 0, 1)]; break;
      case 'left': r = [K(0.07 * i, 0, 1.06), K(-0.07 * i, 0, 1.06)]; break;
      case 'right': r = [K(-0.07 * i, 0, 1.06), K(0.07 * i, 0, 1.06)]; break;
      case 'up': r = [K(0, 0.06 * i, 1.06), K(0, -0.06 * i, 1.06)]; break;
      case 'down': r = [K(0, -0.06 * i, 1.06), K(0, 0.06 * i, 1.06)]; break;
      default: r = [K(-0.05 * i * side, 0, 1.02), K(0.05 * i * side, 0, 1.02 + 0.13 * i)];
    }
    return { preset: 'none', intensity: 1, curve: sc.base.pxCurve || 'smooth', from: r[0], to: r[1], shake: 0, path: null, dolly: 0 };
  };
  /* instante del recorrido: con «quieta al principio» o «al final», el movimiento se hace en lo que queda en medio */
  A.clock = (sc, t, D) => { let a = Math.max(0, sc.base.pxHold0 || 0), b = Math.max(0, sc.base.pxHold1 || 0); if (!a && !b) return t; const m = D - 0.3; if (a + b > m) { const k = Math.max(0, m) / (a + b); a *= k; b *= k; } return clamp((t - a) / Math.max(0.1, D - a - b), 0, 1) * D; };
  /* desplazamiento y escala que pone la cámara en un clip en un instante */
  const place = (it, asset, o, z, cam) => { const g = MC.layerGeom({ z, px: it.px }, asset, cam, o); return { zl: g.zl, ox: cam.x * g.fx, oy: cam.y * g.fy }; };
  A.at = (p, it, asset, o, time) => {
    if (!A.on(p) || it.pxOff) return null;
    const sc = A.scene(p, it); if (!sc.moving) return null;
    const cut = sc.base.pxCut, shot = { camera: A.camera(p, sc), duration: Math.max(0.1, cut ? cut.dur : sc.base.dur) }, z = A.zOf(sc, it), W = o.W, H = o.H;
    const q = place(it, asset, o, z, MC.camAt(shot, A.clock(sc, clamp(time - sc.base.start + (cut ? cut.at : 0), 0, shot.duration), shot.duration), false));
    /* si en reposo cubre el encuadre, se agranda lo justo para que el movimiento no enseñe sus bordes */
    const b0 = Math.min(W / asset.w, H / asset.h) * (it.scale == null ? 1 : it.scale), w = asset.w * b0, h = asset.h * b0, x = (it.x || 0) * W, y = (it.y || 0) * H;
    let k = 1;
    const covX = w / 2 - Math.abs(x) >= W / 2 - 2, covY = h / 2 - Math.abs(y) >= H / 2 - 2;
    if (covX && covY && !it.rot && !it.crop) for (let i = 0; i <= 4; i++) {
      const c = place(it, asset, o, z, MC.camAt(shot, (shot.duration * i) / 4, false));
      k = Math.max(k, (W / 2 / c.zl + Math.abs(x - c.ox * W)) / (w / 2), (H / 2 / c.zl + Math.abs(y - c.oy * H)) / (h / 2));
    }
    return { zl: q.zl, ox: q.ox, oy: q.oy, k: k > 1 ? k * 1.002 : 1 };
  };

  /* al cortar el clip de fondo, los dos trozos siguen el mismo recorrido: el movimiento no da un salto en el corte */
  A.split = (p, a, b, at) => {
    const sc = A.scene(p, a); if (sc.base !== a) return;
    const c = a.pxCut || { id: MC.uid(), at: 0, dur: a.dur, side: (p.overlays || []).filter((q) => q.track === a.track && q.start < a.start).length % 2 ? -1 : 1 };
    a.pxCut = Object.assign({}, c); b.pxCut = Object.assign({}, c, { at: c.at + at });
  };
  /* ¿hay algo pintado en ese punto de la imagen? (u y v de 0 a 1) */
  A.solidAt = (a, u, v) => {
    if (a.video) return true;
    if (!a.amap) { try { const n = 160, c = document.createElement('canvas'); c.width = n; c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(a.bitmap, 0, 0, n, n); const d = g.getImageData(0, 0, n, n).data, m = new Uint8Array(n * n); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] > 24 ? 1 : 0; a.amap = m; } catch (e) { return true; } }
    const x = clamp(Math.floor(u * 160), 1, 158), y = clamp(Math.floor(v * 160), 1, 158);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (a.amap[(y + j) * 160 + x + i]) return true;
    return false;
  };

  /* ---------- ordenar solo lo que se importa ---------- */
  /* ¿tiene transparencia de verdad? (una ilustración entera va al fondo; un recorte, encima) */
  A.isCutout = (a) => {
    if (a.video) return false; if (a.cut != null) return a.cut;
    try {
      const c = document.createElement('canvas'), n = 48; c.width = n; c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(a.bitmap, 0, 0, n, n);
      const d = g.getImageData(0, 0, n, n).data; let e = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 128) e++;
      a.cut = e / (n * n) > 0.03;
    } catch (x) { a.cut = false; }
    return a.cut;
  };
  /* de lejos a cerca: primero las imágenes enteras; luego los recortes por lo que dice su nombre (cielo, montaña, héroe, hierba…) y, si no dice nada, por orden de nombre */
  A.sort = (list) => {
    const key = (a) => { const d = MC.detectLayer(a.name); return A.isCutout(a) ? 1 + (d ? d.z : 0.5) : d ? Math.min(0.5, d.z) : 0.05; };
    return list.slice().sort((a, b) => key(a) - key(b) || a.name.localeCompare(b.name, undefined, { numeric: true }));
  };
  /* reparte lo importado en escenas: cada imagen entera (o vídeo) abre una escena y los recortes se apilan encima de la imagen entera anterior por nombre */
  A.group = (list) => {
    const full = list.filter((a) => !A.isCutout(a)), cut = list.filter((a) => A.isCutout(a));
    if (full.length < 2) return [A.sort(list)];
    const byName = list.slice().sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })), out = []; let pend = [];
    byName.forEach((a) => { if (!A.isCutout(a)) { out.push([a].concat(pend)); pend = []; } else if (out.length) out[out.length - 1].push(a); else pend.push(a); });
    return cut.length ? out.map(A.sort) : out;
  };
  /* tamaño de entrada: lo que tiene (casi) la forma del encuadre, o mide lo mismo que el fondo de su escena, lo cubre; un recorte suelto entra más pequeño */
  A.fitScale = (a, o, ref) => {
    const cover = Math.max(o.W / a.w, o.H / a.h) / Math.min(o.W / a.w, o.H / a.h), same = ref && Math.abs(ref.w / ref.h - a.w / a.h) < 0.01;
    return !A.isCutout(a) || same || cover < 1.15 ? cover : 0.7;
  };
})();

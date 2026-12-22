/* Trabajo con escenas por pistas: portapapeles de clips (también entre proyectos), plantillas de escena y cortes al ritmo de la música. Solo toca datos; la interfaz está en studio.js. */
(function () {
  'use strict';
  const MC = window.MC, Z = (MC.scenes = {}), r2 = (v) => Math.round(v * 100) / 100, copy = (o) => JSON.parse(JSON.stringify(o));
  const spanT = (p, x) => (MC.textSpan ? MC.textSpan(x, p) : x);
  const TEMP = ['track', 'xtrack'];

  /* ---------- portapapeles ---------- */
  /* list: [{ k: 'o' | 'x' | 't' | 'c', it }] (x = grupo, t = texto, c = audio) */
  Z.copy = (p, list) => {
    list = list.filter((q) => q.it && !(q.k === 't' && q.it.link)); if (!list.length) return 0;
    const t0 = Math.min(...list.map((q) => (q.k === 't' ? spanT(p, q.it).start : q.it.start))), d = { app: 'motioncomic-clips', free: p.tl === 'free', items: [] };
    list.forEach((q) => { const e = { k: q.k, it: copy(q.it) }; e.it.start = r2(q.it.start - t0); if (q.k === 'o' && q.it.audioClip) { const a = p.clips.find((c) => c.id === q.it.audioClip); if (a) { e.au = copy(a); } } d.items.push(e); });
    MC.store.set('clipb', JSON.stringify(d)); return d.items.length;
  };
  Z.board = () => { try { const d = JSON.parse(MC.store.get('clipb', '')); return d && d.app === 'motioncomic-clips' && Array.isArray(d.items) ? d : null; } catch (e) { return null; } };
  const layersIds = (x) => (x.layers || []).flatMap((l) => (MC.layerAssetIds ? MC.layerAssetIds(l) : [l.assetId]));
  /* pega en «at»; si las pistas están ocupadas en ese tramo, sube todo el conjunto a las primeras libres. Devuelve { keys, lost } */
  Z.paste = async (p, at, ensure) => {
    const d = Z.board(); if (!d) return null; const free = p.tl === 'free', out = [], ng = {}; let lost = 0; const items = [];
    for (const e of d.items) {
      if (e.k === 'x' && !free) { lost++; continue; }
      const ids = e.k === 'o' ? [e.it.assetId] : e.k === 'x' ? layersIds(e.it) : e.k === 'c' ? [e.it.assetId] : []; let ok = true;
      for (const id of ids) { let a = null; try { a = e.k === 'c' ? await MC.audio.load(id) : await MC.assets.load(id); } catch (err) { a = null; } if (!a) ok = false; }
      if (e.au) { try { if (!(await MC.audio.load(e.au.assetId))) e.au = null; } catch (err) { e.au = null; } }
      if (ok) items.push(e); else lost++;
    }
    const tr = (e) => (e.k === 'x' ? e.it.xtrack || 0 : e.it.track || 0), len = (e) => (e.k === 'x' ? e.it.duration : e.it.dur || 1), vis = items.filter((e) => e.k !== 'c' && e.it.kind !== 'sub');
    const busy = (i, a, b) => p.overlays.some((q) => q.track === i && q.start < b - 0.01 && q.start + q.dur > a + 0.01) || (free && (p.xshots.some((q) => (q.xtrack || 0) === i && q.start < b - 0.01 && q.start + q.duration > a + 0.01) || p.texts.some((q) => { if (q.kind === 'sub' || (q.track || 0) !== i) return false; const s = spanT(p, q); return s.start < b - 0.01 && s.start + s.dur > a + 0.01; })));
    const cands = vis.filter((e) => free || e.k === 'o'), lo = cands.length ? Math.min(...cands.map(tr)) : 0; let up = 0;
    if (cands.length) { const hit = (s) => cands.some((e) => busy(tr(e) + s, at + e.it.start, at + e.it.start + len(e))); while (up < 60 && hit(up)) up++; ensure(Math.max(...cands.map(tr)) + up + 1); }
    items.forEach((e) => {
      const it = copy(e.it); it.id = MC.uid(); it.start = r2(at + e.it.start); if (it.group) { ng[it.group] = ng[it.group] || MC.uid(); it.group = ng[it.group]; } delete it.pxCut;
      if (e.k === 'o') { it.track = (it.track || 0) + up; it.audioClip = null; if (e.au) { const a = copy(e.au); a.id = MC.uid(); a.start = it.start; p.clips.push(a); it.audioClip = a.id; } p.overlays.push(it); out.push('o:' + it.id); }
      else if (e.k === 'x') { it.xtrack = (it.xtrack || 0) + up; it.layers.forEach((l) => { l.id = MC.uid(); }); (it.fx || []).forEach((f) => { f.id = MC.uid(); }); p.xshots.push(it); out.push('s:' + it.id); }
      else if (e.k === 't') { if (free && it.kind !== 'sub') it.track = (it.track || 0) + up; p.texts.push(it); out.push('x:' + it.id); }
      else { p.clips.push(it); out.push('c:' + it.id); }
    });
    return { keys: out, lost, up: lo + up };
  };

  /* ---------- plantillas de escena ---------- */
  /* lo que se guarda de cada capa: todo menos la imagen, su nombre y sus tiempos absolutos */
  const SKIP = ['id', 'assetId', 'name', 'start', 'dur', 'audioClip', 'group', 'pxCut', 'offset', 'loop', 'speed', 'kind'].concat(TEMP);
  const slotOf = (it, t0, tr0, a, o) => {
    const s = { rel: r2(it.start - t0), dur: r2(it.dur), tr: it.track - tr0, name: it.name, p: {} }; Object.keys(it).forEach((k) => { if (!SKIP.includes(k) && it[k] != null) s.p[k] = copy(it[k]); });
    if (a) { const fit = Math.min(o.W / a.w, o.H / a.h), cov = Math.max(o.W / a.w, o.H / a.h) / fit, sc = it.scale == null ? 1 : it.scale; s.cut = MC.apx.isCutout(a); s.full = sc >= cov * 0.985; s.k = r2(sc / cov); s.h = Math.round(((a.h * fit * sc) / o.H) * 1000) / 1000; }
    return s;
  };
  /* lista de sitios de una escena, de lejos a cerca, con sus textos y los sonidos de la biblioteca que suenan en ella */
  Z.capture = (p, it) => {
    const sc = MC.apx.scene(p, it), base = sc.base, end = base.start + base.dur, o = MC.renderOpts(p), mem = p.overlays.filter((q) => q === base || (q.visible !== false && q.start >= base.start - 0.05 && q.start < end - 0.05)).sort((a, b) => a.track - b.track || a.start - b.start), tr0 = Math.min(...mem.map((q) => q.track));
    const d = { dur: r2(base.dur), slots: mem.map((q) => slotOf(q, base.start, tr0, MC.assets.get(q.assetId), o)), texts: [], sounds: [] };
    p.texts.forEach((x) => { if (x.link || x.kind === 'sub') return; const s = spanT(p, x); if (s.start >= base.start - 0.05 && s.start < end - 0.05) { const c = copy(x); delete c.id; c.start = r2(s.start - base.start); c.track = (x.track || 0) - tr0; d.texts.push(c); } });
    p.clips.forEach((c) => { if (c.lib && c.track === 'sfx' && c.start >= base.start - 0.3 && c.start < end - 0.05) { const q = { lib: c.lib, vr: c.vr || 0, rel: r2(c.start - base.start), track: c.track }; ['vol', 'fadeIn', 'fadeOut', 'pan', 'tone', 'afx', 'afxK'].forEach((k) => { if (c[k] != null) q[k] = c[k]; }); d.sounds.push(q); } });
    return d;
  };
  /* aplica a un clip lo guardado en un sitio, ajustando el tamaño a la forma de su imagen */
  const dress = (it, s, a, o) => {
    Object.keys(s.p).forEach((k) => { it[k] = copy(s.p[k]); }); (it.fx || []).forEach((f) => { f.id = MC.uid(); }); (it.kf || []).forEach((f) => { f.id = MC.uid(); });
    if (a && s.h) { const fit = Math.min(o.W / a.w, o.H / a.h), cov = Math.max(o.W / a.w, o.H / a.h) / fit; it.scale = s.full ? cov * Math.max(1, s.k || 1) : (s.h * o.H) / (a.h * fit); }
  };
  /* monta la plantilla con imágenes nuevas (assets) en «at». Si hay menos imágenes que sitios, se rellenan primero el fondo y las más cercanas a él; si hay más, van encima. */
  Z.build = async (p, d, assets, at, ensure) => {
    const o = MC.renderOpts(p), list = MC.apx.sort(assets), slots = d.slots, made = [], n = list.length; const firstCut = slots.findIndex((s) => s.cut);
    const plan = list.map((a, i) => ({ a, s: slots[i] || null }));
    if (n < slots.length && n > 0 && MC.apx.isCutout(list[0]) && firstCut > 0) plan.forEach((q, i) => { q.s = slots[firstCut + i] || null; });
    ensure(Math.max(slots.length ? Math.max(...slots.map((s) => s.tr)) + 1 : 1, 1) + Math.max(0, n - slots.length)); let top = Math.max(0, ...slots.map((s) => s.tr));
    plan.forEach((q) => { const s = q.s, it = MC.newOverlay(q.a, { track: s ? s.tr : ++top, start: r2(at + (s ? s.rel : 0)), dur: s ? s.dur : d.dur }); if (s) { if (q.a.video && it.dur < s.dur) it.loop = true; it.dur = s.dur; dress(it, s, q.a, o); if (s.cut && !s.full && q.a !== list[0] && Math.abs(q.a.w / q.a.h - list[0].w / list[0].h) < 0.02 && Math.abs(q.a.w - list[0].w) < list[0].w * 0.02) { it.scale = MC.apx.fitScale(q.a, o, list[0]); if (d.own !== true && !d.id) { it.x = 0; it.y = 0; } } /* capas del mismo tamaño que el fondo: ya vienen colocadas */ } else it.scale = MC.apx.fitScale(q.a, o, list[0]); p.overlays.push(it); made.push(it); });
    d.texts.forEach((q) => { const x = typeof q === 'function' ? q(p) : q, c = copy(x); c.id = MC.uid(); c.start = r2(at + x.start); c.track = Math.max(0, x.track || 0); ensure(c.track + 1); p.texts.push(c); });
    let miss = 0; for (const q of d.sounds) { const lib = MC.audio.LIBRARY.find((x) => x.id === q.lib); if (!lib) { miss++; continue; } const c = await MC.audio.libClip(lib, Math.max(0, at + q.rel), q.vr); Object.keys(q).forEach((k) => { if (!['lib', 'rel', 'vr'].includes(k)) c[k] = q[k]; }); p.clips.push(c); }
    return { made, miss, empty: Math.max(0, slots.length - n) };
  };
  /* pasa el estilo de la plantilla a una escena que ya existe, capa a capa y sin tocar imágenes ni tiempos */
  Z.restyle = (p, d, it) => {
    const sc = MC.apx.scene(p, it), o = MC.renderOpts(p); let n = 0; sc.members.forEach((q, i) => { const s = d.slots[i]; if (!s) return; ['anim', 'look', 'shape', 'blend', 'opacity', 'fx', 'tin', 'tout', 'cut', 'pxMove', 'pxAmt', 'pxCurve', 'pxHold0', 'pxHold1', 'pxZ', 'pxOff'].forEach((k) => { if (s.p[k] == null) delete q[k]; else q[k] = copy(s.p[k]); }); if (q.opacity == null) q.opacity = 1; (q.fx || []).forEach((f) => { f.id = MC.uid(); }); n++; }); return n;
  };

  /* guardadas en este navegador; se llevan a otro equipo con un archivo */
  Z.list = () => { try { const l = JSON.parse(MC.store.get('sctpl', '[]')); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
  const put = (l) => { const s = JSON.stringify(l); MC.store.set('sctpl', s); return MC.store.get('sctpl', '') === s; };
  Z.saveTpl = (d) => put(Z.list().concat([Object.assign({ id: MC.uid() }, d)]));
  Z.remove = (id) => put(Z.list().filter((q) => q.id !== id));
  Z.exportText = () => JSON.stringify({ app: 'motioncomic-scenes', v: 1, list: Z.list() });
  const okTpl = (d) => d && typeof d.name === 'string' && +d.dur > 0 && Array.isArray(d.slots) && d.slots.length && d.slots.every((s) => s && s.p && typeof s.p === 'object' && +s.dur > 0 && +s.rel >= -1 && +s.tr >= 0) && Array.isArray(d.texts) && Array.isArray(d.sounds);
  Z.importText = (s) => { const o = JSON.parse(s); if (!o || o.app !== 'motioncomic-scenes' || !Array.isArray(o.list)) return 0; const l = o.list.filter(okTpl).map((d) => Object.assign({}, d, { id: MC.uid(), name: d.name.slice(0, 60) })); return l.length && put(Z.list().concat(l)) ? l.length : 0; };
  /* de fábrica */
  Z.builtin = () => {
    const t = MC.t, bg = (dur, p) => ({ rel: 0, dur, tr: 0, cut: false, full: true, k: 1, h: 1, p: p || {} }), ch = (tr, rel, dur, hh, p) => ({ rel, dur, tr, cut: true, full: false, h: hh, p: p || {} }), an = (type, dur, delay) => ({ type, dur: dur || 0.6, ease: 'out', delay: delay || 0 });
    const fx = (type, start, o) => Object.assign(MC.newFx(type, start), o), tx = (kind, start, dur, es, en, o) => (p) => { const x = MC.newText(kind, start, p); Object.assign(x, { dur, track: 4 }, o); x.t = {}; x.t[p.lang || 'es'] = t(es, en); delete x.id; return x; };
    return [
      { name: t('Diálogo a dos', 'Two-way dialogue'), dur: 6, slots: [bg(6, { pxMove: 'zoomin', pxAmt: 0.7 }), ch(1, 0, 6, 0.86, { x: -0.22, y: 0.08 }), ch(2, 0, 6, 0.86, { x: 0.22, y: 0.08 })], texts: [tx('bubble', 0.6, 2.3, '¿Lo has visto?', 'Did you see it?', { x: -0.17, y: -0.3 }), tx('bubble', 3.2, 2.4, 'Ojalá no.', 'I wish I had not.', { x: 0.18, y: -0.32 })], sounds: [{ lib: 'bocadillo', vr: 0, rel: 0.6, track: 'sfx', vol: 0.6 }, { lib: 'bocadillo', vr: 1, rel: 3.2, track: 'sfx', vol: 0.6 }] },
      { name: t('Golpe de acción', 'Action hit'), dur: 3, slots: [bg(3, { pxMove: 'zoomin', pxAmt: 1.6, pxCurve: 'out', fx: [fx('speed', 0.5, { dur: 1.1 }), fx('impact', 0.5)] }), ch(1, 0, 3, 0.95, { y: 0.04, anim: { in: an('zoom', 0.45) } })], texts: [tx('sfx', 0.5, 1.4, '¡CRASH!', 'CRASH!', {})], sounds: [{ lib: 'whoosh', vr: 0, rel: 0.1, track: 'sfx', vol: 0.8 }, { lib: 'impacto-anime', vr: 0, rel: 0.5, track: 'sfx' }] },
      { name: t('Gran revelación', 'Big reveal'), dur: 5, slots: [bg(5, { pxMove: 'zoomout', pxAmt: 1.4, pxHold0: 0.6, cut: { type: 'flash', dur: 0.5 } }), ch(1, 1, 4, 0.9, { y: 0.05, anim: { in: an('up', 0.9) } })], texts: [], sounds: [{ lib: 'braam', vr: 0, rel: 0, track: 'sfx', vol: 0.8 }] },
      { name: t('Paisaje con narrador', 'Landscape with narrator'), dur: 6, slots: [bg(6, { pxMove: 'right', pxAmt: 0.9, pxHold1: 0.8 })], texts: [tx('box', 0.8, 4.6, 'Muy lejos de allí…', 'Far away from there…', {})], sounds: [] },
      { name: t('Título', 'Title card'), dur: 4, slots: [bg(4, { pxMove: 'zoomin', pxAmt: 0.5, look: { adj: { bright: 0.55, blur: 4 } } })], texts: [tx('sfx', 0.4, 3.4, 'CAPÍTULO 1', 'CHAPTER 1', { rot: 0, size: 0.085, w: 0.92, y: 0, color: '#ffffff', stroke: '#14141c', anim: 'pop' })], sounds: [{ lib: 'sub-boom', vr: 0, rel: 0.35, track: 'sfx' }] },
    ];
  };

  /* ---------- cortes al ritmo ---------- */
  /* tramos seguidos de la pista más baja: cada escena o grupo con su principio y su final */
  Z.runs = (p) => {
    const all = MC.apx.scenes(p).filter((b) => !(p.xshots || []).some((x) => !x.adj && (x.xtrack || 0) < b.track && x.start <= b.start + 0.05 && x.start + x.duration >= b.start + b.dur - 0.05)).map((b) => ({ k: 'o', it: b, a: b.start, b: b.start + b.dur, tr: b.track })).concat((p.xshots || []).filter((x) => !x.adj).map((x) => ({ k: 'x', it: x, a: x.start, b: x.start + x.duration, tr: x.xtrack || 0 }))).sort((x, y) => x.a - y.a || x.tr - y.tr), out = [];
    all.forEach((q) => { const l = out[out.length - 1]; if (!l || q.a >= l.b - 0.06) out.push(q); }); return out;
  };
  /* mode 0: cada corte va al pulso más cercano; n > 0: cada escena dura n pulsos. Devuelve cuántos cortes se han movido. */
  Z.toBeat = (p, mode, sync) => {
    const beats = (p.notes || []).filter((n) => n.kind === 'beat').map((n) => n.t).sort((a, b) => a - b), runs = Z.runs(p); if (!beats.length || !runs.length) return { n: 0, runs: runs.length, beats: beats.length };
    const near = (t, lo) => { let b = null; beats.forEach((x) => { if (x > lo + 0.24 && (b === null || Math.abs(x - t) < Math.abs(b - t))) b = x; }); return b; };
    /* todo lo que hay en cada escena se mueve con ella (menos la música y la voz) */
    const own = runs.map((r, i) => { const lo = r.a - 0.06, hi = i < runs.length - 1 ? runs[i + 1].a - 0.06 : Infinity, inn = (s) => s >= lo && s < hi, g = []; p.overlays.forEach((q) => { if (inn(q.start)) g.push([q, 'dur', q.start, q.start + q.dur]); }); (p.xshots || []).forEach((q) => { if (inn(q.start)) g.push([q, 'duration', q.start, q.start + q.duration]); }); p.texts.forEach((q) => { if (!q.link && inn(q.start)) g.push([q, q.kind === 'sub' ? null : 'dur', q.start, q.start + (q.dur || 0)]); }); const vids = p.overlays.map((q) => q.audioClip).filter(Boolean); p.clips.forEach((q) => { if (q.track === 'sfx' && !vids.includes(q.id) && inn(q.start)) g.push([q, null, q.start, 0]); }); return g; });
    let cur = runs[0].a, moved = 0;
    if (mode > 0) { const f = near(cur, -1); if (f != null && Math.abs(f - cur) < 1.2 && runs[0].a > 0.05) cur = f; }
    runs.forEach((r, i) => {
      const gap = i ? Math.max(0, r.a - runs[i - 1].b) : 0, len = r.b - r.a; if (i && gap > 0.06) cur = mode > 0 ? cur : cur + gap; const start = cur; let end = start + len;
      if (mode > 0) { const j = beats.findIndex((x) => x > start + 0.05), e = j < 0 ? null : beats[j + mode - 1]; if (e != null) end = e; else return shift(i, start, start + len); }
      else { const e = near(end, start); if (e != null && Math.abs(e - end) <= 0.6) end = e; }
      const it = r.it, as = r.k === 'o' && it.kind === 'video' && !it.loop ? MC.assets.get(it.assetId) : null; if (as && as.dur) { const max = start + (as.dur - (it.offset || 0)) / (it.speed || 1); if (end > max + 0.02) { const ok = beats.filter((x) => x <= max && x > start + 0.24); end = ok.length ? ok[ok.length - 1] : max; } }
      shift(i, start, end);
    });
    function shift(i, start, end) { const r = runs[i]; if (Math.abs(end - r.b) > 0.011 || Math.abs(start - r.a) > 0.011) moved++; own[i].forEach((g) => { const q = g[0], ns = Math.max(0, r2(start + (g[2] - r.a))); q.start = Math.min(ns, r2(Math.max(start, end - 0.2))); if (g[1]) { const at = Math.abs(g[3] - r.b) < 0.08 || g[3] > r.b; q[g[1]] = r2(Math.max(0.2, at && g[3] - r.b < 0.08 ? end - q.start : Math.min(g[3] - g[2], at ? g[3] - g[2] : Math.max(0.2, end - q.start)))); } }); cur = end; }
    if (sync) p.overlays.forEach(sync); return { n: moved, runs: runs.length, beats: beats.length };
  };
})();

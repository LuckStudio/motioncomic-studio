/* Audio: importar, ondas, mezcla con ducking, reproducción, micrófono y biblioteca de sonidos generada por código (PRD 11). */
(function () {
  const MC = window.MC;
  const PEAK_RATE = 50; // barras de onda por segundo
  const buffers = new Map(); // assetId -> { buffer, peaks, dur, name }
  let actx = null;
  const A = (MC.audio = { buffers, TRACKS: ['voz', 'sfx', 'musica'] });

  const live = () => actx || (actx = new (window.AudioContext || window.webkitAudioContext)());
  const decode = (ab) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(ab);

  function peaksOf(buf) {
    const n = Math.max(1, Math.ceil(buf.duration * PEAK_RATE)), step = Math.max(1, Math.floor(buf.length / n)), out = new Uint8Array(n);
    const ch = [];
    for (let c = 0; c < buf.numberOfChannels; c++) ch.push(buf.getChannelData(c));
    for (let i = 0; i < n; i++) {
      let m = 0;
      for (let j = i * step; j < Math.min(buf.length, (i + 1) * step); j += 8) for (let c = 0; c < ch.length; c++) m = Math.max(m, Math.abs(ch[c][j]));
      out[i] = Math.min(255, Math.round(m * 255));
    }
    return out;
  }
  A.get = (id) => buffers.get(id) || null;
  A.add = async (blob, name, existingId) => {
    const buffer = await decode(await blob.arrayBuffer());
    const id = existingId || MC.uid(), peaks = peaksOf(buffer);
    await MC.db.put('assets', { id, name, blob, type: blob.type || 'audio/wav', kind: 'audio', dur: buffer.duration, peaks });
    const a = { id, name, buffer, peaks, dur: buffer.duration };
    buffers.set(id, a);
    return a;
  };
  /* Audio que va dentro de otro archivo (la pista de sonido de un vídeo): no se guarda dos veces, apunta al vídeo. */
  A.addFrom = async (blob, name, id, srcId) => {
    const buffer = await decode(await blob.arrayBuffer());
    const peaks = peaksOf(buffer);
    await MC.db.put('assets', { id, name, kind: 'audio', src: srcId, dur: buffer.duration, peaks });
    const a = { id, name, buffer, peaks, dur: buffer.duration };
    buffers.set(id, a);
    return a;
  };
  A.load = async (id) => {
    if (buffers.has(id)) return buffers.get(id);
    const rec = await MC.db.get('assets', id);
    if (!rec) return A.fromLib(id);
    const src = rec.src ? await MC.db.get('assets', rec.src) : rec;
    if (!src || !src.blob) return null;
    const buffer = await decode(await src.blob.arrayBuffer());
    const a = { id, name: rec.name, buffer, peaks: rec.peaks || peaksOf(buffer), dur: buffer.duration };
    buffers.set(id, a);
    return a;
  };
  A.newClip = (track, asset, start) => ({ id: MC.uid(), track, assetId: asset.id, name: asset.name.replace(/\.[a-z0-9]+$/i, ''), start: Math.max(0, start), offset: 0, dur: asset.dur, vol: 1, fadeIn: 0, fadeOut: 0 });

  /* ---------- tratamiento de cada clip: sitio (izquierda o derecha), tono y efecto ---------- */
  A.FX = [['', 'Natural', 'Natural'], ['clara', 'Voz más clara', 'Clearer voice'], ['telefono', 'Teléfono', 'Telephone'], ['radio', 'Radio antigua', 'Old radio'], ['megafono', 'Megáfono', 'Megaphone'], ['pensar', 'Pensamiento', 'Inner thought'], ['sala', 'Habitación', 'Room'], ['iglesia', 'Sala grande', 'Large hall'], ['cueva', 'Cueva', 'Cave'], ['pared', 'Detrás de una pared', 'Behind a wall'], ['agua', 'Bajo el agua', 'Under water'], ['robot', 'Robot', 'Robot'], ['eco', 'Eco', 'Echo']];
  /* devuelve el nodo de entrada de la cadena; k = intensidad (0 a 1) */
  A.fxChain = (ac, type, k, dest) => {
    const Y = MC.synth, F = (ty, f, q, g) => { const b = ac.createBiquadFilter(); b.type = ty; b.frequency.value = f; if (q) b.Q.value = q; if (g != null) b.gain.value = g; return b; }, G = (x) => { const g = ac.createGain(); g.gain.value = x; return g; };
    const inp = G(1), dry = G(1 - k), wet = G(k); inp.connect(dry); dry.connect(dest); wet.connect(dest); const line = (...n) => { let c = inp; n.forEach((x) => { c.connect(x); c = x; }); c.connect(wet); };
    const rev = (room, amt, pre) => { const c = ac.createConvolver(); c.normalize = true; c.buffer = Y.ir(ac, room, ac.sampleRate); const g = G(amt * k); let s = inp; if (pre) { s.connect(pre); s = pre; } s.connect(c); c.connect(g); g.connect(dest); dry.gain.value = 1; };
    if (type === 'clara') { const c = ac.createDynamicsCompressor(); c.threshold.value = -26; c.ratio.value = 3.2; c.attack.value = 0.004; c.release.value = 0.16; line(F('highpass', 85), F('peaking', 260, 1, -3), F('peaking', 3200, 0.9, 4.5), F('highshelf', 8500, 0, 2.5), c, G(1.15)); }
    else if (type === 'telefono') line(F('highpass', 420, 0.9), F('highpass', 380), F('lowpass', 3100, 0.9), F('peaking', 1500, 1, 6), Y.drive(ac, 2), G(0.9));
    else if (type === 'radio') line(F('highpass', 320), F('lowpass', 4200), F('peaking', 1900, 1.2, 7), Y.drive(ac, 4), F('lowpass', 5000), G(0.6));
    else if (type === 'megafono') { line(F('highpass', 520), F('peaking', 1700, 1.6, 10), Y.drive(ac, 7), F('lowpass', 4300), G(0.55)); const g = G(0.18 * k), c = ac.createConvolver(); c.buffer = Y.ir(ac, 'calle', ac.sampleRate); inp.connect(c); c.connect(g); g.connect(dest); }
    else if (type === 'pensar') { rev('salon', 0.6, F('highpass', 260)); }
    else if (type === 'sala') rev('sala', 0.55); else if (type === 'iglesia') rev('salon', 0.75); else if (type === 'cueva') rev('cueva', 0.95);
    else if (type === 'pared') line(F('lowpass', 520, 0.5), F('lowpass', 700), G(1.25));
    else if (type === 'agua') { const l = F('lowpass', 480, 3), o = ac.createOscillator(), g = G(160); o.frequency.value = 0.8; o.connect(g); g.connect(l.frequency); o.start(); line(l, F('lowpass', 900), G(1.3)); }
    else if (type === 'robot') { const m = G(0), o = ac.createOscillator(); o.type = 'square'; o.frequency.value = 72; o.connect(m.gain); o.start(); const d = ac.createDelay(0.05); d.delayTime.value = 0.011; const fb = G(0.55); d.connect(fb); fb.connect(d); line(m, d, F('highpass', 160), F('peaking', 1800, 1, 5), G(1)); }
    else if (type === 'eco') { dry.gain.value = 1; const d = ac.createDelay(1), fb = G(0.42), g = G(0.55 * k); d.delayTime.value = 0.32; inp.connect(d); const l = F('lowpass', 3000); d.connect(l); l.connect(fb); fb.connect(d); l.connect(g); g.connect(dest); }
    else { dry.gain.value = 1; }
    return inp;
  };
  /* cambia el tono sin cambiar la duración: se remuestrea y se recompone con trozos solapados que encajan (WSOLA) */
  const tuned = new Map();
  A.shiftPitch = (buf, semi) => {
    const r = Math.pow(2, semi / 12), sr = buf.sampleRate, n = buf.length, chs = MC.synth.chans(buf), H = Math.round(sr * 0.022), W = H * 2, S = Math.round(sr * 0.009), out = new AudioBuffer({ numberOfChannels: chs.length, length: n, sampleRate: sr });
    const m = Math.floor(n / r), rs = chs.map((c) => { const y = new Float32Array(m + W + S + 2); for (let i = 0; i < m; i++) { const x = i * r, k = Math.floor(x), f = x - k; y[i] = c[k] * (1 - f) + (c[k + 1] || 0) * f; } return y; }), ref = rs[0], win = new Float32Array(W); for (let i = 0; i < W; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / W);
    const od = chs.map((q, c) => out.getChannelData(c)); let prev = 0;
    for (let o = -H, first = true; o < n; o += H) {
      const want = Math.round((o / n) * m); let best = Math.max(0, want);
      if (!first) { const tail = prev + H; let bs = -Infinity; for (let d = -S; d <= S; d += 6) { const s = want + d; if (s < 0 || s + W >= ref.length) continue; let cc = 0, en = 1e-6; for (let i = 0; i < H; i += 6) { const a = ref[tail + i] || 0, b = ref[s + i]; cc += a * b; en += b * b; } cc /= Math.sqrt(en); if (cc > bs) { bs = cc; best = s; } } }
      for (let c = 0; c < od.length; c++) for (let i = 0; i < W; i++) { const j = o + i; if (j >= 0 && j < n) od[c][j] += (rs[c][best + i] || 0) * win[i]; }
      prev = best; first = false;
    }
    return out;
  };
  A.bufferOf = (c) => { const a = buffers.get(c.assetId); if (!a) return null; if (!c.tone) return a.buffer; const key = c.assetId + ':' + c.tone; if (!tuned.has(key)) { if (tuned.size > 14) tuned.delete(tuned.keys().next().value); tuned.set(key, A.shiftPitch(a.buffer, c.tone)); } return tuned.get(key); };

  /* Voz habla -> la música baja sola. */
  const voiceSpans = (p) => {
    const spans = (p.clips || []).filter((c) => c.track === 'voz').map((c) => [c.start, c.start + c.dur]).sort((a, b) => a[0] - b[0]);
    const m = [];
    spans.forEach((s) => { if (m.length && s[0] <= m[m.length - 1][1] + 0.3) m[m.length - 1][1] = Math.max(m[m.length - 1][1], s[1]); else m.push(s.slice()); });
    return m;
  };

  /* Programa todos los clips en un contexto (en vivo o fuera de línea). from = punto de la línea de tiempo que corresponde a base. */
  A.schedule = (ac, dest, p, from, base, to) => {
    const mix = Object.assign({ voz: 1, sfx: 1, musica: 0.6, duck: true }, p.mix || {}), tg = {}, sources = [], mute = mix.mute || {}, solo = mix.solo || {}, anySolo = A.TRACKS.some((q) => solo[q]);
    const fac = (tr) => (anySolo ? (solo[tr] ? 1 : 0) : mute[tr] ? 0 : 1);
    const isLive = typeof AudioContext !== 'undefined' && ac instanceof AudioContext || (typeof webkitAudioContext !== 'undefined' && ac instanceof webkitAudioContext);
    if (isLive) A.meters = {};
    A.TRACKS.forEach((tr) => { const g = ac.createGain(); g.gain.value = mix[tr] * fac(tr); g.connect(dest); tg[tr] = g; if (isLive) { const an = ac.createAnalyser(); an.fftSize = 512; g.connect(an); A.meters[tr] = an; } });
    if (mix.duck !== false) {
      const tt = (t) => base + Math.max(0, t - from), mm = mix.musica * fac('musica'), duck = mm * 0.28, g = tg.musica.gain;
      const pts = [];
      let inside = false;
      voiceSpans(p).forEach((s) => { if (s[0] <= from && s[1] > from) inside = true; });
      pts.push([base, inside ? duck : mm]);
      voiceSpans(p).forEach((s) => {
        if (s[1] <= from) return;
        if (s[0] > from) { pts.push([tt(s[0]) - 0.18, mm]); pts.push([tt(s[0]), duck]); }
        pts.push([tt(s[1]), duck]); pts.push([tt(s[1]) + 0.5, mm]);
      });
      let last = -1;
      pts.forEach((pt, i) => { const t = Math.max(pt[0], last); last = t; if (i === 0) g.setValueAtTime(pt[1], t); else g.linearRampToValueAtTime(pt[1], t); });
    }
    (p.clips || []).forEach((c) => {
      const a = buffers.get(c.assetId);
      if (!a || c.start + c.dur <= from || (to != null && c.start >= to)) return;
      const skip = Math.max(0, from - c.start), len = Math.min(c.dur - skip, a.buffer.duration - c.offset - skip);
      if (len <= 0) return;
      const src = ac.createBufferSource(), cg = ac.createGain(), when = base + Math.max(0, c.start - from);
      src.buffer = A.bufferOf(c);
      let bus = tg[c.track] || dest; if (c.pan) { const pn = ac.createStereoPanner(); pn.pan.value = Math.max(-1, Math.min(1, c.pan)); pn.connect(bus); bus = pn; }
      if (c.afx) bus = A.fxChain(ac, c.afx, c.afxK == null ? 1 : c.afxK, bus);
      src.connect(cg); cg.connect(bus);
      const fi = c.fadeIn || 0, fo = c.fadeOut || 0, v = c.vol == null ? 1 : c.vol;
      cg.gain.setValueAtTime(fi > 0 && skip < fi ? (v * skip) / fi : v, when);
      if (fi > 0 && skip < fi) cg.gain.linearRampToValueAtTime(v, when + (fi - skip));
      if (fo > 0) { const t0 = Math.max(when + (fi > skip ? fi - skip : 0), when + len - fo); cg.gain.setValueAtTime(v, t0); cg.gain.linearRampToValueAtTime(0, when + len); }
      src.start(when, c.offset + skip, len);
      sources.push(src);
    });
    return { stop() { sources.forEach((s) => { try { s.stop(); } catch (e) { /* ya parado */ } }); } };
  };

  let playing = null, limiter = null;
  A.play = (p, from) => {
    A.stop();
    if (!(p.clips || []).length) return;
    try {
      const ac = live();
      if (ac.state === 'suspended') ac.resume();
      if (!limiter) { limiter = ac.createDynamicsCompressor(); limiter.threshold.value = -2; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.002; limiter.release.value = 0.09; limiter.connect(ac.destination); } /* sin saturar cuando suenan muchas cosas a la vez */
      playing = A.schedule(ac, limiter, p, from, ac.currentTime + 0.06);
    } catch (e) { console.warn('audio', e); }
  };
  A.stop = () => { if (playing) { playing.stop(); playing = null; } A.meters = null; };
  /* Nivel (0 a 1) de cada pista en este instante, para los medidores del mezclador. */
  const lvlBuf = new Uint8Array(512);
  A.levels = () => {
    const out = { voz: 0, sfx: 0, musica: 0 };
    if (!A.meters || !playing) return out;
    A.TRACKS.forEach((tr) => { const an = A.meters[tr]; if (!an) return; an.getByteTimeDomainData(lvlBuf); let m = 0; for (let i = 0; i < an.fftSize; i++) m = Math.max(m, Math.abs(lvlBuf[i] - 128)); out[tr] = Math.min(1, (m / 128) * 1.4); });
    return out;
  };
  A.preview = async (buffer) => {
    const ac = live(); if (ac.state === 'suspended') await ac.resume();
    const s = ac.createBufferSource(); s.buffer = buffer; s.connect(ac.destination); s.start(); return s;
  };

  /* Mezcla final para exportar: estéreo a 48 kHz, con normalización opcional y siempre sin saturar. */
  A.mixdown = async (p, from, to, normalize) => {
    await Promise.all((p.clips || []).filter((c) => !buffers.has(c.assetId)).map((c) => A.load(c.assetId).catch(() => null))); /* lo que aún se estuviera generando */
    if (!(p.clips || []).some((c) => buffers.has(c.assetId) && c.start < to && c.start + c.dur > from)) return null;
    const sr = 48000, ac = new OfflineAudioContext(2, Math.ceil((to - from) * sr), sr);
    A.schedule(ac, ac.destination, p, from, 0, to);
    const out = await ac.startRendering();
    const chs = MC.synth.chans(out);
    if (normalize) { /* sonoridad pedida por TikTok, Instagram, YouTube…: -14 LUFS, con limitador para no pasar de -1 dB */
      const L = MC.synth.loudness(chs, sr).i; if (L > -60) { const g = Math.pow(10, Math.max(-20, Math.min(12, -14 - L)) / 20); chs.forEach((d) => { for (let i = 0; i < d.length; i++) d[i] *= g; }); }
    }
    MC.synth.limit(chs, sr, normalize ? 0.89 : 0.98);
    if (normalize) { /* si el limitador se ha comido volumen, se recupera con una segunda pasada corta */ const L = MC.synth.loudness(chs, sr).i; if (L > -30 && L < -14.8) { const g = Math.pow(10, Math.min(4, -14 - L) / 20); chs.forEach((d) => { for (let i = 0; i < d.length; i++) d[i] *= g; }); MC.synth.limit(chs, sr, 0.89); } }
    return out;
  };

  /* Pausas de la voz: marcadores automáticos y «ajustar planos a la voz». */
  A.voicePauses = (p) => {
    const out = [];
    (p.clips || []).filter((c) => c.track === 'voz').forEach((c) => {
      const a = buffers.get(c.assetId); if (!a) return;
      const d = a.buffer.getChannelData(0), sr = a.buffer.sampleRate, w = Math.round(sr * 0.02), rms = [];
      for (let i = Math.floor(c.offset * sr); i + w < Math.min(d.length, (c.offset + c.dur) * sr); i += w) { let s = 0; for (let j = 0; j < w; j += 2) s += d[i + j] * d[i + j]; rms.push(Math.sqrt(s / (w / 2))); }
      const thr = Math.max(0.008, Math.max.apply(null, rms) * 0.06);
      let run = 0;
      rms.forEach((v, i) => {
        if (v < thr) run++;
        else { if (run * 0.02 >= 0.35) out.push({ t: c.start + (i - run / 2) * 0.02, len: run * 0.02 }); run = 0; }
      });
    });
    return out.sort((x, y) => x.t - y.t);
  };
  A.fitShotsToVoice = (p) => {
    const cuts = A.voicePauses(p).map((x) => x.t), n = p.shots.length;
    const end = Math.max.apply(null, (p.clips || []).filter((c) => c.track === 'voz').map((c) => c.start + c.dur).concat([0]));
    if (n < 2 || cuts.length < n - 1) return false;
    let prev = 0;
    for (let i = 0; i < n - 1; i++) { p.shots[i].duration = Math.max(0.5, Math.round((cuts[i] - prev) * 10) / 10); prev += p.shots[i].duration; }
    p.shots[n - 1].duration = Math.max(0.5, Math.round((end - prev) * 10) / 10);
    return true;
  };

  /* ---------- sonidos de la biblioteca y duración a medida ---------- */
  /* cada sonido de la biblioteca es un único recurso con nombre fijo: usarlo veinte veces no ocupa veinte veces, y si falta se vuelve a generar */
  const LIBV = 1, making = new Map();
  A.libRef = (it, vr) => ({ id: 'lib-' + it.id + '-' + (vr || 0) + '-' + LIBV, name: MC.t(it.es, it.en), dur: it.dur });
  A.fromLib = (id) => {
    const m = /^lib-(.+)-(\d+)-\d+$/.exec(id), it = m && A.LIBRARY.find((x) => x.id === m[1]); if (!it) return Promise.resolve(null);
    if (!making.has(id)) making.set(id, A.renderLibrary(it, +m[2]).then((b) => A.add(A.wav(b), MC.t(it.es, it.en) + '.wav', id)).finally(() => making.delete(id)));
    return making.get(id);
  };
  /* al abrir un proyecto: lo guardado se espera; lo que haya que generar se hace mientras ya se ve el proyecto */
  A.ready = async (id) => { if (buffers.has(id) || !/^lib-/.test(id) || (await MC.db.get('assets', id))) return A.load(id); A.fromLib(id).then(() => { if (MC.studioApi && MC.studioApi.redraw) MC.studioApi.redraw(); }).catch(() => null); return null; };
  const toAsset = (buf, name) => A.add(A.wav(buf), name + '.wav');
  A.libClip = async (it, start, vr) => { const a = await A.load(A.libRef(it, vr).id), c = A.newClip(it.kind === 'music' ? 'musica' : 'sfx', a, start); c.lib = it.id; if (vr) c.vr = vr; return c; };
  /* rellena «len» segundos. Las músicas de la biblioteca repiten compases enteros y acaban con su final; los ambientes se repiten sin corte; lo demás, con un fundido cruzado. */
  A.fill = (buf, it, len) => {
    const sr = buf.sampleRate, src = MC.synth.chans(buf), N = buf.length, parts = []; let total = len;
    if (it && it.loop) {
      const E = it.dur - it.loop, n = Math.floor((len - E) / it.bar + 1e-6); if (n < 1) return null; total = n * it.bar + E; const body = n * it.bar; let t = 0; while (t < body - 1e-6) { const d = Math.min(it.loop, body - t); parts.push([t, 0, d, 0.03]); t += d; } parts.push([body, it.loop, E, 0.03]);
    } else { const loopy = it && it.loopable, x = loopy ? 0.02 : Math.min(1.2, buf.duration * 0.2), step = buf.duration - x; let t = 0; while (t < len) { parts.push([t, 0, Math.min(buf.duration, len - t), x]); t += step; } }
    const out = new AudioBuffer({ numberOfChannels: src.length, length: Math.ceil(total * sr), sampleRate: sr });
    parts.forEach((q, i) => { const o = Math.round(q[0] * sr), s0 = Math.round(q[1] * sr), X = Math.round(q[3] * sr), last = i === parts.length - 1, ext = it && it.loop && !last ? X : 0, n = Math.min(N - s0, Math.round(q[2] * sr) + ext); src.forEach((s, c) => { const d = out.getChannelData(c); for (let j = 0; j < n && o + j < d.length; j++) { let g = 1; if (i && j < X) g = Math.sin((j / X) * Math.PI / 2); if (!last && j >= n - X) g *= Math.cos(((j - (n - X)) / X) * Math.PI / 2); d[o + j] += s[s0 + j] * g; } }); });
    if (!(it && it.loop)) { const f = Math.round(Math.min(1.5, len * 0.2) * sr); for (let c = 0; c < src.length; c++) { const d = out.getChannelData(c); for (let j = 0; j < f; j++) d[d.length - 1 - j] *= j / f; } }
    return out;
  };
  A.stretchTo = async (c, len) => {
    const it = c.lib && A.LIBRARY.find((x) => x.id === c.lib), a = it ? null : await A.load(c.assetId), src = it ? await A.renderLibrary(it, c.vr) : a && a.buffer; if (!src) return false;
    const b = A.fill(src, it, Math.min(len, 900)); if (!b) return false; const n = await toAsset(b, c.name); c.assetId = n.id; c.offset = 0; c.dur = Math.round(b.duration * 100) / 100; c.filled = true; return true;
  };
  /* clips que vienen de la biblioteca anterior a la 0.34 (se reconocen por su nombre): se pueden cambiar por la versión nueva */
  const OLD = { 'Salto (boing)': 'salto', 'Jump (boing)': 'salto', 'Música · Retro (chiptune)': 'retro', 'Music · Retro (chiptune)': 'retro' };
  const oldLib = (c) => { const id = OLD[c.name]; return A.LIBRARY.find((x) => (id ? x.id === id : x.es === c.name || x.en === c.name)); };
  A.oldClips = (p) => (p.clips || []).filter((c) => !c.lib && oldLib(c));
  A.renewOld = async (p) => { let n = 0; for (const c of A.oldClips(p)) { const it = oldLib(c), a = buffers.get(c.assetId), whole = !a || (c.offset < 0.02 && c.dur >= a.dur - 0.08), q = await A.libClip(it, c.start); c.assetId = q.assetId; c.lib = q.lib; if (whole) { c.dur = q.dur; c.offset = 0; } else { c.offset = Math.min(c.offset, Math.max(0, q.dur - 0.2)); c.dur = Math.min(c.dur, q.dur - c.offset); } n++; } return n; };
  /* sonido que le va a cada transición */
  A.forTransition = (v) => (/^(cut)$/.test(v) ? null : /zoom/.test(v) ? 'zoom-rapido' : /glitch|pixel|static/.test(v) ? 'glitch-hit' : /flash|fadew|light|burn/.test(v) ? 'destello' : /fade|dissolve|blur/.test(v) ? 'swoosh' : /page|flip|tear|paper/.test(v) ? 'pagina' : /ink|splash|drip/.test(v) ? 'plop' : /shake|impact|smash/.test(v) ? 'barrido' : 'whoosh');

  /* Micrófono */
  A.record = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('sin micrófono');
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const rec = new MediaRecorder(stream), chunks = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    return { start: () => rec.start(), cancel: () => { try { rec.stop(); } catch (e) { /* parado */ } stream.getTracks().forEach((t) => t.stop()); }, stop: () => new Promise((res) => { rec.onstop = () => { stream.getTracks().forEach((t) => t.stop()); res(new Blob(chunks, { type: rec.mimeType || 'audio/webm' })); }; rec.stop(); }) };
  };

  /* WAV de 16 bits para guardar los sonidos generados como archivos normales. */
  A.wav = (buf) => {
    const ch = buf.numberOfChannels, n = buf.length, ab = new ArrayBuffer(44 + n * ch * 2), v = new DataView(ab);
    const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
    v.setUint32(24, buf.sampleRate, true); v.setUint32(28, buf.sampleRate * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * ch * 2, true);
    const data = []; for (let c = 0; c < ch; c++) data.push(buf.getChannelData(c));
    let o = 44;
    for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { v.setInt16(o, Math.max(-1, Math.min(1, data[c][i])) * 32767, true); o += 2; }
    return new Blob([ab], { type: 'audio/wav' });
  };
})();

/* Motor de sonido por código: con él se fabrican todos los efectos y músicas de la biblioteca (sin archivos ni licencias).
   - Estéreo, con sala (reverberación propia), saturación suave y ruido blanco, rosa o marrón.
   - Modelos para que suene a cosas de verdad: golpe con cuerpo, resonancias de metal/cristal/madera, cuerda pulsada, granos (gotas, chispas).
   - Acabado: todos salen con la misma sonoridad (medida como en la norma BS.1770), sin saturar y sin chasquidos al empezar o acabar.
   Los sonidos son siempre iguales para el mismo número de variación: el azar lleva semilla. */
(function () {
  'use strict';
  const MC = window.MC, A = MC.audio, SR = 44100;
  const Y = (MC.synth = { SR });
  Y.hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  Y.rng = (seed) => { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const hash = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; };

  /* salas: segundos de cola, brillo (0 oscura, 1 brillante) y retardo inicial */
  const ROOMS = { cabina: [0.22, 0.55, 0.004], sala: [0.6, 0.5, 0.01], calle: [1.1, 0.35, 0.03], placa: [1.5, 0.8, 0.012], salon: [2.4, 0.5, 0.022], cueva: [3.6, 0.25, 0.04] };
  const irs = new Map();
  Y.ir = (ac, room, sr) => {
    const q = ROOMS[room] || ROOMS.sala; sr = sr || SR; const key = room + sr; let d = irs.get(key);
    if (!d) {
      const n = Math.ceil((q[0] * 1.15 + q[2]) * sr), pre = Math.round(q[2] * sr); d = [new Float32Array(n), new Float32Array(n)];
      d.forEach((ch, c) => {
        const R = Y.rng(77 + c * 991 + hash(room)); let lp = 0;
        for (let i = pre; i < n; i++) { const t = (i - pre) / sr, a = Math.min(1, (0.25 + 0.7 * q[1]) * Math.exp(-t * (2.2 - 1.6 * q[1]) / q[0]) + 0.03); lp += a * (R() * 2 - 1 - lp); ch[i] = lp * Math.exp((-6.9 * t) / q[0]) * Math.min(1, t / 0.004); }
        for (let e = 0; e < 7; e++) { const i = pre + Math.round((0.003 + R() * 0.045 * Math.min(1.6, q[0])) * sr); if (i < n) ch[i] += (R() > 0.5 ? 1 : -1) * 0.7 * Math.pow(0.78, e); }
      });
      irs.set(key, d);
    }
    const b = ac.createBuffer(2, d[0].length, sr); b.copyToChannel(d[0], 0); b.copyToChannel(d[1], 1); return b;
  };
  const curves = {};
  Y.drive = (ac, k) => { const s = ac.createWaveShaper(); if (!curves[k]) { const n = 1025, c = new Float32Array(n), as = k === 'asim', m = as ? 1 : Math.tanh(k), z0 = Math.tanh(0.8); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = as ? Math.tanh(x * 6 + 0.8) - z0 : Math.tanh(x * k) / m; } curves[k] = c; } s.curve = curves[k]; s.oversample = '2x'; return s; };

  /* Caja de herramientas que recibe cada sonido. v = factor de tono de la variación. */
  Y.kit = (ac, o) => {
    const R = Y.rng(o.seed), v = o.v || 1, D = o.dur, k = { ac, R, v, D, notes: o.notes };
    const r = (a, b) => a + (b - a) * R(), G = (x, to) => { const g = ac.createGain(); g.gain.value = x; if (to) g.connect(to); return g; };
    const master = ac.createBiquadFilter(); master.type = 'highpass'; master.frequency.value = o.low || 28; master.connect(ac.destination);
    const out = G(1, master);
    /* graves que también se oyen en un móvil: sus armónicos se añaden por encima de 170 Hz, donde sí llega un altavoz pequeño */
    if (o.exc) { const f = (ty, hz2) => { const b = ac.createBiquadFilter(); b.type = ty; b.frequency.value = hz2; return b; }, a = f('lowpass', 150), w = Y.drive(ac, 'asim'), h1 = f('highpass', 170), h2 = f('highpass', 170), l1 = f('lowpass', 1300); out.connect(a); a.connect(w); w.connect(h1); h1.connect(h2); h2.connect(l1); l1.connect(G(o.exc, master)); }
    const send = G(1), conv = ac.createConvolver(); conv.buffer = Y.ir(ac, o.room || 'sala'); send.connect(conv); conv.connect(G(o.wet == null ? 1 : o.wet, out));
    k.r = r; k.out = out; k.gain = G;
    /* salida de una capa: q.pan, q.s (envío a la sala), q.drv (saturación), q.lp / q.hp / q.bp (filtros), q.to */
    k.bus = (q) => {
      q = q || {}; const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, q.pan || 0)); if (q.pan1 != null) { p.pan.setValueAtTime(q.pan || 0, q.t || 0); p.pan.linearRampToValueAtTime(q.pan1, (q.t || 0) + (q.d || D)); }
      p.connect(q.to || out); const s = q.s == null ? 0.12 : q.s; if (s && !q.to) p.connect(G(s, send));
      let n = p; if (q.drv) { const w = Y.drive(ac, q.drv); w.connect(n); n = w; } return n;
    };
    /* volumen: ataque recto y caída natural (exponencial). q.env = [[t, v]…] dibuja la curva a mano */
    k.env = (t, a, pk, d, to, q) => {
      const g = ac.createGain(), x = g.gain; x.value = 0; x.setValueAtTime(0, t);
      if (q && q.env) q.env.forEach((e) => x.linearRampToValueAtTime(e[1] * pk, t + e[0]));
      else { const h = (q && q.h) || 0; x.linearRampToValueAtTime(pk, t + a); if (h) x.setValueAtTime(pk, t + a + h); x.setTargetAtTime(0, t + a + h, d / 5); x.setValueAtTime(pk * Math.exp(-5 * 0.8), t + a + h + d * 0.8); x.linearRampToValueAtTime(0, t + a + h + d); }
      g.connect(to); return g;
    };
    const fl = (list, to, t, d) => { let n = to; (list || []).slice().reverse().forEach((f) => { const b = ac.createBiquadFilter(); b.type = { lp: 'lowpass', hp: 'highpass', bp: 'bandpass', pk: 'peaking', hs: 'highshelf' }[f[0]]; b.frequency.setValueAtTime(Math.min(20000, f[1] * v), t); if (f[2]) b.Q.value = f[2]; if (f[3]) b.frequency.exponentialRampToValueAtTime(Math.min(20000, f[3] * v), t + (f[4] || d)); if (f[5]) f[5].forEach((p) => b.frequency.exponentialRampToValueAtTime(Math.min(20000, p[1] * v), t + p[0])); b.connect(n); n = b; k.lastF = b; }); return n; };
    k.fl = fl;
    /* oscilador: q.f1 con q.drop (constante de caída) o rampa; q.vib [Hz, cents]; q.fm [razón, índice, caída] */
    k.o = (t, d, f, q) => {
      q = q || {}; const a = q.a == null ? 0.004 : q.a, len = q.env ? q.env[q.env.length - 1][0] : a + (q.h || 0) + d, g = k.env(t, a, q.g == null ? 0.5 : q.g, d, fl(q.fl, k.bus(Object.assign({ t, d: len }, q)), t, len), q), n = q.uni || 1;
      for (let i = 0; i < n; i++) {
        const x = ac.createOscillator(); x.type = q.ty || 'sine'; x.frequency.setValueAtTime(f * v, t); x.detune.value = (q.det || 0) + (n > 1 ? ((i / (n - 1)) * 2 - 1) * (q.spr || 12) : 0);
        if (q.f1) { if (q.drop) x.frequency.setTargetAtTime(q.f1 * v, t, q.drop); else x.frequency.exponentialRampToValueAtTime(q.f1 * v, t + (q.gt || len)); }
        if (q.fp) q.fp.forEach((p) => x.frequency.exponentialRampToValueAtTime(p[1] * v, t + p[0]));
        if (q.vib) { const l = ac.createOscillator(), lg = G(q.vib[1], x.detune); l.frequency.value = q.vib[0]; if (q.vib[2]) { lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(q.vib[1], t + q.vib[2]); } l.connect(lg); l.start(t); l.stop(t + len + 0.02); }
        if (q.fm) { const m = ac.createOscillator(), mg = ac.createGain(); m.frequency.setValueAtTime(f * v * q.fm[0], t); if (q.f1) m.frequency.exponentialRampToValueAtTime(q.f1 * v * q.fm[0], t + len); mg.gain.setValueAtTime(f * v * q.fm[1], t); mg.gain.setTargetAtTime(0, t, (q.fm[2] || len) / 4); m.connect(mg); mg.connect(x.frequency); m.start(t); m.stop(t + len + 0.02); }
        if (n > 1) x.connect(G(1 / Math.sqrt(n), g)); else x.connect(g); x.start(t); x.stop(t + len + 0.02);
      }
      return g;
    };
    /* ruido estéreo: q.c color 'w' blanco, 'p' rosa, 'b' marrón; q.fl filtros [[tipo, Hz, Q, HzFinal]] */
    k.n = (t, d, q) => {
      q = q || {}; const a = q.a == null ? 0.002 : q.a, len = q.env ? q.env[q.env.length - 1][0] : a + (q.h || 0) + d, N = Math.ceil((len + 0.03) * SR), b = ac.createBuffer(2, N, SR), w = q.w == null ? 1 : q.w, mono = new Float32Array(N);
      const fill = (z) => { if (q.c === 'p') { let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < N; i++) { const x = R() * 2 - 1; b0 = 0.99765 * b0 + x * 0.099; b1 = 0.963 * b1 + x * 0.2965; b2 = 0.57 * b2 + x * 1.0527; z[i] = (b0 + b1 + b2 + x * 0.1848) * 0.3; } } else if (q.c === 'b') { let l = 0; for (let i = 0; i < N; i++) { l = (l + 0.02 * (R() * 2 - 1)) / 1.02; z[i] = l * 3.5; } } else for (let i = 0; i < N; i++) z[i] = R() * 2 - 1; };
      fill(mono); const side = new Float32Array(N); if (w) fill(side); const L = b.getChannelData(0), Q = b.getChannelData(1); for (let i = 0; i < N; i++) { L[i] = mono[i] * (1 - w * 0.5) + side[i] * w * 0.5; Q[i] = mono[i] * (1 - w * 0.5) - side[i] * w * 0.5; }
      const s = ac.createBufferSource(); s.buffer = b; const g = k.env(t, a, q.g == null ? 0.5 : q.g, d, k.bus(Object.assign({ t, d: len }, q)), q); s.connect(fl(q.fl, g, t, len)); s.start(t); return g;
    };
    /* golpe con cuerpo: tono que cae muy rápido + chasquido inicial + aire */
    k.hit = (t, q) => {
      const f = q.f || 60, g = q.g == null ? 0.9 : q.g, d = q.d || 0.35, s = q.s == null ? 0.15 : q.s, pan = q.pan || 0;
      k.o(t, d, f * (q.up || 3.2), { f1: f, drop: q.drop || 0.022, a: 0.001, g, s: s * 0.5, drv: q.drv || 2.2, pan });
      if (q.k !== 0) k.n(t, 0.012, { g: g * (q.k == null ? 0.6 : q.k), a: 0.0004, fl: [['hp', 1800]], s, pan, w: 0.4 });
      if (q.air !== 0) k.n(t, q.ad || d * 0.45, { c: 'p', g: g * (q.air == null ? 0.7 : q.air), a: 0.001, fl: [['lp', q.af || 1700, 0.7, (q.af || 1700) * 0.25]], s: s * 1.4, pan });
    };
    /* resonancias: lista de [razón, volumen, caída]; imita metal, cristal, madera o campanas */
    k.modal = (t, f, parts, q) => { q = q || {}; parts.forEach((p, i) => k.o(t, p[2] * (q.len || 1), f * p[0] * (1 + r(-1, 1) * (q.rough || 0)), { a: q.a || 0.0008, g: p[1] * (q.g == null ? 0.4 : q.g), pan: (q.pan || 0) + (i % 2 ? 1 : -1) * Math.min(0.5, i * 0.12) * (q.sp == null ? 1 : q.sp), s: q.s, det: 0 })); };
    /* cuerda pulsada (Karplus-Strong) */
    k.pluck = (t, f, d, q) => {
      q = q || {}; f *= v; const N = Math.ceil(d * SR), P = SR / f, n = Math.max(2, Math.floor(P - 0.5)), fr = P - 0.5 - n, line = new Float32Array(n + 2), b = ac.createBuffer(1, N, SR), z = b.getChannelData(0); let l = 0; const br = q.br == null ? 0.5 : q.br;
      for (let i = 0; i < line.length; i++) { l += br * (R() * 2 - 1 - l); line[i] = l; } let mean = 0; for (let i = 0; i < line.length; i++) mean += line[i]; mean /= line.length; for (let i = 0; i < line.length; i++) line[i] -= mean;
      const fb = Math.pow(0.001, 1 / (f * (q.ring || d))); let ix = 0, prev = 0, ap = 0, apx = 0; const C = (1 - fr) / (1 + fr), M = n;
      for (let i = 0; i < N; i++) { const x = line[ix], y = (x + prev) * 0.5 * fb; prev = x; ap = C * (y - ap) + apx; apx = y; line[ix] = ap; ix = (ix + 1) % M; z[i] = x; }
      let pk = 0; for (let i = 0; i < Math.min(N, 4000); i++) pk = Math.max(pk, Math.abs(z[i])); const kf = 0.9 / (pk || 1), fo = Math.min(N, Math.floor(0.04 * SR)); for (let i = 0; i < N; i++) z[i] *= kf * Math.min(1, i / 20) * Math.min(1, (N - 1 - i) / fo);
      const s = ac.createBufferSource(); s.buffer = b; s.connect(G(q.g == null ? 0.4 : q.g, fl(q.fl, k.bus(q), t, d))); s.start(t);
    };
    /* granos: muchos sonidos diminutos escritos directamente (gotas, chispas, crepitar). fn(i) → { t, f, d, g, pan, n (parte de ruido 0–1), f1 } */
    k.grains = (t, len, n, fn, q) => {
      const N = Math.ceil(len * SR), b = ac.createBuffer(2, N, SR), L = b.getChannelData(0), Q = b.getChannelData(1);
      for (let i = 0; i < n; i++) {
        const e = fn(i), i0 = Math.floor(e.t * SR), m = Math.floor(e.d * 6 * SR), th = ((e.pan || 0) + 1) * Math.PI / 4, gl = Math.cos(th) * e.g, gr = Math.sin(th) * e.g, nx = e.n || 0; let ph = 0, z1 = 0, z2 = 0, f = (e.f || 1000) * v; const fk = e.f1 ? Math.pow(e.f1 / e.f, 1 / m) : 1, at = (e.a || 0.0004) * SR, sf = 2 * Math.sin((Math.PI * Math.min(7000, f)) / SR), sq = e.q || 0.7;
        for (let j = 0; j < m && i0 + j < N; j++) { ph += (f / SR) * 6.28318; f *= fk; let y = Math.sin(ph) * (1 - nx); if (nx) { z1 += sf * z2; const hh = R() * 2 - 1 - z1 - sq * z2; z2 += sf * hh; y += z2 * nx * 2.2; } /* ruido alrededor de su frecuencia */ y *= Math.exp(-j / (e.d * SR)) * Math.min(1, j / at); if (i0 + j >= 0) { L[i0 + j] += y * gl; Q[i0 + j] += y * gr; } }
      }
      const s = ac.createBufferSource(); s.buffer = b; s.connect(fl(q && q.fl, G((q && q.g) || 1, k.bus(q)), t, len)); s.start(t);
    };
    /* barrido de aire: silbido de ruido que sube y baja, con el paso de un lado al otro */
    k.whoosh = (t, d, q) => {
      q = q || {}; const pk = q.pk == null ? 0.45 : q.pk, g = q.g == null ? 0.7 : q.g, lo = q.lo || 260, hi = q.hi || 2600, env = [[d * pk * 0.6, 0.28], [d * pk, 1], [d * (pk + (1 - pk) * 0.45), 0.3], [d, 0]], P = q.pan == null ? -0.6 : q.pan;
      const swp = (m) => [[d * pk, hi * m], [d, lo * 1.4 * m]];
      k.n(t, d, { c: 'p', g, env, fl: [['bp', lo, q.q || 1.1, 0, 0, swp(1)]], pan: P, pan1: -P, s: 0.3, w: 0.7 });
      k.n(t, d, { g: g * 0.35 * (q.hs == null ? 1 : q.hs), env, fl: [['bp', lo * 3, 0.8, 0, 0, swp(2.8)]], pan: P, pan1: -P, s: 0.25 });
      if (q.sub !== 0) k.n(t, d, { c: 'b', g: g * (q.sub || 0.7), env, fl: [['lp', 220]], s: 0.1, w: 0.3 });
    };
    /* voz sin palabras: sierra con dos formantes que cambian por sílabas */
    k.babble = (t, d, q) => {
      const f0 = q.f * v, bus = k.bus(q), g = ac.createGain(), x = g.gain, b1 = ac.createBiquadFilter(), b2 = ac.createBiquadFilter(), src = q.wh ? null : ac.createOscillator(); x.value = 0;
      [b1, b2].forEach((b, i) => { b.type = 'bandpass'; b.Q.value = i ? 9 : 6; b.connect(G(i ? 0.7 : 1, g)); }); g.connect(bus);
      if (src) { src.type = 'sawtooth'; src.frequency.setValueAtTime(f0, t); src.connect(b1); src.connect(b2); src.start(t); src.stop(t + d); }
      else { const n = Math.ceil(d * SR), b = ac.createBuffer(1, n, SR), z = b.getChannelData(0); for (let i = 0; i < n; i++) z[i] = R() * 2 - 1; const s = ac.createBufferSource(); s.buffer = b; s.connect(b1); s.connect(b2); s.start(t); }
      const VW = [[730, 1090], [530, 1840], [390, 1990], [570, 840], [440, 1020], [300, 870], [660, 1720]]; let u = t + r(0, 0.4);
      while (u < t + d - 0.3) { const L = r(0.09, 0.24), w = VW[Math.floor(R() * VW.length)], pk = q.g * r(0.4, 1), sc = q.wh ? 1.7 : 1; b1.frequency.setTargetAtTime(w[0] * r(0.9, 1.1) * sc, u, 0.02); b2.frequency.setTargetAtTime(w[1] * r(0.9, 1.1) * sc, u, 0.02); if (src) src.frequency.setTargetAtTime(f0 * r(0.86, 1.22), u, 0.05); x.setTargetAtTime(pk, u, 0.018); x.setTargetAtTime(pk * 0.08, u + L * 0.7, 0.025); u += L; if (R() < (q.gap == null ? 0.16 : q.gap)) { x.setTargetAtTime(0, u, 0.03); u += r(0.2, 0.7); } }
      x.setTargetAtTime(0, t + d - 0.12, 0.02);
    };
    k.tone = (t, m, d, q) => k.o(t, d, Y.hz(m), q);
    return k;
  };

  /* ---------- medida y acabado ---------- */
  /* sonoridad: filtro K de la norma BS.1770; devuelve la integrada (con puertas) y la mayor de 0,4 s, en LUFS */
  Y.loudness = (chs, sr) => {
    const biq = (x, c) => { const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = c[0] * x[i] + c[1] * x1 + c[2] * x2 - c[3] * y1 - c[4] * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; };
    const shelf = (() => { const f = 1681.97, G = 3.99984, Q = 0.70718, K = Math.tan((Math.PI * f) / sr), Vh = Math.pow(10, G / 20), Vb = Math.pow(Vh, 0.499667), a0 = 1 + K / Q + K * K; return [(Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0]; })();
    const hp = (() => { const f = 38.1355, Q = 0.500327, K = Math.tan((Math.PI * f) / sr), a0 = 1 + K / Q + K * K; return [1, -2, 1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0]; })();
    const hop = Math.round(sr * 0.1), n = Math.max(1, Math.ceil(chs[0].length / hop)), e = new Float64Array(n);
    chs.forEach((c) => { const y = biq(biq(c, shelf), hp); for (let i = 0; i < y.length; i++) e[Math.floor(i / hop)] += y[i] * y[i]; });
    const bl = []; for (let i = 0; i < Math.max(1, n - 3); i++) { let s = 0; for (let j = 0; j < 4; j++) s += e[i + j] || 0; bl.push(s / (hop * 4)); }
    const L = (p) => -0.691 + 10 * Math.log10(Math.max(1e-12, p)), mean = (l) => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length), g1 = bl.filter((p) => L(p) > -70), th = L(mean(g1)) - 10, g2 = g1.filter((p) => L(p) > th);
    return { i: L(mean(g2.length ? g2 : bl)), m: L(Math.max.apply(null, bl)) };
  };
  /* limitador con anticipación: baja el volumen un instante antes del pico; nunca recorta la onda */
  Y.limit = (chs, sr, ceil) => {
    const B = 64, n = chs[0].length, m = Math.ceil(n / B), g = new Float32Array(m + 1).fill(1); let any = false;
    for (let b = 0; b < m; b++) { let p = 0; for (let i = b * B; i < Math.min(n, (b + 1) * B); i++) for (let c = 0; c < chs.length; c++) { const v = Math.abs(chs[c][i]); if (v > p) p = v; } if (p > ceil) { g[b] = ceil / p; any = true; } }
    if (!any) return 1; let lo = 1; g[m] = g[m - 1];
    const w = new Float32Array(m + 2).fill(1); for (let b = 0; b <= m; b++) { w[b] = Math.min(g[b], b ? g[b - 1] : 1, b < m ? g[b + 1] : 1); if (w[b] < lo) lo = w[b]; }
    const at = Math.exp(-B / (sr * 0.0015)), re = Math.exp(-B / (sr * 0.09)); for (let b = 1; b <= m; b++) w[b] = Math.min(w[b], 1 - (1 - w[b - 1]) * re); for (let b = m - 1; b >= 0; b--) w[b] = Math.min(w[b], 1 - (1 - w[b + 1]) * at);
    chs.forEach((c) => { for (let b = 0; b < m; b++) { const g0 = w[b], g1 = w[b + 1]; for (let i = b * B, e = Math.min(n, i + B), j = 0; i < e; i++, j++) c[i] *= g0 + ((g1 - g0) * j) / B; } });
    return lo;
  };
  /* compresor suave de mezcla: acerca los momentos fuertes a la media sin que se note */
  Y.glue = (chs, sr, over, ratio) => {
    const L = Y.loudness(chs, sr).i, H = Math.round(sr * 0.05), n = chs[0].length, m = Math.ceil(n / H) + 1, g = new Float32Array(m + 1).fill(1), e = new Float32Array(m);
    for (let b = 0; b < m; b++) { let s = 0; for (let i = b * H; i < Math.min(n, (b + 1) * H); i += 2) for (let c = 0; c < chs.length; c++) s += chs[c][i] * chs[c][i]; e[b] = (s * 2) / H; }
    let sum = 0, k = 0; e.forEach((x) => { if (x > 1e-6) { sum += x; k++; } }); const ref = 10 * Math.log10(sum / Math.max(1, k) + 1e-12) + over; let cur = 0;
    for (let b = 0; b < m; b++) { let s = 0; for (let j = -2; j <= 2; j++) s += e[Math.max(0, Math.min(m - 1, b + j))]; const d = Math.max(0, 10 * Math.log10(s / 5 + 1e-12) - ref) * (1 - 1 / ratio); cur += (d - cur) * (d > cur ? 0.6 : 0.12); g[b] = Math.pow(10, -cur / 20); } g[m] = g[m - 1];
    chs.forEach((c) => { for (let b = 0; b < m; b++) for (let i = b * H, j = 0; i < Math.min(n, (b + 1) * H); i++, j++) c[i] *= g[b] + ((g[b + 1] - g[b]) * j) / H; }); return L;
  };
  const chansOf = (b) => { const l = []; for (let c = 0; c < b.numberOfChannels; c++) l.push(b.getChannelData(c)); return l; };
  Y.chans = chansOf;
  Y.LUFS = { sfx: -13, music: -17, ambiente: -24 };
  Y.finish = (ac, buf, it, xf) => {
    let b = buf; const n = Math.ceil(it.dur * SR);
    if (xf) { /* ambientes: el final se funde con el principio, así se repiten sin que se note el corte */
      const X = Math.min(buf.length - n, Math.floor(xf * SR)); b = ac.createBuffer(2, n, SR);
      chansOf(buf).forEach((s, c) => { const d = b.getChannelData(c); d.set(s.subarray(0, n)); for (let i = 0; i < X; i++) { const u = i / X; d[i] = s[i] * Math.sin((u * Math.PI) / 2) + s[n + i] * Math.cos((u * Math.PI) / 2); } });
    }
    const chs = chansOf(b), amb = it.cat === 'ambiente'; if (it.kind === 'music') Y.glue(chs, SR, 1, 3);
    const L = Y.loudness(chs, SR), tgt = (amb ? Y.LUFS.ambiente : Y.LUFS[it.kind]) + (it.lv || 0), now = it.kind === 'sfx' && !amb ? L.m : L.i;
    let pk = 0; chs.forEach((c) => { for (let i = 0; i < c.length; i++) { const v = Math.abs(c[i]); if (v > pk) pk = v; } });
    const g = Math.min(Math.pow(10, (tgt - now) / 20), (0.93 / Math.max(1e-6, pk)) * 1.9); /* como mucho, 5,5 dB de limitador */
    chs.forEach((c) => { for (let i = 0; i < c.length; i++) c[i] *= g; }); Y.limit(chs, SR, 0.93);
    if (!xf) { const f0 = 24, f1 = Math.floor(Math.min(0.06, it.dur * 0.08) * SR); chs.forEach((c) => { for (let i = 0; i < f0; i++) c[i] *= i / f0; for (let i = 0; i < f1; i++) c[c.length - 1 - i] *= i / f1; }); }
    return b;
  };
  /* fabrica un sonido de la biblioteca; vr = variación (0 = la de siempre) */
  Y.render = async (it, vr) => {
    vr = vr || 0; const xf = it.loopable ? 1.5 : 0, len = it.dur + xf, ac = new OfflineAudioContext(2, Math.ceil(len * SR), SR);
    it.gen(Y.kit(ac, { seed: hash(it.id) + vr * 7919, v: [1, 0.93, 1.07, 0.87, 1.14][vr % 5], dur: len, room: it.room, wet: it.wet, low: it.low, exc: it.exc == null ? (it.cat === 'ambiente' ? 0.15 : 0.5) : it.exc, notes: it.notes ? await Y.notes(it) : null }));
    return Y.finish(ac, await ac.startRendering(), it, xf);
  };
  /* Músicas: las notas cortas que se repiten (cuerda en staccato, batería…) se fabrican una sola vez, todas seguidas, y luego se colocan. Así el tema sale varias veces antes. */
  Y.notes = async (it) => {
    const list = new Map(); let t = 0; it.notes((id, len, fn) => { if (!list.has(id)) { list.set(id, { t, len, fn }); t += len + 0.02; } });
    if (!list.size) return null; const ac = new OfflineAudioContext(2, Math.ceil(t * SR), SR), k = Y.kit(ac, { seed: 99 + hash(it.id), dur: t, wet: 0, low: 20 }); list.forEach((n) => n.fn(k, n.t));
    const b = await ac.startRendering(); list.forEach((n) => { n.fn = null; }); return { buf: b, list };
  };
  const cache = new Map();
  A.LIBRARY = []; A.CATS = [];
  A.renderLibrary = (it, vr) => { const key = it.id + ':' + (vr || 0); if (!cache.has(key)) { const p = Y.render(it, vr); cache.set(key, p); p.catch(() => cache.delete(key)); if (cache.size > 60) cache.delete(cache.keys().next().value); } return cache.get(key); };
})();

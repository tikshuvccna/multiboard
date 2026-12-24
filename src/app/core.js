'use strict';
// Drawing model: object geometry, rendering, hit testing, transforms.
(function () {
  const MB = (window.MB = window.MB || {});
  const TAU = Math.PI * 2;
  const geomCache = new WeakMap();
  const localCache = new WeakMap();
  const boundsCache = new WeakMap();
  const layoutCache = new WeakMap();
  const imgCache = new Map();
  const mctx = document.createElement('canvas').getContext('2d');
  const scratch = document.createElement('canvas');
  const sctx = scratch.getContext('2d');

  MB.NOTE_W = 200;
  MB.onImageLoad = null;
  const BOX = new Set(['rect', 'ellipse', 'rrect', 'tri', 'diamond', 'pent', 'hex', 'oct', 'star', 'star6', 'burst', 'bubble']);
  MB.BOX = BOX;
  const shapeCache = new WeakMap();
  const isRainbow = (o) => o.fx === 'rainbow' || o.fx === 'neon';
  const isGlow = (o) => o.fx === 'glow' || o.fx === 'neon';

  // ---- stroke geometry ---------------------------------------------------
  function radiusAt(size, p) {
    return Math.max(0.35, (size / 2) * (0.3 + 1.4 * p));
  }

  // Constant-width stroke: quadratic curves through the midpoints.
  function simplePath(pts) {
    const p = new Path2D();
    const n = pts.length / 3;
    p.moveTo(pts[0], pts[1]);
    if (n === 1) { p.lineTo(pts[0] + 0.01, pts[1]); return p; }
    if (n === 2) { p.lineTo(pts[3], pts[4]); return p; }
    for (let i = 1; i < n - 1; i++) {
      const x = pts[i * 3], y = pts[i * 3 + 1];
      p.quadraticCurveTo(x, y, (x + pts[i * 3 + 3]) / 2, (y + pts[i * 3 + 4]) / 2);
    }
    p.lineTo(pts[(n - 1) * 3], pts[(n - 1) * 3 + 1]);
    return p;
  }

  // Resample along the smoothed curve -> flat [x, y, radius, ...]
  function resample(pts, size, usePressure) {
    const n = pts.length / 3;
    const pr = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      if (!usePressure) { pr[i] = 0.5; continue; }
      let s = 0, c = 0;
      for (let j = Math.max(0, i - 2); j <= Math.min(n - 1, i + 2); j++) { s += pts[j * 3 + 2]; c++; }
      pr[i] = s / c;
    }
    const out = [];
    const step = Math.max(0.6, size * 0.12);
    if (n < 3) {
      for (let i = 0; i < n; i++) out.push(pts[i * 3], pts[i * 3 + 1], radiusAt(size, pr[i]));
      return out;
    }
    let ax = pts[0], ay = pts[1], ap = pr[0];
    out.push(ax, ay, radiusAt(size, ap));
    for (let i = 1; i < n - 1; i++) {
      const cx = pts[i * 3], cy = pts[i * 3 + 1], cp = pr[i];
      const last = i === n - 2;
      const bx = last ? pts[i * 3 + 3] : (cx + pts[i * 3 + 3]) / 2;
      const by = last ? pts[i * 3 + 4] : (cy + pts[i * 3 + 4]) / 2;
      const bp = last ? pr[i + 1] : (cp + pr[i + 1]) / 2;
      const len = Math.hypot(cx - ax, cy - ay) + Math.hypot(bx - cx, by - cy);
      const steps = Math.max(1, Math.ceil(len / step));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps, u = 1 - t;
        out.push(
          u * u * ax + 2 * u * t * cx + t * t * bx,
          u * u * ay + 2 * u * t * cy + t * t * by,
          radiusAt(size, u * u * ap + 2 * u * t * cp + t * t * bp)
        );
      }
      ax = bx; ay = by; ap = bp;
    }
    return out;
  }

  // Drop samples that lie on the straight line between their neighbours (position and radius, within tol).
  // Hand-drawn ink keeps its look with roughly a fifth of the pieces, which is what makes big boards fast.
  function thin(o, tol) {
    const n = o.length / 3;
    if (n < 3 || tol <= 0) return o;
    const out = [o[0], o[1], o[2]];
    let a = 0;
    while (a < n - 1) {
      let b = a + 1;
      const ax = o[a * 3], ay = o[a * 3 + 1], ar = o[a * 3 + 2];
      for (let c = a + 2; c < n && c - a < 48; c++) {
        const dx = o[c * 3] - ax, dy = o[c * 3 + 1] - ay, dr = o[c * 3 + 2] - ar, L = dx * dx + dy * dy || 1e-9;
        let ok = true;
        for (let m = a + 1; m < c && ok; m++) {
          const mx = o[m * 3] - ax, my = o[m * 3 + 1] - ay, t = (mx * dx + my * dy) / L;
          ok = t >= 0 && t <= 1 && Math.abs(mx - dx * t) + Math.abs(my - dy * t) <= tol && Math.abs(o[m * 3 + 2] - ar - dr * t) <= tol;
        }
        if (!ok) break;
        b = c;
      }
      out.push(o[b * 3], o[b * 3 + 1], o[b * 3 + 2]);
      a = b;
    }
    return out;
  }
  // allowed error in world units for a given magnification: always well under a pixel on screen
  const lodOf = (sc) => (sc <= 2.5 ? 0 : sc <= 10 ? 1 : 2);
  const LOD_TOL = [0.1, 0.025, 0];

  // Union of one capsule per sample pair (samples i0..i1). Every capsule winds
  // the same way, so a non-zero fill has no holes on tight turns.
  function capsulePath(out, i0, i1) {
    const path = new Path2D();
    if (i1 <= i0) { path.arc(out[i0 * 3], out[i0 * 3 + 1], out[i0 * 3 + 2], 0, TAU); return path; }
    for (let i = i0; i < i1; i++) {
      const x0 = out[i * 3], y0 = out[i * 3 + 1], r0 = out[i * 3 + 2];
      const x1 = out[i * 3 + 3], y1 = out[i * 3 + 4], r1 = out[i * 3 + 5];
      const a1 = Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2;
      path.moveTo(x1 + r1 * Math.cos(a1), y1 + r1 * Math.sin(a1));
      path.arc(x1, y1, r1, a1, a1 + Math.PI);
      path.arc(x0, y0, r0, a1 + Math.PI, a1 + TAU);
      path.closePath();
    }
    return path;
  }

  function strokeGeom(o, sc) {
    const lod = lodOf(sc || 1);
    let g = geomCache.get(o);
    if (g && (g.lod === lod || g.line)) return g; // plain lines are true curves: one version fits every zoom
    g = { lod };
    const tol = LOD_TOL[lod];
    const pressure = !!o.pr && !o.hl;
    if (isRainbow(o) && !o.hl) {
      // colour runs along the stroke: split into short chunks, one hue each
      const out = resample(o.pts, o.size, pressure);
      const m = out.length / 3;
      const chunkLen = Math.max(3, o.size * 0.7);
      g.chunks = [];
      const hueAt = (len) => `hsl(${(((o.hue || 0) + len * 0.9) % 360).toFixed(0)} 96% 56%)`;
      if (m === 1) g.chunks.push({ path: capsulePath(out, 0, 0), color: hueAt(0) });
      let i0 = 0, acc = 0, total = 0;
      for (let i = 1; i < m; i++) {
        acc += Math.hypot(out[i * 3] - out[i * 3 - 3], out[i * 3 + 1] - out[i * 3 - 2]);
        if (acc >= chunkLen || i === m - 1) {
          const piece = thin(out.slice(i0 * 3, i * 3 + 3), tol);
          g.chunks.push({ path: capsulePath(piece, 0, piece.length / 3 - 1), color: hueAt(total) });
          total += acc; acc = 0; i0 = i;
        }
      }
    } else if (pressure) {
      const out = thin(resample(o.pts, o.size, true), tol);
      g.fill = capsulePath(out, 0, out.length / 3 - 1);
    } else {
      g.line = simplePath(o.pts);
    }
    if (isGlow(o) && !o.hl) {
      if (pressure) { const c = thin(resample(o.pts, o.size * 0.34, true), tol); g.coreFill = capsulePath(c, 0, c.length / 3 - 1); }
      else g.coreLine = g.line || simplePath(o.pts);
    }
    geomCache.set(o, g);
    return g;
  }

  function loopPath(pts) {
    const p = new Path2D();
    for (let i = 0; i < pts.length; i += 3) { if (i) p.lineTo(pts[i], pts[i + 1]); else p.moveTo(pts[i], pts[i + 1]); }
    p.closePath();
    return p;
  }
  function drawStroke(ctx, o, base, sc) {
    if (o.fillC) { ctx.fillStyle = o.fillC; ctx.fill(loopPath(o.pts)); }
    const g = strokeGeom(o, sc);
    const off = g.dx || g.dy ? ctx.getTransform() : null;
    if (off) ctx.translate(g.dx, g.dy);
    const glow = isGlow(o) && !o.hl;
    if (glow) ctx.shadowBlur = Math.max(7, o.size * 2.4) * sc;
    if (g.chunks) {
      for (const c of g.chunks) {
        ctx.fillStyle = c.color;
        if (glow) ctx.shadowColor = c.color;
        ctx.fill(c.path);
      }
    } else if (g.fill) {
      ctx.fillStyle = o.color;
      if (glow) ctx.shadowColor = o.color;
      ctx.fill(g.fill);
    } else {
      if (o.hl) ctx.globalAlpha = base * 0.4;
      ctx.strokeStyle = o.color;
      if (glow) ctx.shadowColor = o.color;
      ctx.lineWidth = o.size;
      ctx.stroke(g.line);
    }
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
    if (glow) {
      ctx.globalAlpha = base * 0.82;
      if (g.coreFill) { ctx.fillStyle = '#fff'; ctx.fill(g.coreFill); } else {
        ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(0.8, o.size * 0.34); ctx.stroke(g.coreLine);
      }
    }
    if (off) ctx.setTransform(off);
    ctx.globalAlpha = base;
  }

  // The stroke being drawn right now. Pieces that can no longer change are painted once on a layer of their own,
  // so a long line costs the same per frame as a short one. Glow and rainbow ink are painted whole (they overlap
  // themselves in ways that cannot be split).
  MB.LiveStroke = class {
    constructor(w, h) { this.c = document.createElement('canvas'); this.c.width = w; this.c.height = h; this.x = this.c.getContext('2d'); this.done = 1; }
    // paint pts[from..to] of the stroke; each piece runs from midpoint to midpoint like simplePath / resample
    piece(x, o, from, to) {
      const p = o.pts, n = p.length / 3;
      if (o.pr && !o.hl) {
        const pr = (i) => { let s = 0, c = 0; for (let j = Math.max(0, i - 2); j <= Math.min(n - 1, i + 2); j++) { s += p[j * 3 + 2]; c++; } return s / c; };
        const out = [], step = Math.max(0.6, o.size * 0.12);
        const mid = (i) => (i === 0 ? [p[0], p[1], pr(0)] : i >= n - 1 ? [p[(n - 1) * 3], p[(n - 1) * 3 + 1], pr(n - 1)] : [(p[i * 3] + p[i * 3 + 3]) / 2, (p[i * 3 + 1] + p[i * 3 + 4]) / 2, (pr(i) + pr(i + 1)) / 2]);
        let a = mid(from - 1);
        out.push(a[0], a[1], radiusAt(o.size, a[2]));
        for (let i = from; i <= to; i++) {
          const cx = p[i * 3], cy = p[i * 3 + 1], cp = pr(i), b = i === n - 2 ? mid(n - 1) : mid(i);
          const steps = Math.max(1, Math.ceil((Math.hypot(cx - a[0], cy - a[1]) + Math.hypot(b[0] - cx, b[1] - cy)) / step));
          for (let s = 1; s <= steps; s++) {
            const t = s / steps, u = 1 - t;
            out.push(u * u * a[0] + 2 * u * t * cx + t * t * b[0], u * u * a[1] + 2 * u * t * cy + t * t * b[1], radiusAt(o.size, u * u * a[2] + 2 * u * t * cp + t * t * b[2]));
          }
          a = b;
        }
        const thinned = thin(out, 0.05);
        x.fillStyle = o.color; x.fill(capsulePath(thinned, 0, thinned.length / 3 - 1));
        return;
      }
      x.strokeStyle = o.color; x.lineWidth = o.size; x.lineCap = 'round'; x.lineJoin = 'round';
      x.beginPath();
      if (from === 1) x.moveTo(p[0], p[1]); else x.moveTo((p[from * 3 - 3] + p[from * 3]) / 2, (p[from * 3 - 2] + p[from * 3 + 1]) / 2);
      for (let i = from; i <= to; i++) {
        if (i >= n - 1) x.lineTo(p[i * 3], p[i * 3 + 1]);
        else x.quadraticCurveTo(p[i * 3], p[i * 3 + 1], (p[i * 3] + p[i * 3 + 3]) / 2, (p[i * 3 + 1] + p[i * 3 + 4]) / 2);
      }
      if (to === n - 2) x.lineTo(p[(n - 1) * 3], p[(n - 1) * 3 + 1]);
      x.stroke();
    }
    // o: the stroke so far, ctx: already in world space
    draw(ctx, o) {
      const n = o.pts.length / 3;
      if (n < 8) { MB.drawObj(ctx, { t: 'stroke', ...o }); return; }
      const m = ctx.getTransform(), key = [m.a, m.e, m.f].join();
      if (this.pts !== o.pts || this.key !== key || n < this.n) { this.pts = o.pts; this.key = key; this.done = 1; this.x.setTransform(1, 0, 0, 1, 0, 0); this.x.clearRect(0, 0, this.c.width, this.c.height); } // a new stroke, or the view moved
      this.n = n;
      const hold = o.pr && !o.hl ? 4 : 2; // the last few points can still change the curve
      const upTo = n - 1 - hold;
      if (upTo >= this.done) { this.x.setTransform(m); this.piece(this.x, o, this.done, upTo); this.done = upTo + 1; }
      if (o.hl) {
        // see-through ink must be laid down in one go: finish it on a copy of the layer
        if (!this.t) { this.t = document.createElement('canvas'); this.t.width = this.c.width; this.t.height = this.c.height; this.tx = this.t.getContext('2d'); }
        this.tx.setTransform(1, 0, 0, 1, 0, 0); this.tx.clearRect(0, 0, this.t.width, this.t.height); this.tx.drawImage(this.c, 0, 0);
        this.tx.setTransform(m); this.piece(this.tx, o, this.done, n - 2);
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 0.4; ctx.drawImage(this.t, 0, 0); ctx.globalAlpha = 1;
      } else {
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.drawImage(this.c, 0, 0);
        ctx.setTransform(m); this.piece(ctx, o, this.done, n - 2);
      }
      ctx.setTransform(m);
    }
    free() { this.c.width = this.c.height = 0; if (this.t) this.t.width = this.t.height = 0; }
  };

  // ---- text --------------------------------------------------------------
  function fontOf(o) { return `${o.fs}px "Segoe UI", Arial, sans-serif`; }
  MB.fontOf = fontOf;

  function layoutText(o) {
    let L = layoutCache.get(o);
    if (L) return L;
    mctx.font = fontOf(o);
    const lh = o.fs * 1.25;
    let lines = [];
    if (o.note) {
      const pad = 12 * (o.nw / MB.NOTE_W);
      const maxW = o.nw - 2 * pad;
      for (const para of o.text.split('\n')) {
        let line = '';
        for (const word of para.split(' ')) {
          const t = line ? line + ' ' + word : word;
          if (line && mctx.measureText(t).width > maxW) { lines.push(line); line = word; } else line = t;
        }
        lines.push(line);
      }
      L = { lines, lh, pad, w: o.nw, h: Math.max(o.nw, lines.length * lh + 2 * pad), tw: maxW };
    } else {
      lines = o.text.split('\n');
      let w = 0;
      for (const l of lines) w = Math.max(w, mctx.measureText(l).width);
      L = { lines, lh, pad: 0, w, h: lines.length * lh, tw: w };
    }
    layoutCache.set(o, L);
    return L;
  }
  MB.layoutText = layoutText;

  const STRONG = /[A-Za-zÀ-ɏ֐-ࣿ]/;
  function isRtl(line) {
    const m = line.match(STRONG);
    return !!m && m[0] >= '֐';
  }

  function drawText(ctx, o, fill) {
    const L = layoutText(o);
    if (o.note) {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.28)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = o.note;
      ctx.beginPath();
      ctx.roundRect(o.x, o.y, L.w, L.h, 4);
      ctx.fill();
      ctx.restore();
    }
    ctx.font = fontOf(o);
    ctx.fillStyle = o.note ? o.color : fill;
    ctx.textBaseline = 'top';
    for (let i = 0; i < L.lines.length; i++) {
      const rtl = isRtl(L.lines[i]);
      ctx.direction = rtl ? 'rtl' : 'ltr';
      ctx.textAlign = rtl ? 'right' : 'left';
      ctx.fillText(L.lines[i], o.x + L.pad + (rtl ? L.tw : 0), o.y + L.pad + i * L.lh + (L.lh - o.fs) * 0.42);
    }
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
  }

  // ---- images ------------------------------------------------------------
  // Kept while in use; the oldest go once there are too many or they are too big together. Pictures needed by the
  // drawing pass that is running are never dropped (dropping them would reload them for ever on a crowded page).
  const IMG_CACHE_MAX = 120, IMG_CACHE_CHARS = 120e6;
  let imgChars = 0, pass = 0;
  function trimImgs() {
    for (const [k, im] of imgCache) {
      if (imgCache.size <= IMG_CACHE_MAX && imgChars <= IMG_CACHE_CHARS) return;
      if (im.mbPass === pass) return; // oldest first: everything after this one is in use as well
      imgCache.delete(k); imgChars -= k.length;
    }
  }
  function getImg(src) {
    let im = imgCache.get(src);
    if (im) {
      im.mbPass = pass;
      imgCache.delete(src);
      imgCache.set(src, im);
      return im;
    }
    im = new Image();
    im.onload = () => MB.onImageLoad && MB.onImageLoad();
    im.src = src;
    im.mbPass = pass;
    imgCache.set(src, im); imgChars += src.length;
    trimImgs();
    return im;
  }
  MB.getImg = getImg;

  // ---- blur / pixelate: re-samples whatever is already on the canvas -------
  function drawBlur(ctx, o) {
    const m = ctx.getTransform();
    const cw = ctx.canvas.width, ch = ctx.canvas.height;
    let x0 = Math.min(o.x1, o.x2) * m.a + m.e, y0 = Math.min(o.y1, o.y2) * m.d + m.f;
    let x1 = Math.max(o.x1, o.x2) * m.a + m.e, y1 = Math.max(o.y1, o.y2) * m.d + m.f;
    x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0));
    x1 = Math.min(cw, Math.round(x1)); y1 = Math.min(ch, Math.round(y1));
    const w = x1 - x0, h = y1 - y0;
    if (w < 2 || h < 2) return;
    const block = Math.max(2, (o.soft ? 7 : 10) * m.a);
    scratch.width = Math.max(1, Math.round(w / block));
    scratch.height = Math.max(1, Math.round(h / block));
    sctx.imageSmoothingEnabled = true;
    sctx.drawImage(ctx.canvas, x0, y0, w, h, 0, 0, scratch.width, scratch.height);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = !!o.soft;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(scratch, 0, 0, scratch.width, scratch.height, x0, y0, w, h);
    ctx.restore();
  }

  // rainbow paint for shapes and text: a gradient across the object
  function paintOf(ctx, o) {
    if (!isRainbow(o)) return o.color;
    const b = MB.localBounds(o);
    const g = ctx.createLinearGradient(b.x, b.y, b.x + (b.w || 1), b.y + (b.h || 1));
    for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, `hsl(${(((o.hue || 0) + i * 60) % 360).toFixed(0)} 96% 56%)`);
    return g;
  }

  // ---- closed shapes that live in a box (x1,y1)-(x2,y2) ---------------------
  function boxPath(o) {
    let p = shapeCache.get(o);
    if (p) return p;
    p = new Path2D();
    const x = Math.min(o.x1, o.x2), y = Math.min(o.y1, o.y2), w = Math.abs(o.x2 - o.x1), h = Math.abs(o.y2 - o.y1);
    const cx = x + w / 2, cy = y + h / 2;
    const poly = (n, rot, inner) => {
      const m = inner ? n * 2 : n;
      for (let i = 0; i < m; i++) {
        const a = rot + (i * TAU) / m, r = inner && i % 2 ? inner : 1;
        const px = cx + (Math.cos(a) * w * r) / 2, py = cy + (Math.sin(a) * h * r) / 2;
        if (i) p.lineTo(px, py); else p.moveTo(px, py);
      }
      p.closePath();
    };
    switch (o.t) {
      case 'ellipse': p.ellipse(cx, cy, w / 2, h / 2, 0, 0, TAU); break;
      case 'rrect': p.roundRect(x, y, w, h, Math.min(w, h) * 0.18); break;
      case 'tri': p.moveTo(cx, y); p.lineTo(x + w, y + h); p.lineTo(x, y + h); p.closePath(); break;
      case 'diamond': poly(4, -Math.PI / 2); break;
      case 'pent': poly(5, -Math.PI / 2); break;
      case 'hex': poly(6, 0); break;
      case 'oct': poly(8, Math.PI / 8); break;
      case 'star': poly(5, -Math.PI / 2, 0.45); break;
      case 'star6': poly(6, -Math.PI / 2, 0.58); break;
      case 'burst': poly(12, -Math.PI / 2, 0.74); break;
      case 'bubble': {
        const bh = h * 0.78, r = Math.min(w, bh) * 0.2;
        p.moveTo(x + r, y);
        p.arcTo(x + w, y, x + w, y + bh, r); p.arcTo(x + w, y + bh, x, y + bh, r);
        p.lineTo(x + w * 0.42, y + bh); p.lineTo(x + w * 0.14, y + h); p.lineTo(x + w * 0.22, y + bh);
        p.arcTo(x, y + bh, x, y, r); p.arcTo(x, y, x + w, y, r);
        p.closePath();
        break;
      }
      default: p.rect(x, y, w, h);
    }
    shapeCache.set(o, p);
    return p;
  }

  // ---- picture stamps, drawn in a 24-unit box centred on 0,0 -----------------
  const GP = {
    arrow: 'M-11 -3.5H2V-9L11 0 2 9V3.5H-11Z',
    chev: 'M-6 -9H-1L8 0 -1 9H-6L3 0Z',
    bookmark: 'M-6 -10H6V10L0 5 -6 10Z',
    pin: 'M0 11C-3 5 -7 1 -7 -3A7 7 0 1 1 7 -3C7 1 3 5 0 11Z',
    heart: 'M0 9.5C-9 3 -11 -1 -11 -4.5A5.5 5.5 0 0 1 0 -6A5.5 5.5 0 0 1 11 -4.5C11 -1 9 3 0 9.5Z',
    plus: 'M-3 -10H3V-3H10V3H3V10H-3V3H-10V-3H-3Z',
    minus: 'M-10 -3H10V3H-10Z',
    star: 'M0 -11L3.2 -3.5 11 -3 5 2.2 7 10 0 5.8 -7 10 -5 2.2 -11 -3 -3.2 -3.5Z',
    cur: 'M-7 -10V8L-2.5 3.5 1 10.5 3.8 9.2 0.5 2.5H6.5Z',
  };
  const gpCache = {};
  const gp = (n) => gpCache[n] || (gpCache[n] = new Path2D(GP[n]));
  const deg = (d) => (d * Math.PI) / 180;
  MB.GLYPHS = [
    ...[0, 45, 90, 135, 180, 225, 270, 315].map((d) => ({ g: 'arrow', rot: deg(d) })),
    ...[0, 90, 180, 270].map((d) => ({ g: 'chev', rot: deg(d) })),
    ...[0, 90, 180, 270].map((d) => ({ g: 'carrow', rot: deg(d) })),
    { g: 'check' }, { g: 'cross' }, { g: 'plus' }, { g: 'minus' }, { g: 'q' }, { g: 'ex' }, { g: 'info' }, { g: 'no' }, { g: 'xc' },
    { g: 'heart' }, { g: 'star' }, { g: 'pin' }, { g: 'flag' }, { g: 'bookmark' }, { g: 'cur' }, { g: 'hand' }, { g: 'ibeam' },
  ];
  MB.drawGlyph = function (ctx, g, color) {
    ctx.fillStyle = ctx.strokeStyle = color;
    ctx.lineCap = ctx.lineJoin = 'round';
    const disc = () => { ctx.beginPath(); ctx.arc(0, 0, 11, 0, TAU); ctx.fill(); };
    const letter = (ch) => {
      disc();
      ctx.fillStyle = '#fff'; ctx.font = '700 17px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'ltr';
      ctx.fillText(ch, 0, 1);
      ctx.textAlign = 'left';
    };
    switch (g) {
      case 'carrow': disc(); ctx.save(); ctx.scale(0.62, 0.62); ctx.fillStyle = '#fff'; ctx.fill(gp('arrow')); ctx.restore(); break;
      case 'q': letter('?'); break;
      case 'ex': letter('!'); break;
      case 'info': letter('i'); break;
      case 'no': ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 9.5, 0, TAU); ctx.moveTo(-6.7, -6.7); ctx.lineTo(6.7, 6.7); ctx.stroke(); break;
      case 'xc': disc(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-4.5, -4.5); ctx.lineTo(4.5, 4.5); ctx.moveTo(4.5, -4.5); ctx.lineTo(-4.5, 4.5); ctx.stroke(); break;
      case 'check': ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(-3, 7); ctx.lineTo(9, -7); ctx.stroke(); break;
      case 'cross': ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(-8, -8); ctx.lineTo(8, 8); ctx.moveTo(8, -8); ctx.lineTo(-8, 8); ctx.stroke(); break;
      case 'flag': ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-7, -10); ctx.lineTo(-7, 11); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-6, -10); ctx.lineTo(9, -5.5); ctx.lineTo(-6, -1); ctx.closePath(); ctx.fill(); break;
      case 'pin': ctx.fill(gp('pin')); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -3, 2.6, 0, TAU); ctx.fill(); break;
      case 'cur': ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.3; ctx.fill(gp('cur')); ctx.stroke(gp('cur')); break;
      case 'ibeam': ctx.strokeStyle = '#000'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-4, -10); ctx.lineTo(4, -10); ctx.moveTo(-4, 10); ctx.lineTo(4, 10); ctx.moveTo(0, -10); ctx.lineTo(0, 10); ctx.stroke(); break;
      case 'hand': ctx.font = '19px "Segoe UI Emoji", "Segoe UI Symbol", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#000'; ctx.fillText(String.fromCodePoint(0x1f446), 0, 1); ctx.textAlign = 'left'; break;
      default: if (GP[g]) ctx.fill(gp(g));
    }
  };

  // ---- draw one object ---------------------------------------------------
  MB.drawObj = function (ctx, o) {
    const base = o.fadeAt ? Math.max(0, Math.min(1, (o.fadeAt - Date.now()) / 700)) : 1;
    if (base <= 0) return;
    const m = ctx.getTransform();
    const sc = Math.hypot(m.a, m.b);
    ctx.globalAlpha = base;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (o.t === 'stroke') { drawStroke(ctx, o, base, sc); return; }
    if (o.t === 'blur') { drawBlur(ctx, o); return; }

    const rotated = !!o.rot;
    if (rotated) {
      const c = MB.center(o);
      ctx.save();
      ctx.translate(c[0], c[1]); ctx.rotate(o.rot); ctx.translate(-c[0], -c[1]);
    }
    const glow = isGlow(o) && o.t !== 'image' && !o.note;
    const paint = o.t === 'image' ? null : paintOf(ctx, o);
    if (glow) {
      ctx.shadowColor = o.fx === 'neon' ? '#ff5ad2' : o.color;
      ctx.shadowBlur = Math.max(7, (o.size || o.fs * 0.14 || 4) * 2.4) * sc;
    }
    switch (o.t) {
      case 'line':
        ctx.strokeStyle = paint;
        ctx.lineWidth = o.size;
        ctx.beginPath();
        ctx.moveTo(o.x1, o.y1);
        ctx.lineTo(o.x2, o.y2);
        ctx.stroke();
        break;
      case 'arrow': case 'darrow': {
        const len = Math.hypot(o.x2 - o.x1, o.y2 - o.y1);
        if (len < 0.5) break;
        const ux = (o.x2 - o.x1) / len, uy = (o.y2 - o.y1) / len;
        const two = o.t === 'darrow';
        const head = Math.min(len / (two ? 2 : 1), Math.max(12, o.size * 4));
        const half = head * 0.42;
        ctx.strokeStyle = ctx.fillStyle = paint;
        ctx.lineWidth = o.size;
        ctx.beginPath();
        ctx.moveTo(o.x1 + (two ? ux * head * 0.8 : 0), o.y1 + (two ? uy * head * 0.8 : 0));
        ctx.lineTo(o.x2 - ux * head * 0.8, o.y2 - uy * head * 0.8);
        ctx.stroke();
        const tip = (tx, ty, dx, dy) => {
          const bx = tx - dx * head, by = ty - dy * head;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(bx - dy * half, by + dx * half);
          ctx.lineTo(bx + dy * half, by - dx * half);
          ctx.closePath();
          ctx.fill();
        };
        tip(o.x2, o.y2, ux, uy);
        if (two) tip(o.x1, o.y1, -ux, -uy);
        break;
      }
      case 'elbow': case 'earrow': {
        const P = MB.elbowPts(o);
        const head = o.t === 'earrow' ? Math.max(12, o.size * 4) : 0;
        const last = P[P.length - 1], prev = P[P.length - 2];
        const ll = Math.hypot(last[0] - prev[0], last[1] - prev[1]) || 1;
        const ux = (last[0] - prev[0]) / ll, uy = (last[1] - prev[1]) / ll;
        ctx.strokeStyle = ctx.fillStyle = paint;
        ctx.lineWidth = o.size; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.beginPath();
        P.forEach((p, i) => {
          const q = i === P.length - 1 && head ? [p[0] - ux * Math.min(head * 0.8, ll), p[1] - uy * Math.min(head * 0.8, ll)] : p;
          if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]);
        });
        ctx.stroke();
        if (head) {
          const h = Math.min(head, ll * 2), half = h * 0.42, bx = last[0] - ux * h, by = last[1] - uy * h;
          ctx.beginPath(); ctx.moveTo(last[0], last[1]); ctx.lineTo(bx - uy * half, by + ux * half); ctx.lineTo(bx + uy * half, by - ux * half); ctx.closePath(); ctx.fill();
        }
        break;
      }
      case 'glyph':
        ctx.save();
        ctx.translate(o.x, o.y);
        ctx.scale(o.s / 24, o.s / 24);
        MB.drawGlyph(ctx, o.g, o.color);
        ctx.restore();
        break;
      default:
        if (BOX.has(o.t)) {
          if (o.fill) { ctx.fillStyle = paint; ctx.fill(boxPath(o)); } else {
            ctx.strokeStyle = paint; ctx.lineWidth = o.size; ctx.stroke(boxPath(o));
          }
        }
        break;
      case 'text':
        drawText(ctx, o, paint);
        break;
      case 'image': {
        const im = getImg(o.src);
        if (im.complete && im.naturalWidth) {
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(im, o.x, o.y, o.w, o.h);
        }
        break;
      }
      case 'stamp':
        ctx.fillStyle = paint;
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r, 0, TAU);
        ctx.fill();
        ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = Math.max(1.5, o.r * 0.12);
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.font = `600 ${o.r * 1.15}px "Segoe UI", Arial, sans-serif`;
        ctx.direction = 'ltr';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(o.n), o.x, o.y + o.r * 0.06);
        ctx.textAlign = 'left';
        break;
    }
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
    if (rotated) ctx.restore();
    ctx.globalAlpha = 1;
  };

  // ---- whole scene -------------------------------------------------------
  // opt: { dpr, view:{x,y,k}, skip (an object or a Set of them), clip:[x0,y0,x1,y1] } — clip is in canvas pixels: only that part is redrawn
  MB.renderScene = function (ctx, scene, opt) {
    const dpr = opt.dpr, v = opt.view, clip = opt.clip, skips = opt.skip instanceof Set;
    const cw = ctx.canvas.width, ch = ctx.canvas.height;
    pass++;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    if (clip) { ctx.save(); ctx.beginPath(); ctx.rect(clip[0], clip[1], clip[2] - clip[0], clip[3] - clip[1]); ctx.clip(); }
    ctx.clearRect(0, 0, cw, ch);
    const bg = scene.bg;
    if (bg && bg.color) {
      ctx.globalAlpha = bg.alpha === undefined ? 1 : bg.alpha;
      ctx.fillStyle = bg.color;
      ctx.fillRect(0, 0, cw, ch);
      ctx.globalAlpha = 1;
      if (bg.pattern && bg.pattern !== 'none') drawPattern(ctx, bg, v, dpr, cw, ch);
    }
    ctx.setTransform(dpr * v.k, 0, 0, dpr * v.k, dpr * v.x, dpr * v.y);
    if (bg && bg.image) {
      ctx.imageSmoothingEnabled = !bg.sharp;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bg.image, 0, 0, bg.w, bg.h);
    }
    // objects entirely outside the visible (or redrawn) area are neither built nor painted: big boards stay fast
    const cx0 = clip ? clip[0] : 0, cy0 = clip ? clip[1] : 0, cx1 = clip ? clip[2] : cw, cy1 = clip ? clip[3] : ch, q = dpr * v.k;
    const vx0 = cx0 / q - v.x / v.k, vy0 = cy0 / q - v.y / v.k, vx1 = cx1 / q - v.x / v.k, vy1 = cy1 / q - v.y / v.k;
    for (const o of scene.objects) {
      if (skips ? opt.skip.has(o) : o === opt.skip) continue;
      const b = MB.paintBox(o, q);
      if (b[2] < vx0 || b[0] > vx1 || b[3] < vy0 || b[1] > vy1) continue;
      MB.drawObj(ctx, o);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    if (clip) ctx.restore();
  };
  // Everything an object can paint, as [x0,y0,x1,y1] in world units: its box plus line width, glow and note shadow.
  // q = canvas pixels per world unit (note shadows are a fixed number of pixels).
  MB.paintBox = function (o, q) {
    const b = MB.bounds(o), w = o.size || (o.t === 'text' ? o.fs * 0.14 : 0) || 4;
    let m = w * 2 + 4;
    if (isGlow(o)) m += Math.max(7, w * 2.4) * 2;
    if (o.note) m += 24 / (q || 1);
    if (o.t === 'text') m += o.fs * 0.4; // letters may lean or hang a little outside the measured box
    return [b.x - m, b.y - m, b.x + b.w + m, b.y + b.h + m];
  };

  MB.isDark = function (hex) {
    const n = parseInt(String(hex).slice(1), 16);
    return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 < 128;
  };

  function drawPattern(ctx, bg, v, dpr, cw, ch) {
    let sp = 32 * v.k;
    while (sp < 14) sp *= 4;
    while (sp > 140) sp /= 4;
    sp *= dpr;
    const ox = ((v.x * dpr) % sp + sp) % sp, oy = ((v.y * dpr) % sp + sp) % sp;
    const dark = MB.isDark(bg.color);
    const col = dark ? 'rgba(255,255,255,' : 'rgba(0,0,40,';
    if (bg.pattern === 'dots') {
      ctx.fillStyle = col + (dark ? '.22)' : '.2)');
      const r = Math.max(1, dpr * 1.1);
      for (let x = ox; x < cw; x += sp) for (let y = oy; y < ch; y += sp) ctx.fillRect(x - r, y - r, r * 2, r * 2);
      return;
    }
    ctx.strokeStyle = col + (dark ? '.12)' : '.1)');
    ctx.lineWidth = Math.max(1, dpr);
    ctx.beginPath();
    if (bg.pattern === 'grid' || bg.pattern === 'axis') for (let x = ox; x < cw; x += sp) { ctx.moveTo(Math.round(x) + 0.5, 0); ctx.lineTo(Math.round(x) + 0.5, ch); }
    for (let y = oy; y < ch; y += sp) { ctx.moveTo(0, Math.round(y) + 0.5); ctx.lineTo(cw, Math.round(y) + 0.5); }
    ctx.stroke();
    if (bg.pattern === 'axis') {
      // x / y axes through a fixed point of the board, with a tick on every grid line
      const ax = Math.round(((bg.ax || 0) * v.k + v.x) * dpr) + 0.5, ay = Math.round(((bg.ay || 0) * v.k + v.y) * dpr) + 0.5;
      ctx.strokeStyle = col + (dark ? '.8)' : '.75)');
      ctx.lineWidth = Math.max(1.5, dpr * 1.6);
      ctx.beginPath();
      ctx.moveTo(ax, 0); ctx.lineTo(ax, ch); ctx.moveTo(0, ay); ctx.lineTo(cw, ay);
      const t = 4 * dpr;
      for (let x = ((ax % sp) + sp) % sp; x < cw; x += sp) { ctx.moveTo(x, ay - t); ctx.lineTo(x, ay + t); }
      for (let y = ((ay % sp) + sp) % sp; y < ch; y += sp) { ctx.moveTo(ax - t, y); ctx.lineTo(ax + t, y); }
      ctx.stroke();
    }
  }

  // a connector that leaves sideways (or up/down, whichever distance is longer), bends in the middle
  MB.elbowPts = function (o) {
    const { x1, y1, x2, y2 } = o;
    if (Math.abs(x2 - x1) >= Math.abs(y2 - y1)) { const mx = (x1 + x2) / 2; return [[x1, y1], [mx, y1], [mx, y2], [x2, y2]]; }
    const my = (y1 + y2) / 2;
    return [[x1, y1], [x1, my], [x2, my], [x2, y2]];
  };

  // ---- bounds / hit testing ----------------------------------------------
  // localBounds: the box before the object's own rotation is applied
  MB.localBounds = function (o) {
    let b = localCache.get(o);
    if (b) return b;
    switch (o.t) {
      case 'stroke': {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (let i = 0; i < o.pts.length; i += 3) {
          const x = o.pts[i], y = o.pts[i + 1];
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
        const r = o.size * (o.pr ? 0.85 : 0.5);
        b = { x: x0 - r, y: y0 - r, w: x1 - x0 + 2 * r, h: y1 - y0 + 2 * r };
        break;
      }
      case 'glyph': b = { x: o.x - o.s / 2, y: o.y - o.s / 2, w: o.s, h: o.s }; break;
      case 'text': { const L = layoutText(o); b = { x: o.x, y: o.y, w: Math.max(L.w, 8), h: L.h }; break; }
      case 'image': b = { x: o.x, y: o.y, w: o.w, h: o.h }; break;
      case 'stamp': b = { x: o.x - o.r, y: o.y - o.r, w: o.r * 2, h: o.r * 2 }; break;
      default:
        if (o.x1 !== undefined) {
          // lines, arrows, box shapes, blur
          const r = o.t === 'blur' ? 0 : o.t === 'arrow' || o.t === 'darrow' || o.t === 'earrow' ? Math.max(6, o.size * 2) : o.size / 2;
          const x = Math.min(o.x1, o.x2), y = Math.min(o.y1, o.y2);
          b = { x: x - r, y: y - r, w: Math.abs(o.x2 - o.x1) + 2 * r, h: Math.abs(o.y2 - o.y1) + 2 * r };
        } else b = { x: 0, y: 0, w: 0, h: 0 };
    }
    localCache.set(o, b);
    return b;
  };

  MB.center = function (o) {
    const b = MB.localBounds(o);
    return [b.x + b.w / 2, b.y + b.h / 2];
  };

  MB.bounds = function (o) {
    if (!o.rot) return MB.localBounds(o);
    let b = boundsCache.get(o);
    if (b) return b;
    const l = MB.localBounds(o), cx = l.x + l.w / 2, cy = l.y + l.h / 2;
    const c = Math.abs(Math.cos(o.rot)), s = Math.abs(Math.sin(o.rot));
    const w = l.w * c + l.h * s, h = l.w * s + l.h * c;
    b = { x: cx - w / 2, y: cy - h / 2, w, h };
    boundsCache.set(o, b);
    return b;
  };

  MB.unionBounds = function (objs) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, any = false;
    for (const o of objs) {
      const b = MB.bounds(o);
      any = true;
      x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h);
    }
    return any ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
  };

  function segDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const l2 = dx * dx + dy * dy;
    let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - ax - t * dx, py - ay - t * dy);
  }
  MB.segDist = segDist;

  // world point -> the object's un-rotated frame
  MB.toLocal = function (o, x, y) {
    if (!o.rot) return [x, y];
    const c = MB.center(o), cs = Math.cos(-o.rot), sn = Math.sin(-o.rot);
    return [c[0] + (x - c[0]) * cs - (y - c[1]) * sn, c[1] + (x - c[0]) * sn + (y - c[1]) * cs];
  };

  // is the point inside the shape's area (used by the paint bucket, which fills unfilled shapes too)
  MB.hitFill = function (o, x, y) {
    [x, y] = MB.toLocal(o, x, y);
    mctx.setTransform(1, 0, 0, 1, 0, 0);
    if (BOX.has(o.t)) return mctx.isPointInPath(boxPath(o), x, y);
    if (o.t === 'stroke' && o.pts.length > 12) return mctx.isPointInPath(loopPath(o.pts), x, y);
    return false;
  };

  MB.hit = function (o, x, y, tol) {
    [x, y] = MB.toLocal(o, x, y);
    const b = MB.localBounds(o);
    if (x < b.x - tol || y < b.y - tol || x > b.x + b.w + tol || y > b.y + b.h + tol) return false;
    switch (o.t) {
      case 'stroke': {
        const r = tol + o.size / 2, p = o.pts;
        if (o.fillC && p.length > 6) { mctx.setTransform(1, 0, 0, 1, 0, 0); if (mctx.isPointInPath(loopPath(p), x, y)) return true; }
        if (p.length === 3) return Math.hypot(x - p[0], y - p[1]) <= r;
        for (let i = 0; i + 5 < p.length; i += 3) if (segDist(x, y, p[i], p[i + 1], p[i + 3], p[i + 4]) <= r) return true;
        return false;
      }
      case 'line': case 'arrow': case 'darrow':
        return segDist(x, y, o.x1, o.y1, o.x2, o.y2) <= tol + o.size / 2 + 2;
      case 'elbow': case 'earrow': {
        const P = MB.elbowPts(o);
        for (let i = 0; i + 1 < P.length; i++) if (segDist(x, y, P[i][0], P[i][1], P[i + 1][0], P[i + 1][1]) <= tol + o.size / 2 + 2) return true;
        return false;
      }
      default:
        if (BOX.has(o.t)) {
          const p = boxPath(o);
          mctx.setTransform(1, 0, 0, 1, 0, 0);
          mctx.lineWidth = o.size + 2 * tol + 4;
          return (o.fill && mctx.isPointInPath(p, x, y)) || mctx.isPointInStroke(p, x, y);
        }
        return true;
    }
  };

  // ---- transforms (objects are immutable; always returns a new one) -------
  // T = {dx,dy}                         move
  //     {type:'scale',ax,ay,ang,sx,sy}  scale about an anchor, along axes turned by ang
  //     {type:'rot',cx,cy,d}            rotate about a point
  function mapper(T) {
    if (T.type === 'scale') {
      const c = Math.cos(T.ang), s = Math.sin(T.ang);
      return (x, y) => {
        const lx = ((x - T.ax) * c + (y - T.ay) * s) * T.sx, ly = (-(x - T.ax) * s + (y - T.ay) * c) * T.sy;
        return [T.ax + lx * c - ly * s, T.ay + lx * s + ly * c];
      };
    }
    if (T.type === 'rot') {
      const c = Math.cos(T.d), s = Math.sin(T.d);
      return (x, y) => [T.cx + (x - T.cx) * c - (y - T.cy) * s, T.cy + (x - T.cx) * s + (y - T.cy) * c];
    }
    return (x, y) => [x + T.dx, y + T.dy];
  }

  MB.transform = function (o, T) {
    const map = mapper(T);
    const scaling = T.type === 'scale';
    const uni = scaling ? (Math.abs(T.sx - T.sy) < 1e-9 ? Math.abs(T.sx) : 0) : 1; // 0 = stretched
    const n = { ...o };
    switch (o.t) {
      case 'stroke': {
        const p = new Array(o.pts.length);
        for (let i = 0; i < p.length; i += 3) {
          const q = map(o.pts[i], o.pts[i + 1]);
          p[i] = q[0]; p[i + 1] = q[1]; p[i + 2] = o.pts[i + 2];
        }
        n.pts = p;
        if (uni) n.size = o.size * uni;
        // only moved: the finished shape and box are the same ones, shifted
        if (T.type === undefined) {
          const g = geomCache.get(o), b = localCache.get(o);
          if (g) geomCache.set(n, { ...g, dx: (g.dx || 0) + T.dx, dy: (g.dy || 0) + T.dy });
          if (b) localCache.set(n, { ...b, x: b.x + T.dx, y: b.y + T.dy });
        }
        break;
      }
      case 'line': case 'arrow': case 'darrow': {
        const a = map(o.x1, o.y1), b = map(o.x2, o.y2);
        n.x1 = a[0]; n.y1 = a[1]; n.x2 = b[0]; n.y2 = b[1];
        if (uni) n.size = o.size * uni;
        break;
      }
      case 'elbow': case 'earrow': {
        if (T.type === 'rot') {
          const c0 = MB.center(o);
          const [cx, cy] = map(c0[0], c0[1]);
          const dx = cx - c0[0], dy = cy - c0[1];
          n.x1 = o.x1 + dx; n.y1 = o.y1 + dy; n.x2 = o.x2 + dx; n.y2 = o.y2 + dy;
          n.rot = (o.rot || 0) + T.d;
        } else if (scaling) {
          const c0 = MB.center(o);
          const [cx, cy] = map(c0[0], c0[1]);
          let fx = 1, fy = 1;
          if (uni) fx = fy = uni;
          else {
            const d = Math.abs(Math.sin((o.rot || 0) - T.ang));
            if (d < 1e-3) { fx = Math.abs(T.sx); fy = Math.abs(T.sy); }
            else if (d > 0.999) { fx = Math.abs(T.sy); fy = Math.abs(T.sx); }
            else fx = fy = Math.sqrt(Math.abs(T.sx * T.sy));
          }
          const dx = (o.x2 - o.x1) / 2, dy = (o.y2 - o.y1) / 2;
          n.x1 = cx - dx * fx; n.x2 = cx + dx * fx;
          n.y1 = cy - dy * fy; n.y2 = cy + dy * fy;
          if (fx === fy) n.size = o.size * fx;
        } else {
          n.x1 = o.x1 + T.dx; n.y1 = o.y1 + T.dy; n.x2 = o.x2 + T.dx; n.y2 = o.y2 + T.dy;
        }
        break;
      }
      default: {
        const c0 = MB.center(o);
        const [cx, cy] = map(c0[0], c0[1]);
        let fx = 1, fy = 1;
        if (scaling) {
          if (uni) fx = fy = uni;
          else {
            const d = Math.abs(Math.sin((o.rot || 0) - T.ang));
            if (d < 1e-3) { fx = Math.abs(T.sx); fy = Math.abs(T.sy); } // same axes
            else if (d > 0.999) { fx = Math.abs(T.sy); fy = Math.abs(T.sx); } // quarter turn
            else fx = fy = Math.sqrt(Math.abs(T.sx * T.sy));
          }
        }
        if (T.type === 'rot' && o.t !== 'blur' && o.t !== 'stamp') n.rot = (o.rot || 0) + T.d;
        const f = Math.sqrt(fx * fy);
        if (o.x1 !== undefined) {
          // box shapes and blur
          const hw = (Math.abs(o.x2 - o.x1) / 2) * fx, hh = (Math.abs(o.y2 - o.y1) / 2) * fy;
          n.x1 = cx - hw; n.x2 = cx + hw; n.y1 = cy - hh; n.y2 = cy + hh;
          if (o.size && fx === fy) n.size = o.size * fx;
        } else switch (o.t) {
          case 'glyph':
            n.s = o.s * f; n.x = cx; n.y = cy;
            break;
          case 'image':
            n.w = o.w * fx; n.h = o.h * fy; n.x = cx - n.w / 2; n.y = cy - n.h / 2;
            break;
          case 'text': {
            const L = layoutText(o);
            n.fs = o.fs * f;
            if (o.note) n.nw = o.nw * f;
            n.x = cx - (L.w * f) / 2; n.y = cy - (L.h * f) / 2;
            break;
          }
          case 'stamp':
            n.r = o.r * f; n.x = cx; n.y = cy;
            break;
        }
      }
    }
    return n;
  };

  // ---- eraser: cut a stroke where the eraser circle touches it -------------
  // Returns null when untouched, otherwise the surviving pieces (maybe none).
  MB.eraseStroke = function (o, x, y, r) {
    const p = o.pts, n = p.length / 3;
    const rr = r + o.size / 2, bb = MB.localBounds(o);
    if (x < bb.x - rr || y < bb.y - rr || x > bb.x + bb.w + rr || y > bb.y + bb.h + rr) return null;
    const dead = new Uint8Array(n);
    let any = false;
    for (let i = 0; i < n; i++) {
      if (Math.hypot(p[i * 3] - x, p[i * 3 + 1] - y) <= rr) { dead[i] = 1; any = true; }
      if (i < n - 1 && segDist(x, y, p[i * 3], p[i * 3 + 1], p[i * 3 + 3], p[i * 3 + 4]) <= rr) { dead[i] = dead[i + 1] = 1; any = true; }
    }
    if (!any) return null;
    const { fillC: _dropFill, ...base } = o;
    const out = [];
    let run = [];
    for (let i = 0; i <= n; i++) {
      if (i < n && !dead[i]) run.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
      else { if (run.length >= 6) out.push({ ...base, pts: run }); run = []; }
    }
    return out;
  };

  // ---- ink-to-shape ------------------------------------------------------
  MB.recognize = function (pts) {
    const n = pts.length / 3;
    if (n < 6) return null;
    let L = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < n; i++) {
      const x = pts[i * 3], y = pts[i * 3 + 1];
      if (i) L += Math.hypot(x - pts[i * 3 - 3], y - pts[i * 3 - 2]);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    if (L < 30) return null;
    const sx = pts[0], sy = pts[1], ex = pts[(n - 1) * 3], ey = pts[(n - 1) * 3 + 1];
    const d = Math.hypot(ex - sx, ey - sy);
    if (d / L > 0.94) {
      let x2 = ex, y2 = ey;
      const ang = Math.abs((Math.atan2(ey - sy, ex - sx) * 180) / Math.PI);
      if (ang < 4 || ang > 176) y2 = sy;
      else if (Math.abs(ang - 90) < 4) x2 = sx;
      return { t: 'line', x1: sx, y1: sy, x2, y2 };
    }
    if (d > Math.max(24, L * 0.14)) return null;
    const w = x1 - x0, h = y1 - y0;
    if (w < 16 || h < 16) return null;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    let ee = 0, er = 0;
    for (let i = 0; i < n; i++) {
      const x = pts[i * 3], y = pts[i * 3 + 1];
      ee += Math.abs(Math.hypot((x - cx) / (w / 2), (y - cy) / (h / 2)) - 1);
      er += Math.min(Math.abs(x - x0), Math.abs(x - x1), Math.abs(y - y0), Math.abs(y - y1)) / Math.min(w, h);
    }
    ee /= n; er /= n;
    if (er < 0.06 && er * 2.2 < ee) return { t: 'rect', x1: x0, y1: y0, x2: x1, y2: y1 };
    if (ee < 0.13) return { t: 'ellipse', x1: x0, y1: y0, x2: x1, y2: y1 };
    if (er < 0.09) return { t: 'rect', x1: x0, y1: y0, x2: x1, y2: y1 };
    return null;
  };

  // ---- SVG vector export -------------------------------------------------
  const escXml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const f2 = (n) => Number(n).toFixed(2).replace(/\.00$/, '');
  function svgStrokeD(pts) {
    const n = pts.length / 3;
    if (!n) return '';
    let d = `M${f2(pts[0])} ${f2(pts[1])}`;
    if (n === 1) return d + ` L${f2(pts[0] + 0.01)} ${f2(pts[1])}`;
    if (n === 2) return d + ` L${f2(pts[3])} ${f2(pts[4])}`;
    for (let i = 1; i < n - 1; i++) {
      const x = pts[i * 3], y = pts[i * 3 + 1];
      d += ` Q${f2(x)} ${f2(y)} ${f2((x + pts[i * 3 + 3]) / 2)} ${f2((y + pts[i * 3 + 4]) / 2)}`;
    }
    return d + ` L${f2(pts[(n - 1) * 3])} ${f2(pts[(n - 1) * 3 + 1])}`;
  }
  // gradients for rainbow objects are collected here while one SVG is built
  let svgDefs = null, svgGradN = 0;
  function svgPaint(o) {
    if (!isRainbow(o) || !svgDefs) return o.color;
    const b = MB.localBounds(o), id = 'rb' + (svgGradN++);
    let stops = '';
    for (let i = 0; i <= 6; i++) stops += `<stop offset="${f2(i / 6)}" stop-color="hsl(${(((o.hue || 0) + i * 60) % 360).toFixed(0)} 96% 56%)"/>`;
    svgDefs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f2(b.x)}" y1="${f2(b.y)}" x2="${f2(b.x + (b.w || 1))}" y2="${f2(b.y + (b.h || 1))}">${stops}</linearGradient>`);
    return `url(#${id})`;
  }
  // variable-width (pressure) ink as filled outlines: one capsule per sample pair
  function svgCapsuleD(out, i0, i1) {
    if (i1 <= i0) { const x = out[i0 * 3], y = out[i0 * 3 + 1], r = out[i0 * 3 + 2]; return `M${f2(x - r)} ${f2(y)} a${f2(r)} ${f2(r)} 0 1 0 ${f2(r * 2)} 0 a${f2(r)} ${f2(r)} 0 1 0 ${f2(-r * 2)} 0Z`; }
    let d = '';
    for (let i = i0; i < i1; i++) {
      const x0 = out[i * 3], y0 = out[i * 3 + 1], r0 = out[i * 3 + 2];
      const x1 = out[i * 3 + 3], y1 = out[i * 3 + 4], r1 = out[i * 3 + 5];
      const a1 = Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2;
      const px = x1 + r1 * Math.cos(a1), py = y1 + r1 * Math.sin(a1);
      const qx = x1 - r1 * Math.cos(a1), qy = y1 - r1 * Math.sin(a1);
      const rx = x0 - r0 * Math.cos(a1), ry = y0 - r0 * Math.sin(a1);
      const sx = x0 + r0 * Math.cos(a1), sy = y0 + r0 * Math.sin(a1);
      d += `M${f2(px)} ${f2(py)}A${f2(r1)} ${f2(r1)} 0 0 1 ${f2(qx)} ${f2(qy)}L${f2(rx)} ${f2(ry)}A${f2(r0)} ${f2(r0)} 0 0 1 ${f2(sx)} ${f2(sy)}Z`;
    }
    return d;
  }
  function svgPatternDef(bg, id) {
    const dark = MB.isDark(bg.color), col = dark ? '#ffffff' : '#000028', op = dark ? 0.12 : 0.1, sp = 32;
    if (bg.pattern === 'dots') return `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${sp}" height="${sp}"><rect x="${sp / 2 - 1.1}" y="${sp / 2 - 1.1}" width="2.2" height="2.2" fill="${col}" fill-opacity="${dark ? 0.22 : 0.2}"/></pattern>`;
    const vert = bg.pattern === 'grid' || bg.pattern === 'axis';
    return `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${sp}" height="${sp}"><path d="${vert ? `M0.5 0V${sp}` : ''}M0 0.5H${sp}" stroke="${col}" stroke-opacity="${op}" stroke-width="1" fill="none"/></pattern>`;
  }
  function svgBoxEl(o) {
    const x = Math.min(o.x1, o.x2), y = Math.min(o.y1, o.y2), w = Math.abs(o.x2 - o.x1), h = Math.abs(o.y2 - o.y1);
    const cx = x + w / 2, cy = y + h / 2;
    const pc = svgPaint(o);
    const style = o.fill ? `fill="${escXml(pc)}" stroke="none"` : `fill="none" stroke="${escXml(pc)}" stroke-width="${f2(o.size)}" stroke-linejoin="round" stroke-linecap="round"`;
    const polyPts = (n, rot, inner) => {
      const m = inner ? n * 2 : n, pts = [];
      for (let i = 0; i < m; i++) {
        const a = rot + (i * TAU) / m, r = inner && i % 2 ? inner : 1;
        pts.push(`${f2(cx + (Math.cos(a) * w * r) / 2)},${f2(cy + (Math.sin(a) * h * r) / 2)}`);
      }
      return pts.join(' ');
    };
    switch (o.t) {
      case 'ellipse': return `<ellipse cx="${f2(cx)}" cy="${f2(cy)}" rx="${f2(w / 2)}" ry="${f2(h / 2)}" ${style}/>`;
      case 'rrect': { const rx = Math.min(w, h) * 0.18; return `<rect x="${f2(x)}" y="${f2(y)}" width="${f2(w)}" height="${f2(h)}" rx="${f2(rx)}" ${style}/>`; }
      case 'tri': return `<polygon points="${f2(cx)},${f2(y)} ${f2(x + w)},${f2(y + h)} ${f2(x)},${f2(y + h)}" ${style}/>`;
      case 'diamond': return `<polygon points="${polyPts(4, -Math.PI / 2)}" ${style}/>`;
      case 'pent': return `<polygon points="${polyPts(5, -Math.PI / 2)}" ${style}/>`;
      case 'hex': return `<polygon points="${polyPts(6, 0)}" ${style}/>`;
      case 'oct': return `<polygon points="${polyPts(8, Math.PI / 8)}" ${style}/>`;
      case 'star': return `<polygon points="${polyPts(5, -Math.PI / 2, 0.45)}" ${style}/>`;
      case 'star6': return `<polygon points="${polyPts(6, -Math.PI / 2, 0.58)}" ${style}/>`;
      case 'burst': return `<polygon points="${polyPts(12, -Math.PI / 2, 0.74)}" ${style}/>`;
      case 'bubble': {
        const bh = h * 0.78, r = Math.min(w, bh) * 0.2;
        const d = `M${f2(x + r)} ${f2(y)} H${f2(x + w - r)} Q${f2(x + w)} ${f2(y)} ${f2(x + w)} ${f2(y + r)} V${f2(y + bh - r)} Q${f2(x + w)} ${f2(y + bh)} ${f2(x + w - r)} ${f2(y + bh)} H${f2(x + w * 0.42)} L${f2(x + w * 0.14)} ${f2(y + h)} L${f2(x + w * 0.22)} ${f2(y + bh)} H${f2(x + r)} Q${f2(x)} ${f2(y + bh)} ${f2(x)} ${f2(y + bh - r)} V${f2(y + r)} Q${f2(x)} ${f2(y)} ${f2(x + r)} ${f2(y)} Z`;
        return `<path d="${d}" ${style}/>`;
      }
      default: return `<rect x="${f2(x)}" y="${f2(y)}" width="${f2(w)}" height="${f2(h)}" ${style}/>`;
    }
  }
  MB.sceneToSvg = function (sc, W, H) {
    // Blur only re-samples pixels that are already drawn; an SVG would keep the original readable underneath.
    if (sc.objects.some((o) => o.t === 'blur')) throw new Error('This page uses Blur or Pixelate. An SVG would still contain the hidden content, so export it as a picture (PNG) or PDF instead.');
    svgDefs = []; svgGradN = 0;
    let b = MB.unionBounds(sc.objects);
    const onlyImage = sc.objects.length && sc.objects.every((o) => o.t === 'image');
    if (!b) b = { x: -sc.view.x / sc.view.k, y: -sc.view.y / sc.view.k, w: W / sc.view.k, h: H / sc.view.k };
    else if (!onlyImage) b = { x: b.x - 32, y: b.y - 32, w: b.w + 64, h: b.h + 64 };
    const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f2(b.x)} ${f2(b.y)} ${f2(b.w)} ${f2(b.h)}" width="${Math.max(1, Math.round(b.w))}" height="${Math.max(1, Math.round(b.h))}">`];
    const defsAt = out.length; out.push('');
    if (sc.bg && sc.bg.color) {
      const op = sc.bg.alpha === undefined ? 1 : sc.bg.alpha;
      out.push(`<rect x="${f2(b.x)}" y="${f2(b.y)}" width="${f2(b.w)}" height="${f2(b.h)}" fill="${escXml(sc.bg.color)}"${op < 1 ? ` fill-opacity="${f2(op)}"` : ''}/>`);
      if (sc.bg.pattern && sc.bg.pattern !== 'none') {
        svgDefs.push(svgPatternDef(sc.bg, 'bgpat'));
        out.push(`<rect x="${f2(b.x)}" y="${f2(b.y)}" width="${f2(b.w)}" height="${f2(b.h)}" fill="url(#bgpat)"/>`);
        if (sc.bg.pattern === 'axis') {
          const dark = MB.isDark(sc.bg.color), col = dark ? '#ffffff' : '#000028', ax = sc.bg.ax || 0, ay = sc.bg.ay || 0;
          out.push(`<path d="M${f2(ax)} ${f2(b.y)}V${f2(b.y + b.h)}M${f2(b.x)} ${f2(ay)}H${f2(b.x + b.w)}" stroke="${col}" stroke-opacity="${dark ? 0.8 : 0.75}" stroke-width="1.6" fill="none"/>`);
        }
      }
    }
    const wrapRot = (o, inner) => {
      if (!o.rot) return inner;
      const c = MB.center(o);
      return `<g transform="rotate(${f2((o.rot * 180) / Math.PI)} ${f2(c[0])} ${f2(c[1])})">${inner}</g>`;
    };
    const arrowHead = (tx, ty, dx, dy, head, col) => {
      const half = head * 0.42, bx = tx - dx * head, by = ty - dy * head;
      return `<polygon points="${f2(tx)},${f2(ty)} ${f2(bx - dy * half)},${f2(by + dx * half)} ${f2(bx + dy * half)},${f2(by - dx * half)}" fill="${escXml(col)}"/>`;
    };
    for (const o of sc.objects) {
      if (o.fadeAt && Date.now() >= o.fadeAt) continue;
      if (o.t === 'stroke') {
        let s = '';
        if (o.fillC) {
          const lp = [];
          for (let i = 0; i < o.pts.length; i += 3) lp.push(`${f2(o.pts[i])},${f2(o.pts[i + 1])}`);
          s += `<polygon points="${lp.join(' ')}" fill="${escXml(o.fillC)}"/>`;
        }
        const pressure = !!o.pr && !o.hl;
        if (isRainbow(o) && !o.hl) {
          const rs = resample(o.pts, o.size, pressure), m = rs.length / 3, chunkLen = Math.max(3, o.size * 0.7);
          const hueAt = (len) => `hsl(${(((o.hue || 0) + len * 0.9) % 360).toFixed(0)} 96% 56%)`;
          if (m === 1) s += `<path d="${svgCapsuleD(rs, 0, 0)}" fill="${hueAt(0)}"/>`;
          let i0 = 0, acc = 0, total = 0;
          for (let i = 1; i < m; i++) {
            acc += Math.hypot(rs[i * 3] - rs[i * 3 - 3], rs[i * 3 + 1] - rs[i * 3 - 2]);
            if (acc >= chunkLen || i === m - 1) { s += `<path d="${svgCapsuleD(rs, i0, i)}" fill="${hueAt(total)}"/>`; total += acc; acc = 0; i0 = i; }
          }
        } else if (pressure) {
          const rs = resample(o.pts, o.size, true);
          s += `<path d="${svgCapsuleD(rs, 0, rs.length / 3 - 1)}" fill="${escXml(o.color)}"/>`;
        } else {
          const op = o.hl ? ' stroke-opacity="0.4"' : '';
          s += `<path d="${svgStrokeD(o.pts)}" fill="none" stroke="${escXml(o.color)}" stroke-width="${f2(o.size)}" stroke-linecap="round" stroke-linejoin="round"${op}/>`;
        }
        out.push(s);
      } else if (o.t === 'line') {
        out.push(wrapRot(o, `<line x1="${f2(o.x1)}" y1="${f2(o.y1)}" x2="${f2(o.x2)}" y2="${f2(o.y2)}" stroke="${escXml(o.color)}" stroke-width="${f2(o.size)}" stroke-linecap="round"/>`));
      } else if (o.t === 'arrow' || o.t === 'darrow') {
        const len = Math.hypot(o.x2 - o.x1, o.y2 - o.y1);
        if (len < 0.5) continue;
        const ux = (o.x2 - o.x1) / len, uy = (o.y2 - o.y1) / len, two = o.t === 'darrow';
        const head = Math.min(len / (two ? 2 : 1), Math.max(12, o.size * 4));
        let s = `<line x1="${f2(o.x1 + (two ? ux * head * 0.8 : 0))}" y1="${f2(o.y1 + (two ? uy * head * 0.8 : 0))}" x2="${f2(o.x2 - ux * head * 0.8)}" y2="${f2(o.y2 - uy * head * 0.8)}" stroke="${escXml(o.color)}" stroke-width="${f2(o.size)}" stroke-linecap="round"/>`;
        s += arrowHead(o.x2, o.y2, ux, uy, head, o.color);
        if (two) s += arrowHead(o.x1, o.y1, -ux, -uy, head, o.color);
        out.push(wrapRot(o, `<g>${s}</g>`));
      } else if (o.t === 'elbow' || o.t === 'earrow') {
        const P = MB.elbowPts(o), head = o.t === 'earrow' ? Math.max(12, o.size * 4) : 0;
        const last = P[P.length - 1], prev = P[P.length - 2];
        const ll = Math.hypot(last[0] - prev[0], last[1] - prev[1]) || 1;
        const ux = (last[0] - prev[0]) / ll, uy = (last[1] - prev[1]) / ll;
        const pts = P.map((p, i) => (i === P.length - 1 && head ? [p[0] - ux * Math.min(head * 0.8, ll), p[1] - uy * Math.min(head * 0.8, ll)] : p));
        let s = `<polyline points="${pts.map((p) => `${f2(p[0])},${f2(p[1])}`).join(' ')}" fill="none" stroke="${escXml(o.color)}" stroke-width="${f2(o.size)}" stroke-linecap="round" stroke-linejoin="round"/>`;
        if (head) s += arrowHead(last[0], last[1], ux, uy, Math.min(head, ll * 2), o.color);
        out.push(wrapRot(o, `<g>${s}</g>`));
      } else if (BOX.has(o.t)) {
        out.push(wrapRot(o, svgBoxEl(o)));
      } else if (o.t === 'text') {
        const L = layoutText(o);
        let s = '';
        if (o.note) s += `<rect x="${f2(o.x)}" y="${f2(o.y)}" width="${f2(L.w)}" height="${f2(L.h)}" rx="4" fill="${escXml(o.note)}"/>`;
        for (let i = 0; i < L.lines.length; i++) {
          const rtl = isRtl(L.lines[i]);
          const tx = o.x + L.pad + (rtl ? L.tw : 0), ty = o.y + L.pad + i * L.lh + o.fs * 0.92;
          // with direction=rtl, "start" is the RIGHT edge, which is where tx is
          s += `<text x="${f2(tx)}" y="${f2(ty)}" fill="${escXml(o.note ? o.color : svgPaint(o))}" font-family="Segoe UI, Arial, sans-serif" font-size="${f2(o.fs)}"${rtl ? ' direction="rtl" text-anchor="start" unicode-bidi="embed"' : ''} xml:space="preserve">${escXml(L.lines[i])}</text>`;
        }
        out.push(wrapRot(o, `<g>${s}</g>`));
      } else if (o.t === 'image') {
        out.push(wrapRot(o, `<image href="${escXml(o.src)}" x="${f2(o.x)}" y="${f2(o.y)}" width="${f2(o.w)}" height="${f2(o.h)}" preserveAspectRatio="none"/>`));
      } else if (o.t === 'stamp') {
        out.push(`<g><circle cx="${f2(o.x)}" cy="${f2(o.y)}" r="${f2(o.r)}" fill="${escXml(o.color)}" stroke="#fff" stroke-width="${f2(Math.max(1.5, o.r * 0.12))}"/><text x="${f2(o.x)}" y="${f2(o.y + o.r * 0.38)}" fill="#fff" font-family="Segoe UI, Arial, sans-serif" font-weight="600" font-size="${f2(o.r * 1.15)}" text-anchor="middle">${escXml(o.n)}</text></g>`);
      } else if (o.t === 'glyph' && GP[o.g]) {
        const scg = o.s / 24;
        out.push(wrapRot(o, `<g transform="translate(${f2(o.x)} ${f2(o.y)}) scale(${f2(scg)})"><path d="${GP[o.g]}" fill="${escXml(o.color)}"/></g>`));
      }
    }
    out.push('</svg>');
    if (svgDefs.length) out[defsAt] = `<defs>${svgDefs.join('')}</defs>`;
    svgDefs = null;
    return out.join('\n');
  };
})();

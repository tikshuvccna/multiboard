'use strict';
(function () {
  const MB = window.MB;
  const api = window.api;
  const $ = (s) => document.querySelector(s);
  const main = $('#main'), live = $('#live');
  const ctx = main.getContext('2d'), lctx = live.getContext('2d');
  const toolbar = $('#toolbar'), pagebar = $('#pagebar');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const el = (tag, cls, text) => { const d = document.createElement(tag); if (cls) d.className = cls; if (text !== undefined) d.textContent = text; return d; };

  MB.errors = [];
  window.addEventListener('error', (e) => MB.errors.push(String(e.message)));
  window.addEventListener('unhandledrejection', (e) => MB.errors.push(String(e.reason)));

  let W = innerWidth, H = innerHeight, dpr = devicePixelRatio || 1;

  const COLORS = [
    '#ff3b30', '#ff9500', '#ffd60a', '#34c759', '#0a84ff', '#af52de',
    '#ff2d92', '#ff6b6b', '#ffe066', '#7ae582', '#32d7e0', '#5e5ce6',
    '#8b0000', '#a2845e', '#b8860b', '#0b6e4f', '#003f88', '#4a148c',
    '#ffffff', '#d1d1d6', '#8e8e93', '#48484a', '#1c1c1e', '#000000',
  ];
  const NOTE_COLORS = ['#fff38a', '#ffc9de', '#bfe8ff', '#c9f5c0', '#ffd9a8'];
  const BOARD_BGS = ['#ffffff', '#111214', '#1f4d3a', '#fdf6e3', '#0f1b33', '#2b2d31'];
  const BG_NAMES = ['White (W)', 'Black (K)', 'Green chalkboard', 'Cream paper', 'Navy', 'Graphite'];
  const PATTERNS = ['none', 'grid', 'dots', 'lines', 'axis'];
  const SHAPES = ['line', 'arrow', 'darrow', 'elbow', 'earrow', 'rect', 'rrect', 'ellipse', 'tri', 'diamond', 'pent', 'hex', 'oct', 'star', 'star6', 'burst', 'bubble'];
  const SHAPE_NAMES = { line: 'Line (L)', arrow: 'Arrow (A)', darrow: 'Double arrow', elbow: 'Elbow connector', earrow: 'Elbow arrow', rect: 'Rectangle (R)', rrect: 'Rounded rectangle', ellipse: 'Ellipse (O)', tri: 'Triangle', diamond: 'Diamond', pent: 'Pentagon', hex: 'Hexagon', oct: 'Octagon', star: 'Star', star6: 'Six-point star', burst: 'Burst', bubble: 'Speech bubble' };
  const UNITS = { px: 1, mm: 96 / 25.4, cm: 96 / 2.54, in: 96 };
  const MORE = ['note', 'laser', 'spot', 'stamp', 'glyph', 'blur', 'measure', 'protractor', 'bucket'];
  const FX = [['', 'Solid'], ['rainbow', 'Rainbow'], ['glow', 'Glow'], ['neon', 'Neon rainbow']];
  const FADES = [0, 3, 6, 12];

  function newScene(bg) {
    return { objects: [], undo: [], redo: [], view: { x: 0, y: 0, k: 1 }, bg: bg || null };
  }

  const S = {
    mode: 'cursor', // 'cursor' = clicks pass through, 'draw'
    surface: 'screen', // 'screen' | 'board'
    tool: 'pen',
    shapeTool: 'arrow',
    colors: { pen: '#ff3b30', hl: '#ffd60a' }, // read and set through S.color
    fx: '',
    hue: 0,
    fade: 0,
    sizes: { pen: 4, hl: 22, text: 9 },
    fill: false,
    assist: false,
    inkHidden: false,
    screen: newScene(), // the page of the on-screen drawing that is showing (always one of spages)
    spages: [], // pages of the on-screen drawing; filled right after S exists
    spage: 0,
    clip: null, // objects copied with Ctrl+C / Ctrl+X
    pages: [newScene({ color: '#ffffff', pattern: 'none' })],
    page: 0,
    boardId: '',
    boardName: 'Board 1',
    zoom: null,
    sel: new Set(),
    ruler: { on: false, x: 0, y: 0, a: 0, unit: 'px' },
    glyph: { g: 'check', rot: 0 },
    runMode: 'full',
    quiet: false,
    cfg: {
      general: { mode: 'full', liteToolbar: true, theme: 'dark', toolMark: true, toolbar: { orient: 'v', dock: 'float', mini: false } },
      capture: { output: 'ask', cursor: false, alwaysCopy: true, darken: true, delay: 0, sound: false, loupe: true, loupeZoom: 8, loupeGrid: true },
      zoom: { level: 2, animate: true, smooth: true, keys: true },
      board: { map: true, wheel: 'zoom', hint: true },
      file: { format: 'png', jpegQuality: 92, webpQuality: 90, autoSave: false },
    },
    stampN: 1,
    noteN: 0,
    laser: [],
    measure: null,
    cropTarget: null,
    mic: false,
    rec: null,
    timer: null,
    snip: null,
    snipShape: 'rect',
    lastSnip: null,
    modal: false,
    search: false, // the command search is open (palette.js)
    editor: false,
    editorPage: null,
    dialog: 0,
    hold: 0, // while above zero the overlay lets every click through (scrolling and window-control capture)
    space: false,
    tab: false,
    mouse: { x: -100, y: -100 },
  };
  S.spages = [S.screen];
  // the highlighter keeps a colour of its own: a black pen never means highlighting in black
  Object.defineProperty(S, 'color', {
    get: () => S.colors[S.tool === 'hl' ? 'hl' : 'pen'],
    set: (c) => { S.colors[S.tool === 'hl' ? 'hl' : 'pen'] = c; },
  });
  MB.S = S;

  let G = null; // active pointer gesture
  let penDownId = null; // pointer id of a pen that is touching the screen (it wins over fingers and palms)
  let touchHinted = false;
  let editing = null; // active text editor
  const touches = new Map();

  const cur = () => (S.surface === 'board' ? S.pages[S.page] : S.screen);
  const viewEnabled = () => S.surface === 'board' || !!S.zoom;
  const toWorld = (sx, sy) => { const v = cur().view; return [(sx - v.x) / v.k, (sy - v.y) / v.k]; };
  const sizeKey = (t) => (t === 'hl' ? 'hl' : t === 'text' || t === 'note' || t === 'stamp' ? 'text' : 'pen');
  const curSize = (t) => S.sizes[sizeKey(t || S.tool)];
  const drawing = () => S.mode === 'draw' || S.surface === 'board';

  // ======================================================================
  // Rendering
  // ======================================================================
  function resize() {
    W = innerWidth; H = innerHeight; dpr = devicePixelRatio || 1;
    for (const c of [main, live]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    shown = null; freeLiveInk();
    if (!S.ruler.x) { S.ruler.x = W / 2; S.ruler.y = H / 2; }
    render(); drawLive(); queueRects();
    if (typeof applyToolbarLayout === 'function' && B.mini) applyToolbarLayout();
  }

  // The main canvas keeps its picture between frames, so most changes only repaint what they touch:
  //   requestRender()      something changed anywhere: paint everything
  //   requestDirty(boxes)  only these areas changed (world units)
  //   requestAppend(objs)  objects were added on top of everything else
  //   requestView()        only the view moved: shift the picture and fill in the edges
  //   requestZoom()        the view was zoomed: on a page full of ink, stretch the picture until the movement stops
  let renderQueued = false, wantFull = false, wantView = false, dirtyBox = null, appended = [];
  let shown = null; // what the main canvas holds right now: { sc, bg, x, y, k }
  function queueRender() {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(() => { renderQueued = false; flushRender(); });
  }
  function requestRender() { wantFull = true; queueRender(); }
  function requestView(keepLayer) { if (!keepLayer) dropMoveLayer(); wantView = true; queueRender(); }
  // is there so much ink that painting all of it takes longer than a frame? (glow counts more)
  function heavy(objs) {
    let n = 0;
    for (const o of objs) { n += (o.pts ? o.pts.length : 30) * (o.fx === 'glow' || o.fx === 'neon' ? 4 : 1); if (n > 9000) return true; }
    return false;
  }
  let wantZoom = false, zoomSnap = null, zoomTimer = 0;
  function requestZoom() {
    dropMoveLayer();
    if (!heavy(cur().objects)) { requestRender(); return; }
    clearTimeout(zoomTimer);
    zoomTimer = setTimeout(() => { if (zoomSnap) requestRender(); }, 140);
    wantZoom = true; queueRender();
  }
  function dropZoomSnap() {
    wantZoom = false;
    if (!zoomSnap) return;
    clearTimeout(zoomTimer); zoomSnap.c.width = zoomSnap.c.height = 0; zoomSnap = null;
  }
  function stretchPicture() {
    const sc = cur(), v = sc.view;
    if (!zoomSnap) {
      if (!shown || shown.sc !== sc || shown.bg !== sc.bg) return false;
      const c = document.createElement('canvas'); c.width = main.width; c.height = main.height;
      c.getContext('2d').drawImage(main, 0, 0);
      zoomSnap = { ...shown, c };
    }
    const z = zoomSnap, f = v.k / z.k;
    if (z.sc !== sc || z.bg !== sc.bg || f > 6 || f < 0.15) return false; // too far from the picture: paint for real
    MB.renderScene(ctx, { objects: [], bg: sc.bg }, { dpr, view: v });
    ctx.setTransform(f, 0, 0, f, (v.x - z.x * f) * dpr, (v.y - z.y * f) * dpr);
    ctx.clearRect(0, 0, z.c.width, z.c.height); // a see-through board must not be laid down twice
    ctx.drawImage(z.c, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    shown = null;
    return true;
  }
  // Dragging a lot of ink: what stays is painted once, what moves becomes a picture that follows the mouse (on top of the
  // rest until it is dropped).
  function startMoveLayer(g) {
    const sc = cur(), v = sc.view, q = dpr * v.k, cw = main.width, ch = main.height;
    if (!heavy(sc.objects) || sc.objects.some((o) => o.t === 'blur')) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const b of paintBoxes(g.curr)) { x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); }
    // up to half a window outside the visible part, for objects dragged in from the side
    x0 = Math.floor(Math.max(-cw / 2, x0 * q + v.x * dpr)); y0 = Math.floor(Math.max(-ch / 2, y0 * q + v.y * dpr));
    x1 = Math.ceil(Math.min(cw * 1.5, x1 * q + v.x * dpr)); y1 = Math.ceil(Math.min(ch * 1.5, y1 * q + v.y * dpr));
    if (x1 <= x0 || y1 <= y0 || (x1 - x0) * (y1 - y0) < cw * ch * 0.25) return; // a small area is quick to repaint
    const c = document.createElement('canvas'); c.width = x1 - x0; c.height = y1 - y0;
    const mine = new Set(g.curr);
    MB.renderScene(c.getContext('2d'), { objects: sc.objects.filter((o) => mine.has(o)), bg: null }, { dpr, view: { x: v.x - x0 / dpr, y: v.y - y0 / dpr, k: v.k } });
    g.layer = { c, x: x0, y: y0, vx: v.x, vy: v.y, dx: g.dx || 0, dy: g.dy || 0 }; // the view may move under it (autoPan)
    render();
  }
  function dropMoveLayer() {
    if (!G || !G.layer) return;
    G.layer.c.width = G.layer.c.height = 0; G.layer = null;
    requestRender();
  }
  const skipNow = () => (G && G.layer ? new Set(G.curr) : editing && editing.existing);
  function requestAppend(objs) { if (appended.length > 200) wantFull = true; else appended.push(...objs); queueRender(); }
  function requestDirty(boxes) {
    for (const b of boxes) {
      if (!dirtyBox) dirtyBox = b.slice();
      else { dirtyBox[0] = Math.min(dirtyBox[0], b[0]); dirtyBox[1] = Math.min(dirtyBox[1], b[1]); dirtyBox[2] = Math.max(dirtyBox[2], b[2]); dirtyBox[3] = Math.max(dirtyBox[3], b[3]); }
    }
    queueRender();
  }
  const paintBoxes = (objs) => { const q = dpr * cur().view.k; return objs.map((o) => MB.paintBox(o, q)); };
  function render() {
    const sc = cur(), v = sc.view;
    wantFull = wantView = false; dirtyBox = null; appended = [];
    dropZoomSnap();
    MB.renderScene(ctx, sc, { dpr, view: v, skip: skipNow() });
    shown = { sc, bg: sc.bg, x: v.x, y: v.y, k: v.k };
    requestLive();
  }
  // returns false when only a complete repaint gives the right picture
  function renderPart() {
    const sc = cur(), v = sc.view, cw = main.width, ch = main.height;
    if (wantFull || !shown || shown.sc !== sc || shown.bg !== sc.bg || shown.k !== v.k) return false;
    const opt = { dpr, view: v, skip: skipNow() };
    const dx = (v.x - shown.x) * dpr, dy = (v.y - shown.y) * dpr, moved = Math.abs(dx) > 0.001 || Math.abs(dy) > 0.001;
    const blur = sc.objects.some((o) => o.t === 'blur'); // blur reads the pixels around it, so parts of it cannot be redone alone
    if (moved) {
      const ix = Math.round(dx), iy = Math.round(dy);
      if (blur || appended.length || Math.abs(dx - ix) > 0.02 || Math.abs(dy - iy) > 0.02 || Math.abs(ix) > cw * 0.7 || Math.abs(iy) > ch * 0.7) return false;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'copy'; ctx.drawImage(main, ix, iy); ctx.globalCompositeOperation = 'source-over';
      if (ix) MB.renderScene(ctx, sc, { ...opt, clip: ix > 0 ? [0, 0, ix, ch] : [cw + ix, 0, cw, ch] });
      if (iy) MB.renderScene(ctx, sc, { ...opt, clip: iy > 0 ? [0, 0, cw, iy] : [0, ch + iy, cw, ch] });
      shown.x = v.x; shown.y = v.y;
      if (!dirtyBox) return true;
    }
    if (dirtyBox && appended.length) { requestDirty(paintBoxes(appended)); appended = []; } // new objects are painted with the area
    if (dirtyBox) {
      if (blur) return false;
      const q = dpr * v.k, b = dirtyBox;
      const c = [Math.max(0, Math.floor(b[0] * q + v.x * dpr) - 1), Math.max(0, Math.floor(b[1] * q + v.y * dpr) - 1), Math.min(cw, Math.ceil(b[2] * q + v.x * dpr) + 1), Math.min(ch, Math.ceil(b[3] * q + v.y * dpr) + 1)];
      if ((c[2] - c[0]) * (c[3] - c[1]) > cw * ch * 0.75) return false;
      if (c[2] > c[0] && c[3] > c[1]) MB.renderScene(ctx, sc, { ...opt, clip: c });
    }
    if (appended.length) {
      ctx.setTransform(dpr * v.k, 0, 0, dpr * v.k, dpr * v.x, dpr * v.y);
      for (const o of appended) MB.drawObj(ctx, o);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
    }
    return true;
  }
  function flushRender() {
    if (renderPart() || (wantZoom && !wantFull && !dirtyBox && !appended.length && stretchPicture())) { wantView = wantZoom = false; dirtyBox = null; appended = []; } else render();
    liveQueued = false; drawLive(); // same frame: the selection frame never lags behind the objects
  }
  MB.onImageLoad = () => { requestRender(); if (MB.nav) MB.nav.changed(); };

  let liveQueued = false;
  function requestLive() {
    if (liveQueued) return;
    liveQueued = true;
    requestAnimationFrame(() => { if (!liveQueued) return; liveQueued = false; drawLive(); });
  }

  // layer for the stroke being drawn (kept for the next stroke, given back when drawing stops)
  let liveInk = null;
  function freeLiveInk() { if (liveInk) { liveInk.free(); liveInk = null; } }

  function dashedBox(v, g, fill) {
    const x = Math.min(g.x1, g.x2) * v.k + v.x, y = Math.min(g.y1, g.y2) * v.k + v.y;
    const w = Math.abs(g.x2 - g.x1) * v.k, h = Math.abs(g.y2 - g.y1) * v.k;
    lctx.strokeStyle = '#0a84ff'; lctx.lineWidth = 1.5; lctx.setLineDash([5, 4]);
    lctx.fillStyle = fill;
    lctx.fillRect(x, y, w, h); lctx.strokeRect(x, y, w, h);
    lctx.setLineDash([]);
  }

  function drawLive() {
    const v = cur().view;
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.clearRect(0, 0, live.width, live.height);
    let again = false;

    // in-progress object, in world space
    if (G && G.layer) {
      const l = G.layer;
      lctx.drawImage(l.c, Math.round(l.x + (v.x - l.vx) * dpr + (G.dx - l.dx) * dpr * v.k), Math.round(l.y + (v.y - l.vy) * dpr + (G.dy - l.dy) * dpr * v.k));
    }
    lctx.setTransform(dpr * v.k, 0, 0, dpr * v.k, dpr * v.x, dpr * v.y);
    if (G && G.type === 'stroke') {
      if (G.fx) MB.drawObj(lctx, { t: 'stroke', pts: G.pts, color: G.color, size: G.size, hl: G.hl, pr: G.pr, fx: G.fx, hue: G.hue });
      else {
        if (!liveInk) liveInk = new MB.LiveStroke(live.width, live.height);
        liveInk.draw(lctx, G);
      }
    } else if (G && G.type === 'shape' && !['measure', 'blur', 'crop'].includes(G.kind)) {
      MB.drawObj(lctx, { t: G.kind, x1: G.x1, y1: G.y1, x2: G.x2, y2: G.y2, color: S.color, size: S.sizes.pen, fill: S.fill, fx: S.fx, hue: S.hue });
    }

    // everything below is in screen space
    lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    lctx.globalAlpha = 1;
    if (G && G.type === 'shape' && (G.kind === 'blur' || G.kind === 'crop')) dashedBox(v, G, 'rgba(10,132,255,.15)');

    if (S.sel.size) drawSelection(v);
    if (G && G.type === 'marquee') dashedBox(v, G, 'rgba(10,132,255,.1)');

    const m = G && G.type === 'shape' && G.kind === 'measure' ? G : S.tool === 'measure' ? S.measure : null;
    if (m) drawMeasure(m, v);
    else if (S.tool === 'measure' && drawing() && !G) drawCrosshair();

    if (S.ruler.on) drawRuler();

    if (S.laser.length) {
      const now = performance.now();
      while (S.laser.length && now - S.laser[0].t > 1100) S.laser.shift();
      lctx.lineCap = 'round';
      for (let i = 1; i < S.laser.length; i++) {
        const a = S.laser[i - 1], b = S.laser[i];
        if (b.start) continue;
        const life = 1 - (now - b.t) / 1100;
        lctx.strokeStyle = `rgba(255,45,45,${0.85 * life})`;
        lctx.shadowColor = 'rgba(255,0,0,.9)'; lctx.shadowBlur = 10;
        lctx.lineWidth = 2 + 4 * life;
        lctx.beginPath(); lctx.moveTo(a.x, a.y); lctx.lineTo(b.x, b.y); lctx.stroke();
      }
      lctx.shadowBlur = 0;
      if (S.laser.length) again = true;
    }

    if (drawing()) {
      const t = S.tool;
      if (t === 'spot') {
        const r = 70 + S.sizes.pen * 9;
        lctx.fillStyle = 'rgba(0,0,0,.66)';
        lctx.beginPath(); lctx.rect(0, 0, W, H); lctx.arc(S.mouse.x, S.mouse.y, r, 0, 6.2832);
        lctx.fill('evenodd');
      } else if (t === 'eraser' || (G && G.type === 'erase')) {
        const r = eraserRadius();
        lctx.strokeStyle = 'rgba(0,0,0,.7)'; lctx.lineWidth = 3;
        lctx.beginPath(); lctx.arc(S.mouse.x, S.mouse.y, r, 0, 6.2832); lctx.stroke();
        lctx.strokeStyle = '#fff'; lctx.lineWidth = 1.5; lctx.stroke();
      } else if (t === 'laser') {
        lctx.fillStyle = '#ff2d2d'; lctx.shadowColor = 'red'; lctx.shadowBlur = 12;
        lctx.beginPath(); lctx.arc(S.mouse.x, S.mouse.y, 5, 0, 6.2832); lctx.fill();
        lctx.shadowBlur = 0;
      }
    }
    if (MB.x) MB.x.drawLive(lctx, v);
    updateSelbar(v);
    if (editing) placeEditor();
    if (MB.nav) MB.nav.viewed(); // the small map of the whiteboard (boardnav.js)
    if (again) requestLive();
  }

  // ---- selection frame: 8 resize squares + a rotate knob ---------------------
  function selFrame() {
    if (!S.sel.size) return null;
    if (G && G.frame) return G.frame;
    if (S.sel.size === 1) {
      const o = S.sel.values().next().value;
      if (o.rot) { const b = MB.localBounds(o); return { cx: b.x + b.w / 2, cy: b.y + b.h / 2, w: b.w, h: b.h, ang: o.rot }; }
    }
    const b = MB.unionBounds(S.sel);
    return { cx: b.x + b.w / 2, cy: b.y + b.h / 2, w: b.w, h: b.h, ang: 0 };
  }
  // text and numbered steps only scale evenly, so they get corner squares only
  function allowSides() {
    for (const o of S.sel) if (o.t === 'text' || o.t === 'stamp') return false;
    return true;
  }
  function frameGeom(f, v) {
    const cx = f.cx * v.k + v.x, cy = f.cy * v.k + v.y;
    const hw = (f.w * v.k) / 2 + 6, hh = (f.h * v.k) / 2 + 6;
    const c = Math.cos(f.ang), s = Math.sin(f.ang);
    const P = (lx, ly) => [cx + lx * c - ly * s, cy + lx * s + ly * c];
    const hs = [];
    const sides = allowSides();
    for (const hy of [-1, 0, 1]) for (const hx of [-1, 0, 1]) {
      if (!hx && !hy) continue;
      if ((!hx || !hy) && !sides) continue;
      hs.push({ hx, hy, p: P(hx * hw, hy * hh) });
    }
    hs.push({ rot: true, p: P(0, -hh - 30) });
    return { hs, corners: [P(-hw, -hh), P(hw, -hh), P(hw, hh), P(-hw, hh)], top: P(0, -hh) };
  }
  function drawSelection(v) {
    const f = selFrame();
    if (!f) return;
    const g = frameGeom(f, v);
    lctx.strokeStyle = '#0a84ff'; lctx.lineWidth = 1.2; lctx.setLineDash([6, 4]);
    lctx.beginPath();
    g.corners.forEach((p, i) => (i ? lctx.lineTo(p[0], p[1]) : lctx.moveTo(p[0], p[1])));
    lctx.closePath(); lctx.stroke();
    lctx.setLineDash([]);
    const knob = g.hs[g.hs.length - 1].p;
    lctx.beginPath(); lctx.moveTo(g.top[0], g.top[1]); lctx.lineTo(knob[0], knob[1]); lctx.stroke();
    lctx.fillStyle = '#fff'; lctx.lineWidth = 1.5;
    for (const h of g.hs) {
      lctx.beginPath();
      if (h.rot) lctx.arc(h.p[0], h.p[1], 6.5, 0, 6.2832); else lctx.rect(h.p[0] - 5, h.p[1] - 5, 10, 10);
      lctx.fill(); lctx.stroke();
    }
  }
  function handleHit(sx, sy) {
    const f = selFrame();
    if (!f) return null;
    const g = frameGeom(f, cur().view);
    for (let i = g.hs.length - 1; i >= 0; i--) {
      const h = g.hs[i];
      if (Math.abs(sx - h.p[0]) <= 10 && Math.abs(sy - h.p[1]) <= 10) return h;
    }
    return null;
  }
  function inFrame(x, y) {
    const f = selFrame();
    if (!f) return false;
    const c = Math.cos(f.ang), s = Math.sin(f.ang);
    const lx = (x - f.cx) * c + (y - f.cy) * s, ly = -(x - f.cx) * s + (y - f.cy) * c;
    return Math.abs(lx) <= f.w / 2 && Math.abs(ly) <= f.h / 2;
  }
  function resizeCursor(h) {
    const f = selFrame();
    let a = ((Math.atan2(h.hy, h.hx) + f.ang) * 180) / Math.PI;
    a = ((a % 180) + 180) % 180;
    return a < 22.5 || a >= 157.5 ? 'ew-resize' : a < 67.5 ? 'nwse-resize' : a < 112.5 ? 'ns-resize' : 'nesw-resize';
  }

  function drawCrosshair() {
    const x = S.mouse.x, y = S.mouse.y;
    lctx.strokeStyle = 'rgba(255,214,10,.9)'; lctx.lineWidth = 1;
    lctx.beginPath(); lctx.moveTo(x + 0.5, 0); lctx.lineTo(x + 0.5, H); lctx.moveTo(0, y + 0.5); lctx.lineTo(W, y + 0.5); lctx.stroke();
    labelAt(`${Math.round(x * dpr)}, ${Math.round(y * dpr)}`, x + 14, y + (S.cfg.general.toolMark ? 34 : 12));
  }
  function labelAt(text, x, y) {
    lctx.font = '13px "Segoe UI", Arial';
    const tw = lctx.measureText(text).width + 16;
    const lx = clamp(x, 4, W - tw - 4), ly = clamp(y, 4, H - 30);
    lctx.fillStyle = 'rgba(20,20,24,.92)';
    lctx.beginPath(); lctx.roundRect(lx, ly, tw, 24, 6); lctx.fill();
    lctx.fillStyle = '#fff'; lctx.textBaseline = 'middle'; lctx.textAlign = 'left';
    lctx.fillText(text, lx + 8, ly + 12.5);
  }
  function drawMeasure(m, v) {
    const x1 = m.x1 * v.k + v.x, y1 = m.y1 * v.k + v.y, x2 = m.x2 * v.k + v.x, y2 = m.y2 * v.k + v.y;
    const dx = (m.x2 - m.x1) * dpr, dy = (m.y2 - m.y1) * dpr;
    lctx.strokeStyle = '#000'; lctx.lineWidth = 3.5; lctx.lineCap = 'butt';
    for (let pass = 0; pass < 2; pass++) {
      lctx.beginPath(); lctx.moveTo(x1, y1); lctx.lineTo(x2, y2);
      lctx.moveTo(x1, y1); lctx.lineTo(x2, y1); // horizontal reference
      lctx.stroke();
      lctx.strokeStyle = '#ffd60a'; lctx.lineWidth = 1.5;
    }
    let ang = (Math.atan2(-dy, dx) * 180) / Math.PI;
    if (ang < 0) ang += 360;
    const u = S.ruler.unit, f = (css) => (u === 'px' ? (css * dpr).toFixed(0) : (css / UNITS[u]).toFixed(u === 'mm' ? 1 : 2));
    labelAt(`${f(Math.hypot(m.x2 - m.x1, m.y2 - m.y1))} ${u}   Δx ${f(Math.abs(m.x2 - m.x1))}  Δy ${f(Math.abs(m.y2 - m.y1))}   ${ang.toFixed(1)}°`, x2 + 14, y2 + 14);
  }

  // ---- ruler (straight-edge you can ink along) -----------------------------
  const RULER_W = 96;
  const rulerLen = () => Math.max(W, H) * 0.7;
  function rulerHit(sx, sy) {
    const r = S.ruler, c = Math.cos(r.a), s = Math.sin(r.a);
    const du = (sx - r.x) * c + (sy - r.y) * s, dv = -(sx - r.x) * s + (sy - r.y) * c;
    if (Math.abs(du) > rulerLen() / 2 + 20) return null;
    const ad = Math.abs(dv);
    if (Math.abs(ad - RULER_W / 2) <= 22) return { part: 'edge', side: dv < 0 ? -1 : 1 };
    if (ad < RULER_W / 2) return { part: 'body' };
    return null;
  }
  function rulerSnap(side, sx, sy) {
    const r = S.ruler, c = Math.cos(r.a), s = Math.sin(r.a);
    const du = (sx - r.x) * c + (sy - r.y) * s, dv = side * (RULER_W / 2);
    return [r.x + du * c - dv * s, r.y + du * s + dv * c];
  }
  function drawRuler() {
    const r = S.ruler, L = rulerLen();
    lctx.save();
    lctx.translate(r.x, r.y); lctx.rotate(r.a);
    lctx.fillStyle = 'rgba(205,210,222,.5)'; lctx.strokeStyle = 'rgba(40,44,60,.75)'; lctx.lineWidth = 1;
    lctx.beginPath(); lctx.roundRect(-L / 2, -RULER_W / 2, L, RULER_W, 5); lctx.fill(); lctx.stroke();
    // ticks start at the left end; spacing depends on the unit
    const unit = r.unit || 'px';
    let step, mid, major, val;
    if (unit === 'px') { step = 10 / dpr; mid = 5; major = 10; val = (i) => i * 10; }
    else if (unit === 'in') { step = 96 / 8; mid = 4; major = 8; val = (i) => i / 8; }
    else { step = 96 / 25.4; mid = 5; major = 10; val = (i) => (unit === 'cm' ? i / 10 : i); }
    lctx.beginPath();
    lctx.fillStyle = 'rgba(20,24,40,.85)'; lctx.font = '10px "Segoe UI", Arial'; lctx.textAlign = 'center'; lctx.textBaseline = 'middle';
    for (let i = 0; i * step <= L; i++) {
      const x = -L / 2 + i * step;
      const len = i % major === 0 ? 15 : i % mid === 0 ? 10 : 6;
      lctx.moveTo(x, -RULER_W / 2); lctx.lineTo(x, -RULER_W / 2 + len);
      lctx.moveTo(x, RULER_W / 2); lctx.lineTo(x, RULER_W / 2 - len);
      if (i && i % major === 0) { lctx.fillText(String(val(i)), x, -RULER_W / 2 + 24); lctx.fillText(String(val(i)), x, RULER_W / 2 - 24); }
    }
    lctx.stroke();
    let deg = Math.round((-r.a * 180) / Math.PI) % 180;
    if (deg < 0) deg += 180;
    lctx.font = '600 14px "Segoe UI", Arial';
    const hint = MB.lang === 'he' && window.MB_I18N ? window.MB_I18N.translate('right-click for options') : 'right-click for options';
    lctx.fillText(`${deg}°  ·  ${unit}  ·  ${hint}`, 0, 0);
    lctx.restore();
    lctx.textAlign = 'left';
  }

  // ======================================================================
  // Boards on disk (several whiteboards, each with pages)
  // ======================================================================
  let saveTimer = 0;
  let boardLoading = null, boardReady = false;
  // reads the last whiteboard once; whoever asks while it is still being read waits for the same reading
  function ensureBoardLoaded() { return boardLoading || (boardLoading = loadLastBoard()); }
  async function loadLastBoard() {
    try {
      const list = (await api.invoke('boards-list')).sort((a, b) => b.updated - a.updated);
      if (list.length) {
        const json = await api.invoke('board-read', list[0].id);
        if (json) {
          const early = S.pages.flatMap((p) => p.objects); // drawn while the board was still on its way from the disk
          loadBoard(json); S.boardId = list[0].id; S.boardName = list[0].name || 'Board';
          if (early.length) {
            const p = S.pages[S.page], v = p.view, s = 1 / v.k; // it stays where it was drawn on the screen
            p.undo.push(p.objects.slice());
            p.objects.push(...early.map((o) => MB.transform(MB.transform(o, { dx: -v.x, dy: -v.y }), { type: 'scale', ax: 0, ay: 0, ang: 0, sx: s, sy: s })));
            scheduleSave();
          }
        }
      }
      if (!S.boardId) { S.boardId = newBoardId(); S.boardName = 'Board 1'; }
    } catch { if (!S.boardId) S.boardId = newBoardId(); }
    boardReady = true;
    refreshUI(); render();
  }
  let savedPics = new Map(); // picture data -> its file name in the boards folder
  function serializeBoard(withScreen, short) {
    const slim = (objs) => (short && savedPics.size ? objs.map((o) => (o.t === 'image' && savedPics.has(o.src) ? { ...o, src: savedPics.get(o.src) } : o)) : objs);
    const pages = S.pages.map((p) => ({ objects: slim(p.objects), view: p.view, bg: p.bg }));
    // "Save project" while the screen is active: keep the screen drawing as an extra last page
    if (withScreen) for (const sp of S.spages) if (sp.objects.length) pages.push({ objects: sp.objects, view: sp.view, bg: { color: '#ffffff', pattern: 'none' } });
    return JSON.stringify({ v: 1, page: S.page, pages });
  }
  // Validate and build a board without touching the current state; throws a readable error
  function parseBoard(json) {
    let d;
    try { d = JSON.parse(String(json).replace(/^\uFEFF/, '')); } catch { throw new Error('This file is not a valid MultiBoard project'); }
    if (!d || !Array.isArray(d.pages) || !d.pages.length) throw new Error('This file has no pages');
    const fin = (n) => typeof n === 'number' && isFinite(n);
    const pages = d.pages.map((p) => {
      if (!p || typeof p !== 'object') throw new Error('This file has a damaged page');
      const objs = p.objects === undefined ? [] : p.objects;
      if (!Array.isArray(objs) || objs.some((o) => !o || typeof o !== 'object' || typeof o.t !== 'string')) throw new Error('This file has damaged drawing objects');
      const v = p.view && fin(p.view.x) && fin(p.view.y) && fin(p.view.k) && p.view.k > 0 ? p.view : { x: 0, y: 0, k: 1 };
      return { ...newScene(p.bg && typeof p.bg === 'object' ? p.bg : { color: '#ffffff', pattern: 'none' }), objects: objs, view: { x: v.x, y: v.y, k: v.k } };
    });
    return { pages, page: clamp(fin(d.page) ? d.page | 0 : 0, 0, pages.length - 1) };
  }
  function loadBoard(json) {
    const b = parseBoard(json);
    S.pages = b.pages; S.page = b.page;
  }
  function boardThumb() {
    const sc = S.pages[S.page];
    const c = document.createElement('canvas');
    c.width = 320; c.height = 200;
    const b = MB.unionBounds(sc.objects) || { x: 0, y: 0, w: W, h: H };
    const k = Math.min(300 / Math.max(b.w, 1), 180 / Math.max(b.h, 1), 2);
    MB.renderScene(c.getContext('2d'), sc, { dpr: 1, view: { k, x: 160 - (b.x + b.w / 2) * k, y: 100 - (b.y + b.h / 2) * k } });
    return c.toDataURL('image/jpeg', 0.7);
  }
  let saveFailedAt = 0, lastSave = { id: '', name: '', json: '' };
  async function flushSave(byItself) {
    clearTimeout(saveTimer); saveTimer = 0;
    if (editing && byItself !== true) commitText(); // a save by the timer never closes a text that is being typed
    unsaved = false;
    if (!S.boardId) return;
    const id = S.boardId, name = S.boardName;
    let pics = S.pages.flatMap((p) => p.objects.filter((o) => o.t === 'image').map((o) => o.src));
    let json = serializeBoard(false, true);
    if (lastSave.id === id && lastSave.name === name && lastSave.json === json) return; // nothing changed since the last save
    const meta = { name, thumb: boardThumb() };
    let r = await api.invoke('board-write', id, json, meta);
    if (r && r.missing) {
      // a picture file is gone from the disk: send every picture again in full
      savedPics = new Map();
      pics = S.pages.flatMap((p) => p.objects.filter((o) => o.t === 'image').map((o) => o.src));
      json = serializeBoard(false, true);
      r = await api.invoke('board-write', id, json, { ...meta, full: true });
    }
    if (r && r.pics && r.pics.length === pics.length) savedPics = new Map(pics.map((src, i) => [src, r.pics[i]]).filter((e) => e[1] && e[0] !== e[1]));
    lastSave = { id, name, json: json.length > 4e6 ? '' : json }; // pictures sent in full are not worth keeping twice
    saveFailedAt = 0;
  }
  // A failed background save stays "dirty": tell the user once, and keep retrying
  function saveFailed(err) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => flushSave(true).catch(saveFailed), 8000);
    if (Date.now() - saveFailedAt > 30000) {
      toast('Could not save this board: ' + ((err && err.message) || err) + ' — your changes are kept and it will retry', [{ label: 'Retry now', fn: () => flushSave().catch(saveFailed) }, { label: 'Save project…', fn: () => saveBoardFile() }], 9000);
    }
    saveFailedAt = Date.now();
  }
  // viewOnly: the page was only moved or zoomed. That can wait longer, so that writing a big board never disturbs the movement
  let unsaved = false;
  function scheduleSave(viewOnly) {
    if (viewOnly !== true) { unsaved = true; if (MB.nav) MB.nav.changed(); }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => flushSave(true).catch(saveFailed), unsaved ? 1200 : 4000);
  }
  // used by the main process before quitting and by anything that reloads the window
  MB.flushNow = async () => { if (editing) commitText(); await flushSave(); };
  const newBoardId = () => 'b' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  async function createBoard(json) {
    const parsed = json ? parseBoard(json) : null; // throws before anything changes
    if (S.boardId) await flushSave();
    const list = await api.invoke('boards-list');
    S.boardId = newBoardId();
    S.boardName = 'Board ' + (list.length + 1);
    if (parsed) { S.pages = parsed.pages; S.page = parsed.page; } else { S.pages = [newScene({ color: '#ffffff', pattern: 'none' })]; S.page = 0; }
    S.sel.clear();
    await flushSave();
    setSurface('board');
  }
  async function openBoard(id) {
    if (S.boardId && S.boardId !== id) await flushSave();
    const json = await api.invoke('board-read', id);
    if (!json) { toast('That board could not be opened'); return false; }
    const meta = (await api.invoke('boards-list')).find((b) => b.id === id);
    try { loadBoard(json); } catch (err) { toast('That board is damaged: ' + err.message); return false; }
    S.boardId = id; S.boardName = (meta && meta.name) || 'Board';
    S.sel.clear();
    setSurface('board');
    return true;
  }
  async function showGallery() {
    await ensureBoardLoaded();
    await flushSave();
    const list = (await api.invoke('boards-list')).sort((a, b) => b.updated - a.updated);
    const grid = el('div', 'wingrid');
    const add = el('button', 'wincard newcard');
    add.append(el('div', 'plus', '+'), el('span', '', 'New whiteboard'));
    add.onclick = () => { closeModal(); createBoard(); };
    grid.appendChild(add);
    for (const b of list) {
      const card = el('div', 'wincard' + (b.id === S.boardId ? ' current' : ''));
      const im = document.createElement('img');
      if (b.thumb) im.src = b.thumb;
      im.onclick = () => { closeModal(); openBoard(b.id); };
      const name = document.createElement('input');
      name.className = 'cardname'; name.value = b.name || 'Board'; name.title = 'Click to rename';
      name.onchange = () => {
        const v = name.value.trim() || 'Board';
        api.invoke('board-meta', b.id, { name: v });
        if (b.id === S.boardId) { S.boardName = v; refreshUI(); }
      };
      const foot = el('div', 'cardfoot');
      foot.appendChild(el('span', '', new Date(b.updated).toLocaleString()));
      const del = el('button', 'carddel', 'Delete');
      del.onclick = async () => {
        if (del.dataset.sure !== '1') { del.dataset.sure = '1'; del.textContent = 'Really delete?'; return; }
        clearTimeout(saveTimer); saveTimer = 0;
        const wasCurrent = b.id === S.boardId;
        try { await api.invoke('board-delete', b.id); } catch (err) { toast('Could not delete: ' + (err.message || err)); return; }
        card.remove();
        if (wasCurrent) {
          // never leave an editable canvas without a valid board behind it
          S.boardId = '';
          closeModal();
          const rest = (await api.invoke('boards-list')).sort((x, y) => y.updated - x.updated);
          let ok = false;
          for (const r of rest) { if (await openBoard(r.id)) { ok = true; break; } }
          if (!ok) await createBoard();
        }
      };
      foot.appendChild(del);
      card.append(im, name, foot);
      grid.appendChild(card);
    }
    openModal('Whiteboards', grid);
  }

  // ======================================================================
  // Scene editing
  // ======================================================================
  function pushUndo() {
    const sc = cur();
    sc.undo.push(sc.objects.slice());
    if (sc.undo.length > 300) sc.undo.shift();
    sc.redo.length = 0;
    if (S.surface === 'board') scheduleSave();
  }
  function addObjects(objs) {
    pushUndo();
    cur().objects.push(...objs);
    requestAppend(objs);
  }
  function undo() {
    const sc = cur();
    if (!sc.undo.length) return;
    sc.redo.push(sc.objects); sc.objects = sc.undo.pop();
    S.sel.clear(); requestRender();
    if (S.surface === 'board') scheduleSave();
  }
  function redo() {
    const sc = cur();
    if (!sc.redo.length) return;
    sc.undo.push(sc.objects); sc.objects = sc.redo.pop();
    S.sel.clear(); requestRender();
    if (S.surface === 'board') scheduleSave();
  }
  function clearAll() {
    if (!cur().objects.length) return;
    pushUndo(); cur().objects = []; S.sel.clear(); S.stampN = 1; requestRender();
  }
  function selectAll() { S.tool = 'select'; S.mode = 'draw'; S.sel = new Set(cur().objects); refreshUI(); requestLive(); }
  function deleteSelection() {
    if (!S.sel.size) return;
    pushUndo();
    const sc = cur();
    sc.objects = sc.objects.filter((o) => !S.sel.has(o));
    S.sel.clear(); requestRender();
  }
  function duplicateSelection() {
    if (!S.sel.size) return;
    const copies = [...S.sel].map((o) => MB.transform(o, { dx: 24, dy: 24 }));
    addObjects(copies);
    S.sel = new Set(copies);
  }
  // Ctrl+C / Ctrl+X copy the selected objects. Other programs get them as text (when only texts are selected) or as a picture;
  // Ctrl+V here compares the clipboard with what was put there, to tell whether these objects are still the latest copy.
  function copySelection(cut) {
    if (!S.sel.size) return false;
    S.clip = [...S.sel].map((o) => MB.transform(o, { dx: 0, dy: 0 }));
    S.pasteN = 0;
    const objs = cur().objects.filter((o) => S.sel.has(o)), mark = (S.clipMark = { busy: true });
    (async () => {
      if (objs.every((o) => o.t === 'text')) {
        mark.text = objs.map((o) => o.text).join('\n');
        await api.invoke('copy-text', mark.text);
      } else {
        const c = await selectionPicture(objs);
        mark.w = c.width; mark.h = c.height; mark.px = pictureSample(c);
        await api.invoke('copy-image', await canvasBytes(c));
      }
    })().catch(() => {}).finally(() => { mark.busy = false; });
    if (cut) deleteSelection();
    toast(cut ? 'Cut' : 'Copied', [], 900);
    return true;
  }
  // the selected objects on a transparent background; one picture alone keeps its own full size
  async function selectionPicture(objs) {
    const c = document.createElement('canvas'), one = objs.length === 1 && objs[0].t === 'image' && !objs[0].rot ? objs[0] : null;
    if (one) {
      const im = new Image(); im.src = one.src; await im.decode();
      c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im, 0, 0);
      return c;
    }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    await awaitImages([{ objects: objs }]);
    for (const o of objs) { const b = MB.paintBox(o, dpr); x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); }
    const q = Math.min(dpr, 6000 / Math.max(1, x1 - x0), 6000 / Math.max(1, y1 - y0));
    c.width = Math.max(1, Math.ceil((x1 - x0) * q)); c.height = Math.max(1, Math.ceil((y1 - y0) * q));
    MB.renderScene(c.getContext('2d'), { objects: objs, bg: null }, { dpr: q, view: { x: -x0, y: -y0, k: 1 } });
    return c;
  }
  function pictureSample(src) {
    const c = document.createElement('canvas'); c.width = c.height = 40;
    const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = false;
    x.drawImage(src, 0, 0, 40, 40);
    return x.getImageData(0, 0, 40, 40).data;
  }
  // is this the very picture that Ctrl+C made? (the clipboard may drop transparency, so only solid points count)
  function sameAsCopied(im) {
    const m = S.clipMark;
    if (!m || !m.px || im.width !== m.w || im.height !== m.h) return false;
    const a = m.px, b = pictureSample(im);
    for (let i = 0; i < a.length; i += 4) if (a[i + 3] === 255 && Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) return false;
    return true;
  }
  function pasteSelection() {
    if (!S.clip || !S.clip.length) return false;
    const n = ++S.pasteN * 24;
    const copies = S.clip.map((o) => MB.transform(o, { dx: n, dy: n }));
    addObjects(copies);
    S.tool = 'select'; S.mode = 'draw'; S.sel = new Set(copies);
    refreshUI(); requestLive();
    return true;
  }
  function reorderSelection(toFront) {
    if (!S.sel.size) return;
    pushUndo();
    const sc = cur();
    const picked = sc.objects.filter((o) => S.sel.has(o)), rest = sc.objects.filter((o) => !S.sel.has(o));
    sc.objects = toFront ? rest.concat(picked) : picked.concat(rest);
    requestRender();
  }
  function replaceOne(o, n) {
    pushUndo();
    const objs = cur().objects, i = objs.indexOf(o);
    if (i >= 0) objs[i] = n;
    S.sel = new Set([n]);
    if (n.src && n.src !== o.src) trimPictureUndo(cur());
    requestRender();
  }
  // every picture effect makes a new full-size picture; undo keeps the last ones, up to about 150 MB
  function trimPictureUndo(sc) {
    const seen = new Set(sc.objects.map((o) => o.src));
    let chars = 0;
    for (let i = sc.undo.length - 1; i >= 0; i--) {
      for (const o of sc.undo[i]) if (o.src && !seen.has(o.src)) { seen.add(o.src); chars += o.src.length; }
      if (chars > 150e6 && i < sc.undo.length - 1) { sc.undo.splice(0, i + 1); return; }
    }
  }
  // picking a colour or ink style while things are selected restyles them
  function restyleSelection() {
    if (S.tool !== 'select' || !S.sel.size) return;
    pushUndo();
    const objs = cur().objects, next = new Set();
    for (const o of S.sel) {
      let n = o;
      if (o.note) n = { ...o, note: S.color };
      else if (o.t !== 'image' && o.t !== 'blur') {
        n = { ...o, color: S.color, hue: S.hue };
        if (S.fx && !o.hl) n.fx = S.fx; else delete n.fx;
      }
      const i = objs.indexOf(o);
      if (i >= 0) objs[i] = n;
      next.add(n);
    }
    S.sel = next; requestRender();
  }
  // ---- paint bucket: shapes, closed loops, notes, pictures (pixels), the board itself
  function bucketFill(x, y) {
    const objs = cur().objects, tol = 6 / cur().view.k;
    let o = null;
    for (let i = objs.length - 1; i >= 0 && !o; i--) if (MB.hit(objs[i], x, y, tol) || MB.hitFill(objs[i], x, y)) o = objs[i];
    if (!o) {
      if (S.surface === 'board') { setBoardBg(S.color); toast('Board colour changed', [], 1800); } else toast('Click a shape, a closed line, a note or a picture to fill it', [], 3200);
      return;
    }
    if (MB.BOX.has(o.t)) { replaceOne(o, o.fill && o.color === S.color ? { ...o, fill: false } : { ...o, fill: true, color: S.color }); return; }
    if (o.t === 'text' && o.note) { replaceOne(o, { ...o, note: S.color }); return; }
    if (o.t === 'stroke') {
      const p = o.pts, n = p.length / 3;
      const gap = Math.hypot(p[0] - p[(n - 1) * 3], p[1] - p[(n - 1) * 3 + 1]);
      const b = MB.localBounds(o);
      if (n > 4 && gap < Math.max(24, Math.max(b.w, b.h) * 0.25)) { replaceOne(o, { ...o, fillC: o.fillC === S.color ? undefined : S.color }); return; }
      toast('That line is not closed — draw a full loop to fill it', [], 3200);
      return;
    }
    if (o.t === 'image') { floodImage(o, x, y); return; }
    toast('This kind of object cannot be filled', [], 2500);
  }
  function floodImage(o, wx, wy) {
    const im = MB.getImg(o.src);
    if (!im.complete || !im.naturalWidth) return;
    const [lx, ly] = MB.toLocal(o, wx, wy);
    const nw = im.naturalWidth, nh = im.naturalHeight;
    const px = Math.floor(((lx - o.x) / o.w) * nw), py = Math.floor(((ly - o.y) / o.h) * nh);
    if (px < 0 || py < 0 || px >= nw || py >= nh) return;
    const c = document.createElement('canvas'); c.width = nw; c.height = nh;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(im, 0, 0);
    const img = x.getImageData(0, 0, nw, nh), d = img.data;
    const hex = /^#[0-9a-f]{6}$/i.test(S.color) ? S.color : '#ff3b30';
    const nr = parseInt(hex.slice(1, 3), 16), ng = parseInt(hex.slice(3, 5), 16), nb = parseInt(hex.slice(5, 7), 16);
    const i0 = (py * nw + px) * 4, r0 = d[i0], g0 = d[i0 + 1], b0 = d[i0 + 2], a0 = d[i0 + 3];
    if (Math.abs(r0 - nr) + Math.abs(g0 - ng) + Math.abs(b0 - nb) < 6 && a0 === 255) return;
    const TOL = 90; // sum of the three colour differences; forgives anti-aliased edges
    const near = (i) => Math.abs(d[i] - r0) + Math.abs(d[i + 1] - g0) + Math.abs(d[i + 2] - b0) + Math.abs(d[i + 3] - a0) <= TOL;
    const seen = new Uint8Array(nw * nh), stack = [py * nw + px];
    seen[py * nw + px] = 1;
    while (stack.length) {
      const p = stack.pop(), i = p * 4;
      d[i] = nr; d[i + 1] = ng; d[i + 2] = nb; d[i + 3] = 255;
      const cx = p % nw, cy = (p / nw) | 0;
      if (cx > 0 && !seen[p - 1] && near((p - 1) * 4)) { seen[p - 1] = 1; stack.push(p - 1); }
      if (cx < nw - 1 && !seen[p + 1] && near((p + 1) * 4)) { seen[p + 1] = 1; stack.push(p + 1); }
      if (cy > 0 && !seen[p - nw] && near((p - nw) * 4)) { seen[p - nw] = 1; stack.push(p - nw); }
      if (cy < nh - 1 && !seen[p + nw] && near((p + nw) * 4)) { seen[p + nw] = 1; stack.push(p + nw); }
    }
    x.putImageData(img, 0, 0);
    replaceOne(o, { ...o, src: c.toDataURL('image/png') });
  }
  function topHit(x, y) {
    const objs = cur().objects, tol = 6 / cur().view.k;
    for (let i = objs.length - 1; i >= 0; i--) if (MB.hit(objs[i], x, y, tol)) return objs[i];
    return null;
  }
  function replaceObjs(g, next) {
    const objs = cur().objects;
    for (let i = 0; i < next.length; i++) {
      let idx = g.idxs ? g.idxs[i] : -1;
      if (idx < 0 || objs[idx] !== g.curr[i]) idx = objs.indexOf(g.curr[i]);
      if (idx >= 0) { objs[idx] = next[i]; if (g.idxs) g.idxs[i] = idx; }
    }
    if (g.layer) requestLive(); else { requestDirty(paintBoxes(g.curr)); requestDirty(paintBoxes(next)); }
    g.curr = next; S.sel = new Set(next);
  }
  const eraserRadius = () => 9 + S.sizes.pen * 1.6;
  function eraseAt(g, x, y) {
    const sc = cur(), r = eraserRadius() / sc.view.k;
    let out = null;
    const gone = [];
    for (let i = 0; i < sc.objects.length; i++) {
      const o = sc.objects[i];
      let rep = null;
      if (o.t === 'stroke') rep = MB.eraseStroke(o, x, y, r);
      else if (o.t !== 'image' && MB.hit(o, x, y, r)) rep = []; // images are only removed via Select + Delete
      if (rep) { if (!out) out = sc.objects.slice(0, i); out.push(...rep); gone.push(o); } else if (out) out.push(o);
    }
    if (out) {
      if (!g.dirty) { pushUndo(); g.dirty = true; }
      sc.objects = out; requestDirty(paintBoxes(gone));
    }
  }

  // fading ink: strokes drawn on the screen dissolve after a few seconds (timer runs only while fading ink exists)
  let fadeIv = null;
  function startFadeLoop() {
    if (fadeIv) return;
    fadeIv = setInterval(() => {
      const now = Date.now();
      let anyLeft = false;
      for (const sc of S.spages) if (fadePage(sc, now)) anyLeft = true; // pages that are not showing too
      if (!anyLeft) { clearInterval(fadeIv); fadeIv = null; }
    }, 60);
  }
  // -> true while there is still fading ink on the page
  function fadePage(sc, now) {
    let dead = false, anyFade = false;
    const boxes = [], q = dpr * sc.view.k;
    for (const o of sc.objects) {
      if (!o.fadeAt) continue;
      anyFade = true;
      if (now >= o.fadeAt) dead = true; else if (o.fadeAt - now >= 760) continue;
      boxes.push(MB.paintBox(o, q));
    }
    if (dead) {
      for (const o of S.sel) if (o.fadeAt && now >= o.fadeAt) S.sel.delete(o);
      const alive = (arr) => arr.filter((o) => !(o.fadeAt && now >= o.fadeAt));
      sc.objects = alive(sc.objects);
      const sameArr = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
      const prune = (stack) => {
        const out = [];
        for (const snap of stack) {
          const clean = alive(snap);
          if (out.length && sameArr(out[out.length - 1], clean)) continue;
          out.push(clean);
        }
        while (out.length && sameArr(out[out.length - 1], sc.objects)) out.pop();
        return out;
      };
      sc.undo = prune(sc.undo);
      sc.redo = prune(sc.redo);
      anyFade = sc.objects.some((o) => !!o.fadeAt);
    }
    if (boxes.length && S.surface === 'screen' && sc === S.screen) requestDirty(boxes);
    return anyFade;
  }
  // only on the screen: what is on a whiteboard stays. Notes, pictures and blurred areas stay too.
  const fading = (o) => {
    if (S.fade && S.surface === 'screen') { o.fadeAt = Date.now() + S.fade * 1000; startFadeLoop(); }
    return o;
  };
  const setFade = (n) => { S.fade = n; refreshUI(); savePrefs(); };

  // ======================================================================
  // Image editing (applies to an image object on the board or screen)
  // ======================================================================
  const FILTERS = {
    gray: ['Grayscale', 'grayscale(1)'], invert: ['Invert colours', 'invert(1)'], sepia: ['Sepia', 'sepia(1)'],
    bright: ['Brighter', 'brightness(1.15)'], dark: ['Darker', 'brightness(0.87)'], contrast: ['More contrast', 'contrast(1.25)'],
    saturate: ['More colour', 'saturate(1.4)'], soft: ['Blur', 'blur(3px)'],
  };
  function imageOp(o, op) {
    const im = MB.getImg(o.src);
    if (!im.complete || !im.naturalWidth) return;
    const w = im.naturalWidth, h = im.naturalHeight, c = document.createElement('canvas');
    let ow = o.w, oh = o.h;
    const unit = o.w / w; // world units per image pixel
    const sized = (cw, ch) => { c.width = cw; c.height = ch; return c.getContext('2d'); };
    let x;
    switch (op) {
      case 'rot90': x = sized(h, w); x.translate(h, 0); x.rotate(Math.PI / 2); x.drawImage(im, 0, 0); ow = o.h; oh = o.w; break;
      case 'flipH': x = sized(w, h); x.translate(w, 0); x.scale(-1, 1); x.drawImage(im, 0, 0); break;
      case 'flipV': x = sized(w, h); x.translate(0, h); x.scale(1, -1); x.drawImage(im, 0, 0); break;
      case 'pixel': {
        x = sized(w, h);
        const t = document.createElement('canvas'), bs = Math.max(4, Math.round(Math.min(w, h) / 60));
        t.width = Math.max(1, Math.round(w / bs)); t.height = Math.max(1, Math.round(h / bs));
        t.getContext('2d').drawImage(im, 0, 0, t.width, t.height);
        x.imageSmoothingEnabled = false; x.drawImage(t, 0, 0, w, h);
        break;
      }
      case 'sharpen': {
        x = sized(w, h); x.drawImage(im, 0, 0);
        const src = x.getImageData(0, 0, w, h), dst = x.createImageData(w, h), s = src.data, d = dst.data;
        for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
          const i = (yy * w + xx) * 4;
          const up = yy ? i - w * 4 : i, dn = yy < h - 1 ? i + w * 4 : i, lf = xx ? i - 4 : i, rt = xx < w - 1 ? i + 4 : i;
          for (let ch = 0; ch < 3; ch++) d[i + ch] = 5 * s[i + ch] - s[up + ch] - s[dn + ch] - s[lf + ch] - s[rt + ch];
          d[i + 3] = s[i + 3];
        }
        x.putImageData(dst, 0, 0);
        break;
      }
      case 'frame': {
        const b = Math.max(4, Math.round(Math.min(w, h) * 0.02));
        x = sized(w + 2 * b, h + 2 * b);
        x.fillStyle = S.color; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, b, b);
        ow = o.w + 2 * b * unit; oh = o.h + 2 * b * unit;
        break;
      }
      case 'shadow': {
        const mg = Math.round(Math.min(w, h) * 0.05) + 14;
        x = sized(w + 2 * mg, h + 2 * mg);
        x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = mg * 0.7; x.shadowOffsetY = mg * 0.25;
        x.drawImage(im, mg, mg);
        ow = o.w + 2 * mg * unit; oh = o.h + 2 * mg * unit;
        break;
      }
      default: {
        if (!FILTERS[op]) return;
        x = sized(w, h); x.filter = FILTERS[op][1]; x.drawImage(im, 0, 0);
      }
    }
    const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
    replaceOne(o, { ...o, src: c.toDataURL('image/png'), w: ow, h: oh, x: cx - ow / 2, y: cy - oh / 2 });
  }
  function startCrop(o) {
    S.cropTarget = o; S.tool = 'crop';
    refreshUI();
    toast('Drag over the part of the picture you want to keep');
  }
  function doCrop(g) {
    const o = S.cropTarget;
    S.cropTarget = null; S.tool = 'select';
    refreshUI();
    if (!o || !cur().objects.includes(o)) return;
    const im = MB.getImg(o.src);
    const ps = [[g.x1, g.y1], [g.x2, g.y1], [g.x2, g.y2], [g.x1, g.y2]].map((p) => MB.toLocal(o, p[0], p[1]));
    const x0 = Math.max(o.x, Math.min(...ps.map((p) => p[0]))), x1 = Math.min(o.x + o.w, Math.max(...ps.map((p) => p[0])));
    const y0 = Math.max(o.y, Math.min(...ps.map((p) => p[1]))), y1 = Math.min(o.y + o.h, Math.max(...ps.map((p) => p[1])));
    if (x1 - x0 < 3 || y1 - y0 < 3) { S.sel = new Set([o]); requestLive(); return; }
    const fx = im.naturalWidth / o.w, fy = im.naturalHeight / o.h;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round((x1 - x0) * fx)); c.height = Math.max(1, Math.round((y1 - y0) * fy));
    c.getContext('2d').drawImage(im, (x0 - o.x) * fx, (y0 - o.y) * fy, c.width, c.height, 0, 0, c.width, c.height);
    let wx = (x0 + x1) / 2, wy = (y0 + y1) / 2;
    if (o.rot) {
      const c0 = MB.center(o), cs = Math.cos(o.rot), sn = Math.sin(o.rot), dx = wx - c0[0], dy = wy - c0[1];
      wx = c0[0] + dx * cs - dy * sn; wy = c0[1] + dx * sn + dy * cs;
    }
    replaceOne(o, { ...o, src: c.toDataURL('image/png'), w: x1 - x0, h: y1 - y0, x: wx - (x1 - x0) / 2, y: wy - (y1 - y0) / 2 });
  }

  // ======================================================================
  // Text + sticky notes
  // ======================================================================
  function startText(x, y, note, existing) {
    if (editing) commitText();
    const v = cur().view;
    const fs = existing ? existing.fs : note ? 18 : 10 + S.sizes.text * 2;
    const color = existing ? existing.color : note ? '#1f1f24' : S.color;
    const noteCol = existing ? existing.note : note ? NOTE_COLORS[S.noteN++ % NOTE_COLORS.length] : null;
    const nw = existing && existing.note ? existing.nw : MB.NOTE_W;
    const d = el('div', 'textedit' + (noteCol ? ' note' : ''));
    d.contentEditable = 'plaintext-only';
    d.dir = 'auto';
    d.spellcheck = false;
    d.style.color = color;
    if (noteCol) d.style.background = noteCol;
    if (existing) d.textContent = existing.text;
    editing = { el: d, x, y, fs, color, note: noteCol, nw, existing };
    placeEditor();
    document.body.appendChild(d);
    d.addEventListener('blur', () => setTimeout(() => { if (editing && editing.el === d) commitText(); }, 0));
    d.addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); e.stopPropagation(); textSize(e.deltaY < 0 ? 1 : -1); } }, { passive: false });
    d.focus();
    if (existing) { document.getSelection().selectAllChildren(d); requestRender(); }
  }
  // the text being typed stays at its place on the page when the page is moved or zoomed
  function placeEditor() {
    const e = editing, v = cur().view, at = `${v.x} ${v.y} ${v.k}`;
    if (e.at === at) return;
    e.at = at;
    const st = e.el.style;
    st.left = e.x * v.k + v.x + 'px'; st.top = e.y * v.k + v.y + 'px'; st.fontSize = e.fs * v.k + 'px';
    if (e.note) { st.width = st.minHeight = e.nw * v.k + 'px'; st.padding = 12 * (e.nw / MB.NOTE_W) * v.k + 'px'; }
    if (e.existing && e.existing.rot) {
      const c = MB.center(e.existing);
      st.transformOrigin = `${(c[0] - e.x) * v.k}px ${(c[1] - e.y) * v.k}px`;
      st.transform = `rotate(${e.existing.rot}rad)`;
    }
  }
  function textSize(dir) {
    if (!editing) return;
    editing.fs = clamp(Math.round(editing.fs * (dir > 0 ? 1.15 : 1 / 1.15)), 8, 400);
    editing.el.style.fontSize = editing.fs * cur().view.k + 'px';
    if (!editing.note) S.sizes.text = clamp(Math.round((editing.fs - 10) / 2), 1, 40); // remember it for the next text
  }
  function textColor(c) {
    if (!editing) return;
    editing.color = c;
    editing.el.style.color = c;
    setColor(c);
  }
  function commitText() {
    const e = editing;
    if (!e) return;
    editing = null;
    const text = e.el.innerText.replace(/\r/g, '').replace(/\n+$/, '');
    e.el.remove();
    const sc = cur();
    if (!text.trim()) {
      if (e.existing) { pushUndo(); sc.objects = sc.objects.filter((o) => o !== e.existing); }
      requestRender();
      return;
    }
    const o = { t: 'text', x: e.x, y: e.y, text, color: e.color, fs: e.fs };
    if (e.note) { o.note = e.note; o.nw = e.nw; }
    if (e.existing) { if (e.existing.rot) o.rot = e.existing.rot; if (e.existing.fx) { o.fx = e.existing.fx; o.hue = e.existing.hue; } }
    else if (S.fx && !e.note) { o.fx = S.fx; o.hue = S.hue; }
    if (!e.note && (!e.existing || e.existing.fadeAt)) fading(o); // the time starts when the typing is done
    pushUndo();
    const idx = e.existing ? sc.objects.indexOf(e.existing) : -1;
    if (idx >= 0) sc.objects[idx] = o; else sc.objects.push(o);
    if (e.note && !e.existing) { S.tool = 'select'; S.sel = new Set([o]); refreshUI(); }
    requestRender();
  }

  // ======================================================================
  // Pointer input
  // ======================================================================
  function addPt(g, sx, sy, p, raw) {
    if (g.snap) [sx, sy] = rulerSnap(g.snap, sx, sy);
    let [x, y] = toWorld(sx, sy);
    const k = cur().view.k;
    if (!raw && !g.snap) {
      // light stabiliser: follow the pointer with a little lag to take out jitter
      const f = g.pr ? 0.62 : 0.5;
      x = g.lx + (x - g.lx) * f; y = g.ly + (y - g.ly) * f;
    }
    if (Math.hypot(x - g.lx, y - g.ly) < 0.5 / k) return;
    g.pts.push(x, y, p);
    g.lx = x; g.ly = y;
  }
  const penPressure = (e) => (e.pointerType === 'pen' ? clamp(e.pressure || 0, 0.04, 1) : 0.5);
  const coalesced = (e) => { const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : []; return evs.length ? evs : [e]; };

  function onDown(e) {
    S.mouse.x = e.clientX; S.mouse.y = e.clientY;
    stopGlide();
    if (S.zoom && S.zoom.closing) { exitZoom(); return; }
    if (S.zoom && S.zoom.nav) {
      if (e.button === 0) { S.zoom.nav = false; refreshUI(); } else if (e.button === 2) leaveZoom();
      return;
    }
    closeFlyouts();
    if (editing) { commitText(); if (S.tool === 'text' || S.tool === 'note') return; }
    try { live.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
    if (e.pointerType === 'touch' && penDownId !== null) return; // palm or finger while the pen is drawing
    if (e.pointerType === 'touch' && viewEnabled() && !S.touchDraw) {
      if (!touchHinted) { touchHinted = true; toast('One finger moves the view and two fingers zoom. Menu → "Draw with a finger" lets a finger draw.', [], 5000); }
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      dropMoveLayer();
      G = null;
      return;
    }
    if (e.pointerType === 'pen') penDownId = e.pointerId;
    if (G) return;
    const sx = e.clientX, sy = e.clientY;
    const [x, y] = toWorld(sx, sy);
    const v = cur().view;
    const penEraser = e.pointerType === 'pen' && (e.button === 5 || (e.buttons & 32));
    if (e.button === 2 && S.ruler.on && rulerHit(sx, sy)) { rulerMenu(sx, sy); return; }
    if (!penEraser && (e.button === 1 || e.button === 2 || S.space || (S.tool === 'pan' && e.button === 0))) {
      G = { type: 'pan', id: e.pointerId, sx, sy, vx: v.x, vy: v.y, moved: false, btn: e.button };
      showPointer();
      return;
    }
    if (e.button !== 0 && !penEraser) return;
    let tool = penEraser ? 'eraser' : S.tool;
    let snap = 0;
    if (S.ruler.on) {
      const h = rulerHit(sx, sy);
      if (h && h.part === 'body') { G = { type: 'ruler', id: e.pointerId, sx, sy, rx: S.ruler.x, ry: S.ruler.y }; return; }
      if (h && (tool === 'pen' || tool === 'hl')) snap = h.side;
    }
    let viaMod = false;
    if (tool === 'pen' && !snap) {
      const mod = penShape(e);
      if (mod) { tool = mod; viaMod = true; }
    }
    S.measure = null;
    if (SHAPES.includes(tool)) {
      G = { type: 'shape', kind: tool, x1: x, y1: y, x2: x, y2: y, viaMod, soft: e.shiftKey };
      tool = '';
    }
    switch (tool) {
      case 'glyph':
        addObjects([fading({ t: 'glyph', g: S.glyph.g, rot: S.glyph.rot || 0, x, y, s: 26 + S.sizes.text * 3, color: S.color })]);
        break;
      case 'protractor': MB.x.protDown(sx, sy); break;
      case 'bucket': bucketFill(x, y); break;
      case 'pen': case 'hl': {
        const p = penPressure(e);
        G = { type: 'stroke', pts: [], hl: tool === 'hl', pr: e.pointerType === 'pen', color: S.color, size: curSize(tool), snap, lx: NaN, ly: NaN, fx: tool === 'hl' ? '' : S.fx, hue: S.hue };
        let p0 = [sx, sy];
        if (snap) p0 = rulerSnap(snap, sx, sy);
        const w0 = toWorld(p0[0], p0[1]);
        G.pts.push(w0[0], w0[1], p); G.lx = w0[0]; G.ly = w0[1];
        break;
      }
      case 'blur': case 'measure': case 'crop':
        G = { type: 'shape', kind: tool, x1: x, y1: y, x2: x, y2: y, viaMod, soft: e.shiftKey };
        break;
      case 'eraser':
        S.sel.clear();
        G = { type: 'erase', dirty: false, ex: x, ey: y };
        eraseAt(G, x, y);
        break;
      case 'laser':
        G = { type: 'laser' };
        S.laser.push({ x: sx, y: sy, t: performance.now(), start: true });
        break;
      case 'stamp':
        addObjects([fading({ t: 'stamp', x, y, n: S.stampN++, color: S.color, r: 8 + S.sizes.text * 0.9 })]);
        break;
      case 'text': startText(x, y, false); e.preventDefault(); break;
      case 'note': startText(x - MB.NOTE_W / 2, y - 30, true); e.preventDefault(); break;
      case 'select': {
        const hs = handleHit(sx, sy);
        if (hs) {
          const f = selFrame();
          const orig = [...S.sel], objs = cur().objects;
          const base = { f0: f, frame: f, orig, curr: orig.slice(), idxs: orig.map((it) => objs.indexOf(it)), dirty: false };
          if (hs.rot) G = { type: 'rotate', a0: Math.atan2(y - f.cy, x - f.cx), ...base };
          else {
            const c = Math.cos(f.ang), s = Math.sin(f.ang);
            G = {
              type: 'scale', hx: hs.hx, hy: hs.hy, ax: (-hs.hx * f.w) / 2, ay: (-hs.hy * f.h) / 2,
              lx0: (x - f.cx) * c + (y - f.cy) * s, ly0: -(x - f.cx) * s + (y - f.cy) * c, ...base,
            };
          }
          break;
        }
        let o = topHit(x, y);
        if (o && e.shiftKey && S.sel.has(o)) { S.sel.delete(o); break; }
        if (o && !S.sel.has(o)) { if (!e.shiftKey) S.sel.clear(); S.sel.add(o); }
        if (!o && inFrame(x, y)) o = true;
        if (o) {
          if (e.ctrlKey && !e.shiftKey && S.sel.size) {
            // Ctrl+drag: the original stays, a copy is dragged away
            const copies = [...S.sel].map((it) => MB.transform(it, { dx: 0, dy: 0 }));
            addObjects(copies); S.sel = new Set(copies);
          }
          const orig = [...S.sel], objs = cur().objects;
          G = { type: 'move', x0: x, y0: y, orig, curr: orig.slice(), idxs: orig.map((it) => objs.indexOf(it)), dirty: false };
        }
        else { if (!e.shiftKey) S.sel.clear(); G = { type: 'marquee', x1: x, y1: y, x2: x, y2: y }; }
        break;
      }
    }
    if (G) G.id = e.pointerId;
    if (S.tool !== 'select') showPointer();
    requestLive();
  }

  // ---- the pointer ------------------------------------------------------------
  let cursorNow = '';
  function setCursor(c) { if (c !== cursorNow) { cursorNow = c; live.style.cursor = c; } }
  // while the pen is chosen, a held key draws a shape (as in ZoomIt)
  const penShape = (e) => (e.ctrlKey && e.shiftKey ? 'arrow' : e.shiftKey ? 'line' : e.ctrlKey ? 'rect' : S.tab ? 'ellipse' : null);
  let heldShape = null, heldTimer = 0;
  function noteHeld(e) {
    const h = S.tool === 'pen' && !e.altKey ? penShape(e) : null;
    if (h === heldShape) return;
    heldShape = h; clearTimeout(heldTimer);
    if (h) heldTimer = setTimeout(showPointer, 120); else showPointer(); // Ctrl+Z and the like are too quick to show anything
  }
  const NEUTRAL = ['blur', 'measure', 'protractor', 'crop'];
  function showPointer() {
    const t = S.tool, rich = ['rainbow', 'neon'].includes(S.fx);
    if (S.zoom && S.zoom.nav) return setCursor('zoom-in');
    if (G && G.type === 'pan') return setCursor('grabbing');
    if (S.space || t === 'pan') return setCursor('grab');
    if (t === 'select') return setCursor('default');
    if (t === 'laser' || t === 'spot') return setCursor('none'); // these two are a pointer themselves
    if (!S.cfg.general.toolMark) return setCursor(t === 'text' ? 'text' : t === 'eraser' ? 'none' : 'crosshair');
    const tool = G && G.type === 'shape' ? G.kind : (!G && t === 'pen' && heldShape) || t;
    const m = { tool, icon: ICONS[tool], color: S.color, filled: S.fill && MB.BOX.has(tool), rainbow: rich && (tool === 'pen' || SHAPES.includes(tool)), n: S.stampN, glyph: S.glyph };
    if (tool === 'eraser') Object.assign(m, { color: '#ff7a9c', solid: '#ffc2d1', edge: '#8f2342', halo: '#fff' });
    else if (tool === 'note') Object.assign(m, { color: '#ffd84d', solid: '#ffe680', edge: '#5c4700', halo: '#fff' });
    else {
      if (NEUTRAL.includes(tool)) m.color = '#ffffff';
      m.halo = inkOn(m.color);
    }
    setCursor(MB.pointerFor(m));
  }

  function hoverCursor(sx, sy) {
    const h = handleHit(sx, sy);
    const [x, y] = toWorld(sx, sy);
    setCursor(h ? (h.rot ? 'grab' : resizeCursor(h)) : topHit(x, y) || inFrame(x, y) ? 'move' : 'default');
  }

  const snapPx = (n) => Math.round(n * dpr) / dpr;
  function onMove(e) {
    S.mouse.x = e.clientX; S.mouse.y = e.clientY;
    if (touches.has(e.pointerId)) { touchMove(e); return; }
    if (S.zoom && S.zoom.nav) { zoomNav(); return; }
    if (!G) {
      if (S.ruler.on && !S.space && S.tool !== 'pan' && (rulerHit(e.clientX, e.clientY) || {}).part === 'body') setCursor('move'); // a press here moves the ruler
      else if (S.tool === 'select') hoverCursor(e.clientX, e.clientY);
      else { noteHeld(e); if (!heldShape) showPointer(); }
      if (['eraser', 'laser', 'spot', 'measure'].includes(S.tool)) requestLive();
      else if (S.tool === 'protractor') MB.x.protMove(e.clientX, e.clientY);
      return;
    }
    if (G.id !== e.pointerId) return;
    if (!e.buttons) { onUp({ type: 'pointercancel', pointerId: e.pointerId }); return; } // the release got lost: finish what was drawn so far
    const sx = e.clientX, sy = e.clientY;
    const [x, y] = toWorld(sx, sy);
    switch (G.type) {
      case 'stroke':
        for (const c of coalesced(e)) addPt(G, c.clientX, c.clientY, penPressure(c));
        break;
      case 'shape': {
        let x2 = x, y2 = y;
        if (e.shiftKey && !G.viaMod && G.kind !== 'blur' && G.kind !== 'crop') {
          const dx = x - G.x1, dy = y - G.y1;
          if (MB.BOX.has(G.kind)) {
            const m = Math.max(Math.abs(dx), Math.abs(dy));
            x2 = G.x1 + Math.sign(dx || 1) * m; y2 = G.y1 + Math.sign(dy || 1) * m;
          } else {
            const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * (Math.PI / 12), l = Math.hypot(dx, dy);
            x2 = G.x1 + Math.cos(a) * l; y2 = G.y1 + Math.sin(a) * l;
          }
        }
        G.x2 = x2; G.y2 = y2;
        break;
      }
      case 'erase':
        for (const c of coalesced(e)) {
          // walk from the last position so a fast swipe cannot jump over a stroke
          const w = toWorld(c.clientX, c.clientY);
          const dist = Math.hypot(w[0] - G.ex, w[1] - G.ey);
          const n = Math.max(1, Math.ceil(dist / (eraserRadius() / cur().view.k)));
          for (let i = 1; i <= n; i++) eraseAt(G, G.ex + ((w[0] - G.ex) * i) / n, G.ey + ((w[1] - G.ey) * i) / n);
          G.ex = w[0]; G.ey = w[1];
        }
        break;
      case 'laser': S.laser.push({ x: sx, y: sy, t: performance.now() }); break;
      case 'pan': {
        if (Math.hypot(sx - G.sx, sy - G.sy) > 4) G.moved = true;
        if (viewEnabled() && G.moved) {
          const v = cur().view;
          v.x = snapPx(G.vx + sx - G.sx); v.y = snapPx(G.vy + sy - G.sy);
          clampView(); requestView(); refreshZoomLabel();
        }
        break;
      }
      case 'ruler': S.ruler.x = G.rx + sx - G.sx; S.ruler.y = G.ry + sy - G.sy; break;
      case 'move': {
        const dx = x - G.x0, dy = y - G.y0;
        if (!G.dirty && Math.hypot(dx, dy) * cur().view.k < 3) break;
        if (!G.dirty) { pushUndo(); G.dirty = true; startMoveLayer(G); }
        G.dx = dx; G.dy = dy;
        replaceObjs(G, G.orig.map((o) => MB.transform(o, { dx, dy })));
        break;
      }
      case 'scale': {
        const f = G.f0, c = Math.cos(f.ang), s = Math.sin(f.ang);
        const lx = (x - f.cx) * c + (y - f.cy) * s, ly = -(x - f.cx) * s + (y - f.cy) * c;
        const dx0 = G.lx0 - G.ax, dy0 = G.ly0 - G.ay;
        const okx = G.hx && f.w > 1e-6 && Math.abs(dx0) > 1e-6, oky = G.hy && f.h > 1e-6 && Math.abs(dy0) > 1e-6;
        let kx = okx ? (lx - G.ax) / dx0 : 1, ky = oky ? (ly - G.ay) / dy0 : 1;
        if (G.hx && G.hy && (!e.shiftKey || !allowSides())) {
          // corners keep the proportions (hold Shift to stretch freely)
          const k = okx && oky ? (Math.abs(dx0) >= Math.abs(dy0) ? kx : ky) : okx ? kx : ky;
          kx = ky = k;
        }
        kx = clamp(kx, 0.03, 60); ky = clamp(ky, 0.03, 60);
        const axw = f.cx + G.ax * c - G.ay * s, ayw = f.cy + G.ax * s + G.ay * c;
        if (!G.dirty) { pushUndo(); G.dirty = true; }
        replaceObjs(G, G.orig.map((o) => MB.transform(o, { type: 'scale', ax: axw, ay: ayw, ang: f.ang, sx: kx, sy: ky })));
        const ncx = -G.ax * kx, ncy = -G.ay * ky;
        G.frame = { cx: axw + ncx * c - ncy * s, cy: ayw + ncx * s + ncy * c, w: f.w * kx, h: f.h * ky, ang: f.ang };
        break;
      }
      case 'rotate': {
        const f = G.f0;
        let d = Math.atan2(y - f.cy, x - f.cx) - G.a0;
        if (e.shiftKey) { const st = Math.PI / 12; d = Math.round((f.ang + d) / st) * st - f.ang; }
        if (!G.dirty) { pushUndo(); G.dirty = true; }
        replaceObjs(G, G.orig.map((o) => MB.transform(o, { type: 'rot', cx: f.cx, cy: f.cy, d })));
        G.frame = { ...f, ang: f.ang + d };
        break;
      }
      case 'marquee': G.x2 = x; G.y2 = y; break;
    }
    if (EDGE_DRAGS.has(G.type) && viewEnabled()) watchEdge(e);
    requestLive();
  }

  function onUp(e) {
    if (e.pointerId === penDownId) penDownId = null;
    if (touches.has(e.pointerId)) { touches.delete(e.pointerId); if (S.surface === 'board') scheduleSave(true); return; }
    if (!G || G.id !== e.pointerId) return;
    const g = G;
    dropMoveLayer();
    G = null;
    if (S.tool !== 'select') showPointer();
    const v = cur().view;
    switch (g.type) {
      case 'stroke': {
        if (e.type !== 'pointercancel') addPt(g, e.clientX, e.clientY, g.pts[g.pts.length - 1], true);
        let o = { t: 'stroke', pts: g.pts, color: g.color, size: g.size };
        if (g.hl) o.hl = true;
        if (g.pr) o.pr = true;
        if (S.assist && !g.hl && !g.snap) {
          const r = MB.recognize(g.pts);
          if (r) o = { ...r, color: g.color, size: g.size, fill: false };
        }
        if (g.fx) {
          o.fx = g.fx; o.hue = g.hue;
          let len = 0;
          for (let i = 3; i < g.pts.length; i += 3) len += Math.hypot(g.pts[i] - g.pts[i - 3], g.pts[i + 1] - g.pts[i - 2]);
          S.hue = (S.hue + len * 0.9) % 360; // the next stroke carries the rainbow on
        }
        addObjects([fading(o)]);
        break;
      }
      case 'shape': {
        const tiny = Math.hypot(g.x2 - g.x1, g.y2 - g.y1) * v.k < 4;
        if (g.kind === 'measure') { S.measure = tiny ? null : g; break; }
        if (g.kind === 'crop') { doCrop(g); break; }
        if (tiny) break;
        if (g.kind === 'blur') { addObjects([{ t: 'blur', x1: g.x1, y1: g.y1, x2: g.x2, y2: g.y2, soft: g.soft }]); break; }
        const o = { t: g.kind, x1: g.x1, y1: g.y1, x2: g.x2, y2: g.y2, color: S.color, size: S.sizes.pen, fill: S.fill && MB.BOX.has(g.kind) };
        if (S.fx) { o.fx = S.fx; o.hue = S.hue; }
        addObjects([fading(o)]);
        break;
      }
      case 'pan':
        // a right-click that did not drag opens the round quick menu (Esc or C go back to the mouse)
        if (!g.moved && g.btn === 2 && e.type !== 'pointercancel') {
          if (MB.x && MB.x.radial) MB.x.radial(g.sx, g.sy);
          else leaveToCursor();
        }
        if (g.moved && S.surface === 'board') scheduleSave(true);
        refreshUI();
        break;
      case 'move': case 'scale': case 'rotate': case 'erase':
        if (g.dirty && S.surface === 'board') scheduleSave(); // the save that began with the drag may already have been written
        break;
      case 'marquee': {
        const x0 = Math.min(g.x1, g.x2), y0 = Math.min(g.y1, g.y2), x1 = Math.max(g.x1, g.x2), y1 = Math.max(g.y1, g.y2);
        if ((x1 - x0) * v.k > 3 || (y1 - y0) * v.k > 3) {
          for (const o of cur().objects) {
            const b = MB.bounds(o);
            if (b.x >= x0 && b.y >= y0 && b.x + b.w <= x1 && b.y + b.h <= y1) S.sel.add(o);
          }
        }
        break;
      }
    }
    requestLive();
  }

  function touchMove(e) {
    const t = touches.get(e.pointerId);
    const v = cur().view;
    if (touches.size === 1) {
      const x0 = v.x, y0 = v.y;
      v.x = snapPx(v.x + e.clientX - t.x); v.y = snapPx(v.y + e.clientY - t.y);
      t.x += v.x - x0; t.y += v.y - y0; // what rounding left over goes into the next move
      clampView(); requestView();
      return;
    } else if (touches.size === 2) {
      let other = null;
      for (const [id, p] of touches) if (id !== e.pointerId) other = p;
      const d0 = Math.hypot(t.x - other.x, t.y - other.y), d1 = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      const cx0 = (t.x + other.x) / 2, cy0 = (t.y + other.y) / 2, cx1 = (e.clientX + other.x) / 2, cy1 = (e.clientY + other.y) / 2;
      v.x += cx1 - cx0; v.y += cy1 - cy0;
      if (d0 > 8) zoomAt(cx1, cy1, d1 / d0);
    }
    t.x = e.clientX; t.y = e.clientY;
    clampView(); requestZoom(); refreshZoomLabel();
  }

  function clampView() {
    const v = cur().view;
    if (S.zoom) {
      v.k = clamp(v.k, 1, 16);
      v.x = clamp(v.x, W * (1 - v.k), 0); v.y = clamp(v.y, H * (1 - v.k), 0);
    }
  }
  function zoomAt(sx, sy, f) {
    const v = cur().view;
    const k2 = clamp(v.k * f, S.zoom ? 1 : 0.02, S.zoom ? 16 : 64);
    v.x = sx - (sx - v.x) * (k2 / v.k); v.y = sy - (sy - v.y) * (k2 / v.k); v.k = k2;
    clampView(); requestZoom(); refreshZoomLabel();
    if (S.surface === 'board') scheduleSave(true);
  }

  // ---- moving around the whiteboard: it has no edges, so there are many ways to get about ------------
  function panBy(dx, dy, keepLayer) {
    const v = cur().view;
    v.x = snapPx(v.x + dx); v.y = snapPx(v.y + dy);
    clampView(); requestView(keepLayer);
    if (S.surface === 'board') scheduleSave(true);
  }
  // Glide to another view (buttons, keys, the small map). Whatever else moves the view in the meantime ends the glide.
  let glide = null;
  function stopGlide() { glide = null; }
  const viewGoal = () => (glide && glide.sc === cur() ? glide.to : cur().view); // quick presses add up instead of getting lost
  function glideTo(to, ms) {
    const sc = cur(), v = sc.view, goal = { x: snapPx(to.x), y: snapPx(to.y), k: to.k };
    const put = (x, y, k) => {
      const zoomed = sc.view.k !== k;
      sc.view.x = x; sc.view.y = y; sc.view.k = k;
      clampView();
      if (zoomed) requestZoom(); else requestView();
      refreshZoomLabel();
    };
    if (S.surface === 'board') scheduleSave(true);
    if (S.zoom || !S.cfg.zoom.animate) { glide = null; put(goal.x, goal.y, goal.k); return; }
    const from = { x: v.x, y: v.y, k: v.k }, me = (glide = { sc, to: goal, at: { ...from } }), t0 = performance.now();
    // the point of the screen that stays put while zooming from one view to the other
    const turn = Math.abs(goal.k / from.k - 1) > 1e-4;
    const fix = (a, b) => (a / from.k - b / goal.k) / (1 / from.k - 1 / goal.k), px = turn ? fix(from.x, goal.x) : 0, py = turn ? fix(from.y, goal.y) : 0;
    const step = () => {
      if (glide !== me) return;
      if (cur() !== sc || sc.view.x !== me.at.x || sc.view.y !== me.at.y || sc.view.k !== me.at.k) { glide = null; return; }
      const t = Math.min(1, (performance.now() - t0) / (ms || 180)), e = 1 - (1 - t) ** 3;
      if (t === 1) { glide = null; put(goal.x, goal.y, goal.k); return; }
      if (turn) { const k = from.k * (goal.k / from.k) ** e, f = k / from.k; put(px - (px - from.x) * f, py - (py - from.y) * f, k); }
      else put(snapPx(from.x + (goal.x - from.x) * e), snapPx(from.y + (goal.y - from.y) * e), goal.k);
      me.at = { x: sc.view.x, y: sc.view.y, k: sc.view.k };
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function glideZoom(sx, sy, f, ms) {
    if (S.zoom) { zoomAt(sx, sy, f); return; }
    const v = viewGoal(), k = clamp(v.k * f, 0.02, 64);
    glideTo({ x: sx - (sx - v.x) * (k / v.k), y: sy - (sy - v.y) * (k / v.k), k }, ms);
  }
  const zoomStepBy = (f) => glideZoom(W / 2, H / 2, f);
  const zoomToPct = (pct) => glideZoom(W / 2, H / 2, pct / 100 / viewGoal().k);
  // a whole window to the side: fresh space next to what is written now, and back again
  function screenStep(dx, dy) { const v = viewGoal(); glideTo({ x: v.x - dx * W, y: v.y - dy * H, k: v.k }, 260); }

  const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  // Arrow keys: a tap moves the page a little, holding the key keeps it moving
  const heldArrows = new Set();
  let arrowRun = null;
  function arrowDown(key) {
    if (heldArrows.has(key)) return;
    stopGlide(); heldArrows.add(key);
    if (arrowRun) return;
    const me = (arrowRun = { t0: performance.now(), last: performance.now(), dir: ARROWS[key], x: 0, y: 0 });
    const step = () => {
      if (arrowRun !== me) return;
      if (!viewEnabled() || overlayActive() || editing) { heldArrows.clear(); arrowRun = null; return; }
      const now = performance.now(), dt = Math.min(50, now - me.last) / 1000, speed = 500 + 1100 * Math.min(1, (now - me.t0) / 700);
      let dx = 0, dy = 0;
      for (const k of heldArrows) { dx += ARROWS[k][0]; dy += ARROWS[k][1]; }
      me.last = now;
      if (dx || dy) { me.x += Math.abs(dx) * speed * dt; me.y += Math.abs(dy) * speed * dt; panBy(-dx * speed * dt, -dy * speed * dt); }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function arrowUp(key) {
    if (!heldArrows.delete(key) || heldArrows.size || !arrowRun) return;
    const r = arrowRun, tap = performance.now() - r.t0 < 180, left = 80 - Math.max(r.x, r.y);
    arrowRun = null;
    if (tap && left > 0) { const v = cur().view; glideTo({ x: v.x - r.dir[0] * left, y: v.y - r.dir[1] * left, k: v.k }, 120); }
  }
  // Arrow keys with something selected: move it by one point (Shift: ten). Quick presses are undone together.
  let nudged = { t: 0, objs: [] };
  function nudge(key, far) {
    const k = cur().view.k, d = (far ? 10 : 1) / k, dx = ARROWS[key][0] * d, dy = ARROWS[key][1] * d, now = performance.now();
    const was = [...S.sel], next = was.map((o) => MB.transform(o, { dx, dy })), same = nudged.objs.length === was.length && nudged.objs.every((o) => S.sel.has(o));
    if (now - nudged.t > 900 || !same) pushUndo(); else if (S.surface === 'board') scheduleSave();
    replaceObjs({ curr: was, idxs: null }, next);
    nudged = { t: now, objs: next };
    requestLive();
  }

  // Dragging something against the edge of the window: the page moves along, so things can be drawn and dragged further than
  // the window shows.
  const EDGE_DRAGS = new Set(['move', 'scale', 'shape', 'marquee']), EDGE = 26;
  let edge = null;
  const edgePull = (p, size) => (p < EDGE ? Math.max(-1, (p - EDGE) / EDGE) : p > size - EDGE ? Math.min(1, (p - size + EDGE) / EDGE) : 0);
  function watchEdge(e) {
    if (e.again) return;
    const ex = edgePull(e.clientX, W), ey = edgePull(e.clientY, H);
    if (!ex && !ey) { G.free = true; edge = null; return; }
    if (!G.free) return; // the drag began at the edge: first it has to leave it
    const last = { clientX: e.clientX, clientY: e.clientY, pointerId: e.pointerId, pointerType: e.pointerType, buttons: e.buttons, shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, altKey: e.altKey, again: true };
    if (edge && edge.g === G) { Object.assign(edge, { ex, ey, last }); return; }
    const me = (edge = { g: G, ex, ey, last, t0: performance.now(), at: performance.now() });
    const step = () => {
      if (edge !== me) return;
      if (G !== me.g || !viewEnabled()) { edge = null; return; }
      const now = performance.now(), dt = Math.min(50, now - me.at) / 1000, held = now - me.t0 - 200;
      me.at = now;
      if (held > 0) {
        const speed = 250 + 1000 * Math.min(1, held / 900);
        panBy(-me.ex * speed * dt, -me.ey * speed * dt, true);
        const l = G.layer, v = cur().view;
        if (l && (Math.abs(v.x - l.vx) > W * 0.4 || Math.abs(v.y - l.vy) > H * 0.4)) { dropMoveLayer(); startMoveLayer(G); } // its picture only covers the surroundings
        onMove(me.last);
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function changeSize(d) {
    const key = sizeKey(S.tool);
    S.sizes[key] = clamp(S.sizes[key] + d * (S.sizes[key] >= 12 ? 2 : 1), 1, 40);
    refreshUI(); requestLive();
  }

  function onWheel(e) {
    e.preventDefault();
    const up = e.deltaY < 0;
    if (editing && e.ctrlKey) { textSize(up ? 1 : -1); return; }
    if (S.ruler.on && rulerHit(e.clientX, e.clientY)) {
      const stepDeg = e.shiftKey ? 15 : e.altKey ? 1 : 5;
      const deg = Math.round((S.ruler.a * 180) / Math.PI / stepDeg) * stepDeg + (up ? -stepDeg : stepDeg);
      S.ruler.a = (deg * Math.PI) / 180;
      requestLive();
      return;
    }
    if (S.zoom && S.zoom.nav) { zoomStep(up); return; }
    if (!viewEnabled()) { changeSize(up ? 1 : -1); return; }
    const notch = !(e.wheelDeltaY % 120) && Math.abs(e.deltaY) >= 40; // a mouse wheel turns in steps, a touchpad runs smoothly
    const sideways = e.deltaX || (e.shiftKey ? e.deltaY : 0), moves = S.surface === 'board' && S.cfg.board.wheel === 'move';
    const zoom = () => (notch ? glideZoom(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015), 130) : zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015)));
    // two fingers pinched on a touchpad arrive as a wheel with Ctrl, although nobody holds that key
    if (e.ctrlKey && !S.ctrl && !notch) zoomAt(e.clientX, e.clientY, Math.exp(-clamp(e.deltaY, -60, 60) * 0.01));
    else if (e.ctrlKey) { if (moves) zoom(); else changeSize(up ? 1 : -1); }
    else if (Math.abs(sideways) > Math.abs(e.deltaY) || (e.shiftKey && sideways)) scrollBy(-sideways, 0, notch || Math.abs(sideways) >= 100);
    else if (moves) scrollBy(-e.deltaX, -e.deltaY, notch);
    else zoom();
  }
  function scrollBy(dx, dy, steps) {
    if (!steps || S.zoom) { stopGlide(); panBy(dx, dy); return; }
    const v = viewGoal(); glideTo({ x: v.x + dx, y: v.y + dy, k: v.k }, 130);
  }

  // ======================================================================
  // Modes
  // ======================================================================
  const overlayActive = () => !!(S.snip || S.timer || S.modal || S.dialog || S.search);
  let lastInteractive = null;
  function applyInteractivity() {
    const pass = S.hold > 0 || (S.surface === 'screen' && S.mode === 'cursor' && !S.zoom && !overlayActive());
    document.body.classList.toggle('interactive', !pass);
    if (lastInteractive !== !pass) {
      lastInteractive = !pass;
      api.invoke('interactive', !pass);
    }
    queueRects();
  }
  // Tell the main process where the toolbar and menus are, so it can catch
  // clicks on them while everything else passes through to the desktop.
  let rectsQueued = false;
  function queueRects() {
    if (rectsQueued) return;
    rectsQueued = true;
    requestAnimationFrame(() => { rectsQueued = false; reportRects(); });
  }
  // While a button, a finger or a pen is held down on one of our own windows, the whole screen belongs to that press (the main process
  // does the same for the mouse, see onUiInput there; this also covers touch, and a press that began in another mode).
  let uiHeld = false;
  const EVERYWHERE = [{ x: -1e5, y: -1e5, w: 3e5, h: 3e5 }];
  function holdMouse(on) {
    if (uiHeld === on) return;
    uiHeld = on;
    if (lastInteractive === false) reportRects();
  }
  addEventListener('pointerdown', () => holdMouse(true), true);
  addEventListener('pointerup', () => holdMouse(false), true);
  addEventListener('pointercancel', () => holdMouse(false), true);
  addEventListener('pointermove', (e) => { if (uiHeld && !e.buttons) holdMouse(false); }, true); // the release got lost somewhere
  addEventListener('blur', () => holdMouse(false));

  // One drag, from the press to the release. It also ends when the system cancels it, when something else takes the mouse, and when
  // the pointer moves with no button down: nothing may ever stay stuck to the mouse.
  let endDrag = null;
  function startDrag(node, e, move, done) {
    if (endDrag) endDrag();
    const id = e.pointerId;
    try { node.setPointerCapture(id); } catch { /* synthetic pointer */ }
    const mv = (ev) => { if (ev.pointerId !== id) return; if (ev.buttons) move(ev); else end(); };
    const up = (ev) => { if (ev.pointerId === id && (ev.type !== 'lostpointercapture' || ev.target === node)) end(); };
    const ends = ['pointerup', 'pointercancel', 'lostpointercapture'];
    function end() {
      if (endDrag !== end) return;
      endDrag = null;
      removeEventListener('pointermove', mv, true);
      for (const n of ends) removeEventListener(n, up, true);
      try { node.releasePointerCapture(id); } catch { /* already released */ }
      if (done) done();
    }
    endDrag = end;
    addEventListener('pointermove', mv, true);
    for (const n of ends) addEventListener(n, up, true);
  }

  function reportRects() {
    const rs = [];
    if (S.hold > 0) { sendRects(rs); return; }
    if (uiHeld && lastInteractive === false) { sendRects(EVERYWHERE); return; }
    for (const n of document.querySelectorAll('#toolbar:not([hidden]), #pagebar:not([hidden]), .flyout:not([hidden]), .toast, .hitui:not([hidden])')) {
      const r = n.getBoundingClientRect();
      if (r.width && r.height) rs.push({ x: r.left, y: r.top, w: r.width, h: r.height });
    }
    sendRects(rs);
  }
  // the periodic safety-net report only crosses to the main process when something moved
  let lastRects = '';
  function sendRects(rs) {
    const j = JSON.stringify(rs);
    if (j === lastRects) return;
    lastRects = j; api.invoke('ui-rects', rs);
  }
  setInterval(reportRects, 2500);

  function setMode(mode) {
    if (editing) commitText();
    S.mode = mode;
    if (mode === 'draw') S.inkHidden = false;
    if (mode === 'cursor') { S.sel.clear(); closeFlyouts(); freeLiveInk(); }
    refreshUI(); requestLive();
  }
  function setTool(tool) {
    if (editing) commitText();
    S.inkHidden = false;
    if (tool === 'protractor') toast('Protractor: click the corner point, then the end of each arm', [], 3500);
    S.tool = tool;
    if (SHAPES.includes(tool)) S.shapeTool = tool;
    if (tool !== 'select') S.sel.clear();
    S.measure = null; S.cropTarget = null;
    S.mode = 'draw';
    refreshUI(); requestLive();
  }
  // "mouse mode": leave zoom or the whiteboard if needed and hand the mouse back to the desktop
  function leaveToCursor() {
    if (S.zoom) exitZoom();
    if (S.surface === 'board') setSurface('screen');
    setMode('cursor');
  }
  function setColor(c) { S.color = c; restyleSelection(); refreshUI(); }
  function setFx(fx) { S.fx = fx; restyleSelection(); refreshUI(); }

  function toggleDraw() {
    if (S.surface === 'board') { setSurface('screen'); setMode('draw'); return; }
    if (S.zoom) { leaveZoom(); return; }
    setMode(S.mode === 'draw' ? 'cursor' : 'draw');
  }
  function setSurface(s) {
    if (editing) commitText();
    if (S.zoom) exitZoom();
    S.surface = s; S.sel.clear(); G = null; S.measure = null;
    if (s === 'board') { S.mode = 'draw'; S.inkHidden = false; void ensureBoardLoaded(); }
    else S.editor = false;
    refreshUI(); render();
    if (s === 'board' && S.cfg.board.hint && !S.editor && !S.modal) {
      S.cfg.board.hint = false; saveCfg();
      toast('The whiteboard has no end: drag with the right mouse button to move around, and turn the wheel to zoom', [], 9000);
    }
  }
  function toggleBoard(color) {
    if (S.surface === 'board' && (!color || cur().bg.color === color)) { setSurface('screen'); setMode('cursor'); return; }
    setSurface('board');
    if (!color) return;
    // the first time, the saved board is still on its way from the disk and would replace the colour
    if (boardReady) setBoardBg(color); else ensureBoardLoaded().then(() => { if (S.surface === 'board') setBoardBg(color); });
  }
  function setBoardBg(color) {
    cur().bg.color = color;
    scheduleSave(); render(); refreshUI();
  }

  // ---- pages -------------------------------------------------------------
  function gotoPage(i) {
    if (editing) commitText();
    S.page = clamp(i, 0, S.pages.length - 1); S.sel.clear();
    refreshUI(); render(); scheduleSave();
  }
  function addPage(scene) {
    const bg = S.pages[S.page].bg;
    const p = scene || newScene({ color: bg.color, pattern: bg.pattern });
    S.pages.splice(S.page + 1, 0, p);
    S.surface = 'board'; S.mode = 'draw';
    gotoPage(S.page + 1);
  }
  function deletePage() {
    if (S.pages.length === 1) { pushUndo(); cur().objects = []; render(); return; }
    const removed = S.pages.splice(S.page, 1)[0], at = S.page, owner = S.pages, bid = S.boardId;
    gotoPage(Math.min(S.page, S.pages.length - 1));
    toast('Page deleted', [{ label: 'Undo', fn: () => {
      if (S.boardId !== bid || S.pages !== owner) { toast('Undo is no longer available — that board is not open any more'); return; }
      S.pages.splice(Math.min(at, S.pages.length), 0, removed); gotoPage(at);
    } }], 6000);
  }
  // ---- pages of the on-screen drawing (like Ink2Go's "New page") -----------------
  function screenGoto(i) {
    if (editing) commitText();
    if (S.zoom) exitZoom();
    S.spage = clamp(i, 0, S.spages.length - 1);
    S.screen = S.spages[S.spage];
    S.sel.clear(); G = null; S.measure = null;
    refreshUI(); render();
  }
  function screenAddPage() {
    if (editing) commitText();
    if (S.zoom) exitZoom();
    S.spages.splice(S.spage + 1, 0, newScene());
    S.mode = 'draw'; S.inkHidden = false;
    screenGoto(S.spage + 1); // the page bar shows "2 / 2"
  }
  function screenDeletePage() {
    if (S.spages.length === 1) { clearAll(); return; }
    const removed = S.spages.splice(S.spage, 1)[0], at = S.spage, owner = S.spages;
    screenGoto(Math.min(S.spage, S.spages.length - 1));
    toast('Page deleted', [{ label: 'Undo', fn: () => {
      if (S.spages !== owner) return;
      S.spages.splice(Math.min(at, S.spages.length), 0, removed); screenGoto(at);
    } }], 6000);
  }
  // one set of page keys for both the whiteboard and the screen drawing
  const newPage = () => (S.surface === 'board' ? addPage() : screenAddPage());
  const removePage = () => (S.surface === 'board' ? deletePage() : screenDeletePage());
  const pageIndex = () => (S.surface === 'board' ? S.page : S.spage);
  const pageTo = (i) => (S.surface === 'board' ? gotoPage(i) : screenGoto(i));
  const pageStep = (d) => pageTo(pageIndex() + d);

  function fitView() {
    const b = MB.unionBounds(cur().objects);
    if (!b) { glideTo({ x: 0, y: 0, k: 1 }, 260); return; }
    const k = clamp(Math.min((W - 160) / Math.max(b.w, 1), (H - 160) / Math.max(b.h, 1)), 0.02, 1);
    glideTo({ k, x: W / 2 - (b.x + b.w / 2) * k, y: H / 2 - (b.y + b.h / 2) * k }, 260);
  }

  // ======================================================================
  // Zoom (freeze the screen, magnify, draw on it)
  // ======================================================================
  let zoomBusy = false; // the picture of the screen is still being taken
  async function startZoom() {
    if (S.zoom) { leaveZoom(); return; }
    await takeZoom();
  }
  async function takeZoom(still, level) {
    if (zoomBusy) return;
    zoomBusy = true;
    try { await openZoom(still, level); } finally { zoomBusy = false; }
  }
  // the enlarged picture does not follow the mouse; asked while it is following: hold it where it is now
  function fixedZoom(level) {
    const z = S.zoom;
    if (!z) return takeZoom(true, level);
    if (!z.nav || z.closing || z.still) { leaveZoom(); return; }
    z.still = { ...S.mouse }; zoomNav();
  }
  async function openZoom(still, level) {
    MB.x.stopLiveZoom();
    if (S.surface === 'board') setSurface('screen');
    const prevMode = S.mode;
    const pos = await api.invoke('cursor-pos');
    S.mouse.x = clamp(pos.x, 0, W); S.mouse.y = clamp(pos.y, 0, H);
    const bmp = await grab(true);
    const z = S.cfg.zoom;
    S.screen.bg = { image: bmp, w: W, h: H, sharp: !z.smooth };
    S.zoom = { nav: true, k: 1, target: clamp(level || z.level || 2, 1, 12), prevMode, still: still === true && { ...S.mouse } };
    S.mode = 'draw';
    refreshUI(); zoomNav();
  }
  const zoomEase = (k, target, f) => (!S.cfg.zoom.animate || Math.abs(target - k) < 0.003 ? target : k + (target - k) * f);
  function zoomStep(up) {
    if (S.zoom.closing) return;
    S.zoom.target = clamp(S.zoom.target * (up ? 1.25 : 0.8), 1, 12); zoomNav();
  }
  function zoomNav() {
    const z = S.zoom;
    if (!z || !z.nav || z.closing) return;
    z.k = zoomEase(z.k, z.target, 0.3);
    const v = S.screen.view, at = z.still || S.mouse;
    v.k = z.k; v.x = at.x * (1 - z.k); v.y = at.y * (1 - z.k);
    render();
    if (z.k !== z.target) requestAnimationFrame(zoomNav);
    else if (z.still) { z.nav = false; refreshUI(); showPointer(); } // there: ready to draw
  }
  // leaving by hand (Esc, right click, the shortcut): glide back to the whole screen first; any other way out is immediate
  function leaveZoom() {
    const z = S.zoom;
    if (!z) return;
    if (z.closing || !S.cfg.zoom.animate || cur().view.k < 1.02) { exitZoom(); return; }
    if (editing) commitText();
    G = null; S.sel.clear(); z.closing = true; z.nav = true;
    const v = S.screen.view, px = v.x / (1 - v.k), py = v.y / (1 - v.k); // the point that stays where it is
    refreshUI();
    const glide = () => {
      if (S.zoom !== z) return;
      v.k = zoomEase(v.k, 1, 0.34);
      if (v.k < 1.01) { exitZoom(); return; }
      v.x = px * (1 - v.k); v.y = py * (1 - v.k);
      render(); requestAnimationFrame(glide);
    };
    glide();
  }
  function exitZoom() {
    if (!S.zoom) return;
    if (editing) commitText();
    const prev = S.zoom.prevMode;
    S.zoom = null; G = null;
    if (S.screen.bg && S.screen.bg.image && S.screen.bg.image.close) S.screen.bg.image.close(); // a full-screen picture: give the memory back now
    S.screen.bg = null; S.screen.view = { x: 0, y: 0, k: 1 };
    // blur objects only make sense on the frozen image
    S.screen.objects = S.screen.objects.filter((o) => o.t !== 'blur');
    S.mode = prev || 'cursor';
    refreshUI(); render();
  }

  // ======================================================================
  // Capture
  // ======================================================================
  // the mouse pointer is not part of a screenshot, so (when asked in Settings) draw one where it was
  function drawPointer(c, x, y, s) {
    c.save();
    c.translate(x, y); c.scale(s, s);
    const p = new Path2D('M0 0 L0 16.5 L4.1 12.8 L6.9 19.2 L9.5 18 L6.7 11.8 L12 11.6 Z');
    c.lineJoin = 'round'; c.lineWidth = 1.4; c.strokeStyle = '#000'; c.fillStyle = '#fff';
    c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 3 * s; c.shadowOffsetY = 1 * s;
    c.fill(p); c.shadowColor = 'transparent'; c.stroke(p);
    c.restore();
  }
  // the screen arrives as raw pixels (blue first); packing and unpacking a PNG took longer than the capture itself
  function shotBitmap(shot) {
    if (shot.png) return createImageBitmap(new Blob([shot.png], { type: 'image/png' }));
    const px = new Uint32Array(shot.data.buffer, shot.data.byteOffset, shot.w * shot.h);
    const img = new ImageData(shot.w, shot.h), out = new Uint32Array(img.data.buffer);
    for (let i = 0; i < px.length; i++) { const p = px[i]; out[i] = 0xff000000 | ((p & 0xff) << 16) | (p & 0xff00) | ((p >>> 16) & 0xff); }
    return createImageBitmap(img);
  }
  async function grab(clean, withPointer, whole) {
    const cls = clean ? 'hide-all' : 'hide-ui';
    document.body.classList.add(cls);
    try {
      const pos = withPointer && !whole && S.cfg.capture.cursor ? await api.invoke('cursor-pos') : null;
      await frames(); await sleep(90);
      const shot = await api.invoke('capture-screen', !!whole);
      const bmp = await shotBitmap(shot);
      if (!pos) return bmp;
      const c = bmpToCanvas(bmp);
      drawPointer(c.getContext('2d'), (pos.x * c.width) / W, (pos.y * c.height) / H, c.width / W);
      return await createImageBitmap(c);
    } finally {
      document.body.classList.remove(cls);
    }
  }
  function bmpToCanvas(bmp) {
    const c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    c.getContext('2d').drawImage(bmp, 0, 0);
    if (bmp.close) bmp.close(); // every caller hands the bitmap over
    return c;
  }
  async function canvasBytes(c) {
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    return new Uint8Array(await blob.arrayBuffer());
  }
  // a finished capture never changes: the clipboard, the history, the editor and the file share one encoding
  const captureBlobs = new WeakMap();
  const captureBlob = (c) => { let p = captureBlobs.get(c); if (!p) captureBlobs.set(c, (p = new Promise((r) => c.toBlob(r, 'image/png')))); return p; };
  const captureBytes = async (c) => new Uint8Array(await (await captureBlob(c)).arrayBuffer());
  const captureUrl = async (c) => { const b = await captureBlob(c); return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); fr.readAsDataURL(b); }); };
  async function withDialog(fn) {
    S.dialog++; applyInteractivity();
    try { return await fn(); } finally { S.dialog--; applyInteractivity(); }
  }
  // encode in the format chosen in Settings (png / jpg / webp)
  async function encodeCanvas(c, fmt) {
    fmt = fmt || S.cfg.file.format;
    const type = fmt === 'jpg' ? 'image/jpeg' : fmt === 'webp' ? 'image/webp' : 'image/png';
    const q = (fmt === 'jpg' ? S.cfg.file.jpegQuality : S.cfg.file.webpQuality) / 100;
    const blob = await new Promise((r) => c.toBlob(r, type, q));
    return new Uint8Array(await blob.arrayBuffer());
  }
  async function saveCanvas(c) {
    try {
      const bytes = await encodeCanvas(c);
      const file = await withDialog(() => api.invoke('save-image', bytes, S.cfg.file.format));
      if (file) toast('Saved', [{ label: 'Show in folder', fn: () => api.invoke('show-item', file) }]);
    } catch (err) { toast('Could not save the picture: ' + (err.message || err), [], 7000); }
  }
  async function captureDelay() {
    for (let i = S.cfg.capture.delay || 0; i > 0; i--) { toast(`Capturing in ${i}…`, [], 900); await sleep(1000); }
  }
  async function annotateCanvas(c) {
    await ensureBoardLoaded();
    const w = c.width / dpr, h = c.height / dpr;
    const p = newScene({ color: '#ffffff', pattern: 'none' });
    p.objects.push({ t: 'image', x: 0, y: 0, w, h, src: await captureUrl(c) });
    const topMargin = 84;
    const k = Math.min(1, (W - 180) / w, (H - topMargin - 90) / h);
    p.view = { k, x: (W - w * k) / 2, y: topMargin + (H - topMargin - 70 - h * k) / 2 };
    S.editor = true; S.editorPage = p;
    addPage(p);
    if (S.tool === 'select' || S.tool === 'pan') S.tool = 'arrow';
    refreshUI();
  }
  // The editor works on its own temporary page; it only stays on the whiteboard when asked ("Add to board")
  function closeEditor(keep) {
    if (editing) commitText();
    const p = S.editorPage;
    S.editor = false; S.editorPage = null;
    if (p && !keep) {
      // Esc must never silently throw away what was drawn on the picture
      if (p.objects.length > 1) toast('Editor closed without saving', [{ label: 'Reopen', fn: async () => { await ensureBoardLoaded(); if (S.zoom) exitZoom(); S.editor = true; S.editorPage = p; addPage(p); refreshUI(); } }], 9000);
      const i = S.pages.indexOf(p);
      if (i >= 0 && S.pages.length > 1) {
        S.pages.splice(i, 1);
        if (S.page > i || S.page >= S.pages.length) S.page = clamp(S.page - 1, 0, S.pages.length - 1);
        scheduleSave();
      }
    }
    setSurface('screen'); setMode('cursor');
  }
  // What happens to a capture is set in Settings → Capture → "Send captures to"
  async function handleCapture(c) {
    const cap = S.cfg.capture, out = cap.output;
    if (MB.f && MB.f.recordCaptureHistory) MB.f.recordCaptureHistory(c);
    if (cap.sound && MB.x) MB.x.click();
    if (cap.alwaysCopy || out === 'clipboard' || out === 'ask') {
      // the editor opens at once; the copy finishes in the background
      const copying = captureBytes(c).then((b) => api.invoke('copy-image', b));
      if (out === 'editor') copying.catch((err) => toast('Capture output failed: ' + (err.message || err)));
      else await copying;
    }
    const size = `${c.width} × ${c.height}`;
    const show = (file) => [{ label: 'Show in folder', fn: () => api.invoke('show-item', file) }];
    let saved = null;
    try {
      if (S.cfg.file.autoSave || out === 'file') saved = await api.invoke('save-auto', await encodeCanvas(c), S.cfg.file.format);
      switch (out) {
        case 'editor': annotateCanvas(c); break;
        case 'saveas': saveCanvas(c); break;
        case 'external': await api.invoke('open-with', await encodeCanvas(c), S.cfg.file.format); break;
        case 'file': toast(`Captured ${size} — saved`, show(saved), 7000); break;
        case 'clipboard': toast(`Captured ${size} — copied to clipboard`, saved ? show(saved) : []); break;
        default:
          toast(`Captured ${size} — copied to clipboard`, [
            { label: 'Save…', fn: () => saveCanvas(c) },
            { label: 'Edit', fn: () => annotateCanvas(c) },
            { label: 'Pin', fn: () => MB.f.pinCanvas(c) },
            { label: 'Read text', fn: () => MB.x.ocr(c) },
          ], 9000);
      }
    } catch (err) { toast('Capture output failed: ' + (err.message || err)); }
  }
  async function captureFull() {
    if (S.snip) return;
    await captureDelay();
    handleCapture(bmpToCanvas(await grab(false, true, !!S.cfg.capture.fullDisplay)));
  }
  // a piece of a screen-sized picture; r is in window units (like everything on the overlay)
  function cropCanvas(src, r) {
    const fx = src.width / W, fy = src.height / H;
    const x = clamp(Math.round(r.x * fx), 0, src.width - 1), y = clamp(Math.round(r.y * fy), 0, src.height - 1);
    const c = document.createElement('canvas');
    c.width = clamp(Math.round(r.w * fx), 1, src.width - x); c.height = clamp(Math.round(r.h * fy), 1, src.height - y);
    c.getContext('2d').drawImage(src, x, y, c.width, c.height, 0, 0, c.width, c.height);
    return c;
  }
  async function captureActive() {
    MB.x.stopLiveZoom(); // cut out by position, so the screen has to be at its normal size
    closeFlyouts();
    let r;
    try { r = await api.invoke('win-active'); } catch (err) { toast('Could not find the active window: ' + (err.message || err)); return; }
    if (!r) { toast('No window to capture was found'); return; }
    await captureDelay();
    handleCapture(cropCanvas(bmpToCanvas(await grab(false, true)), r));
  }
  async function togglePinWindow() {
    closeFlyouts();
    try {
      const r = await api.invoke('pin-window');
      if (r && r.title) toast((r.pinned ? 'Pinned on top: ' : 'Unpinned: ') + r.title.slice(0, 60), [], 3500);
    } catch (err) { toast('Could not pin window: ' + (err.message || err)); }
  }
  async function captureRepeat() {
    MB.x.stopLiveZoom(); // cut out by position, so the screen has to be at its normal size
    const r = S.lastSnip;
    if (!r) { toast('Nothing to repeat yet — capture a region first'); return; }
    const c = cropCanvas(bmpToCanvas(await grab(false, true)), r);
    if (r.shape === 'ellipse' || (r.shape === 'free' && r.pts)) {
      // keep the original outline: everything outside it stays transparent
      const m = document.createElement('canvas'); m.width = c.width; m.height = c.height;
      const x = m.getContext('2d'), fx = c.width / r.w, fy = c.height / r.h;
      x.setTransform(fx, 0, 0, fy, -r.x * fx, -r.y * fy);
      const p = new Path2D();
      if (r.shape === 'ellipse') p.ellipse(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2, 0, 0, 6.2832);
      else { r.pts.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))); p.closePath(); }
      x.clip(p);
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.drawImage(c, 0, 0);
      handleCapture(m);
      return;
    }
    handleCapture(c);
  }

  // A board page as a picture: its content with a margin (or the visible area when empty)
  function sceneCanvas(sc) {
    let b = MB.unionBounds(sc.objects);
    const onlyImage = sc.objects.length && sc.objects.every((o) => o.t === 'image');
    if (!b) b = { x: -sc.view.x / sc.view.k, y: -sc.view.y / sc.view.k, w: W / sc.view.k, h: H / sc.view.k };
    else if (!onlyImage) b = { x: b.x - 32, y: b.y - 32, w: b.w + 64, h: b.h + 64 };
    let scale = sc.objects.some((o) => o.t === 'image') ? dpr : 2;
    if (onlyImage && sc.objects.length === 1 && sc.objects[0].w > 0) {
      // an untouched picture keeps its own pixels, whatever size it has on the board
      const im = MB.getImg(sc.objects[0].src);
      if (im.complete && im.naturalWidth) scale = Math.max(1, im.naturalWidth / sc.objects[0].w);
    }
    scale = Math.min(scale, 9000 / Math.max(b.w, b.h));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(b.w * scale)); c.height = Math.max(1, Math.round(b.h * scale));
    MB.renderScene(c.getContext('2d'), sc, { dpr: scale, view: { x: -b.x, y: -b.y, k: 1 } });
    return c;
  }
  // Pictures on pages that were never shown may not be decoded yet; wait for all of them before drawing.
  async function awaitImages(scenes) {
    const waits = []; let bad = 0;
    for (const sc of scenes) for (const o of sc.objects) {
      if (o.t !== 'image' || !o.src) continue;
      const im = MB.getImg(o.src);
      if (im.complete && im.naturalWidth) continue;
      if (im.complete) { bad++; continue; }
      waits.push(new Promise((res) => {
        const done = (ok) => { if (!ok) bad++; res(); };
        im.addEventListener('load', () => done(true), { once: true });
        im.addEventListener('error', () => done(false), { once: true });
        setTimeout(() => done(false), 15000);
      }));
    }
    await Promise.all(waits);
    if (bad) toast(`${bad} picture${bad > 1 ? 's' : ''} could not be loaded and ${bad > 1 ? 'are' : 'is'} missing from this export`, [], 7000);
    return bad;
  }
  // "Save / copy image": the screen with its ink, or the board content
  async function exportCanvas() {
    if (editing) commitText();
    if (S.surface === 'board') await awaitImages([cur()]);
    if (S.surface === 'screen') return bmpToCanvas(await grab(false));
    await awaitImages([cur()]); // pictures outside the visible area are only loaded when needed
    return sceneCanvas(cur());
  }
  async function saveImage() { saveCanvas(await exportCanvas()); }
  async function copyImage() {
    const c = await exportCanvas();
    await api.invoke('copy-image', await canvasBytes(c));
    toast('Copied to clipboard');
  }
  const boardOnly = () => { if (S.surface === 'board') return false; toast('This exports whiteboard pages. Open a whiteboard first (the screen drawing is not part of it).', [], 5000); return true; };
  async function saveAllImages() {
    if (boardOnly()) return;
    if (editing) commitText();
    const bufs = [];
    await awaitImages(S.pages);
    for (const p of S.pages) bufs.push(await encodeCanvas(sceneCanvas(p)));
    const dir = await withDialog(() => api.invoke('save-many', bufs, S.cfg.file.format));
    if (dir) toast(`${bufs.length} picture${bufs.length > 1 ? 's' : ''} saved`, [{ label: 'Open folder', fn: () => api.invoke('show-item', dir) }], 7000);
  }
  async function openWith() {
    try { await api.invoke('open-with', await encodeCanvas(await exportCanvas()), S.cfg.file.format); } catch (err) { toast('Could not open it: ' + (err.message || err)); }
  }
  async function printImage(all) {
    if (editing) commitText();
    if (all && S.surface === 'board') await awaitImages(S.pages);
    const pages = all && S.surface === 'board' ? S.pages.map((p) => sceneCanvas(p).toDataURL('image/png')) : [(await exportCanvas()).toDataURL('image/png')];
    await withDialog(() => api.invoke('print-images', pages));
  }
  function deleteAllPages() {
    const old = S.pages, oldPage = S.page, bg = S.pages[S.page].bg, bid = S.boardId;
    const fresh = [newScene({ color: bg.color, pattern: 'none' })];
    S.pages = fresh;
    S.surface = 'board'; S.mode = 'draw';
    gotoPage(0);
    toast(`All ${old.length} pages deleted`, [{ label: 'Undo', fn: () => {
      if (S.boardId !== bid || S.pages !== fresh) { toast('Undo is no longer available — that board is not open any more'); return; }
      S.pages = old; gotoPage(oldPage);
    } }], 9000);
  }
  async function exportPdf(onlyThisPage) {
    if (boardOnly()) return;
    if (editing) commitText();
    const want = onlyThisPage ? [S.pages[S.page]] : S.pages;
    await awaitImages(want);
    const pages = want.map((p) => sceneCanvas(p).toDataURL('image/jpeg', 0.92));
    try {
      const file = await withDialog(() => api.invoke('export-pdf', pages));
      if (file) toast(`PDF saved (${pages.length} page${pages.length > 1 ? 's' : ''})`, [{ label: 'Show in folder', fn: () => api.invoke('show-item', file) }], 7000);
    } catch (err) { toast('PDF export failed: ' + (err.message || err)); }
  }
  async function exportSvg() {
    if (editing) commitText();
    try {
      const svg = MB.sceneToSvg(cur(), W, H);
      const file = await withDialog(() => api.invoke('export-svg', svg));
      if (file) toast('SVG saved', [{ label: 'Show in folder', fn: () => api.invoke('show-item', file) }], 7000);
    } catch (err) { toast('SVG export failed: ' + (err.message || err)); }
  }

  // ---- region snip (rectangle / ellipse / freehand / fixed size) + colour picker
  const snipEl = $('#snip'), snipCanvas = $('#snipCanvas'), snipCtx = snipCanvas.getContext('2d');
  const SNIP_SHAPES = [['rect', 'Rectangle'], ['ellipse', 'Ellipse'], ['free', 'Freehand'], ['fixed', 'Fixed size']];
  const snipBar = el('div', 'snipbar');
  function setSnipShape(id) {
    S.snipShape = id;
    try { localStorage.setItem('snipShape', id); } catch { /* optional */ }
    refreshSnipBar(); drawSnip();
  }
  function buildSnipBar() {
    for (const [id, label] of SNIP_SHAPES) {
      const b = el('button', '', label);
      b.dataset.shape = id;
      b.onclick = () => setSnipShape(id);
      snipBar.appendChild(b);
    }
    snipBar.appendChild(el('span', '', 'Arrows + Enter: exact selection  ·  Esc to cancel'));
    snipBar.addEventListener('pointerdown', (e) => e.stopPropagation());
    snipEl.appendChild(snipBar);
    try { const s = localStorage.getItem('snipShape'); if (SNIP_SHAPES.some((x) => x[0] === s)) S.snipShape = s; } catch { /* optional */ }
  }
  function refreshSnipBar() {
    snipBar.hidden = !S.snip || S.snip.kind !== 'region';
    for (const b of snipBar.querySelectorAll('button')) b.classList.toggle('active', b.dataset.shape === S.snipShape);
  }
  async function startSnip(kind, then, shape) {
    if (S.snip) { closeSnip(); return; }
    closeFlyouts();
    if (shape) S.snipShape = shape;
    if (kind === 'region') await captureDelay();
    const pos = await api.invoke('cursor-pos');
    const bmp = await grab(false, kind === 'region');
    const src = bmpToCanvas(bmp);
    MB.x.stopLiveZoom(); // the picture shows what was seen, enlarged; choosing from it must not enlarge it once more
    S.snip = { kind, then: then || 'copy', src, sctx: src.getContext('2d', { willReadFrequently: true }), drag: null, pts: null, x: pos.x, y: pos.y };
    snipCanvas.width = Math.round(W * dpr); snipCanvas.height = Math.round(H * dpr);
    snipEl.hidden = false;
    refreshSnipBar();
    applyInteractivity();
    drawSnip();
  }
  function closeSnip() {
    S.snip = null; snipEl.hidden = true;
    snipCanvas.width = snipCanvas.height = 0;
    applyInteractivity();
  }
  function snipPixel(sn, x, y) {
    const px = clamp(Math.floor((x * sn.src.width) / W), 0, sn.src.width - 1);
    const py = clamp(Math.floor((y * sn.src.height) / H), 0, sn.src.height - 1);
    const d = sn.sctx.getImageData(px, py, 1, 1).data;
    return { px, py, hex: '#' + [d[0], d[1], d[2]].map((n) => n.toString(16).padStart(2, '0')).join(''), rgb: `${d[0]}, ${d[1]}, ${d[2]}` };
  }
  const fixedSize = () => (S.lastSnip ? { w: S.lastSnip.w, h: S.lastSnip.h } : { w: Math.min(640, W), h: Math.min(400, H) });
  // the selection in progress: its outline and bounding box (screen px), or null
  function snipSelection(sn) {
    const shape = S.snipShape;
    if (shape === 'fixed') {
      const f = fixedSize();
      const x = clamp(sn.x - f.w / 2, 0, W - f.w), y = clamp(sn.y - f.h / 2, 0, H - f.h);
      const p = new Path2D(); p.rect(x, y, f.w, f.h);
      return { path: p, x, y, w: f.w, h: f.h, clip: false };
    }
    if (!sn.drag) return null;
    if (shape === 'free') {
      const pts = sn.pts;
      if (!pts || pts.length < 2) return null;
      const p = new Path2D();
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      pts.forEach((q, i) => {
        if (i) p.lineTo(q[0], q[1]); else p.moveTo(q[0], q[1]);
        x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]);
      });
      p.closePath();
      return { path: p, x: x0, y: y0, w: x1 - x0, h: y1 - y0, clip: true };
    }
    const x = Math.min(sn.drag.x, sn.x), y = Math.min(sn.drag.y, sn.y), w = Math.abs(sn.x - sn.drag.x), h = Math.abs(sn.y - sn.drag.y);
    const p = new Path2D();
    if (shape === 'ellipse') p.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, 6.2832); else p.rect(x, y, w, h);
    return { path: p, x, y, w, h, clip: shape === 'ellipse' };
  }
  function drawSnip() {
    const sn = S.snip;
    if (!sn) return;
    const c = snipCtx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.imageSmoothingEnabled = true;
    c.drawImage(sn.src, 0, 0, snipCanvas.width, snipCanvas.height);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (sn.kind === 'region') {
      const sel = snipSelection(sn);
      const dim = new Path2D();
      dim.rect(0, 0, W, H);
      if (sel) dim.addPath(sel.path);
      c.fillStyle = S.cfg.capture.darken ? 'rgba(0,0,0,.42)' : 'rgba(0,0,0,0)';
      c.fill(dim, 'evenodd');
      if (sel) {
        c.strokeStyle = '#0a84ff'; c.lineWidth = 1.5; c.stroke(sel.path);
        const label = `${Math.round(sel.w * dpr)} × ${Math.round(sel.h * dpr)}`;
        c.font = '13px "Segoe UI", Arial';
        const tw = c.measureText(label).width + 14;
        const ly = sel.y > 30 ? sel.y - 28 : sel.y + 6;
        c.fillStyle = 'rgba(20,20,24,.92)'; c.beginPath(); c.roundRect(sel.x, ly, tw, 22, 5); c.fill();
        c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillText(label, sel.x + 7, ly + 11.5);
      } else {
        c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(sn.x + 0.5, 0); c.lineTo(sn.x + 0.5, H); c.moveTo(0, sn.y + 0.5); c.lineTo(W, sn.y + 0.5); c.stroke();
      }
      if (S.snipShape === 'fixed' || S.snipShape === 'free') return; // no loupe: it would cover the outline
    }
    // loupe (size, zoom and grid come from Settings → Capture)
    if (!S.cfg.capture.loupe && sn.kind !== 'color') return;
    const cell = clamp(Math.round(S.cfg.capture.loupeZoom) || 8, 2, 16);
    const half = Math.max(2, Math.floor(60 / cell)), N = half * 2 + 1, box = N * cell;
    const p = snipPixel(sn, sn.x, sn.y);
    let lx = sn.x + 22, ly = sn.y + 22;
    if (lx + box + 6 > W) lx = sn.x - 22 - box;
    if (ly + box + 46 > H) ly = sn.y - 22 - box - 40;
    c.imageSmoothingEnabled = false;
    c.fillStyle = '#000'; c.fillRect(lx, ly, box, box);
    c.drawImage(sn.src, p.px - half, p.py - half, N, N, lx, ly, box, box);
    c.imageSmoothingEnabled = true;
    if (S.cfg.capture.loupeGrid && cell >= 5) {
      c.strokeStyle = 'rgba(0,0,0,.22)'; c.lineWidth = 1; c.beginPath();
      for (let i = 1; i < N; i++) { c.moveTo(lx + i * cell + 0.5, ly); c.lineTo(lx + i * cell + 0.5, ly + box); c.moveTo(lx, ly + i * cell + 0.5); c.lineTo(lx + box, ly + i * cell + 0.5); }
      c.stroke();
    }
    c.strokeStyle = '#fff'; c.lineWidth = 2; c.strokeRect(lx, ly, box, box);
    c.strokeStyle = '#000'; c.lineWidth = 1; c.strokeRect(lx - 1.5, ly - 1.5, box + 3, box + 3);
    c.strokeStyle = '#ff3b30'; c.lineWidth = 1.5; c.strokeRect(lx + half * cell, ly + half * cell, cell, cell);
    c.fillStyle = 'rgba(20,20,24,.94)'; c.beginPath(); c.roundRect(lx - 1.5, ly + box + 4, box + 3, 36, 5); c.fill();
    c.fillStyle = p.hex; c.fillRect(lx + 6, ly + box + 11, 22, 22);
    c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 1; c.strokeRect(lx + 6.5, ly + box + 11.5, 21, 21);
    c.fillStyle = '#fff'; c.font = '12px Consolas, monospace'; c.textBaseline = 'middle'; c.textAlign = 'left';
    c.fillText(p.hex.toUpperCase(), lx + 35, ly + box + 16);
    c.fillStyle = 'rgba(255,255,255,.6)';
    c.fillText(`${p.px}, ${p.py}`, lx + 35, ly + box + 30);
  }
  function pickColour() {
    const p = snipPixel(S.snip, S.snip.x, S.snip.y);
    closeSnip();
    api.invoke('copy-text', p.hex.toUpperCase());
    setColor(p.hex);
    toast(`${p.hex.toUpperCase()}  ·  rgb(${p.rgb})  — copied, and set as pen colour`, [{ label: 'All codes…', fn: () => MB.x.showPalette(p.hex) }], 7000, p.hex);
  }
  function finishSnip() {
    const sn = S.snip, sel = snipSelection(sn);
    if (!sel || sel.w < 4 || sel.h < 4) { sn.drag = null; sn.pts = null; drawSnip(); return; }
    const fx = sn.src.width / W, fy = sn.src.height / H;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(sel.w * fx)); c.height = Math.max(1, Math.round(sel.h * fy));
    const x = c.getContext('2d');
    if (sel.clip) {
      // other shapes: everything outside the outline stays transparent
      x.setTransform(fx, 0, 0, fy, -sel.x * fx, -sel.y * fy);
      x.clip(sel.path);
      x.setTransform(1, 0, 0, 1, 0, 0);
    }
    x.drawImage(sn.src, Math.round(sel.x * fx), Math.round(sel.y * fy), c.width, c.height, 0, 0, c.width, c.height);
    S.lastSnip = { x: sel.x, y: sel.y, w: sel.w, h: sel.h, shape: sel.clip ? S.snipShape : 'rect', pts: sel.clip && S.snipShape === 'free' && sn.pts ? sn.pts.map((q) => q.slice()) : null };
    const then = sn.then;
    closeSnip();
    if (then === 'save') saveCanvas(c); else if (then === 'ocr') MB.x.ocr(c);
    else if (then === 'pin') MB.f.pinCanvas(c, { x: sel.x, y: sel.y, w: sel.w, h: sel.h });
    else if (then === 'scroll') MB.f.scrollCapture({ x: sel.x, y: sel.y, w: sel.w, h: sel.h });
    else if (then === 'record') toggleRecord({ x: sel.x, y: sel.y, w: sel.w, h: sel.h });
    else handleCapture(c);
  }
  snipCanvas.addEventListener('pointermove', (e) => {
    const sn = S.snip;
    if (!sn) return;
    sn.x = e.clientX; sn.y = e.clientY;
    if (sn.drag && sn.pts) sn.pts.push([sn.x, sn.y]);
    drawSnip();
  });
  snipCanvas.addEventListener('pointerdown', (e) => {
    const sn = S.snip;
    if (!sn) return;
    if (e.button !== 0) { closeSnip(); return; }
    sn.x = e.clientX; sn.y = e.clientY;
    if (sn.kind === 'color') {
      pickColour();
      return;
    }
    if (S.snipShape === 'fixed') { finishSnip(); return; }
    try { snipCanvas.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    sn.drag = { x: sn.x, y: sn.y };
    sn.pts = S.snipShape === 'free' ? [[sn.x, sn.y]] : null;
    drawSnip();
  });
  snipCanvas.addEventListener('pointerup', (e) => {
    const sn = S.snip;
    if (!sn || !sn.drag) return;
    sn.x = e.clientX; sn.y = e.clientY;
    finishSnip();
  });
  snipCanvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---- window capture ------------------------------------------------------
  async function captureWindow() {
    closeFlyouts();
    const list = await api.invoke('list-windows');
    const grid = el('div', 'wingrid');
    if (!list.length) grid.textContent = 'No capturable windows found (minimised windows cannot be captured).';
    for (const w of list) {
      const b = el('button', 'wincard');
      const im = document.createElement('img'); im.src = w.thumb;
      b.append(im, el('span', '', w.name));
      b.onclick = async () => {
        closeModal();
        const buf = await api.invoke('capture-window', w.id);
        if (!buf) { toast('That window could not be captured'); return; }
        handleCapture(bmpToCanvas(await createImageBitmap(new Blob([buf], { type: 'image/png' }))));
      };
      grid.appendChild(b);
    }
    openModal('Capture a window', grid);
  }

  // ======================================================================
  // Break timer
  // ======================================================================
  const timerEl = $('#timer'), timerTime = timerEl.querySelector('.timer-time'), timerTitle = timerEl.querySelector('.timer-title');
  try { const savedTitle = localStorage.getItem('timerTitle'); if (savedTitle) timerTitle.textContent = savedTitle; } catch { /* optional */ }
  timerTitle.addEventListener('input', () => { try { localStorage.setItem('timerTitle', timerTitle.textContent.trim() || 'Break'); } catch { /* optional */ } });
  timerTitle.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); timerTitle.blur(); } e.stopPropagation(); });
  function timerChime() {
    try {
      const ac = new AudioContext();
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const o = ac.createOscillator(), g = ac.createGain(), t0 = ac.currentTime + i * 0.16;
        o.type = 'sine'; o.frequency.value = freq;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.14, t0 + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.65);
        o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0 + 0.7);
      });
      setTimeout(() => ac.close().catch(() => {}), 1500);
    } catch { /* no audio device */ }
  }
  function toggleTimer() {
    if (S.timer) { closeTimer(); return; }
    closeFlyouts();
    S.timer = { end: Date.now() + 10 * 60000, pausedLeft: null, chimed: false, iv: setInterval(tickTimer, 250) };
    timerEl.classList.remove('paused');
    timerEl.hidden = false;
    applyInteractivity(); tickTimer();
  }
  $('#tmMinus').onclick = () => adjustTimer(-60000);
  $('#tmPlus').onclick = () => adjustTimer(60000);
  $('#tmPause').onclick = () => toggleTimerPause();
  $('#tmClose').onclick = () => closeTimer();
  function closeTimer() {
    if (!S.timer) return;
    clearInterval(S.timer.iv); S.timer = null; timerEl.hidden = true; timerEl.classList.remove('paused');
    applyInteractivity();
  }
  function toggleTimerPause() {
    if (!S.timer) return;
    if (S.timer.pausedLeft === null) {
      S.timer.pausedLeft = S.timer.end - Date.now();
      timerEl.classList.add('paused');
    } else {
      S.timer.end = Date.now() + S.timer.pausedLeft;
      S.timer.pausedLeft = null;
      timerEl.classList.remove('paused');
    }
    tickTimer();
  }
  function startTimerFor(min) {
    if (!S.timer) toggleTimer();
    S.timer.end = Date.now() + min * 60000;
    tickTimer();
  }
  // typing a number sets the minutes: 5, or 1 and 5 for fifteen
  function typeTimer(digit) {
    const t = S.timer, now = Date.now();
    t.typed = now - (t.typedAt || 0) < 1500 ? (t.typed + digit).slice(-3) : digit;
    t.typedAt = now;
    const ms = Number(t.typed) * 60000;
    if (!ms) return;
    if (t.pausedLeft !== null) t.pausedLeft = ms; else t.end = now + ms;
    t.chimed = false;
    tickTimer();
  }
  function adjustTimer(deltaMs) {
    if (!S.timer) return;
    if (S.timer.pausedLeft !== null) S.timer.pausedLeft += deltaMs;
    else S.timer.end += deltaMs;
    const rem = S.timer.pausedLeft !== null ? S.timer.pausedLeft : S.timer.end - Date.now();
    if (rem > 0) S.timer.chimed = false;
    tickTimer();
  }
  function tickTimer() {
    if (!S.timer) return;
    const rem = S.timer.pausedLeft !== null ? S.timer.pausedLeft : S.timer.end - Date.now();
    const left = Math.round(rem / 1000), a = Math.abs(left);
    timerTime.textContent = (left < 0 ? '−' : '') + Math.floor(a / 60) + ':' + String(a % 60).padStart(2, '0');
    timerTime.classList.toggle('over', left <= 0);
    $('#tmPause').textContent = S.timer.pausedLeft !== null ? 'Resume' : 'Pause';
    if (left <= 0 && !S.timer.chimed && S.timer.pausedLeft === null) { S.timer.chimed = true; timerChime(); }
  }

  // ======================================================================
  // Screen recording
  // ======================================================================
  async function toggleRecord(region) {
    if (S.rec) { if (S.rec.mr.state !== 'inactive') S.rec.mr.stop(); return; }
    closeFlyouts();
    const area = region && typeof region.w === 'number' && region.w > 8 ? region : null;
    let pipe = null;
    try {
      const src = await api.invoke('source-id');
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: src.id, minWidth: src.width, maxWidth: src.width, minHeight: src.height, maxHeight: src.height, maxFrameRate: 30 } },
      });
      let recStream = stream;
      if (area) {
        // record only a rectangle: play the screen into a canvas that is cut down to the area
        const vid = document.createElement('video');
        vid.srcObject = stream; vid.muted = true;
        await vid.play();
        await new Promise((r) => { if (vid.videoWidth) r(); else vid.onloadedmetadata = r; });
        const vw = vid.videoWidth, vh = vid.videoHeight;
        const sx = (src.ox + (area.x / W) * src.fw) * vw, sy = (src.oy + (area.y / H) * src.fh) * vh;
        const sw = (area.w / W) * src.fw * vw, sh = (area.h / H) * src.fh * vh;
        const cv = document.createElement('canvas');
        cv.width = Math.max(2, Math.round(sw / 2) * 2); cv.height = Math.max(2, Math.round(sh / 2) * 2);
        const cx = cv.getContext('2d');
        let alive = true, iv = 0, vfc = 0;
        const pump = () => {
          if (!alive) return;
          cx.drawImage(vid, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
          if (vid.requestVideoFrameCallback) vfc = vid.requestVideoFrameCallback(pump);
        };
        if (vid.requestVideoFrameCallback) vfc = vid.requestVideoFrameCallback(pump);
        else iv = setInterval(pump, 33);
        recStream = cv.captureStream(30);
        pipe = () => {
          alive = false;
          if (iv) clearInterval(iv);
          if (vfc && vid.cancelVideoFrameCallback) vid.cancelVideoFrameCallback(vfc);
          vid.pause(); vid.srcObject = null;
          if (MB.f) MB.f.hideRecFrame();
        };
        if (MB.f) MB.f.showRecFrame(area);
      }
      let micOk = false;
      if (S.mic) {
        try {
          const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
          mic.getAudioTracks().forEach((t) => { stream.addTrack(t); if (recStream !== stream) recStream.addTrack(t); });
          micOk = true;
        } catch { toast('Microphone not available — recording without sound'); }
      }
      const types = micOk
        ? ['video/mp4;codecs=avc1.64002A,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm']
        : ['video/mp4;codecs=avc1.64002A', 'video/webm;codecs=vp9', 'video/webm'];
      const mime = types.find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const mr = new MediaRecorder(recStream, { mimeType: mime, videoBitsPerSecond: 8e6 });
      await api.invoke('rec-start', mime.startsWith('video/mp4') ? 'mp4' : 'webm');
      let chain = Promise.resolve();
      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size) chain = chain.then(async () => api.invoke('rec-chunk', new Uint8Array(await ev.data.arrayBuffer())));
      };
      mr.onstop = async () => {
        if (pipe) pipe();
        stream.getTracks().forEach((t) => t.stop());
        clearInterval(S.rec.iv);
        S.rec = null; refreshUI();
        await chain;
        const file = await api.invoke('rec-stop');
        if (file) toast('Recording saved', [{ label: 'Show in folder', fn: () => api.invoke('show-item', file) }], 9000);
      };
      mr.start(1000);
      S.rec = { mr, t0: Date.now(), pausedAt: 0, pausedTotal: 0, iv: setInterval(refreshRec, 500) };
      refreshUI();
    } catch (err) {
      if (pipe) pipe();
      toast('Recording could not start: ' + (err && err.message ? err.message : err));
    }
  }
  function togglePause() {
    const r = S.rec;
    if (!r) return;
    if (r.mr.state === 'recording') { r.mr.pause(); r.pausedAt = Date.now(); }
    else if (r.mr.state === 'paused') { r.mr.resume(); r.pausedTotal += Date.now() - r.pausedAt; r.pausedAt = 0; }
    refreshUI();
  }

  // ======================================================================
  // UI
  // ======================================================================
  const ICONS = {
    through: '<rect x="7" y="3" width="10" height="18" rx="5"/><path d="M12 7v4"/>',
    eye: '<path d="M2 12c1.500-3.500 5-7 10-7s8.500 3.500 10 7c-1.500 3.500-5 7-10 7S3.500 15.500 2 12z"/><circle cx="12" cy="12" r="3"/>',
    darrow: '<path d="M5 19L19 5"/><path d="M12 5h7v7M5 12v7h7"/>',
    rrect: '<rect x="4" y="6" width="16" height="12" rx="4"/>',
    tri: '<path d="M12 5l8 14H4z"/>',
    diamond: '<path d="M12 4l8 8-8 8-8-8z"/>',
    pent: '<path d="M12 4l8 6-3 9H7l-3-9z"/>',
    hex: '<path d="M7 5h10l5 7-5 7H7l-5-7z"/>',
    oct: '<path d="M8 4h8l4 4v8l-4 4H8l-4-4V8z"/>',
    star: '<path d="M12 3l2.600 6 6.400.600-4.800 4.300 1.400 6.300L12 17l-5.600 3.200 1.400-6.300L3 9.600 9.400 9z"/>',
    star6: '<path d="M12 3l3 5h6l-3 4 3 4h-6l-3 5-3-5H3l3-4-3-4h6z"/>',
    burst: '<path d="M12 2l2 4 4-2v4l4 2-3 2 3 3-4 1v4l-4-2-2 4-2-4-4 2v-4l-4-1 3-3-3-2 4-2V4l4 2z"/>',
    bubble: '<path d="M4 5h16v10h-9l-5 4 1-4H4z"/>',
    glyph: '<path d="M4 12l5 6L20 6"/>',
    protractor: '<path d="M3 18a9 9 0 0118 0z"/><path d="M12 18V9M12 18l5-6"/>',
    mag: '<circle cx="10" cy="10" r="6"/><path d="M20 20l-5.500-5.500"/><path d="M7 10h6" opacity=".6"/>',
    ocr: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><path d="M8 9h8M8 12h8M8 15h5"/>',
    palette: '<path d="M12 3a9 9 0 100 18c1.500 0 2-1 2-2s-1-2 0-3 2 0 4-1a6 6 0 003-5c0-4-4-7-9-7z"/><circle cx="7.500" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.500" r="1"/>',
    theme: '<circle cx="12" cy="12" r="8.500"/><path d="M12 3.500a8.500 8.500 0 010 17z" fill="currentColor"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.900 4.900l2.100 2.100M17 17l2.100 2.100M4.900 19.100L7 17M17 7l2.100-2.100"/>',
    screens: '<rect x="2" y="5" width="12" height="9" rx="1"/><rect x="10" y="10" width="12" height="9" rx="1"/>',
    print: '<path d="M7 8V3h10v5M7 17H4V9h16v8h-3M7 14h10v7H7z"/>',
    share: '<path d="M12 15V3M8 7l4-4 4 4M5 12v8h14v-8"/>',
    glass: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 14L14 4M9 20L20 9" opacity=".6"/>',
    cursor: '<path d="M5 3l14 8-6 2-2 6z"/>',
    pan: '<path d="M8 13V6a1.500 1.500 0 013 0v5V4.500a1.500 1.500 0 013 0V11V6a1.500 1.500 0 013 0v8c0 4-2.500 7-6 7-3 0-4.500-1.500-6-4l-2-3.500a1.400 1.400 0 012.400-1.400L8 14"/>',
    pen: '<path d="M4 20l1-5L16 4l4 4L9 19z"/><path d="M14 6l4 4"/>',
    hl: '<path d="M9 14l6-9 4 3-6 9z"/><path d="M9 14l-2 4h5l1-1"/><path d="M4 21h16"/>',
    eraser: '<path d="M8 20l-4-4L14 6l6 6-8 8z"/><path d="M9 11l6 6"/><path d="M8 20h12"/>',
    line: '<path d="M5 19L19 5"/>',
    arrow: '<path d="M5 19L19 5"/><path d="M10 5h9v9"/>',
    rect: '<rect x="4" y="6" width="16" height="12" rx="1"/>',
    ellipse: '<ellipse cx="12" cy="12" rx="8" ry="6"/>',
    text: '<path d="M5 6V4h14v2"/><path d="M12 4v16"/><path d="M9 20h6"/>',
    note: '<path d="M4 4h16v10l-6 6H4z"/><path d="M20 14h-6v6"/>',
    laser: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
    spot: '<circle cx="12" cy="12" r="5"/><path d="M3 3h18v18H3z" stroke-dasharray="2 3"/>',
    stamp: '<circle cx="12" cy="12" r="8"/><path d="M10.5 9.5L12.5 8v8"/>',
    blur: '<path d="M4 4h4v4H4zM12 4h4v4h-4zM8 8h4v4H8zM16 8h4v4h-4zM4 12h4v4H4zM12 12h4v4h-4zM8 16h4v4H8zM16 16h4v4h-4z"/>',
    measure: '<path d="M3 17L17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>',
    ruler: '<rect x="2" y="8" width="20" height="8" rx="1"/><path d="M6 8v3M10 8v4M14 8v3M18 8v4"/>',
    magic: '<path d="M4 20L15 9"/><path d="M17 3v4M15 5h4M20 11v2M19 12h2M9 3v2M8 4h2"/>',
    more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
    undo: '<path d="M7 6L3 10l4 4"/><path d="M3 10h11a5 5 0 010 10h-3"/>',
    redo: '<path d="M17 6l4 4-4 4"/><path d="M21 10H10a5 5 0 000 10h3"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
    board: '<rect x="3" y="4" width="18" height="12" rx="1"/><path d="M8 20l4-4 4 4"/>',
    boards: '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    region: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
    map: '<path d="M9 4L3 6.500V20l6-2.500 6 2.500 6-2.500V4l-6 2.500z"/><path d="M9 4v13.500M15 6.500V20"/>',
    monitor: '<rect x="3" y="4" width="18" height="13" rx="1"/><path d="M8 21h8M12 17v4"/>',
    window: '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M3 9h18"/>',
    repeat: '<path d="M4 12a8 8 0 0114-5l2 2M20 4v5h-5"/><path d="M20 12a8 8 0 01-14 5l-2-2M4 20v-5h5"/>',
    pipette: '<path d="M12 8l-8 8v4h4l8-8"/><path d="M11 7l6 6"/><path d="M14 6l2-2a2.8 2.8 0 014 4l-2 2z"/>',
    zoom: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5M11 8v6M8 11h6"/>',
    record: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3" fill="currentColor"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    timer: '<circle cx="12" cy="13" r="7"/><path d="M12 9v4l2.5 2M9 3h6"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    search: '<path d="M3 6h15M3 11h6M3 16h5"/><circle cx="15" cy="14" r="4.500"/><path d="M21.500 20.500l-3.200-3.200"/>',
    save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="1"/><path d="M16 8V4H4v12h4"/>',
    pdf: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 13h6M9 17h6"/>',
    folder: '<path d="M3 6h6l2 2h10v11H3z"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 115 0c0 2-2.5 2-2.5 4M12 17v.5"/>',
    power: '<path d="M12 3v9"/><path d="M6.5 7a8 8 0 1011 0"/>',
    hide: '<path d="M3 3l18 18"/><path d="M10 5.200A10 10 0 0112 5c5 0 9 4.500 10 7-.5 1.200-1.400 2.600-2.700 3.800M6.300 6.800C4.200 8.200 2.700 10.200 2 12c1 2.500 5 7 10 7 1.500 0 2.900-.4 4.100-1"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>',
    fill: '<rect x="4" y="6" width="16" height="12" rx="1" fill="currentColor"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    prev: '<path d="M15 5l-7 7 7 7"/>',
    next: '<path d="M9 5l7 7-7 7"/>',
    grid: '<path d="M4 4h16v16H4zM4 9.300h16M4 14.700h16M9.300 4v16M14.700 4v16"/>',
    front: '<rect x="9" y="9" width="11" height="11" rx="1" fill="currentColor"/><path d="M15 5H5v10"/>',
    back: '<rect x="4" y="4" width="11" height="11" rx="1"/><rect x="9" y="9" width="11" height="11" rx="1" fill="currentColor" opacity=".45"/>',
    crop: '<path d="M7 2v15h15M2 7h15v15"/>',
    rot90: '<path d="M20 12a8 8 0 11-3-6.200"/><path d="M17 2v4h4"/>',
    flipH: '<path d="M12 3v18" stroke-dasharray="2 2"/><path d="M9 7L4 12l5 5zM15 7l5 5-5 5z"/>',
    flipV: '<path d="M3 12h18" stroke-dasharray="2 2"/><path d="M7 9l5-5 5 5zM7 15l5 5 5-5z"/>',
    fxi: '<path d="M12 3l2.200 5.800L20 11l-5.800 2.200L12 19l-2.200-5.800L4 11l5.800-2.200z"/>',
    elbow: '<path d="M4 18h8V6h8"/>',
    earrow: '<path d="M4 18h8V6h5"/><path d="M15 3l5 3-5 3z" fill="currentColor"/>',
    bucket: '<path d="M5 12l7-8 8 8-7 8z"/><path d="M3 12h16"/><path d="M21 15c0 1.500 1 2.300 1 3.300a1.300 1.300 0 01-2.600 0c0-1 1.600-1.800 1.600-3.300z" fill="currentColor"/>',
    webcam: '<circle cx="12" cy="10" r="7"/><circle cx="12" cy="10" r="2.500"/><path d="M8 21h8M12 17v4"/>',
    scroll: '<rect x="6" y="2.500" width="12" height="19" rx="2"/><path d="M12 7v9M8.500 13l3.500 3.500 3.500-3.500"/>',
    keys: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
    mirror: '<rect x="2" y="5" width="9" height="11" rx="1"/><rect x="13" y="5" width="9" height="11" rx="1" opacity=".55"/><path d="M5 20h3M16 20h3"/>',
    control: '<rect x="3" y="4" width="18" height="16" rx="1"/><rect x="7" y="9" width="10" height="6" rx="1"/>',
    pin: '<path d="M12 17v5M8 4h8l-1 6 3 3H6l3-3z"/>',
  };
  const icon = (n) => `<svg viewBox="0 0 24 24">${ICONS[n] || ''}</svg>`;
  const B = {}; // toolbar buttons by id
  const flyouts = [];
  let recPill = null;

  function tbBtn(id, ic, tip, fn) {
    const b = el('button', 'tb');
    b.title = tip; b.innerHTML = icon(ic);
    b.addEventListener('click', (e) => { e.stopPropagation(); fn(b); });
    toolbar.appendChild(b); B[id] = b;
    return b;
  }
  const sep = () => toolbar.appendChild(el('div', 'sep'));
  function makeFlyout(btn, build, title) {
    const f = el('div', 'flyout');
    f.hidden = true;
    f.addEventListener('click', (e) => e.stopPropagation());
    f.addEventListener('pointerdown', (e) => e.stopPropagation());
    toolbar.appendChild(f);
    btn.classList.add('has-fly');
    const fly = { el: f, btn, build, title: title || '' };
    flyouts.push(fly);
    return fly;
  }
  function showFlyout(fly) {
    const f = fly.el;
    f.innerHTML = '';
    fly.build(f);
    f.hidden = false;
    f.style.right = 'auto';
    f.style.maxHeight = (H - 12) + 'px'; f.style.maxWidth = (W - 12) + 'px';
    const tr = toolbar.getBoundingClientRect(), fw = f.offsetWidth, fh = f.offsetHeight;
    let left, top;
    if (toolbar.classList.contains('horiz')) {
      left = clamp(fly.btn.offsetLeft, 6 - tr.left, W - 6 - fw - tr.left);
      top = tr.bottom + 9 + fh > H ? -fh - 9 : tr.height + 9;
    } else {
      left = tr.right + 9 + fw > W ? -fw - 9 : tr.width + 9;
      top = clamp(fly.btn.offsetTop, 6 - tr.top, H - 6 - fh - tr.top);
    }
    // always keep the whole menu inside the window (it scrolls when it is taller than the window)
    left = clamp(left, 6 - tr.left, Math.max(6 - tr.left, W - 6 - fw - tr.left));
    top = clamp(top, 6 - tr.top, Math.max(6 - tr.top, H - 6 - fh - tr.top));
    f.style.left = left + 'px'; f.style.top = top + 'px';
    queueRects();
  }
  function openFlyout(fly) {
    const wasOpen = !fly.el.hidden;
    closeFlyouts();
    if (!wasOpen) showFlyout(fly);
  }
  function closeFlyouts() {
    for (const f of flyouts) f.el.hidden = true;
    if (selFx) selFx.hidden = true;
    queueRects();
  }
  // Every row of every menu, for the command search: the menus stay the one list of what the program can do.
  // While `harvest` is set, building a menu only notes its rows.
  let harvest = null;
  function menuItems() {
    const list = [];
    try {
      for (const fly of flyouts) { harvest = { list, group: fly.title }; fly.build(el('div')); }
    } finally { harvest = null; }
    return list;
  }
  function row(parent, ic, label, hint, fn, opts) {
    if (harvest) {
      harvest.list.push({ group: harvest.group, ic, label, hint, fn, check: opts ? opts.check : undefined, keep: !!(opts && opts.keep) });
      return el('button');
    }
    const b = el('button', 'row' + (opts && opts.active ? ' active' : ''));
    b.innerHTML = icon(ic) + '<span></span>';
    b.children[1].textContent = label;
    if (opts && opts.check !== undefined) b.appendChild(el('span', 'check', opts.check ? '✓' : ''));
    else if (hint) b.appendChild(el('span', 'hint', hint));
    b.onclick = () => { if (opts && opts.keep) { fn(); showFlyout(opts.keep()); } else { closeFlyouts(); fn(); } };
    parent.appendChild(b);
    return b;
  }
  const flySep = (p) => p.appendChild(el('div', 'fly-sep'));
  const flyCol = (p) => { p.classList.add('cols'); return p.appendChild(el('div', 'fly-col')); };
  // arrows, Home / End and Enter work inside an open menu; returns false when the key is not for the menu
  function menuKey(e) {
    const fly = flyouts.find((x) => !x.el.hidden);
    if (!fly || e.ctrlKey || e.altKey || (e.target && e.target.tagName === 'INPUT')) return false;
    const rows = [...fly.el.querySelectorAll('.row')];
    if (!rows.length || !['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter', ' '].includes(e.key)) return false;
    const at = rows.indexOf(document.activeElement);
    if (e.key === 'Enter' || e.key === ' ') {
      if (at < 0) return false;
      rows[at].click();
      if (!fly.el.hidden) { const again = fly.el.querySelectorAll('.row')[at]; if (again) again.focus(); } // a check mark keeps the menu open
      return true;
    }
    let to = e.key === 'Home' ? 0 : e.key === 'End' ? rows.length - 1 : e.key === 'ArrowDown' ? (at + 1) % rows.length : at <= 0 ? rows.length - 1 : at - 1;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      // the nearest row of the other column
      const from = rows[Math.max(0, at)], y = from.offsetTop, other = rows.filter((r) => r.parentElement !== from.parentElement);
      if (!other.length) return false;
      to = rows.indexOf(other.reduce((a, b) => (Math.abs(b.offsetTop - y) < Math.abs(a.offsetTop - y) ? b : a)));
    }
    rows[to].focus();
    return true;
  }
  const flyLabel = (p, t) => { if (harvest) harvest.group = t; return p.appendChild(el('div', 'fly-label', t)); };

  let HK = { hotkeys: {}, failed: [] };
  const hk = (n) => String(HK.hotkeys[n] || '').replace(/^Alt\+Shift\+/, 'Shift+Alt+'); // one spelling everywhere
  const BLUR_HINT = 'Blur works on a frozen picture — use Zoom, the whiteboard, or edit a capture';

  function buildToolbar() {
    const grip = el('div', 'grip');
    grip.title = 'Drag to move the toolbar';
    toolbar.appendChild(grip);
    grip.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const r = toolbar.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top;
      let moved = false;
      startDrag(grip, e, (ev) => {
        if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 3) return; // a click does not free a docked toolbar
        moved = true; placeToolbar(ev.clientX - ox, ev.clientY - oy);
      }, () => {
        if (!moved) return;
        try { localStorage.setItem('tbpos', JSON.stringify([toolbar.offsetLeft, toolbar.offsetTop])); } catch { /* optional */ }
        if (S.cfg.general.toolbar.dock !== 'float') { S.cfg.general.toolbar.dock = 'float'; saveCfg(); }
        MB.nav.refresh(); // the small map gets out of the way
      });
    });

    recPill = el('div');
    recPill.id = 'recpill'; recPill.hidden = true; recPill.title = 'Recording — click to stop';
    recPill.onclick = toggleRecord;
    toolbar.appendChild(recPill);

    tbBtn('through', 'through', 'Use the computer normally — clicks pass through (Esc)', () => {
      if (S.zoom) exitZoom();
      if (S.surface === 'board') setSurface('screen');
      setMode('cursor');
    });
    tbBtn('eye', 'eye', 'Hide / show everything drawn (I)', toggleInk);
    tbBtn('select', 'cursor', 'Select — move, resize, rotate (V)', () => setTool('select'));
    tbBtn('pan', 'pan', 'Hand — drag to move around the board (Space)', () => setTool('pan'));
    tbBtn('pen', 'pen', 'Pen — pressure sensitive (P)', () => setTool('pen'));
    tbBtn('hl', 'hl', 'Highlighter (H)', () => setTool('hl'));
    tbBtn('eraser', 'eraser', 'Eraser (E)', () => setTool('eraser'));

    const shapes = tbBtn('shapes', S.shapeTool, 'Shapes and lines', () => { setTool(S.shapeTool); openFlyout(shapesFly); });
    const shapesFly = makeFlyout(shapes, (f) => {
      const g = el('div', 'icongrid');
      for (const sh of SHAPES) {
        const b = el('button', 'tb' + (S.tool === sh ? ' active' : ''));
        b.title = SHAPE_NAMES[sh]; b.innerHTML = icon(sh);
        b.onclick = () => { closeFlyouts(); setTool(sh); };
        g.appendChild(b);
      }
      f.appendChild(g);
      flySep(f);
      row(f, 'fill', 'Filled shapes', '', () => { S.fill = !S.fill; }, { check: S.fill, keep: () => shapesFly });
    }, 'Shapes and lines');

    tbBtn('text', 'text', 'Text (T)', () => setTool('text'));

    const more = tbBtn('more', 'more', 'More tools', () => openFlyout(moreFly));
    const moreFly = makeFlyout(more, (f) => {
      row(f, 'note', 'Sticky note', 'N', () => setTool('note'), { active: S.tool === 'note' });
      row(f, 'laser', 'Laser pointer', 'Q', () => setTool('laser'), { active: S.tool === 'laser' });
      row(f, 'spot', 'Spotlight', 'D', () => setTool('spot'), { active: S.tool === 'spot' });
      row(f, 'stamp', 'Numbered step', '', () => setTool('stamp'), { active: S.tool === 'stamp' });
      row(f, 'glyph', 'Picture stamps…', '', () => MB.x.showStamps(), { active: S.tool === 'glyph' });
      row(f, 'blur', 'Blur / pixelate area', 'Shift+X', () => {
        if (S.surface === 'screen' && !S.zoom) { toast(BLUR_HINT); return; }
        setTool('blur');
      }, { active: S.tool === 'blur' });
      row(f, 'bucket', 'Paint bucket — fill a shape, loop, note or picture', 'F', () => setTool('bucket'), { active: S.tool === 'bucket' });
      row(f, 'measure', 'Crosshair & measure', 'M', () => setTool('measure'), { active: S.tool === 'measure' });
      row(f, 'protractor', 'Protractor (angle)', 'G', () => setTool('protractor'), { active: S.tool === 'protractor' });
      flySep(f);
      row(f, 'ruler', 'Ruler (straight edge)', 'U', toggleRuler, { check: S.ruler.on });
      row(f, 'magic', 'Ink to shape', '', () => { S.assist = !S.assist; refreshUI(); }, { check: S.assist });
      row(f, 'hide', 'Hide ink on screen', 'I', toggleInk, { check: S.inkHidden });
      flySep(f);
      flyLabel(f, 'Fading ink (on the screen, not on a whiteboard)');
      const fades = el('div', 'chips');
      for (const n of FADES) {
        const b = el('button', 'chip' + (S.fade === n ? ' active' : ''), n ? n + ' s' : 'Off');
        b.onclick = () => { setFade(n); fades.querySelectorAll('.chip').forEach((x) => x.classList.toggle('active', x === b)); };
        fades.appendChild(b);
      }
      f.appendChild(fades);
    }, 'Tools');

    sep();
    let keysOpen = false; // the ten keys to put a colour on are showing
    const col = tbBtn('color', 'pen', 'Colour, ink style & thickness', () => { keysOpen = false; openFlyout(colFly); });
    col.innerHTML = '<span class="swatch"></span>';
    const colFly = makeFlyout(col, (f) => {
      const g = el('div', 'swatches');
      for (const c of COLORS.concat(KEY_COLOR_LIST.map((x) => x[1]).filter((x) => !COLORS.includes(x)))) {
        const s = el('button', 'sw' + (c === S.color ? ' active' : ''));
        s.style.background = c;
        const key = KEY_COLOR_LIST.find((x) => x[1] === c); // show which number key picks it
        s.title = key ? key[2] : c;
        if (key) { s.textContent = key[0]; s.style.color = inkOn(c); }
        s.onclick = () => { setColor(c); g.querySelectorAll('.sw').forEach((x) => x.classList.toggle('active', x === s)); upd(); };
        g.appendChild(s);
      }
      f.appendChild(g);
      const cu = el('label', 'custom');
      const inp = document.createElement('input');
      inp.type = 'color'; inp.value = /^#[0-9a-f]{6}$/i.test(S.color) ? S.color : '#ff3b30';
      inp.oninput = () => { setColor(inp.value); upd(); };
      cu.append(inp, 'Any colour…');
      f.appendChild(cu);
      // the number keys can hold other colours
      const kr = el('div', 'keyrow'), kt = el('div', 'keychips'), open = el('button', 'row', 'Put this colour on a number key…');
      kt.hidden = !keysOpen;
      for (const [k, c, name] of KEY_COLOR_LIST) {
        const b = el('button', 'sw', k);
        b.style.background = c; b.style.color = inkOn(c); b.title = name;
        b.onclick = () => { keysOpen = false; setKeyColor(k, S.color); showFlyout(colFly); };
        kt.appendChild(b);
      }
      open.onclick = () => { keysOpen = !keysOpen; showFlyout(colFly); };
      kr.append(open, kt);
      if (keyColorsChanged()) { const rs = el('button', 'row', 'Original number-key colours'); rs.onclick = () => { resetKeyColors(); showFlyout(colFly); }; kr.appendChild(rs); }
      f.appendChild(kr);
      flySep(f);
      flyLabel(f, 'Ink style');
      const chips = el('div', 'chips');
      for (const [id, label] of FX) {
        const b = el('button', 'chip fx-' + (id || 'solid') + (S.fx === id ? ' active' : ''), label);
        b.onclick = () => { setFx(id); chips.querySelectorAll('.chip').forEach((x) => x.classList.toggle('active', x === b)); };
        chips.appendChild(b);
      }
      f.appendChild(chips);
      flySep(f);
      const key = sizeKey(S.tool);
      flyLabel(f, key === 'hl' ? 'Highlighter width' : key === 'text' ? 'Text size' : 'Pen thickness');
      const sb = el('div', 'sizebox');
      const rng = document.createElement('input');
      rng.type = 'range'; rng.min = 1; rng.max = 40; rng.value = S.sizes[key];
      const dot = el('div', 'dot');
      dot.innerHTML = '<i></i>';
      const upd = () => {
        const d = clamp(key === 'text' ? 6 + S.sizes[key] * 0.9 : S.sizes[key], 2, 42);
        dot.firstChild.style.width = dot.firstChild.style.height = d + 'px'; dot.firstChild.style.background = S.color;
      };
      rng.oninput = () => { S.sizes[key] = +rng.value; upd(); };
      upd(); sb.append(rng, dot); f.appendChild(sb);
    });

    tbBtn('undo', 'undo', 'Undo (Ctrl+Z)', undo);
    tbBtn('redo', 'redo', 'Redo (Ctrl+Y)', redo);
    tbBtn('clear', 'trash', 'Erase everything (X)', clearAll);
    sep();
    tbBtn('board', 'board', 'Whiteboard on / off', () => toggleBoard());

    const cap = tbBtn('capture', 'camera', 'Capture, zoom, record', () => openFlyout(capFly));
    const capFly = makeFlyout(cap, (fly) => {
      let f = flyCol(fly);
      flyLabel(f, 'Screenshots');
      row(f, 'region', 'Capture region / shape', hk('snip'), () => startSnip('region'));
      row(f, 'save', 'Capture region to a file', hk('snipSave'), () => startSnip('region', 'save'));
      row(f, 'monitor', 'Capture full screen', hk('captureFull'), captureFull);
      row(f, 'window', 'Capture a window…', hk('captureWindow'), captureWindow);
      row(f, 'window', 'Capture the active window', hk('captureActive'), captureActive);
      row(f, 'control', 'Capture a window control…', hk('captureControl'), () => MB.f.captureControl());
      row(f, 'scroll', 'Scrolling capture…', hk('captureScroll'), () => startSnip('region', 'scroll', 'rect'));
      row(f, 'pin', 'Capture & pin on screen', hk('capturePin'), () => startSnip('region', 'pin'));
      row(f, 'ocr', 'Read text from the screen (OCR)', '', () => startSnip('region', 'ocr', 'rect'));
      row(f, 'repeat', 'Repeat last capture', '', captureRepeat);
      row(f, 'boards', 'Recent captures…', hk('captureHistory'), () => MB.f.showCaptureHistory());
      flyLabel(f, 'Colours & magnifier');
      row(f, 'pipette', 'Colour picker', hk('colorPicker'), () => startSnip('color'));
      row(f, 'palette', 'Colour palette & codes', hk('colorPalette'), () => MB.x.showPalette(S.color));
      row(f, 'mag', 'Magnifier', hk('magnifier') || 'Z', () => MB.x.toggleMagnifier());
      f = flyCol(fly);
      flyLabel(f, 'Zoom');
      row(f, 'zoom', S.zoom ? 'Exit zoom' : 'Zoom the screen', hk('zoom'), startZoom);
      row(f, 'zoom', 'Live zoom (screen keeps moving)', hk('liveZoom'), () => MB.x.toggleLiveZoom());
      row(f, 'zoom', 'Fixed zoom (the picture stays still)', hk('fixedZoom'), () => MB.x.toggleLiveZoom(true));
      flyLabel(f, 'Screen recording');
      row(f, 'record', S.rec ? 'Stop recording' : 'Record the screen', hk('record'), toggleRecord);
      if (!S.rec) row(f, 'region', 'Record a region…', hk('recordRegion'), () => startSnip('region', 'record', 'rect'));
      if (S.rec) row(f, 'pause', S.rec.pausedAt ? 'Resume recording' : 'Pause recording', '', togglePause);
      else row(f, 'mic', 'Record microphone', '', () => { S.mic = !S.mic; }, { check: S.mic, keep: () => capFly });
      row(f, 'webcam', 'Webcam bubble', hk('webcam'), () => MB.f.toggleWebcam());
      flyLabel(f, 'Presenting');
      row(f, 'timer', 'Break timer', hk('timer'), toggleTimer);
      row(f, 'pin', 'Pin / unpin active window', hk('pinWindow'), togglePinWindow);
      row(f, 'keys', 'DemoType — type prepared text', hk('demoType'), () => MB.f.demoType());
      row(f, 'keys', 'DemoType text…', '', () => MB.f.demoTypeEdit());
      row(f, 'mirror', 'DemoMirror — show on another screen', hk('mirror'), () => MB.f.mirror());
    });

    tbBtn('search', 'search', 'Search for any command ( / )', () => MB.x.search());
    const menu = tbBtn('menu', 'menu', 'Menu', () => openFlyout(menuFly));
    const menuFly = makeFlyout(menu, (fly) => {
      let f = flyCol(fly);
      flyLabel(f, 'This page');
      row(f, 'save', 'Save image…', 'Ctrl+S', saveImage);
      row(f, 'copy', 'Copy image', 'Ctrl+Shift+C', copyImage);
      row(f, 'print', 'Print…', 'Ctrl+P', () => printImage(false));
      row(f, 'pdf', 'This page as PDF…', '', () => exportPdf(true));
      row(f, 'pdf', 'This page as SVG…', '', exportSvg);
      row(f, 'share', 'Open in another program', '', openWith);
      flyLabel(f, 'All pages');
      row(f, 'plus', 'New page', 'Ctrl+N', newPage);
      row(f, 'save', 'All pages as pictures…', 'Ctrl+Shift+S', saveAllImages);
      row(f, 'pdf', 'All pages as one PDF…', 'Ctrl+Shift+E', () => exportPdf(false));
      row(f, 'print', 'Print all pages…', 'Ctrl+Shift+P', () => printImage(true));
      row(f, 'trash', 'Delete all pages', '', deleteAllPages);
      f = flyCol(fly);
      flyLabel(f, 'Whiteboards');
      row(f, 'boards', 'All whiteboards…', '', showGallery);
      row(f, 'folder', 'Open project…', '', openBoardFile);
      row(f, 'save', 'Save project…', 'Ctrl+Alt+S', saveBoardFile);
      flyLabel(f, 'MultiBoard');
      row(f, 'search', 'Search for any command…', '/', () => MB.x.search());
      row(f, 'gear', 'Settings…', hk('settings') || 'F10', () => MB.x.showSettings());
      row(f, 'theme', 'Light mode', '', toggleTheme, { check: isLight(), keep: () => menuFly });
      row(f, 'help', 'Shortcuts & help', 'F1', showHelp);
      row(f, 'screens', 'Choose screen…', hk('screens'), () => MB.x.showScreens());
      row(f, 'pen', 'Draw with a finger (instead of moving the view)', '', () => { S.touchDraw = !S.touchDraw; }, { check: !!S.touchDraw, keep: () => menuFly });
      row(f, 'repeat', 'Reset toolbar position', '', () => { S.cfg.general.toolbar.dock = 'float'; S.cfg.general.toolbar.mini = false; saveCfg(); applyToolbarLayout(); placeToolbar(14, 90); });
      row(f, 'hide', 'Hide MultiBoard', hk('toggleVisible'), () => api.invoke('hide'));
      row(f, 'power', 'Quit', '', () => api.invoke('quit'));
    });

    tbBtn('mini', 'minus', 'Shrink the toolbar to one button', () => {
      S.cfg.general.toolbar.mini = !S.cfg.general.toolbar.mini;
      saveCfg(); applyToolbarLayout();
    });
    for (const id of ['capture', 'search', 'menu', 'mini']) B[id].classList.add('keep');
    B.mini.classList.add('minibtn');

    try {
      const p = JSON.parse(localStorage.getItem('tbpos') || 'null');
      if (p) placeToolbar(p[0], p[1]);
    } catch { /* default position */ }
  }
  function saveCfg() { return api.invoke('settings-set', S.cfg).catch(() => {}); }
  // dark or light windows and menus; "auto" goes with Windows. The last one is remembered here too, so that it is right from the first moment
  const winLight = matchMedia('(prefers-color-scheme: light)');
  const isLight = () => { const t = S.cfg.general.theme; return t === 'light' || (t === 'auto' && winLight.matches); };
  function applyTheme() {
    const t = isLight() ? 'light' : 'dark';
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem('theme', t); } catch { /* optional */ }
  }
  winLight.addEventListener('change', applyTheme);
  function toggleTheme() { S.cfg.general.theme = isLight() ? 'dark' : 'light'; applyTheme(); saveCfg(); }
  // orientation, docking, shrinking and the "capture only" look
  function applyToolbarLayout() {
    const t = S.cfg.general.toolbar, lite = S.runMode === 'lite';
    let horiz = t.dock === 'top' || t.dock === 'bottom' ? true : t.dock === 'left' || t.dock === 'right' ? false : t.orient === 'h';
    closeFlyouts();
    toolbar.classList.remove('horiz');
    toolbar.classList.toggle('mini', !!t.mini);
    // a vertical toolbar taller than the window would hang off the screen: lay it out in a row instead
    if (!horiz && !t.mini && toolbar.offsetHeight > H - 8) horiz = true;
    toolbar.classList.toggle('horiz', horiz);
    toolbar.classList.toggle('mini', !!t.mini);
    toolbar.classList.toggle('lite', lite);
    toolbar.hidden = lite && (S.quiet || !S.cfg.general.liteToolbar);
    B.mini.innerHTML = icon(t.mini ? 'pen' : 'minus');
    B.mini.title = t.mini ? 'Show the toolbar' : 'Shrink the toolbar to one button';
    placeDocked();
  }
  // Put the toolbar at its docked edge, clear of the editor ribbon (top) and the page bar (bottom).
  function placeDocked() {
    const t = S.cfg.general.toolbar;
    const r = toolbar.getBoundingClientRect();
    const topLimit = editorbar && !editorbar.hidden ? editorbar.offsetHeight + 16 : 4;
    const botLimit = !pagebar.hidden ? pagebar.offsetHeight + 22 : 4;
    if (t.dock === 'left') placeToolbar(4, clamp((H - r.height) / 2, topLimit, Math.max(topLimit, H - botLimit - r.height)));
    else if (t.dock === 'right') placeToolbar(W - r.width - 4, clamp((H - r.height) / 2, topLimit, Math.max(topLimit, H - botLimit - r.height)));
    else if (t.dock === 'top') placeToolbar((W - r.width) / 2, topLimit);
    else if (t.dock === 'bottom') placeToolbar((W - r.width) / 2, H - r.height - botLimit);
    else placeToolbar(toolbar.offsetLeft, toolbar.offsetTop);
    queueRects();
  }
  function rulerMenu(x, y) {
    const r = S.ruler, set = (fn) => () => { fn(); requestLive(); };
    MB.x.menuAt(x, y, [
      { label: 'Horizontal', fn: set(() => { r.a = 0; }) },
      { label: 'Vertical', fn: set(() => { r.a = -Math.PI / 2; }) },
      { label: 'Diagonal 45°', fn: set(() => { r.a = -Math.PI / 4; }) },
      '-',
      ...['px', 'mm', 'cm', 'in'].map((u) => ({ label: { px: 'Pixels', mm: 'Millimetres', cm: 'Centimetres', in: 'Inches' }[u], check: r.unit === u, fn: set(() => { r.unit = u; }) })),
      '-',
      { label: 'Centre on screen', fn: set(() => { r.x = W / 2; r.y = H / 2; }) },
      { label: 'Hide ruler', fn: toggleRuler },
    ]);
  }
  function placeToolbar(x, y) {
    const r = toolbar.getBoundingClientRect();
    x = clamp(x, 4, W - r.width - 4); y = clamp(y, 4, Math.max(4, H - r.height - 4));
    toolbar.style.left = x + 'px'; toolbar.style.top = y + 'px';
    toolbar.classList.toggle('flip', x > W / 2);
    queueRects();
  }

  // ---- floating bar for the current selection ---------------------------------
  let selbar = null, selFx = null, selbarKey = '';
  function buildSelbar() {
    selbar = el('div', 'ui');
    selbar.id = 'selbar'; selbar.hidden = true;
    const mk = (ic, tip, fn, cls) => {
      const b = el('button', 'pb' + (cls ? ' ' + cls : ''));
      b.title = tip; b.innerHTML = icon(ic);
      b.onclick = (e) => { e.stopPropagation(); fn(); };
      selbar.appendChild(b);
      return b;
    };
    const one = () => S.sel.values().next().value;
    mk('copy', 'Duplicate (Ctrl+D)', duplicateSelection);
    mk('front', 'Bring to front', () => reorderSelection(true));
    mk('back', 'Send to back', () => reorderSelection(false));
    mk('crop', 'Crop', () => startCrop(one()), 'img');
    mk('rot90', 'Rotate 90°', () => imageOp(one(), 'rot90'), 'img');
    mk('flipH', 'Flip left ↔ right', () => imageOp(one(), 'flipH'), 'img');
    mk('flipV', 'Flip top ↔ bottom', () => imageOp(one(), 'flipV'), 'img');
    mk('pin', 'Pin to screen', () => MB.f.pinImageObj(one()), 'img');
    mk('fxi', 'Effects', () => { selFx.hidden = !selFx.hidden; }, 'img');
    mk('trash', 'Delete (Del)', deleteSelection);
    selFx = el('div', 'flyout selfx');
    selFx.hidden = true;
    const ops = [['resize', 'Resize…'], ['adjust', 'Brightness, contrast, colour…']].concat(Object.entries(FILTERS).map(([k, v]) => [k, v[0]]), [['sharpen', 'Sharpen'], ['pixel', 'Pixelate'], ['frame', 'Add frame (pen colour)'], ['shadow', 'Add shadow'], ['watermark', 'Watermark…'], ['ocr', 'Read text (OCR)']]);
    for (const [k, label] of ops) {
      const b = el('button', 'row', label);
      b.onclick = (e) => {
        e.stopPropagation();
        if (k === 'resize') MB.x.resizeImage(one()); else if (k === 'adjust') MB.x.adjust(one()); else if (k === 'watermark') MB.x.watermark(one()); else if (k === 'ocr') MB.x.ocrImage(one()); else imageOp(one(), k);
      };
      selFx.appendChild(b);
    }
    selbar.appendChild(selFx);
    selbar.addEventListener('pointerdown', (e) => e.stopPropagation());
    document.body.appendChild(selbar);
  }

  // ---- PicPick-style Hebrew Image Editor Ribbon (shown at top when editing a capture)
  let editorbar = null;
  const ED = {};
  const editorImg = () => cur().objects.find((o) => o.t === 'image');
  function buildEditorbar() {
    editorbar = el('div', 'ui');
    editorbar.id = 'editorbar'; editorbar.hidden = true;
    const mk = (id, ic, label, fn, cls) => {
      const b = el('button', 'eb' + (cls ? ' ' + cls : ''));
      b.innerHTML = icon(ic) + '<span></span>';
      b.children[1].textContent = label;
      b.onclick = (e) => { e.stopPropagation(); fn(); };
      editorbar.appendChild(b);
      if (id) ED[id] = b;
      return b;
    };
    const sep = () => editorbar.appendChild(el('div', 'pb-sep'));
    const withImg = (fn) => () => { const o = editorImg(); if (o) fn(o); };
    mk('', 'save', 'Save', saveImage);
    mk('', 'copy', 'Copy', copyImage);
    mk('', 'pin', 'Pin', async () => MB.f.pinCanvas(await exportCanvas()));
    mk('', 'ocr', 'OCR', async () => MB.x.ocr(await exportCanvas()));
    mk('', 'print', 'Print', () => printImage(false));
    sep();
    mk('', 'crop', 'Crop', withImg((o) => startCrop(o)));
    mk('', 'region', 'Resize', withImg((o) => MB.x.resizeImage(o)));
    mk('', 'rot90', 'Rotate', withImg((o) => imageOp(o, 'rot90')));
    mk('', 'flipH', 'Flip', withImg((o) => imageOp(o, 'flipH')));
    mk('', 'fxi', 'Colours', withImg((o) => MB.x.adjust(o)));
    mk('', 'rect', 'Frame', withImg((o) => imageOp(o, 'frame')));
    mk('', 'blur', 'Shadow', withImg((o) => imageOp(o, 'shadow')));
    mk('', 'text', 'Watermark', withImg((o) => MB.x.watermark(o)));
    sep();
    mk('arrow', 'arrow', 'Arrow', () => setTool('arrow'));
    mk('rect', 'rect', 'Rect', () => setTool('rect'));
    mk('pen', 'pen', 'Pen', () => setTool('pen'));
    mk('hl', 'hl', 'Highlight', () => setTool('hl'));
    mk('text', 'text', 'Text', () => setTool('text'));
    mk('stamp', 'stamp', 'Steps', () => setTool('stamp'));
    mk('blur', 'blur', 'Blur', () => setTool('blur'));
    sep();
    mk('', 'undo', 'Undo', undo);
    mk('', 'redo', 'Redo', redo);
    mk('', 'boards', 'Add to board', () => { closeEditor(true); toast('Added to your whiteboard as a page'); });
    mk('', 'power', 'Done', () => closeEditor(false), 'primary');
    editorbar.addEventListener('pointerdown', (e) => e.stopPropagation());
    document.body.appendChild(editorbar);
  }
  function updateSelbar(v) {
    const show = S.tool === 'select' && S.sel.size > 0 && !G && !editing && drawing();
    let key = '';
    if (show) {
      const b = MB.unionBounds(S.sel);
      const isImg = S.sel.size === 1 && S.sel.values().next().value.t === 'image';
      const x = b.x * v.k + v.x + (b.w * v.k) / 2, top = b.y * v.k + v.y, bottom = top + b.h * v.k;
      key = [Math.round(x), Math.round(top), Math.round(bottom), isImg].join();
      if (key !== selbarKey) {
        selbar.classList.toggle('isimg', isImg);
        selbar.hidden = false;
        const w = selbar.offsetWidth;
        let y = top - 92;
        if (y < 6) y = Math.min(H - 50, bottom + 18);
        selbar.style.left = clamp(x - w / 2, 6, W - w - 6) + 'px';
        selbar.style.top = y + 'px';
      }
    } else if (selbarKey) { selbar.hidden = true; selFx.hidden = true; }
    selbarKey = key;
  }

  const PATTERN_NAMES = { none: 'plain', grid: 'grid', dots: 'dots', lines: 'lines', axis: 'x / y axes' };
  function setPattern(p) {
    const bg = cur().bg;
    bg.pattern = p;
    if (p === 'axis') [bg.ax, bg.ay] = toWorld(W / 2, H / 2);
    scheduleSave(); render();
    toast('Background: ' + PATTERN_NAMES[p], [], 1400);
  }
  function cycleGlass() {
    const bg = cur().bg, steps = [1, 0.8, 0.5, 0.2];
    bg.alpha = steps[(steps.indexOf(bg.alpha === undefined ? 1 : bg.alpha) + 1) % steps.length];
    scheduleSave(); render();
    toast(bg.alpha === 1 ? 'Solid board' : `See-through board: ${Math.round((1 - bg.alpha) * 100)}% of the live screen shows`, [], 1800);
  }
  const PB = {};
  function buildPagebar() {
    const mk = (id, html, tip, fn, cls) => {
      const b = el('button', 'pb' + (cls ? ' ' + cls : ''));
      b.title = tip; b.innerHTML = html;
      b.onclick = fn; pagebar.appendChild(b); PB[id] = b;
      return b;
    };
    // items marked "bo" belong to the whiteboard only; the page buttons also serve the on-screen drawing
    const psep = (cls) => pagebar.appendChild(el('div', 'pb-sep' + (cls ? ' ' + cls : '')));
    mk('boards', icon('boards') + '<span class="bname" data-notr></span>', 'All whiteboards — open, create, rename', showGallery, 'boardsbtn bo');
    psep('bo');
    BOARD_BGS.forEach((c, i) => {
      const b = mk('bg' + i, '<i></i>', BG_NAMES[i], () => setBoardBg(c), 'bgdot bo');
      b.firstChild.style.background = c;
    });
    const custom = document.createElement('input');
    custom.type = 'color'; custom.className = 'bgcustom bo'; custom.title = 'Any background colour';
    custom.oninput = () => setBoardBg(custom.value);
    pagebar.appendChild(custom);
    mk('pattern', icon('grid'), 'Background: plain / grid / dots / lines / axes', () => setPattern(PATTERNS[(PATTERNS.indexOf(cur().bg.pattern || 'none') + 1) % PATTERNS.length]), 'bo');
    mk('glass', icon('glass'), 'See-through board — the live screen stays visible behind it', cycleGlass, 'bo');
    psep('bo');
    mk('prev', icon('prev'), 'Previous page (PgUp)', () => pageStep(-1), 'mp');
    PB.label = pagebar.appendChild(el('div', 'pb-label mp'));
    mk('next', icon('next'), 'Next page (PgDn)', () => pageStep(1), 'mp');
    mk('add', icon('plus') + '<span class="addtxt">New page</span>', 'New page (Ctrl+N)', () => newPage());
    mk('del', icon('trash'), 'Delete this page (Ctrl+W)', removePage, 'mp');
    psep('bo');
    mk('zout', icon('minus'), 'Zoom out (Ctrl −)', () => zoomStepBy(1 / 1.25), 'bo');
    mk('zoom', '100%', 'Zoom — click to reset to 100% (Ctrl 0)', () => zoomToPct(100), 'bo');
    mk('zin', icon('plus'), 'Zoom in (Ctrl +)', () => zoomStepBy(1.25), 'bo');
    mk('fit', icon('region'), 'Fit everything on screen (Ctrl 9)', () => fitView(), 'bo');
    mk('map', icon('map'), 'Show / hide the small map of the whiteboard', () => MB.nav.toggle(), 'bo');
  }
  function refreshZoomLabel() {
    if (PB.zoom) { const k = cur().view.k * 100; PB.zoom.textContent = (k < 10 ? k.toFixed(1) : Math.round(k)) + '%'; }
  }
  function refreshRec() {
    if (!recPill) return;
    recPill.hidden = !S.rec;
    if (S.rec) {
      const r = S.rec, s = Math.floor(((r.pausedAt || Date.now()) - r.t0 - r.pausedTotal) / 1000);
      recPill.textContent = (r.pausedAt ? '❚❚ ' : '● ') + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    }
  }

  function refreshUI() {
    const dr = drawing();
    const t = S.tool;
    B.through.classList.toggle('active', !dr);
    B.eye.classList.toggle('on', S.inkHidden);
    B.eye.innerHTML = icon(S.inkHidden ? 'hide' : 'eye');
    for (const id of ['select', 'pan', 'pen', 'hl', 'eraser', 'text']) B[id].classList.toggle('active', dr && t === id);
    B.select.classList.toggle('active', dr && (t === 'select' || t === 'crop'));
    B.shapes.classList.toggle('active', dr && SHAPES.includes(t));
    B.shapes.innerHTML = icon(S.shapeTool);
    B.more.classList.toggle('active', dr && MORE.includes(t));
    B.more.innerHTML = icon(MORE.includes(t) ? t : 'more');
    B.more.classList.toggle('on', S.ruler.on || S.assist || !!S.fade || S.inkHidden);
    B.board.classList.toggle('active', S.surface === 'board');
    B.capture.classList.toggle('rec', !!S.rec);
    B.capture.classList.toggle('on', !!S.zoom);
    const sw = B.color.firstChild;
    sw.style.background = S.fx === 'rainbow' || S.fx === 'neon' ? 'conic-gradient(red, yellow, lime, cyan, blue, magenta, red)' : S.color;
    sw.style.boxShadow = S.fx === 'glow' || S.fx === 'neon' ? `0 0 9px 2px ${S.fx === 'neon' ? '#ff5ad2' : S.color}` : '';
    refreshRec();

    // the page bar shows on the whiteboard and while drawing on the screen; there, a single page only needs "New page"
    pagebar.hidden = !(S.surface === 'board' || (S.mode === 'draw' && !S.zoom));
    pagebar.classList.toggle('screenpages', S.surface !== 'board');
    pagebar.classList.toggle('single', S.surface !== 'board' && S.spages.length < 2);
    if (PB.label && S.surface !== 'board') PB.label.textContent = `${S.spage + 1} / ${S.spages.length}`;
    if (editorbar) {
      editorbar.hidden = !(S.surface === 'board' && S.editor);
      for (const k of ['arrow', 'rect', 'pen', 'hl', 'text', 'stamp', 'blur']) {
        if (ED[k]) ED[k].classList.toggle('active', dr && t === k);
      }
    }
    if (S.surface === 'board') {
      PB.label.textContent = `${S.page + 1} / ${S.pages.length}`;
      PB.boards.querySelector('.bname').textContent = S.boardName;
      BOARD_BGS.forEach((c, i) => PB['bg' + i].classList.toggle('active', cur().bg.color === c));
      refreshZoomLabel();
    }
    if (PB.map) PB.map.classList.toggle('on', S.cfg.board.map);
    if (MB.nav) MB.nav.refresh();
    document.body.classList.toggle('ink-hidden', S.inkHidden);
    showPointer();
    if (S.cfg.general.toolbar.dock !== 'float' && B.mini) placeDocked();
    applyInteractivity();
  }

  // F6: hide the toolbar for a clean screen while presenting or recording, and bring it back
  function toggleToolbar() {
    S.tbHidden = !S.tbHidden;
    toolbar.style.display = S.tbHidden ? 'none' : '';
    if (S.tbHidden) closeFlyouts();
    queueRects();
    if (S.tbHidden) toast('Toolbar hidden. Show it again with: ' + (hk('toolbar') || 'F6'), [], 2200);
  }
  function toggleRuler() {
    S.ruler.on = !S.ruler.on;
    if (S.ruler.on && S.mode !== 'draw') S.mode = 'draw';
    refreshUI(); requestLive();
  }
  function toggleInk() {
    S.inkHidden = !S.inkHidden;
    if (!S.inkHidden && S.inkPrev) {
      // bring back what was on screen before it was hidden
      const pv = S.inkPrev; S.inkPrev = null;
      if (pv.surface === 'board' && S.surface !== 'board') setSurface('board');
      S.mode = pv.mode === 'cursor' ? 'draw' : pv.mode;
    }
    if (S.inkHidden) {
      S.inkPrev = { surface: S.surface, mode: S.mode };
      // nothing is visible, so hand the mouse back to the desktop
      if (S.zoom) exitZoom();
      if (S.surface === 'board') setSurface('screen');
      S.mode = 'cursor'; S.sel.clear();
      toast('Everything is hidden — click the eye to bring it back', [], 2500);
    }
    refreshUI();
  }

  // ---- toasts / modal / help ------------------------------------------------
  function toast(msg, actions, ms, chip) {
    const t = el('div', 'toast');
    if (chip) { const c = el('span', 'chipdot'); c.style.background = chip; t.appendChild(c); }
    t.appendChild(el('span', '', msg));
    for (const a of actions || []) {
      const b = el('button', '', a.label);
      b.onclick = () => { t.remove(); queueRects(); a.fn(); };
      t.appendChild(b);
    }
    $('#toasts').appendChild(t);
    queueRects();
    setTimeout(() => { t.remove(); queueRects(); }, ms || 3200);
  }
  MB.toast = toast;

  function openModal(title, body) {
    $('#modalTitle').textContent = title;
    const mb = $('#modalBody'); mb.innerHTML = ''; mb.appendChild(body);
    // one dialog can take the place of another: what the first one switched off must still be switched on again at the end
    if (!S.modal) { modalReturnFocus = document.activeElement; modalInert = []; }
    $('#modal').hidden = false; S.modal = true;
    // keep the keyboard (and screen readers) inside the dialog
    for (const n of document.body.children) {
      if (n.id === 'modal' || n.id === 'toasts' || n.tagName === 'SCRIPT' || n.inert) continue;
      n.inert = true; modalInert.push(n);
    }
    applyInteractivity();
    const first = mb.querySelector('input:not([readonly]), select, textarea, button') || $('#modalClose');
    setTimeout(() => { try { first.focus({ preventScroll: true }); } catch { /* ignore */ } }, 0);
  }
  let modalReturnFocus = null, modalInert = [];
  function closeModal() {
    $('#modal').hidden = true; S.modal = false;
    for (const n of modalInert) n.inert = false;
    modalInert = [];
    applyInteractivity();
    if (modalReturnFocus && document.contains(modalReturnFocus)) { try { modalReturnFocus.focus({ preventScroll: true }); } catch { /* ignore */ } }
    modalReturnFocus = null;
  }
  $('#modal').addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const f = [...$('#modal').querySelectorAll('button, input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent !== null);
    if (!f.length) return;
    const a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { z.focus(); e.preventDefault(); }
    else if (!e.shiftKey && document.activeElement === z) { a.focus(); e.preventDefault(); }
  });
  $('#modalClose').onclick = closeModal;
  $('#modal').addEventListener('pointerdown', (e) => { if (e.target.id === 'modal') closeModal(); });

  function showHelp() {
    const d = el('div', 'help');
    const sec = (t) => d.appendChild(el('h4', '', t));
    const line = (a, k) => { const r = el('div'); r.append(el('span', '', a), el('kbd', '', k)); d.appendChild(r); };
    sec('Search');
    line('Search for any command', ['/', 'Ctrl+K', hk('search')].filter(Boolean).join('  ·  '));
    sec('Anywhere in Windows (main modes)');
    line('Draw on the screen (on / off)', hk('draw')); line('Whiteboard', hk('board'));
    line('Zoom the screen', hk('zoom')); line('Live zoom', hk('liveZoom'));
    line('Fixed zoom (the picture stays still)', hk('fixedZoom'));
    line('In zoom: closer / further · draw · leave', 'Wheel or ↑ ↓  ·  Click  ·  Right-click or Esc');
    if (S.cfg.zoom.keys) line('In live zoom: closer / further', 'Ctrl+↑  ·  Ctrl+↓');
    line('Record the screen (start / stop)', hk('record')); line('Pause / resume the recording', hk('pause'));
    line('Break timer', hk('timer')); line('Show / hide the toolbar', hk('toolbar'));
    line('Hide / show MultiBoard', hk('toggleVisible')); line('Every other shortcut', 'Settings → Hotkeys (F10)');
    sec('Screenshots');
    line('Capture a region', hk('snip') + '  ·  ' + hk('captureRegion')); line('Capture the full screen', hk('captureFull'));
    line('Capture the active window', hk('captureActive')); line('Capture a window control', hk('captureControl'));
    line('Scrolling capture', hk('captureScroll')); line('Fixed region · Freehand', hk('captureFixed') + '  ·  ' + hk('captureFreehand'));
    line('While selecting: move by one point · start / finish', '← ↑ ↓ →  ·  Enter');
    line('While selecting: rectangle, ellipse, freehand, fixed', 'R · O · P · F');
    line('Pin window · DemoType', hk('pinWindow') + '  ·  ' + hk('demoType'));
    sec('Tools (one key, inside a mode)');
    line('Pen · Highlighter · Eraser', 'P · H · E'); line('Line · Arrow · Rectangle · Ellipse', 'L · A · R · O');
    line('Select · Text · Sticky note', 'V · T · N'); line('Laser · Spotlight', 'Q · D');
    line('Clear the page · Blur', 'X · Shift+X'); line('Measure · Paint bucket · Protractor', 'M · F · G');
    line('Ruler · Hide ink · Magnifier', 'U · I · Z'); line('Hand (move around)', 'Space+drag  or  right-drag');
    line('Capture a region', 'S'); line('Back to the mouse cursor', 'C  or  Esc');
    line(keyColorsChanged() ? 'Colours of the number keys' : 'Colours: black blue red green yellow orange pink purple turquoise white', '1 2 3 4 5 6 7 8 9 0'); line('Menu of colours and tools', 'Right-click  or  the Menu key');
    line('Thicker / thinner', 'Ctrl+wheel  or  [ ]');
    line('Bigger / smaller text · text colour while typing', 'Ctrl + / Ctrl − / Ctrl+wheel  ·  Ctrl+1…0');
    sec('Select tool');
    line('Move', 'Drag the object'); line('Drag a copy', 'Ctrl+drag'); line('Resize', 'Drag a square (Shift on a corner = stretch)');
    line('Rotate', 'Drag the round knob (Shift = 15° steps)'); line('Edit a text or note', 'Double-click it');
    line('Delete · Duplicate · Select all', 'Del · Ctrl+D · Ctrl+A'); line('Recolour', 'Pick a colour or ink style');
    line('Copy · Cut · Paste', 'Ctrl+C · Ctrl+X · Ctrl+V');
    sec('While drawing');
    line('Straight line / arrow with the pen', 'Shift / Ctrl+Shift + drag'); line('Rectangle / ellipse with the pen', 'Ctrl / Tab + drag');
    line('Undo · Redo', 'Ctrl+Z · Ctrl+Y'); line('White board · Black board', 'W · K');
    line('Copy the whole picture', 'Ctrl+C with nothing selected  or  Ctrl+Shift+C');
    line('Save image · All pages · Project', 'Ctrl+S · Ctrl+Shift+S · Ctrl+Alt+S'); line('Print · Print all pages', 'Ctrl+P · Ctrl+Shift+P');
    line('All pages as one PDF', 'Ctrl+Shift+E'); line('Paste an image or text', 'Ctrl+V');
    sec('Pages (screen drawing and whiteboard)');
    line('New page · Delete page', 'Ctrl+N · Ctrl+W'); line('Next · Previous page', 'PgDn · PgUp');
    line('First · Last page', 'Home · End');
    sec('Whiteboard & zoom');
    line('Zoom in / out', 'Wheel, pinch, Ctrl + / −, Shift+↑ / ↓'); line('Zoom to 100% · Fit everything on screen', 'Ctrl+0 · Ctrl+9');
    line('Move around (the whiteboard has no end)', 'Right-drag  ·  Space+drag  ·  ← ↑ ↓ →');
    line('Move sideways', 'Shift+wheel'); line('Move by a whole window', 'Ctrl + ← ↑ ↓ →');
    line('Move the selected objects by one point (Shift = 10)', '← ↑ ↓ →');
    line('Rotate the ruler', 'Wheel over it (Shift = 15°)');
    line('Break timer: set the minutes', 'Type a number');
    const p = el('p', '', 'Pen tablets: pressure comes through Windows Ink — keep “Use Windows Ink” ticked in Wacom Tablet Properties. The eraser end of the pen erases automatically. Every shortcut that works anywhere in Windows can be changed in Settings → Hotkeys (F10).');
    d.appendChild(p);
    if (HK.failed.length) {
      const w = el('p', '', 'These shortcuts are taken by another program and are not active: ' + HK.failed.join(', '));
      w.style.color = 'var(--warn)';
      d.appendChild(w);
    }
    openModal('MultiBoard — shortcuts', d);
  }

  // ---- board files -----------------------------------------------------------
  async function saveBoardFile() {
    if (editing) commitText();
    const withScreen = S.surface === 'screen' && S.spages.some((p) => p.objects.length > 0);
    try {
      const file = await withDialog(() => api.invoke('save-board', serializeBoard(withScreen)));
      if (file) toast(withScreen ? 'Project saved — the screen drawing was added as the last page' : `Project saved: "${S.boardName}"`, [{ label: 'Show in folder', fn: () => api.invoke('show-item', file) }], 6000);
    } catch (err) { toast('Could not save the project: ' + (err.message || err), [], 8000); }
  }
  async function openBoardFile() {
    let json;
    try { json = await withDialog(() => api.invoke('open-board')); } catch (err) { toast('Could not read that file: ' + (err.message || err)); return; }
    if (json === null || json === undefined) return;
    if (!String(json).trim()) { toast('That file is empty'); return; }
    try { await createBoard(json); } catch (err) { toast('Could not open that file: ' + err.message, [], 6000); }
  }

  // ---- paste / drop ----------------------------------------------------------
  function addImage(src) {
    const im = new Image();
    im.onload = () => {
      const v = cur().view;
      let w = im.naturalWidth / dpr, h = im.naturalHeight / dpr;
      const f = Math.min(1, (W * 0.8) / v.k / w, (H * 0.8) / v.k / h);
      w *= f; h *= f;
      const [cx, cy] = toWorld(W / 2, H / 2);
      const o = { t: 'image', x: cx - w / 2, y: cy - h / 2, w, h, src };
      addObjects([o]);
      S.tool = 'select'; S.mode = 'draw'; S.sel = new Set([o]);
      refreshUI();
    };
    im.onerror = () => toast('That picture could not be read');
    im.src = src;
  }
  function readImageFile(file) {
    const fr = new FileReader();
    fr.onload = () => addImage(fr.result);
    fr.readAsDataURL(file);
  }
  document.addEventListener('paste', (e) => {
    if (editing || overlayActive()) return;
    const items = [...(e.clipboardData ? e.clipboardData.items : [])];
    const img = items.find((i) => i.type.startsWith('image/'));
    const text = e.clipboardData && e.clipboardData.getData('text/plain');
    const mk = S.clip && S.clipMark;
    if (mk && (mk.busy || (mk.text !== undefined && !img && text && text.replace(/\r/g, '') === mk.text)) && pasteSelection()) { e.preventDefault(); return; }
    if (img) {
      const file = img.getAsFile();
      e.preventDefault();
      if (!mk || !mk.px) { readImageFile(file); return; }
      createImageBitmap(file).then((bmp) => { const same = sameAsCopied(bmp); bmp.close(); if (!same || !pasteSelection()) readImageFile(file); }).catch(() => readImageFile(file));
      return;
    }
    if (text && text.trim()) {
      const [x, y] = toWorld(W / 2 - 100, H / 2 - 20);
      const clean = text.replace(/\r/g, '');
      const MAXT = 5000;
      const parts = [];
      for (let i = 0; i < clean.length;) {
        let end = Math.min(clean.length, i + MAXT);
        if (end < clean.length) {
          const cut = clean.lastIndexOf('\n', end);
          if (cut > i + MAXT / 2) end = cut + 1;
          else if (/[\ud800-\udbff]/.test(clean[end - 1])) end--; // never split a surrogate pair
        }
        parts.push(clean.slice(i, end)); i = end;
      }
      const fsz = 10 + S.sizes.text * 2;
      addObjects(parts.map((t2, i) => ({ t: 'text', x: x + i * 40, y: y + i * 40, text: t2, color: S.color, fs: fsz })));
      if (parts.length > 1) toast(`The text was long, so it was split into ${parts.length} text objects`, [], 5000);
      e.preventDefault();
    }
  });
  document.addEventListener('dragover', (e) => e.preventDefault());
  document.addEventListener('drop', (e) => {
    e.preventDefault();
    for (const f of e.dataTransfer.files) {
      if (f.type.startsWith('image/')) readImageFile(f);
      else if (/\.(mboard|json)$/i.test(f.name)) {
        f.text().then((t) => createBoard(t)).catch((err) => toast('Could not open that file: ' + err.message, [], 6000));
      } else toast('Not a picture or MultiBoard project: ' + f.name, [], 4000);
    }
  });

  // ======================================================================
  // Keyboard
  // ======================================================================
  // Inside a mode a single key does the job. Tools use the first letter of their name (like Ink2Go: P pen,
  // H highlighter, T text, E eraser, C cursor, X clear); colours sit on the number row.
  // the colours come in keyboard order, by how useful they are; white is last, on 0
  const KEY_COLOR_LIST = [
    ['1', '#000000', 'Black'], ['2', '#0a84ff', 'Blue'], ['3', '#ff3b30', 'Red'], ['4', '#34c759', 'Green'], ['5', '#ffd60a', 'Yellow'],
    ['6', '#ff9500', 'Orange'], ['7', '#ff2d92', 'Pink'], ['8', '#af52de', 'Purple'], ['9', '#32d7e0', 'Turquoise'], ['0', '#ffffff', 'White'],
  ];
  const KEY_COLORS = Object.fromEntries(KEY_COLOR_LIST);
  const FIRST_KEY_COLORS = KEY_COLOR_LIST.map((x) => x.slice());
  // black or white, whichever can be read on the colour
  function inkOn(c) {
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c);
    return m && parseInt(m[1], 16) * 0.299 + parseInt(m[2], 16) * 0.587 + parseInt(m[3], 16) * 0.114 > 160 ? '#000' : '#fff';
  }
  function setKeyColors(list) {
    KEY_COLOR_LIST.forEach((row, i) => {
      const c = list[i], known = FIRST_KEY_COLORS.find((x) => x[1] === c);
      row[1] = c; row[2] = known ? known[2] : c; KEY_COLORS[row[0]] = c;
    });
  }
  const keyColorsChanged = () => KEY_COLOR_LIST.some((x, i) => x[1] !== FIRST_KEY_COLORS[i][1]);
  // put a colour on a number key; a colour that is already on another key changes places, so none gets lost
  function setKeyColor(k, c) {
    const list = KEY_COLOR_LIST.map((x) => x[1]), i = KEY_COLOR_LIST.findIndex((x) => x[0] === k), was = list.indexOf(c);
    if (i < 0) return;
    if (was >= 0) list[was] = list[i];
    list[i] = c;
    setKeyColors(list); savePrefs();
    toast(`Key ${k} now has this colour`, [], 2200, c);
  }
  function resetKeyColors() { setKeyColors(FIRST_KEY_COLORS.map((x) => x[1])); savePrefs(); toast('The number keys have their original colours again', [], 2200); }
  const KEY_TOOLS = { p: 'pen', h: 'hl', e: 'eraser', l: 'line', a: 'arrow', r: 'rect', o: 'ellipse', t: 'text', n: 'note', v: 'select', q: 'laser', d: 'spot', m: 'measure', f: 'bucket', g: 'protractor' };

  function onKey(e) {
    if (S.timer) {
      if (document.activeElement === timerTitle) return;
      const step = (e.shiftKey ? 5 : 1) * 60000;
      if (e.key === 'Escape') closeTimer();
      else if (e.key === ' ') toggleTimerPause();
      else if (e.key === 'ArrowUp' || e.key === '+' || e.key === '=') adjustTimer(step);
      else if (e.key === 'ArrowDown' || e.key === '-') adjustTimer(-step);
      else if (/^\d$/.test(e.key) && !e.ctrlKey) typeTimer(e.key);
      e.preventDefault();
      return;
    }
    if (S.snip) {
      const sn = S.snip, st = (e.shiftKey ? 10 : 1) / dpr;
      const mv = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
      const shape = { KeyR: 'rect', KeyO: 'ellipse', KeyP: 'free', KeyF: 'fixed' }[e.code];
      if (e.key === 'Escape') closeSnip();
      else if (mv) {
        sn.x = clamp(sn.x + mv[0], 0, W); sn.y = clamp(sn.y + mv[1], 0, H);
        if (sn.drag && sn.pts) sn.pts.push([sn.x, sn.y]);
        drawSnip();
      } else if (e.key === 'Enter' || e.key === ' ') {
        if (sn.kind === 'color') pickColour();
        else if (sn.drag || S.snipShape === 'fixed') finishSnip();
        else { sn.drag = { x: sn.x, y: sn.y }; sn.pts = S.snipShape === 'free' ? [[sn.x, sn.y]] : null; drawSnip(); }
      } else if (shape && sn.kind === 'region' && !sn.drag) setSnipShape(shape);
      else return;
      e.preventDefault();
      return;
    }
    if (editing) {
      if (e.key === 'Escape' || (e.key === 'Enter' && e.ctrlKey)) { commitText(); e.preventDefault(); }
      else if (e.ctrlKey && !e.altKey) {
        // Ctrl + / Ctrl - change the text size while typing; Ctrl+1..8 change its colour (0 = white)
        const dg = /^Digit\d$/.test(e.code) ? e.code.slice(5) : '';
        if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') { textSize(1); e.preventDefault(); }
        else if (e.key === '-' || e.code === 'NumpadSubtract') { textSize(-1); e.preventDefault(); }
        else if (KEY_COLORS[dg]) { textColor(KEY_COLORS[dg]); e.preventDefault(); }
        else if (e.code === 'KeyK') { MB.x.search(); e.preventDefault(); }
      }
      return;
    }
    if (S.modal && e.key === 'Escape') { closeModal(); return; }
    if (e.target && e.target.tagName === 'INPUT') return;
    if (S.modal) return;
    if (e.isComposing) return;
    if (menuKey(e)) { e.preventDefault(); return; }
    // Letters and digits follow the physical key, so the shortcuts also work on a Hebrew keyboard layout
    let k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (/^Key[A-Z]$/.test(e.code)) k = e.code.slice(3).toLowerCase();
    else if (/^Digit\d$/.test(e.code) && !e.shiftKey) k = e.code.slice(5);
    else if (e.code === 'Slash') k = '/'; // a full stop on the Hebrew layout

    const again = e.repeat && !!glide; // a zoom or window-by-window key that is held down: one step after the other, not thirty a second
    if (e.ctrlKey || e.metaKey) {
      switch (k) {
        case 'z': e.shiftKey ? redo() : undo(); break;
        case 'y': redo(); break;
        // with something selected Ctrl+C copies it; with nothing selected it copies the whole picture (ZoomIt), Ctrl+Shift+C always does
        case 'c': if (e.shiftKey || !copySelection(false)) copyImage(); break;
        case 'x': copySelection(true); break;
        case 'v': return; // the paste event does the work
        case 's': if (e.altKey) saveBoardFile(); else if (e.shiftKey) saveAllImages(); else saveImage(); break;
        case 'e': if (!e.shiftKey) return; exportPdf(false); break;
        case 'a': selectAll(); break;
        case 'd': duplicateSelection(); break;
        case 'k': MB.x.search(); break;
        case 'p': printImage(e.shiftKey); break;
        case 'n': newPage(); break;
        case 'w': removePage(); break;
        case '=': case '+': if (viewEnabled() && !again) zoomStepBy(1.25); break;
        case '-': if (viewEnabled() && !again) zoomStepBy(0.8); break;
        case '0': if (viewEnabled()) zoomToPct(100); break;
        case '9': if (S.surface === 'board') fitView(); break;
        case 'ArrowLeft': case 'ArrowRight': case 'ArrowUp': case 'ArrowDown': if (viewEnabled() && !again) screenStep(...ARROWS[k]); break;
        default: return;
      }
      e.preventDefault();
      return;
    }
    switch (k) {
      case 'Escape':
        if (flyouts.some((f) => !f.el.hidden)) closeFlyouts();
        else if (S.tool === 'crop') setTool('select');
        else if (S.sel.size) { S.sel.clear(); requestLive(); }
        else if (S.zoom) leaveZoom();
        else if (S.editor) closeEditor(false);
        else leaveToCursor(); // from the screen drawing and from the whiteboard alike
        break;
      case 'Tab': S.tab = true; break;
      case 'ContextMenu': if (S.mode === 'draw' && MB.x.radial) MB.x.radial(S.mouse.x, S.mouse.y); break; // the menu key of the keyboard
      case ' ': if (!S.space) { S.space = true; refreshUI(); } break;
      case 'Delete': case 'Backspace': deleteSelection(); break;
      case 'F1': showHelp(); break;
      case 'F10': MB.x.showSettings(); break;
      case 'z': MB.x.toggleMagnifier(); break;
      case 'PageDown': pageStep(1); break;
      case 'PageUp': pageStep(-1); break;
      case 'Home': pageTo(0); break;
      case 'End': pageTo(Infinity); break;
      case 'ArrowUp': case 'ArrowDown': case 'ArrowLeft': case 'ArrowRight': {
        const up = k === 'ArrowUp', upDown = up || k === 'ArrowDown';
        if (S.zoom && S.zoom.nav) { if (upDown) zoomStep(up); }
        else if (S.sel.size) nudge(k, e.shiftKey);
        else if (!viewEnabled()) return;
        else if (e.shiftKey && upDown) { if (!again) zoomStepBy(up ? 1.25 : 0.8); } // the same as in Microsoft Whiteboard
        else arrowDown(k);
        break;
      }
      case '[': case '-': changeSize(-1); break;
      case ']': case '=': case '+': changeSize(1); break;
      case 'x': // X clears the page (Ink2Go); Shift+X is the blur tool
        if (!e.shiftKey) clearAll();
        else if (S.surface === 'screen' && !S.zoom) toast(BLUR_HINT);
        else setTool('blur');
        break;
      case '/': MB.x.search(); break; // find any command by name
      case 'c': leaveToCursor(); break; // back to the mouse (Ink2Go: Cursor)
      case 's': startSnip('region'); break; // capture a region of the screen
      case 'w': toggleBoard(BOARD_BGS[0]); break;
      case 'k': toggleBoard(BOARD_BGS[1]); break;
      case 'u': toggleRuler(); break;
      case 'i': toggleInk(); break;
      default:
        if (KEY_COLORS[k]) setColor(KEY_COLORS[k]);
        else if (KEY_TOOLS[k]) setTool(KEY_TOOLS[k]);
        else return;
    }
    e.preventDefault();
  }
  document.addEventListener('keydown', onKey);
  document.addEventListener('keyup', (e) => {
    if (e.key === 'Tab') S.tab = false;
    if (e.key === ' ' && S.space) { S.space = false; refreshUI(); }
    if (ARROWS[e.key]) arrowUp(e.key);
  });
  // is Ctrl really held down? (see onWheel)
  for (const n of ['keydown', 'keyup']) addEventListener(n, (e) => { S.ctrl = e.ctrlKey; }, true);
  document.addEventListener('keydown', noteHeld);
  document.addEventListener('keyup', noteHeld);
  window.addEventListener('blur', () => { S.tab = false; S.space = false; S.ctrl = false; heldArrows.clear(); arrowRun = null; noteHeld({}); });

  // ======================================================================
  // Wiring
  // ======================================================================
  live.addEventListener('pointerdown', onDown);
  live.addEventListener('pointermove', onMove);
  live.addEventListener('pointerup', onUp);
  live.addEventListener('pointercancel', onUp);
  live.addEventListener('wheel', onWheel, { passive: false });
  live.addEventListener('contextmenu', (e) => e.preventDefault());
  live.addEventListener('dblclick', (e) => {
    if (S.tool !== 'select') return;
    const [x, y] = toWorld(e.clientX, e.clientY);
    const o = topHit(x, y);
    if (o && o.t === 'text') { S.sel.clear(); startText(o.x, o.y, !!o.note, o); }
  });
  document.addEventListener('pointerdown', (e) => {
    if (!(e.target.closest && e.target.closest('.flyout, .tb, #selbar'))) closeFlyouts();
  });
  window.addEventListener('resize', resize);

  api.onCommand((name, arg) => {
    switch (name) {
      case 'draw': toggleDraw(); break;
      case 'search': MB.x.search(); break;
      case 'zoom': startZoom(); break;
      case 'board': toggleBoard(); break;
      case 'snip': startSnip('region'); break;
      case 'snip-save': startSnip('region', 'save'); break;
      case 'color-pick': startSnip('color'); break;
      case 'capture-full': captureFull(); break;
      case 'capture-repeat': captureRepeat(); break;
      case 'capture-window': captureWindow(); break;
      case 'record': toggleRecord(); break;
      case 'timer': toggleTimer(); break;
      case 'capture-fixed': startSnip('region', '', 'fixed'); break;
      case 'capture-free': startSnip('region', '', 'free'); break;
      case 'palette': MB.x.showPalette(S.color); break;
      case 'magnifier': MB.x.toggleMagnifier(); break;
      case 'ruler': toggleRuler(); break;
      case 'protractor': setTool('protractor'); break;
      case 'crosshair': setTool('measure'); break;
      case 'whiteboard': toggleBoard(BOARD_BGS[0]); break;
      case 'blackboard': toggleBoard(BOARD_BGS[1]); break;
      case 'eye': toggleInk(); break;
      case 'toolbar': toggleToolbar(); break;
      case 'spot': setTool('spot'); break;
      case 'screens': MB.x.showScreens(); break;
      case 'settings': MB.x.showSettings(); break;
      case 'pause': togglePause(); break;
      case 'livezoom': MB.x.toggleLiveZoom(); break;
      case 'fixedzoom': MB.x.toggleLiveZoom(true); break;
      case 'livezoom-view': MB.x.liveZoomView(arg); break;
      case 'livezoom-step': MB.x.liveZoomStep(arg); break;
      case 'livezoom-ended': MB.x.stopLiveZoom(); break;
      case 'capture-active': captureActive(); break;
      case 'capture-control': MB.f.captureControl(); break;
      case 'capture-scroll': startSnip('region', 'scroll', 'rect'); break;
      case 'capture-pin': startSnip('region', 'pin'); break;
      case 'capture-history': MB.f.showCaptureHistory(); break;
      case 'pin-window': togglePinWindow(); break;
      case 'record-region': startSnip('region', 'record', 'rect'); break;
      case 'webcam': MB.f.toggleWebcam(); break;
      case 'demotype': MB.f.demoType(); break;
      case 'mirror': MB.f.mirror(); break;
      case 'mirror-closed': MB.f.mirrorClosed(); break;
      case 'wc-key': MB.f.wcKey(arg); break;
      case 'scroll-cancel': MB.f.cancelScroll(); break;
      case 'record-test': { const [x, y, w, h] = String(arg).split(',').map(Number); toggleRecord(arg ? { x, y, w, h } : undefined); break; }
      case 'mirror-test': MB.f.mirror(); setTimeout(() => { const b = document.querySelector('.dtbar .primary'); if (b) b.click(); }, 900); break;
      case 'type-test': api.invoke('type-text', String(arg), 8); break;
      case 'scroll-test': { const [x, y, w, h] = String(arg).split(',').map(Number); MB.f.scrollCapture({ x, y, w, h }); break; }
    }
  });

  // colour, pen thickness and so on survive the window being closed to save memory
  let lastPrefs = '';
  function savePrefs() {
    try {
      const j = JSON.stringify({ color: S.colors.pen, hlColor: S.colors.hl, keyColors: keyColorsChanged() ? KEY_COLOR_LIST.map((x) => x[1]) : undefined, fx: S.fx, sizes: S.sizes, shapeTool: S.shapeTool, tool: S.tool, fill: S.fill, assist: S.assist, fade: S.fade, mic: S.mic, touchDraw: !!S.touchDraw });
      if (j === lastPrefs) return; // unchanged: skip the disk write
      lastPrefs = j; localStorage.setItem('prefs', j);
    } catch { /* optional */ }
  }
  function restorePrefs() {
    try {
      const p = JSON.parse(localStorage.getItem('prefs') || 'null');
      if (!p) return;
      if (typeof p.color === 'string') S.colors.pen = p.color;
      if (typeof p.hlColor === 'string') S.colors.hl = p.hlColor;
      if (Array.isArray(p.keyColors) && p.keyColors.length === KEY_COLOR_LIST.length && p.keyColors.every((c) => /^#[0-9a-f]{6}$/i.test(c))) setKeyColors(p.keyColors);
      if (typeof p.fx === 'string') S.fx = p.fx;
      if (FADES.includes(p.fade)) S.fade = p.fade;
      if (p.sizes) Object.assign(S.sizes, p.sizes);
      if (SHAPES.includes(p.shapeTool)) S.shapeTool = p.shapeTool;
      if (typeof p.tool === 'string' && p.tool !== 'protractor') S.tool = p.tool;
      S.fill = !!p.fill; S.assist = !!p.assist; S.mic = !!p.mic; S.touchDraw = !!p.touchDraw;
    } catch { /* defaults */ }
  }
  setInterval(savePrefs, 4000);

  async function init() {
    try { document.documentElement.dataset.theme = localStorage.getItem('theme') || 'dark'; } catch { /* dark */ }
    restorePrefs();
    buildToolbar();
    buildPagebar();
    buildSelbar();
    buildEditorbar();
    buildSnipBar();
    resize();
    refreshUI();
    try {
      const r = await api.invoke('settings-get');
      S.cfg = r.settings;
      HK = { hotkeys: r.settings.hotkeys, failed: r.failed, commands: r.commands };
      MB.initLang(r.settings.general.lang, r.locale);
    } catch { /* keep defaults */ }
    applyTheme();
    S.quiet = S.cfg.general.mode === 'quiet';
    S.runMode = S.cfg.general.mode === 'lite' || S.quiet ? 'lite' : 'full';
    applyToolbarLayout();
    refreshUI();
    if (HK.failed.length) toast('Shortcuts already used by another program: ' + HK.failed.join(', '), [], 8000);
    else toast(hk('search') ? `MultiBoard is ready — ${hk('draw')} to draw, ${hk('zoom')} to zoom, ${hk('search')} to find any command` : `MultiBoard is ready — ${hk('draw')} to draw, ${hk('zoom')} to zoom, F1 for all shortcuts`, [], 6000);
    if (S.cfg.general.mode === 'ask') MB.x.askMode(); else MB.x.maybeAskScreen();
    api.invoke('renderer-ready').catch(() => {});
  }

  // what the extras module (extras.js) may use
  MB.app = {
    S, api, el, icon, clamp, sleep, toast, openModal, closeModal, withDialog, setColor, setTool, cur, toWorld, replaceOne, addObjects,
    refreshUI, requestRender, requestLive, savePrefs, restorePrefs, canvasBytes, captureBytes, bmpToCanvas, encodeCanvas, saveCanvas, startSnip, applyToolbarLayout, saveCfg, queueRects,
    fixedZoom, annotateCanvas, setMode, grab, handleCapture, startDrag, showPointer, cropCanvas, closeFlyouts, applyInteractivity, hk, dims: () => ({ W, H, dpr }),
    // used by the small map (boardnav.js)
    glideTo, panBy, stopGlide, glideZoom, zoomAt, fitView, isBusy: () => !!G || !!glide,
    // used by the round menu (radial.js)
    changeSize, clearAll, undo, redo, newPage, toggleBoard, toggleToolbar, leaveToCursor, sizeKey, curSize,
    isShape: (t) => SHAPES.includes(t), keyColors: KEY_COLOR_LIST, toolKey: (t) => (Object.keys(KEY_TOOLS).find((k) => KEY_TOOLS[k] === t) || '').toUpperCase(),
    setHK: (r) => { S.cfg = r.settings; applyTheme(); HK = { hotkeys: r.settings.hotkeys, failed: r.failed, commands: HK.commands }; },
    getHK: () => HK,
    // used by the command search (palette.js)
    menuItems, inkOn, setKeyColor, resetKeyColors, keyColorsChanged,
    cmd: {
      SHAPES, SHAPE_NAMES, FX, FILTERS, BOARD_BGS, BG_NAMES, PATTERNS, PATTERN_NAMES,
      commitEdit: () => { if (editing) commitText(); },
      FADES, setFade, toggleDraw, setFx, setBoardBg, setPattern, cycleGlass, startCrop, imageOp, duplicateSelection, deleteSelection, reorderSelection, removePage, pageStep, pageTo, fitView, startTimerFor, selectAll,
      pageCount: () => (S.surface === 'board' ? S.pages.length : S.spages.length),
      zoomBy: zoomStepBy, zoomTo: zoomToPct, screenStep,
      setSize: (key, n) => { S.sizes[key] = clamp(Math.round(n), 1, 40); refreshUI(); requestLive(); toast(`${{ pen: 'Pen thickness', hl: 'Highlighter width', text: 'Text size' }[key]}: ${S.sizes[key]}`, [], 1800); },
      // the picture a picture command is meant for: the selected one, the one in the editor, or the only one on the page
      picture: () => {
        const one = S.sel.size === 1 ? S.sel.values().next().value : null, all = cur().objects.filter((o) => o.t === 'image');
        return one && one.t === 'image' ? one : S.editor ? editorImg() : all.length === 1 ? all[0] : null;
      },
      boardWith: async (fn) => { if (S.surface !== 'board') { await ensureBoardLoaded(); setSurface('board'); } fn(); },
      newBoard: async () => { await ensureBoardLoaded(); if (S.editor) closeEditor(false); await createBoard(); },
      switchBoard: async (id) => {
        await ensureBoardLoaded();
        if (S.editor) closeEditor(false);
        if (id === S.boardId) setSurface('board'); else await openBoard(id);
      },
      editorToBoard: () => { closeEditor(true); toast('Added to your whiteboard as a page'); },
    },
  };

  // ======================================================================
  // Self-test (driven by main with --selftest)
  // ======================================================================
  MB.selfTest = async function (stage) {
    const ev = (type, x, y, o) => live.dispatchEvent(new PointerEvent(type, Object.assign({ clientX: x, clientY: y, pointerId: 7, pointerType: 'mouse', button: 0, buttons: type === 'pointerup' ? 0 : 1, pressure: 0.5, bubbles: true }, o || {})));
    const drag = (pts, o) => {
      ev('pointerdown', pts[0][0], pts[0][1], Object.assign({}, o, pts[0][2] !== undefined ? { pressure: pts[0][2] } : {}));
      for (const p of pts.slice(1)) ev('pointermove', p[0], p[1], Object.assign({}, o, p[2] !== undefined ? { pressure: p[2] } : {}));
      const l = pts[pts.length - 1];
      ev('pointerup', l[0], l[1], o);
    };
    const wave = (x0, y0, len, amp, pressure) => {
      const a = [];
      for (let i = 0; i <= 80; i++) a.push([x0 + (len * i) / 80, y0 + Math.sin(i / 6) * amp, pressure ? 0.08 + 0.9 * Math.abs(Math.sin(i / 13)) : undefined]);
      return a;
    };
    document.querySelectorAll('.toast').forEach((t) => t.remove());
    const info = {};
    if (S.search && stage !== 'searchall') MB.x.search(); // left open for the screenshot by the stage before
    if (stage === 'screen') { closeModal(); S.runMode = 'full'; applyToolbarLayout(); }
    if (stage === 'shapes') {
      addPage();
      setColor('#0a84ff');
      SHAPES.forEach((sh, i) => { setTool(sh); const x = 150 + (i % 5) * 190, y = 110 + Math.floor(i / 5) * 150; drag([[x, y], [x + 70, y + 50], [x + 140, y + 100]]); });
      setColor('#ff3b30');
      setFx('glow'); setTool('stamp'); ev('pointerdown', 200, 600); ev('pointerup', 200, 600);
      setFx('rainbow'); ev('pointerdown', 270, 600); ev('pointerup', 270, 600);
      setFx('neon'); ev('pointerdown', 340, 600); ev('pointerup', 340, 600);
      setFx('');
      MB.GLYPHS.forEach((g, i) => { S.glyph = g; setTool('glyph'); ev('pointerdown', 440 + (i % 15) * 46, 580 + Math.floor(i / 15) * 50); ev('pointerup', 0, 0); });
      setTool('select'); S.sel = new Set(cur().objects.filter((o) => o.t === 'stamp')); setFx('glow'); S.sel.clear(); setFx('');
      cur().bg.pattern = 'axis'; [cur().bg.ax, cur().bg.ay] = toWorld(W / 2, H / 2);
      refreshUI(); render(); drawLive();
      info.types = cur().objects.length;
    } else if (stage === 'tools') {
      S.ruler.on = true; S.ruler.unit = 'cm'; S.ruler.x = W / 2; S.ruler.y = 720; S.ruler.a = 0;
      setTool('protractor');
      MB.x.protDown(500, 420); MB.x.protMove(760, 420); MB.x.protDown(760, 420); MB.x.protMove(680, 240); MB.x.protDown(680, 240);
      document.querySelectorAll('.toast').forEach((t) => t.remove());
      rulerMenu(900, 700);
      drawLive();
    } else if (stage === 'palette') {
      document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      S.ruler.on = false;
      MB.x.showPalette('#22b14c');
    } else if (stage === 'settings') {
      closeModal();
      await MB.x.showSettings('hotkeys');
    } else if (stage === 'keys') {
      // keyboard layout: single keys inside a mode, pages on the screen drawing, copy / cut / paste, round menu
      closeModal(); closeFlyouts();
      if (S.surface !== 'screen') setSurface('screen');
      S.spages = [newScene()]; S.spage = 0; S.screen = S.spages[0]; S.mode = 'draw'; S.zoom = null;
      const kd = (code, o) => document.dispatchEvent(new KeyboardEvent('keydown', Object.assign({ code, key: code.replace(/^Key|^Digit/, ''), bubbles: true, cancelable: true }, o || {})));
      const ok = {};
      kd('KeyP'); ok.p = S.tool === 'pen';
      kd('KeyH'); ok.h = S.tool === 'hl';
      kd('KeyE'); ok.e = S.tool === 'eraser';
      kd('KeyL'); ok.l = S.tool === 'line';
      kd('KeyA'); ok.a = S.tool === 'arrow';
      kd('KeyR'); ok.r = S.tool === 'rect';
      kd('KeyO'); ok.o = S.tool === 'ellipse';
      kd('KeyD'); ok.d = S.tool === 'spot';
      kd('Digit2'); ok.blue = S.color === '#0a84ff';
      kd('Digit8'); ok.purple = S.color === '#af52de';
      kd('Digit9'); ok.turquoise = S.color === '#32d7e0';
      kd('Digit0'); ok.white = S.color === '#ffffff';
      kd('Digit3'); ok.red = S.color === '#ff3b30';
      kd('Digit1'); ok.black = S.color === '#000000';
      setTool('pen');
      drag([[200, 200], [260, 240], [320, 200]]);
      ok.drew = cur().objects.length === 1;
      kd('KeyX'); ok.clearX = cur().objects.length === 0;
      kd('KeyZ', { ctrlKey: true }); ok.undoClear = cur().objects.length === 1;
      // pages
      kd('KeyN', { ctrlKey: true });
      ok.newPage = S.spages.length === 2 && S.spage === 1 && S.screen === S.spages[1] && S.screen.objects.length === 0;
      refreshUI(); ok.pagebarShown = !pagebar.hidden && getComputedStyle(PB.boards).display === 'none' && PB.label.textContent === '2 / 2';
      setTool('rect'); drag([[400, 300], [520, 380]]);
      ok.page2Obj = S.spages[1].objects.length === 1 && S.spages[0].objects.length === 1;
      kd('PageUp'); ok.pageUp = S.spage === 0 && S.screen === S.spages[0];
      kd('End'); ok.end = S.spage === 1;
      kd('Home'); ok.home = S.spage === 0;
      kd('PageDown'); ok.pageDown = S.spage === 1;
      // copy, cut, paste
      kd('KeyA', { ctrlKey: true }); ok.selAll = S.sel.size === 1;
      kd('KeyC', { ctrlKey: true }); ok.copied = !!S.clip && S.clip.length === 1;
      const paste = async (fill) => { const dt = new DataTransfer(); await fill(dt); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); await sleep(250); };
      ok.instantPaste = S.clipMark.busy; // still being encoded: the objects themselves are pasted
      await paste(() => {}); ok.pasted = cur().objects.length === 2;
      S.sel = new Set([cur().objects[0]]); kd('KeyC', { ctrlKey: true });
      for (let i = 0; i < 60 && S.clipMark.busy; i++) await sleep(30);
      const pic = await selectionPicture([cur().objects[0]]), asFile = async (c) => new File([await canvasBytes(c)], 'image.png', { type: 'image/png' });
      await paste(async (dt) => { dt.items.add(await asFile(pic)); }); ok.pasteOwnPicture = cur().objects.length === 3 && cur().objects[2].t === 'rect';
      { const x = pic.getContext('2d'); x.fillStyle = '#123456'; x.fillRect(0, 0, pic.width, pic.height); }
      await paste(async (dt) => { dt.items.add(await asFile(pic)); }); ok.pasteOtherPicture = cur().objects.length === 4 && cur().objects[3].t === 'image';
      cur().objects.push({ t: 'text', x: 500, y: 500, text: 'שלום\nשתי שורות', color: '#000000', fs: 30 });
      S.sel = new Set([cur().objects[4]]); kd('KeyC', { ctrlKey: true });
      for (let i = 0; i < 60 && S.clipMark.busy; i++) await sleep(30);
      ok.copyRealText = S.clipMark.text === 'שלום\nשתי שורות';
      await paste((dt) => dt.setData('text/plain', 'שלום\r\nשתי שורות')); ok.pasteOwnText = cur().objects.length === 6 && cur().objects[5].fs === 30;
      cur().objects.splice(2); S.sel = new Set([cur().objects[1]]); refreshUI();
      kd('KeyX', { ctrlKey: true }); ok.cut = cur().objects.length === 1 || cur().objects.length === 0;
      info.afterCut = cur().objects.length;
      // Ctrl+drag copies
      setTool('select'); S.sel.clear();
      const before = cur().objects.length;
      if (before) {
        const b = MB.bounds(cur().objects[0]);
        const cx = b.x, cy = b.y + b.h / 2; // on the outline: an empty rectangle is only hit on its line
        drag([[cx, cy], [cx + 60, cy + 60], [cx + 120, cy + 120]], { ctrlKey: true });
        ok.ctrlDrag = cur().objects.length === before + 1;
      }
      // delete page on a second page
      kd('KeyW', { ctrlKey: true }); ok.deletePage = S.spages.length === 1;
      // the round menu
      S.mode = 'draw'; refreshUI();
      ev('pointerdown', 700, 500, { button: 2, buttons: 2 }); ev('pointerup', 700, 500, { button: 2, buttons: 0 });
      const rm = document.querySelector('.radial');
      ok.radial = !!rm && rm.querySelectorAll('.ri').length === 26;
      if (rm) {
        const cols = rm.querySelectorAll('.ri.rc');
        cols[1].click(); ok.radialColour = S.color === '#0a84ff' && !document.querySelector('.radial');
        ev('pointerdown', 700, 500, { button: 2, buttons: 2 }); ev('pointerup', 700, 500, { button: 2, buttons: 0 });
        document.querySelector('.radial .ri.rt').click(); ok.radialTool = S.tool === 'pen' && !document.querySelector('.radial');
        ev('pointerdown', 700, 500, { button: 2, buttons: 2 }); ev('pointerup', 700, 500, { button: 2, buttons: 0 });
        const s0 = S.sizes.pen; document.querySelectorAll('.radial .rb')[1].click(); ok.radialSize = S.sizes.pen > s0;
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
        ok.radialEsc = !document.querySelector('.radial');
      }
      kd('KeyC'); ok.cursorKey = S.mode === 'cursor';
      S.mode = 'draw'; setTool('text'); startText(300, 300, false);
      const fs0 = editing.fs;
      kd('Equal', { key: '=', ctrlKey: true }); ok.textBigger = editing && editing.fs > fs0;
      kd('Minus', { key: '-', ctrlKey: true }); kd('Minus', { key: '-', ctrlKey: true }); ok.textSmaller = editing && editing.fs < fs0;
      kd('Digit2', { key: '2', ctrlKey: true }); ok.textColour = editing && editing.color === '#0a84ff';
      editing.el.dispatchEvent(new WheelEvent('wheel', { ctrlKey: true, deltaY: -100, bubbles: true, cancelable: true })); ok.textWheel = editing.fs >= fs0;
      kd('Digit0', { key: '0', ctrlKey: true }); ok.textWhite = editing.color === '#ffffff';
      commitText(); setTool('pen');
      // one page: only "New page"; the menu key opens the round menu
      S.spages.length = 1; S.spage = 0; S.screen = S.spages[0]; refreshUI();
      ok.pagebarCompact = getComputedStyle(PB.prev).display === 'none' && getComputedStyle(PB.add).display !== 'none';
      kd('ContextMenu', { key: 'ContextMenu' }); ok.menuKey = !!document.querySelector('.radial');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
      // moving through a menu with the keyboard
      B.menu.click(); kd('ArrowDown', { key: 'ArrowDown' }); kd('ArrowDown', { key: 'ArrowDown' });
      ok.menuDown = document.activeElement === document.querySelectorAll('.flyout:not([hidden]) .row')[1];
      kd('ArrowRight', { key: 'ArrowRight' }); ok.menuAcross = document.activeElement.closest('.fly-col') === document.querySelectorAll('.flyout:not([hidden]) .fly-col')[1];
      { const f = document.querySelector('.flyout:not([hidden])'); info.menuFits = [f.scrollHeight, f.clientHeight]; ok.menuNoScroll = f.scrollHeight <= f.clientHeight; }
      kd('Escape', { key: 'Escape' }); ok.menuEsc = !document.querySelector('.flyout:not([hidden])') && S.mode === 'draw';
      // exact region selection from the keyboard
      S.snip = { kind: 'region', then: 'copy', src: document.createElement('canvas'), drag: null, pts: null, x: 100, y: 100 };
      S.snip.src.width = W * dpr; S.snip.src.height = H * dpr; S.snip.sctx = S.snip.src.getContext('2d'); snipCanvas.width = W * dpr; snipCanvas.height = H * dpr;
      kd('KeyO'); ok.snipShapeKey = S.snipShape === 'ellipse'; kd('KeyR');
      kd('Enter', { key: 'Enter' }); for (let i = 0; i < 5; i++) kd('ArrowRight', { key: 'ArrowRight', shiftKey: true }); kd('ArrowDown', { key: 'ArrowDown' });
      ok.snipKeys = !!S.snip.drag && Math.abs((S.snip.x - 100) * dpr - 50) < 0.01 && Math.abs((S.snip.y - 100) * dpr - 1) < 0.01;
      kd('Escape', { key: 'Escape' }); ok.snipEsc = !S.snip;
      // break timer: a typed number is the minutes
      toggleTimer(); kd('Digit1', { key: '1' }); kd('Digit5', { key: '5' }); ok.timerDigits = timerTime.textContent === '15:00';
      kd('Escape', { key: 'Escape' }); ok.timerEsc = !S.timer;
      // Esc leaves the whiteboard, back to the mouse
      S.mode = 'draw'; setSurface('board'); kd('Escape', { key: 'Escape' }); ok.escBoard = S.surface === 'screen' && S.mode === 'cursor';
      S.mode = 'draw'; refreshUI();
      ok.pageBarAlways = !document.getElementById('pagebar').hidden;
      info.ok = ok; info.failed = Object.keys(ok).filter((k) => !ok[k]);
      S.mode = 'draw'; setTool('pen'); kd('KeyN', { ctrlKey: true }); // leave a second page and the round menu open for the screenshot
      ev('pointerdown', W / 2, H / 2, { button: 2, buttons: 2 }); ev('pointerup', W / 2, H / 2, { button: 2, buttons: 0 });
      refreshUI(); render(); drawLive();
    } else if (stage === 'search') {
      // the command search: finding (Hebrew, English, wrong keyboard, typing mistakes), numbers, running, its keys
      document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await sleep(30);
      closeModal(); closeFlyouts();
      if (S.surface !== 'screen') setSurface('screen');
      S.spages = [newScene()]; S.spage = 0; S.screen = S.spages[0]; S.mode = 'draw'; S.zoom = null; setTool('pen');
      const ok = {}, F = MB.x.search.test, want = {
        'טיימר': 'Break timer', 'yhhnr': 'Break timer', 'timer': 'Break timer', 'פקמ': 'Pen', 'timr': 'Break timer', 'טימר': 'Break timer', 'שעון': 'Break timer',
        'עט': 'Pen', 'מרקר': 'Highlighter', 'marker': 'Highlighter', 'צילום אזור': 'Capture region / shape', 'screenshot': 'Capture region / shape', 'snip': 'Capture region / shape',
        'הקלטה': 'Record the screen', 'להקליט': 'Record the screen', 'pdf': 'This page as PDF…', 'הדפסה': 'Print…', 'הדפס': 'Print…', 'print': 'Print…', 'הגדרות': 'Settings…', 'שפה': 'Settings: General', 'קיצורים': 'Shortcuts & help',
        'זרקור': 'Spotlight', 'לייזר': 'Laser pointer', 'כחול': 'Blue', 'blue': 'Blue', 'משולש': 'Triangle', 'חץ': 'Arrow', 'רקע רשת': 'Background: grid', 'משבצות': 'Background: grid', 'צירים': 'Background: x / y axes',
        'עמוד חדש': 'New page', 'דף חדש': 'New page', 'new page': 'New page', 'סרגל': 'Ruler (straight edge)', 'מצלמה': 'Webcam bubble', 'זום': 'Zoom the screen', 'zoom': 'Zoom the screen', 'חיתוך': 'Crop', 'crop': 'Crop',
        'מחק': 'Eraser', 'ביטול': 'Undo', 'undo': 'Undo', 'ctrl+s': 'Save image…', 'e': 'Eraser', 'timer 15': 'Break timer: 15 min', 'טיימר 5': 'Break timer: 5 min', 'yhhnr 5': 'Break timer: 5 min', '15': 'Break timer: 15 min', 'עובי 8': 'Pen thickness: 8', '#ff8800': 'Pen colour: #ff8800', 'גודל טקסט 12': 'Text size: 12',
        'שמירת תמונה': 'Save image…', 'שמירה תמונה': 'Save image…', 'לוחות': 'All whiteboards…', 'יציאה': 'Quit', 'מסך מלא': 'Capture full screen', 'ocr': 'Read text from the screen (OCR)', 'זכוכית': 'Magnifier', 'פתק': 'Sticky note', 'טשטוש': 'Blur / pixelate area',
      };
      info.wrong = {};
      const t0 = performance.now();
      for (const [q, label] of Object.entries(want)) { const r = F(q); if (r[0] !== label) info.wrong[q] = r.slice(0, 4); }
      info.msPerSearch = +((performance.now() - t0) / Object.keys(want).length).toFixed(2);
      ok.finds = !Object.keys(info.wrong).length;
      ok.nothing = F('qqzzxxjj').length === 0;
      const all = MB.x.search.all(); info.count = all.items.length; info.unusedWords = all.unused; info.untranslated = all.untranslated;
      ok.wordsUsed = !all.unused.length; ok.translated = !all.untranslated.length;
      const key = (k, o) => (document.querySelector('#cmdk input') || document).dispatchEvent(new KeyboardEvent('keydown', Object.assign({ key: k, code: k, bubbles: true, cancelable: true }, o || {})));
      const type = (t) => { const i = document.querySelector('#cmdk input'); i.value = t; i.dispatchEvent(new Event('input')); };
      const isOpen = () => !!document.getElementById('cmdk'), sel = () => document.querySelector('#cmdk .sel');
      key('.', { code: 'Slash' }); ok.slash = isOpen() && document.activeElement === document.querySelector('#cmdk input'); // the / key on a Hebrew layout
      ok.listsAll = document.querySelectorAll('#cmdk .row').length > 120;
      key('p', { code: 'KeyP' }); ok.noLeak = S.tool === 'pen' && isOpen();
      key('ArrowDown'); key('ArrowDown'); ok.down = sel() === document.querySelectorAll('#cmdk .row')[2];
      key('ArrowUp'); ok.up = sel() === document.querySelectorAll('#cmdk .row')[1];
      key('End', { key: 'PageDown' }); ok.pageDown = [...document.querySelectorAll('#cmdk .row')].indexOf(sel()) > 5;
      { const l = document.querySelector('.cmdk-list').getBoundingClientRect(), r = sel().getBoundingClientRect(); ok.inView = r.top >= l.top - 1 && r.bottom <= l.bottom + 1; }
      key('Escape'); ok.esc = !isOpen() && S.mode === 'draw';
      key('k', { code: 'KeyK', ctrlKey: true }); type('אליפסה'); key('Enter'); await sleep(30); ok.runTool = !isOpen() && S.tool === 'ellipse';
      key('k', { code: 'KeyK', ctrlKey: true }); ok.recent = document.querySelector('#cmdk .row').textContent.includes(MB_I18N.translate('Ellipse')) || document.querySelector('#cmdk .row').textContent.includes('Ellipse');
      type('עובי 12'); key('Enter'); await sleep(30); ok.runNumber = S.sizes.pen === 12; S.sizes.pen = 4;
      MB.x.search(); type('timer 7'); key('Enter'); await sleep(30); ok.runTimer = !!S.timer && Math.abs(S.timer.end - Date.now() - 7 * 60000) < 2000;
      MB.x.search(); ok.notOverTimer = !isOpen(); closeTimer();
      setTool('text'); startText(300, 300, false); editing.el.textContent = 'abc'; key('k', { code: 'KeyK', ctrlKey: true });
      ok.keepsText = !editing && cur().objects.length === 1 && isOpen(); key('Escape');
      setTool('pen'); MB.x.search(); type('צורות מלאות'); { const f = S.fill; key('Enter'); await sleep(60); ok.toggle = S.fill !== f && [...document.querySelectorAll('.toast')].some((x) => /: (on|פעיל|off|כבוי)$/.test(x.textContent)); S.fill = f; }
      // from mouse mode: the search takes the keyboard, and gives it back to the program underneath when it closes
      setMode('cursor'); MB.x.search(); ok.catchesKeys = document.body.classList.contains('interactive'); key('Escape'); ok.passesAgain = !document.body.classList.contains('interactive');
      MB.x.search(); type('כחול'); key('Enter'); await sleep(150); ok.colourDraws = S.mode === 'draw' && S.color === '#0a84ff';
      MB.x.search(); document.getElementById('cmdk').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); ok.clickOutside = !isOpen();
      // whiteboards by name, and a picture command
      const boards = async () => (await api.invoke('boards-list')).length, until = async (f) => { for (let i = 0; i < 60 && !f(); i++) await sleep(50); return !!f(); };
      MB.x.search(); type('לוח חדש'); key('Enter'); await until(() => S.surface === 'board'); const firstId = S.boardId, n1 = await boards();
      cur().objects.push({ t: 'text', x: 50, y: 50, text: 'first', color: '#000000', fs: 30 }); S.boardName = 'מתמטיקה כיתה ח';
      MB.x.search(); type('new whiteboard'); key('Enter'); ok.newBoard = await until(() => S.boardId !== firstId && S.surface === 'board') && (await sleep(200), await boards()) === n1 + 1;
      MB.x.search(); await sleep(250); type('מתמטיקה'); ok.boardFound = sel().textContent.includes('מתמטיקה כיתה ח'); key('Enter');
      ok.boardOpened = await until(() => S.boardId === firstId) && await until(() => cur().objects.some((o) => o.text === 'first'));
      { const c = document.createElement('canvas'); c.width = 40; c.height = 30; const x = c.getContext('2d'); x.fillStyle = '#f00'; x.fillRect(0, 0, 40, 30); cur().objects.push({ t: 'image', x: 300, y: 300, w: 40, h: 30, src: c.toDataURL() }); render(); await sleep(150);
        MB.x.search(); type('שחור לבן'); key('Enter'); ok.pictureCommand = await until(() => { const o = cur().objects.find((z) => z.t === 'image'); return o && o.src !== c.toDataURL(); }); }
      MB.x.search(); type('רקע שורות'); key('Enter'); ok.boardPattern = await until(() => cur().bg.pattern === 'lines');
      setSurface('screen'); setMode('draw');
      // the highlighter has its own colour; the number keys can be changed
      setTool('pen'); setColor('#000000'); setTool('hl'); setColor('#ffd60a'); setTool('pen'); ok.penKeeps = S.color === '#000000'; setTool('hl'); ok.hlKeeps = S.color === '#ffd60a';
      setTool('pen'); setKeyColor('3', '#123456'); document.dispatchEvent(new KeyboardEvent('keydown', { key: '3', code: 'Digit3', bubbles: true })); ok.keyColour = S.color === '#123456';
      setKeyColor('1', '#0a84ff'); ok.keySwap = KEY_COLORS['1'] === '#0a84ff' && KEY_COLORS['2'] === '#000000';
      savePrefs(); resetKeyColors(); ok.keyReset = KEY_COLORS['3'] === '#ff3b30' && !keyColorsChanged();
      setKeyColor('3', '#123456'); savePrefs(); resetKeyColors(); savePrefs();
      B.color.click(); ok.colourMenu = document.querySelectorAll('.flyout:not([hidden]) .keychips .sw').length === 10; { const f = document.querySelector('.flyout:not([hidden])'); f.querySelector('.keyrow .row').click(); setColor('#5e5ce6'); f.querySelectorAll('.keychips .sw')[6].click(); ok.colourMenuSets = KEY_COLORS['7'] === '#5e5ce6'; resetKeyColors(); savePrefs(); f.querySelector('.keyrow .row').click(); const r = f.getBoundingClientRect(); ok.colourMenuFits = f.scrollHeight <= f.clientHeight && r.bottom <= H && r.top >= 0 && !f.querySelector('.keychips').hidden; } closeFlyouts();
      document.querySelectorAll('.toast').forEach((t) => t.remove());
      info.ok = ok; info.failed = Object.keys(ok).filter((k) => !ok[k]);
      refreshUI(); render(); drawLive();
      MB.x.search(); await sleep(150); type('צילום');
    } else if (stage === 'firstboard') {
      // not part of the usual run: needs a data folder that already has a whiteboard ( --stages=firstboard )
      closeModal();
      const list = await api.invoke('boards-list'), last = list.sort((a, b) => b.updated - a.updated)[0];
      toggleBoard(BOARD_BGS[1]); await sleep(500);
      info.ok = { hadBoard: !!last, sameBoard: !!last && S.boardId === last.id, black: cur().bg.color === BOARD_BGS[1], content: cur().objects.length > 0 };
      info.failed = Object.keys(info.ok).filter((k) => !info.ok[k]);
    } else if (stage === 'searchall') {
      if (document.getElementById('cmdk')) MB.x.search();
      MB.x.search(); await sleep(150);
      info.rows = document.querySelectorAll('#cmdk .row').length;
    } else if (stage === 'newtools') {
      closeModal(); closeFlyouts();
      if (S.surface !== 'board') toggleBoard();
      S.pages = [newScene({ color: '#ffffff', pattern: 'grid' })]; S.page = 0;
      setColor('#0a84ff'); S.sizes.pen = 4;
      setTool('rect'); drag([[120, 120], [300, 220]]);
      setTool('earrow'); drag([[300, 170], [520, 330]]);
      setTool('elbow'); drag([[120, 420], [420, 560]]);
      setColor('#222222'); setTool('pen');
      drag([[640, 150], [700, 120], [780, 130], [820, 190], [790, 250], [710, 260], [650, 210], [640, 152]]);
      const c = document.createElement('canvas'); c.width = 200; c.height = 120;
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 200, 120); x.fillStyle = '#000'; x.fillRect(0, 0, 200, 6); x.fillRect(0, 114, 200, 6); x.fillRect(0, 0, 6, 120); x.fillRect(194, 0, 6, 120); x.fillRect(96, 0, 8, 120);
      cur().objects.push({ t: 'image', x: 640, y: 380, w: 200, h: 120, src: c.toDataURL() });
      await sleep(200);
      setColor('#ff9500'); setTool('bucket'); ev('pointerdown', 150, 150); ev('pointerup', 150, 150);
      setColor('#34c759'); ev('pointerdown', 720, 200); ev('pointerup', 720, 200);
      setColor('#af52de'); ev('pointerdown', 680, 440); ev('pointerup', 680, 440);
      await sleep(300);
      const objs = cur().objects;
      info.elbows = objs.filter((o) => o.t === 'elbow' || o.t === 'earrow').length;
      info.rectFilled = !!objs.find((o) => o.t === 'rect').fill;
      info.loopFilled = !!objs.find((o) => o.t === 'stroke').fillC;
      info.imgChanged = objs.find((o) => o.t === 'image').src !== c.toDataURL();
      setTool('select'); ev('pointerdown', 410, 250); ev('pointerup', 410, 250); // hit the elbow arrow
      info.elbowSelectable = S.sel.size;
      refreshUI(); render(); drawLive();
    } else if (stage === 'menus') {
      closeModal(); closeFlyouts();
      if (S.surface === 'board') toggleBoard();
      S.cfg.general.toolbar.dock = 'float'; S.runMode = 'full'; applyToolbarLayout();
      B.capture.click();
      info.lang = MB.lang;
      info.row = document.querySelector('.flyout:not([hidden]) .row span').textContent;
    } else if (stage === 'menus2') {
      closeFlyouts();
      B.menu.click();
    } else if (stage === 'dialogs') {
      closeModal();
      MB.f.demoTypeEdit();
      await sleep(120);
      info.dtModal = !$('#modal').hidden;
    } else if (stage === 'pointer') {
      // the pointer pictures, dragging that cannot get stuck, a dialog over a dialog, the zoom options
      document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); await sleep(30);
      closeModal(); closeFlyouts();
      if (S.surface !== 'screen') setSurface('screen');
      S.spages = [newScene()]; S.spage = 0; S.screen = S.spages[0]; S.mode = 'draw'; S.zoom = null; S.fx = ''; S.fill = false; S.ruler.on = false;
      const block = (e) => { if (e.isTrusted) e.stopImmediatePropagation(); }; // the real mouse may be over the window during the test
      for (const n of ['pointermove', 'pointerdown', 'pointerup']) document.addEventListener(n, block, true);
      const ok = {}, looks = {}, css = () => decodeURIComponent(live.style.cursor);
      const key = (type, k, o) => document.dispatchEvent(new KeyboardEvent(type, Object.assign({ key: k, code: k, bubbles: true, cancelable: true }, o || {})));
      key('keyup', 'Control'); setTool('pen'); setColor('#ff3b30'); // the tests before this one press keys and never let go
      for (const t of ['pen', 'hl', 'eraser', 'text', 'note', 'stamp', 'glyph', 'blur', 'measure', 'protractor', 'bucket', 'crop', ...SHAPES]) { S.tool = t; refreshUI(); looks[t] = css(); }
      ok.allPictures = Object.values(looks).every((c) => /url\(/.test(c)) && new Set(Object.values(looks)).size === Object.keys(looks).length;
      ok.rect = looks.rect.includes(ICONS.rect); ok.ellipse = looks.ellipse.includes(ICONS.ellipse); ok.line = looks.line.includes(ICONS.line); ok.arrow = looks.arrow.includes(ICONS.arrow); ok.eraser = looks.eraser.includes(ICONS.eraser);
      setTool('rect'); setColor('#34c759'); ok.colour = css().includes('#34c759');
      S.fill = true; ev('pointermove', 300, 300, { buttons: 0 }); ok.filled = css() !== looks.rect && css().includes('fill="#34c759"'); S.fill = false;
      setTool('stamp'); const n0 = S.stampN; ev('pointerdown', 300, 300); ev('pointerup', 300, 300); ok.nextNumber = S.stampN === n0 + 1 && css().includes('>' + (n0 + 1) + '</text>');
      setTool('pen'); for (let i = 0; i < 8 && !css().includes(ICONS.line); i++) { key('keydown', 'Shift', { shiftKey: true }); await sleep(180); } /* right after the start the window loses the focus once, which lets go of held keys */ ok.heldLine = css().includes(ICONS.line);
      key('keydown', 'Control', { shiftKey: true, ctrlKey: true }); await sleep(180); ok.heldArrow = css().includes(ICONS.arrow);
      key('keyup', 'Shift', {}); ok.heldNothing = css().includes(ICONS.pen);
      setTool('select'); ok.select = css() === 'default'; setTool('pan'); ok.pan = css() === 'grab'; setTool('laser'); ok.laser = css() === 'none';
      S.cfg.general.toolMark = false; setTool('rect'); ok.off = css() === 'crosshair'; S.cfg.general.toolMark = true; refreshUI();
      // a drawing whose release got lost ends by itself, and the next one starts normally
      cur().objects = []; ev('pointerdown', 200, 200); ev('pointermove', 260, 260); ev('pointermove', 400, 400, { buttons: 0 });
      ok.lostRelease = cur().objects.length === 1 && Math.abs(cur().objects[0].x2 - 260) < 1;
      drag([[500, 200], [560, 260]]); ok.nextDrawing = cur().objects.length === 2;
      // the toolbar: a release that got lost must not leave it stuck to the mouse
      S.cfg.general.toolbar.dock = 'float'; applyToolbarLayout(); placeToolbar(200, 60);
      const grip = toolbar.querySelector('.grip'), pe = (type, x, y, buttons) => grip.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 9, pointerType: 'mouse', button: 0, buttons, bubbles: true }));
      const x0 = toolbar.offsetLeft;
      pe('pointerdown', 220, 66, 1); pe('pointermove', 320, 66, 1); ok.dragMoves = toolbar.offsetLeft === x0 + 100;
      pe('pointermove', 420, 66, 0); const x1 = toolbar.offsetLeft; pe('pointermove', 520, 66, 1); ok.dragLetsGo = x1 === x0 + 100 && toolbar.offsetLeft === x1 && !endDrag;
      pe('pointerdown', 320, 66, 1); pe('pointercancel', 320, 66, 0); pe('pointermove', 720, 66, 1); ok.dragCancelled = toolbar.offsetLeft === x1;
      // while a button is held in mouse mode, every place on the screen is ours
      setMode('cursor'); await sleep(40);
      pe('pointerdown', 320, 66, 1); ok.holdsAll = lastRects === JSON.stringify(EVERYWHERE);
      pe('pointerup', 320, 66, 0); ok.holdEnds = lastRects !== JSON.stringify(EVERYWHERE);
      setMode('draw');
      // a dialog that takes the place of another one leaves nothing switched off
      openModal('one', el('div')); openModal('two', el('div')); ok.inertWhileOpen = toolbar.inert; closeModal(); ok.nothingInert = !toolbar.inert && !live.inert;
      // zoom: starting level, no animation, sharp pixels, gliding out
      const keep = S.cfg.zoom, shot = async () => createImageBitmap(new ImageData(64, 40));
      const open = async () => { S.screen.bg = { image: await shot(), w: W, h: H, sharp: !S.cfg.zoom.smooth }; S.zoom = { nav: true, k: 1, target: S.cfg.zoom.level, prevMode: 'draw' }; S.mouse.x = 300; S.mouse.y = 200; refreshUI(); zoomNav(); };
      S.cfg.zoom = { level: 3, animate: false, smooth: false, keys: true }; await open(); ok.zoomAtOnce = S.screen.view.k === 3 && css() === 'zoom-in';
      zoomStep(true); ok.zoomStep = S.screen.view.k === 3.75; leaveZoom(); ok.zoomOutAtOnce = !S.zoom && S.screen.view.k === 1;
      S.cfg.zoom = { level: 1.5, animate: true, smooth: true, keys: true }; await open(); ok.zoomGlides = S.screen.view.k > 1 && S.screen.view.k < 1.5;
      for (let i = 0; i < 100 && S.screen.view.k !== 1.5; i++) await sleep(20); ok.zoomArrives = S.screen.view.k === 1.5;
      leaveZoom(); ok.glidesOut = !!S.zoom && S.zoom.closing; for (let i = 0; i < 100 && S.zoom; i++) await sleep(20); ok.zoomClosed = !S.zoom && S.screen.view.k === 1 && !S.screen.bg;
      // fading ink: which things fade, where, and that the choice is remembered
      S.fade = 3; const last = () => cur().objects[cur().objects.length - 1], drawn = (t) => { setTool(t); ev('pointerdown', 300, 300); ev('pointermove', 360, 340); ev('pointerup', 360, 340); return last(); };
      ok.fadesInk = !!drawn('pen').fadeAt && !!drawn('arrow').fadeAt && !!drawn('stamp').fadeAt;
      setTool('text'); ev('pointerdown', 500, 300); ev('pointerup', 500, 300); editing.el.textContent = 'שלום'; commitText(); ok.fadesText = last().t === 'text' && !!last().fadeAt;
      await open(); S.zoom.nav = false; ok.fadesFrozen = !!drawn('pen').fadeAt; exitZoom();
      const first = S.screen; newPage(); drawn('pen'); for (const p of S.spages) for (const o of p.objects) if (o.fadeAt) o.fadeAt = Date.now() + 100;
      await sleep(300); ok.fadedEverywhere = !first.objects.some((o) => o.fadeAt) && !cur().objects.length; removePage();
      setFade(6); S.fade = 0; restorePrefs(); ok.fadeKept = S.fade === 6; setFade(0); setTool('pen'); ok.noFade = !drawn('pen').fadeAt;
      // fixed zoom: the frozen picture does not go along with the mouse
      S.cfg.zoom = { level: 2, animate: false, smooth: true, keys: true }; await open(); const at0 = S.screen.view.x;
      await MB.x.toggleLiveZoom(true); S.mouse.x = 700; S.mouse.y = 500; zoomNav();
      ok.fixedHolds = at0 === -300 && S.screen.view.x === -300 && S.screen.view.y === -200 && !S.zoom.nav; ok.fixedDraws = css() !== 'zoom-in';
      await MB.x.toggleLiveZoom(true); ok.fixedEnds = !S.zoom;
      S.cfg.zoom.animate = true; await MB.x.toggleLiveZoom(true); for (let i = 0; i < 100 && S.zoom && S.zoom.nav; i++) await sleep(20);
      ok.fixedFrozen = !!S.zoom && !S.zoom.nav && S.screen.view.k === 2; if (S.zoom) exitZoom();
      // fixed zoom by Windows: the small bar and the messages are inside the part that is seen
      MB.x.pretend = true; await MB.x.toggleLiveZoom(true); const lb = document.getElementById('lzbar'), part = { x: 200, y: 100, w: W / 2, h: H / 2 };
      const inside = (n) => { const r = n.getBoundingClientRect(); return r.width > 0 && r.left >= part.x && r.top >= part.y && r.right <= part.x + part.w && r.bottom <= part.y + part.h; };
      document.getElementById('toasts').textContent = ''; MB.x.liveZoomView(part); await sleep(50);
      ok.barSeen = !!lb && inside(lb); ok.messageSeen = inside(document.getElementById('toasts')); const rad = () => { const r = document.querySelector('.radial'); r.style.animation = 'none'; return r; };
      ok.menuSeen = [[W - 1, H - 1], [part.x + 2, part.y + 2], [part.x + part.w - 2, part.y + part.h - 2]].every(([x, y]) => { MB.x.radial(x, y); return inside(rad()); }); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      MB.x.search(); await sleep(60); ok.searchSeen = inside(document.querySelector('.cmdk-box')); MB.x.search(); showHelp(); await sleep(60); ok.helpSeen = inside(document.querySelector('#modal > *')); closeModal();
      info.lzbar = lb && lb.textContent; info.lzmsg = document.getElementById('toasts').textContent;
      await MB.x.toggleLiveZoom(false); ok.followsAgain = lb.isConnected && !document.body.classList.contains('lzfixed');
      await MB.x.toggleLiveZoom(true); MB.x.liveZoomView(part); await MB.x.toggleLiveZoom(true); ok.fixedOff = !lb.isConnected && !document.body.classList.contains('lzfixed');
      MB.x.pretend = false; S.mode = 'draw'; refreshUI();
      S.cfg.zoom = keep;
      for (const n of ['pointermove', 'pointerdown', 'pointerup']) document.removeEventListener(n, block, true);
      info.ok = ok; info.failed = Object.keys(ok).filter((k) => !ok[k]);
      // all of them on one sheet for the screenshot: on white, grey and black
      const sheet = el('div'); sheet.id = 'sheet'; sheet.style.cssText = 'position:fixed;inset:0;z-index:200;display:flex;flex-direction:column';
      for (const [bg, col] of [['#fff', '#0a84ff'], ['#fff', '#ffffff'], ['#777', '#ff3b30'], ['#111', '#000000'], ['#111', '#ffd60a']]) {
        const line = el('div'); line.style.cssText = 'flex:1;display:flex;flex-wrap:wrap;gap:14px;padding:10px;align-content:center;background:' + bg;
        setColor(col); S.stampN = col === '#000000' ? 12 : 3; S.fill = col === '#ffd60a';
        for (const t of ['pen', 'hl', 'eraser', 'text', 'note', 'stamp', 'glyph', 'blur', 'measure', 'protractor', 'bucket', ...SHAPES]) { S.tool = t; S.colors.hl = col; refreshUI(); const im = el('i'); im.style.cssText = 'width:32px;height:32px;background:' + live.style.cursor.replace(/\) \d+ \d+, \w+$/, ')') + ' 0 0/32px 32px no-repeat'; line.appendChild(im); }
        sheet.appendChild(line);
      }
      S.stampN = 1; S.fill = false; S.colors.hl = '#ffd60a'; setTool('pen'); setColor('#ff3b30');
      document.body.appendChild(sheet); await sleep(200);
    } else if (stage === 'canvas') {
      // the whiteboard without an end: every way to move around it, the small map, and dragging past the edge of the window
      const old = document.getElementById('sheet'); if (old) old.remove();
      closeModal(); closeFlyouts(); if (S.editor) closeEditor(false);
      S.ruler.on = false; S.fx = ''; S.fill = false; S.sizes.pen = 4;
      S.cfg.zoom = { level: 2, animate: true, smooth: true, keys: true }; S.cfg.board = { map: true, wheel: 'zoom', hint: true };
      if (S.surface === 'board') setSurface('screen');
      await ensureBoardLoaded(); // otherwise the saved board would arrive in the middle
      S.pages = [newScene({ color: '#ffffff', pattern: 'grid' })]; S.page = 0; setSurface('board');
      const ok = {}, near = (a, b, d) => Math.abs(a - b) <= (d || 1), vw = () => ({ ...cur().view }), still = async () => { for (let i = 0; i < 150 && (glide || arrowRun); i++) await sleep(10); };
      ok.hint = [...document.querySelectorAll('.toast')].some((t) => /whiteboard has no end|ללוח אין סוף/.test(t.textContent)) && !S.cfg.board.hint;
      const block = (e) => { if (e.isTrusted) e.stopImmediatePropagation(); };
      for (const n of ['pointermove', 'pointerdown', 'pointerup', 'wheel', 'keydown', 'keyup']) document.addEventListener(n, block, true);
      const key = (type, k, o) => document.dispatchEvent(new KeyboardEvent(type, Object.assign({ key: k, code: k, bubbles: true, cancelable: true }, o || {})));
      const press = (k, o) => { key('keydown', k, o); key('keyup', k, o); };
      const wheel = (x, y, o) => live.dispatchEvent(new WheelEvent('wheel', Object.assign({ clientX: x, clientY: y, bubbles: true, cancelable: true }, o)));
      const pixels = () => ctx.getImageData(0, 0, main.width, main.height).data.slice();
      const same = async () => { await sleep(60); const a = pixels(); render(); const b = pixels(); let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 100) n++; return n; }; // the seams of a partial repaint differ by a shade, never by more
      const home = () => { glide = null; Object.assign(cur().view, { x: 0, y: 0, k: 1 }); S.sel.clear(); render(); };
      setTool('pen'); setColor('#0a84ff');
      // zoom: buttons and keys glide, quick presses add up, and the point under the mouse stays where it is
      let c0 = toWorld(W / 2, H / 2); press('=', { ctrlKey: true }); press('=', { ctrlKey: true }); ok.glides = !!glide && cur().view.k < 1.5; await still();
      let c1 = toWorld(W / 2, H / 2); ok.addsUp = near(cur().view.k, 1.5625, 0.001) && near(c0[0], c1[0]) && near(c0[1], c1[1]);
      press('0', { ctrlKey: true, code: 'Digit0' }); await still(); ok.hundred = cur().view.k === 1;
      c0 = toWorld(300, 200); wheel(300, 200, { deltaY: -100, wheelDeltaY: 120 }); wheel(300, 200, { deltaY: -100, wheelDeltaY: 120 }); await still();
      c1 = toWorld(300, 200); ok.wheelZoom = near(cur().view.k, Math.exp(0.3), 0.001) && near(c0[0], c1[0]) && near(c0[1], c1[1]);
      key('keyup', 'Control'); const size = S.sizes.pen; let v = vw(); wheel(300, 200, { deltaY: -12, wheelDeltaY: 14, ctrlKey: true }); ok.pinch = cur().view.k > v.k && S.sizes.pen === size;
      key('keydown', 'Control', { ctrlKey: true }); wheel(300, 200, { deltaY: -100, wheelDeltaY: 120, ctrlKey: true }); ok.ctrlWheel = S.sizes.pen > size; S.sizes.pen = size;
      home(); wheel(300, 200, { deltaY: 100, wheelDeltaY: -120, shiftKey: true }); await still(); ok.sideways = cur().view.x === -100 && cur().view.y === 0 && cur().view.k === 1;
      home(); wheel(300, 200, { deltaX: 30, wheelDeltaX: -36, deltaY: 0 }); ok.touchpadSideways = near(cur().view.x, -30) && cur().view.y === 0;
      home(); S.cfg.board.wheel = 'move'; key('keyup', 'Control'); wheel(300, 200, { deltaY: 100, wheelDeltaY: -120 }); await still(); ok.wheelMoves = cur().view.y === -100 && cur().view.k === 1;
      key('keydown', 'Control', { ctrlKey: true }); wheel(300, 200, { deltaY: -100, wheelDeltaY: 120, ctrlKey: true }); await still(); ok.ctrlWheelZooms = cur().view.k > 1.1 && S.sizes.pen === size; key('keyup', 'Control');
      S.cfg.board.wheel = 'zoom';
      // arrow keys
      home(); key('keydown', 'ArrowRight'); await sleep(50); key('keyup', 'ArrowRight'); await still(); ok.arrowTap = near(cur().view.x, -80, 6) && cur().view.y === 0;
      home(); key('keydown', 'ArrowDown'); await sleep(450); key('keyup', 'ArrowDown'); await still(); info.held = Math.round(cur().view.y); ok.arrowHeld = cur().view.y < -150 && cur().view.x === 0; v = vw(); await sleep(60); ok.arrowStops = cur().view.y === v.y;
      home(); press('ArrowUp', { shiftKey: true }); await still(); ok.shiftArrowZooms = near(cur().view.k, 1.25, 0.001);
      home(); press('ArrowRight', { ctrlKey: true }); press('ArrowRight', { ctrlKey: true }); press('ArrowDown', { ctrlKey: true }); await still(); ok.byWindow = near(cur().view.x, -2 * W) && near(cur().view.y, -H);
      home(); setTool('rect'); drag([[300, 300], [400, 360]]); setTool('select'); S.sel = new Set([cur().objects[0]]); const undos = cur().undo.length;
      press('ArrowRight'); press('ArrowRight'); press('ArrowDown', { shiftKey: true }); let o = cur().objects[0]; ok.nudge = near(o.x1, 302, 0.01) && near(o.y1, 310, 0.01) && cur().undo.length === undos + 1 && S.sel.has(o) && cur().view.x === 0;
      undo(); ok.nudgeUndo = cur().objects[0].x1 === 300 && cur().objects[0].y1 === 300;
      // a shape drawn against the edge of the window goes on beyond it
      home(); cur().objects = []; render(); setTool('rect');
      const hold = async (x, y, ms) => { ev('pointermove', x, y); await sleep(ms); };
      ev('pointerdown', W - 300, 200); await hold(W - 200, 260, 20); await hold(W - 2, 300, 900); ev('pointermove', W - 200, 320); ev('pointerup', W - 200, 320);
      o = cur().objects[0]; v = vw(); info.pulled = Math.round(-v.x); ok.edgeShape = v.x < -100 && v.y === 0 && near(o.x1, W - 300) && near(o.x2, W - 200 - v.x); ok.edgeStops = (await sleep(80), cur().view.x === v.x);
      home(); cur().objects = []; ev('pointerdown', W - 4, 300); await hold(W - 10, 340, 500); ev('pointerup', W - 10, 340); ok.startAtEdge = cur().view.x === 0;
      // dragging a selection past the edge, on a light page and on one full of ink: the picture stays exact all the way
      const ink = (n, x0, y0, col) => { const a = []; for (let i = 0; i < n; i++) { const pts = []; for (let j = 0; j < 90; j++) pts.push(x0 + (i % 12) * 60 + Math.cos(j / 6 + i) * 24 + j * 0.4, y0 + Math.floor(i / 12) * 60 + Math.sin(j / 5) * 24, 0.5); a.push({ t: 'stroke', pts, color: col, size: 3 }); } return a; };
      for (const [name, n] of [['light', 6], ['heavy', 130]]) {
        home(); const mine = ink(n, 300, 60, '#ff3b30'), rest = ink(n, 420, 90, '#34c759'); cur().objects = [...rest, ...mine]; render(); setTool('select'); S.sel = new Set(mine);
        const f = MB.unionBounds(mine), x0 = Math.round(f.x + f.w / 2), y0 = Math.round(f.y + f.h / 2);
        ev('pointerdown', x0, y0); await hold(x0 + 60, y0 + 20, 30); const layer = !!(G && G.layer); await hold(W - 1, y0 + 40, 1300);
        const mid = cur().view.x; info[name + 'Layer'] = [layer, !!(G && G.layer)];
        ev('pointermove', W - 60, y0 + 40); ev('pointerup', W - 60, y0 + 40); await still();
        const now = MB.unionBounds(S.sel); info[name + 'Moved'] = [Math.round(-mid), Math.round(now.x - f.x)];
        ok[name + 'Edge'] = mid < -300 && near(now.x - f.x, W - 60 - x0 - cur().view.x, 1) && near(now.y - f.y, 40, 1);
        ok[name + 'Exact'] = (info[name + 'Diff'] = await same()) === 0;
      }
      ok.layerUsed = info.heavyLayer[0];
      // moving the page while things change: the shifted picture and a complete repaint are the same
      home(); for (let i = 0; i < 6; i++) { panBy(-37, 21); pushUndo(); requestDirty(paintBoxes([cur().objects[0]])); await sleep(30); } ok.shiftExact = (info.shiftDiff = await same()) === 0;
      // the text being typed stays at its place on the page
      home(); setTool('text'); ev('pointerdown', 400, 300); ev('pointerup', 400, 300); editing.el.textContent = 'שלום'; wheel(200, 200, { deltaY: -100, wheelDeltaY: 120 }); await still(); await sleep(40);
      v = vw(); let r = editing.el.getBoundingClientRect(); ok.editorFollows = near(r.left, editing.x * v.k + v.x) && near(r.top, editing.y * v.k + v.y) && near(parseFloat(editing.el.style.fontSize), editing.fs * v.k, 0.1);
      await flushSave(true); ok.savedWhileTyping = !!editing; commitText();
      // the small map
      cur().objects = [...ink(24, 200, 150, '#0a84ff'), { t: 'rect', x1: 2600, y1: 900, x2: 3300, y2: 1300, color: '#ff9500', size: 6, fill: true }, { t: 'text', x: -900, y: 1500, text: 'Hello', color: '#111111', fs: 160 }]; home(); S.tool = 'pen'; refreshUI(); await sleep(450);
      const map = document.getElementById('boardmap'), back = document.getElementById('boardback'), mr = map.getBoundingClientRect(), apart = (n) => { const q = n.getBoundingClientRect(); return n.hidden || q.right <= mr.left || q.left >= mr.right || q.bottom <= mr.top || q.top >= mr.bottom; };
      ok.mapShows = !map.hidden && mr.width > 150 && apart(toolbar) && apart(pagebar) && mr.right <= W && mr.bottom <= H;
      const mc = map.querySelector('canvas'), col = () => { const d = mc.getContext('2d').getImageData(0, 0, mc.width, mc.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 110 && d[i + 1] < 170 && d[i + 2] < 60) n++; return n; }; ok.mapHasDrawing = col() > 20;
      const me = (type, x, y, b) => map.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 11, pointerType: 'mouse', button: 0, buttons: b, bubbles: true }));
      const mb = mc.getBoundingClientRect(); me('pointerdown', mb.right - 24, mb.top + mb.height * 0.62, 1); me('pointerup', mb.right - 24, mb.top + mb.height * 0.62, 0); await still(); v = vw(); ok.mapJumps = v.x < -1000 && v.k === 1;
      const seenX = -cur().view.x; me('pointerdown', mb.right - 30, mb.top + mb.height * 0.62, 1); me('pointermove', mb.right - 60, mb.top + mb.height * 0.62, 1); me('pointermove', mb.right - 90, mb.top + mb.height * 0.62, 1); ok.mapDrags = -cur().view.x < seenX - 500; me('pointerup', mb.right - 90, mb.top + mb.height * 0.62, 0); await still();
      map.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true })); await still(); ok.mapWheel = cur().view.k < 1;
      ok.noBackWithMap = back.hidden; PB.map.click(); ok.mapHides = map.hidden && !S.cfg.board.map; home(); await sleep(40); ok.backHiddenAtHome = back.hidden;
      press('ArrowUp', { ctrlKey: true }); press('ArrowUp', { ctrlKey: true }); await still(); await sleep(60); ok.backShows = !back.hidden; back.click(); await still(); await sleep(60); ok.backWorks = back.hidden;
      home(); press('9', { ctrlKey: true, code: 'Digit9' }); await still(); const all = MB.unionBounds(cur().objects); v = vw(); ok.fitAll = all.x * v.k + v.x >= 0 && (all.x + all.w) * v.k + v.x <= W && (all.y + all.h) * v.k + v.y <= H && all.y * v.k + v.y >= 0;
      PB.map.click(); ok.mapBack = !map.hidden && S.cfg.board.map;
      S.cfg.zoom.animate = false; press('0', { ctrlKey: true, code: 'Digit0' }); ok.noAnimation = cur().view.k === 1 && !glide; S.cfg.zoom.animate = true;
      S.editor = true; refreshUI(); ok.mapOffInEditor = map.hidden; S.editor = false; refreshUI();
      setSurface('screen'); ok.mapOffOnScreen = map.hidden && back.hidden; setSurface('board');
      // drawing on a board that is still being read from the disk: nothing gets lost
      Object.assign(cur().view, { x: 100, y: 50, k: 2 }); await flushSave(); const saved = cur().objects.length; S.pages = [newScene({ color: '#ffffff', pattern: 'grid' })]; S.page = 0; boardLoading = null;
      setTool('rect'); drag([[300, 300], [400, 360]]); await ensureBoardLoaded(); o = cur().objects[saved]; v = vw(); ok.earlyInk = v.k === 2 && cur().objects.length === saved + 1 && near(o.x1 * v.k + v.x, 300) && near(o.y2 * v.k + v.y, 360); undo(); ok.earlyUndo = cur().objects.length === saved;
      fitView(); await still(); await sleep(420);
      for (const n of ['pointermove', 'pointerdown', 'pointerup', 'wheel', 'keydown', 'keyup']) document.removeEventListener(n, block, true);
      info.ok = ok; info.failed = Object.keys(ok).filter((k) => !ok[k]);
      document.querySelectorAll('.toast').forEach((t) => t.remove());
    } else if (stage === 'light') {
      const sheet = document.getElementById('sheet'); if (sheet) sheet.remove();
      closeModal(); closeFlyouts(); setMode('draw');
      const ok = {}, was = S.cfg.general.theme, shade = () => getComputedStyle(toolbar).backgroundColor;
      S.cfg.general.theme = 'dark'; applyTheme(); const dark = shade(); S.cfg.general.theme = 'light'; applyTheme(); ok.changes = shade() !== dark && document.documentElement.dataset.theme === 'light';
      // every text of the menus and of the settings can be read: contrast of at least 4.5 against its window
      const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number), lum = (c) => { const f = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return f[0] * 0.2126 + f[1] * 0.7152 + f[2] * 0.0722; };
      const over = (c, b) => { const a = c[3] === undefined ? 1 : c[3]; return [0, 1, 2].map((i) => c[i] * a + b[i] * (1 - a)); };
      const poor = (root) => {
        const bad = [];
        for (const n of root.querySelectorAll('*')) {
          if (![...n.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim()) || !n.offsetParent || n.matches('.sw, .chip, option')) continue;
          const st = []; for (let p = n; p; p = p.parentElement) st.push(rgb(getComputedStyle(p).backgroundColor));
          let b = [255, 255, 255]; for (const c of st.reverse()) b = over(c, b);
          const l1 = lum(over(rgb(getComputedStyle(n).color), b)), l2 = lum(b), k = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
          if (k < 4.5) bad.push(n.textContent.trim().slice(0, 30) + ' ' + k.toFixed(1));
        }
        return bad;
      };
      info.poor = {};
      B.menu.click(); info.poor.menu = poor(toolbar); closeFlyouts();
      B.color.click(); info.poor.colour = poor(toolbar); closeFlyouts();
      for (const tab of ['general', 'capture', 'zoom', 'board', 'file', 'hotkeys']) { await MB.x.showSettings(tab); info.poor[tab] = poor($('#modal')); closeModal(); }
      showHelp(); info.poor.help = poor($('#modal')); closeModal();
      MB.x.search(); await sleep(80); info.poor.search = poor(document.getElementById('cmdk')); key2('Escape');
      function key2(k) { document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: k, code: k, bubbles: true, cancelable: true })); }
      toggleTimer(); info.poor.timer = poor(document.getElementById('timer')); closeTimer();
      ok.readable = Object.values(info.poor).every((x) => !x.length);
      ok.searchClosed = !S.search;
      info.ok = ok; info.failed = Object.keys(ok).filter((k) => !ok[k]); info.was = was;
      await MB.x.showSettings('zoom'); await sleep(80);
    } else if (stage === 'mirror') {
      closeModal();
      await MB.f.mirror();
      await sleep(150);
      info.mirrorModal = !$('#modal').hidden;
      // also exercise new features: editor ribbon, resize dialog, SVG export, pin to screen, capture history
      closeModal();
      const tc = document.createElement('canvas'); tc.width = 200; tc.height = 120;
      const tcx = tc.getContext('2d'); tcx.fillStyle = '#0a84ff'; tcx.fillRect(0, 0, 200, 120);
      await annotateCanvas(tc);
      await sleep(150);
      info.editorVisible = !!editorbar && !editorbar.hidden;
      const eimg = editorImg();
      if (eimg) {
        MB.x.resizeImage(eimg);
        await sleep(80);
        info.resizeModal = !$('#modal').hidden;
        closeModal();
      }
      const svg = MB.sceneToSvg(cur(), W, H);
      info.svgValid = svg.startsWith('<svg ') && svg.includes('</svg>');
      MB.f.pinCanvas(tc);
      info.pinCount = document.querySelectorAll('.pinbox').length;
      document.querySelectorAll('.pinbox .pin-close').forEach((b) => b.click());
      await MB.f.showCaptureHistory();
      info.histModal = !$('#modal').hidden;
      closeModal();
      closeEditor(true);
    } else if (stage === 'hbar') {
      closeModal();
      S.cfg.general.toolbar.dock = 'top'; applyToolbarLayout();
      await sleep(60);
      B.shapes.click();
      info.horiz = toolbar.classList.contains('horiz');
    }
    if (stage === 'screen') {
      setTool('pen');
      drag(wave(160, 120, 520, 34, true), { pointerType: 'pen' });
      setFx('rainbow'); S.sizes.pen = 9;
      drag(wave(160, 220, 520, 34, true), { pointerType: 'pen' });
      setFx('glow'); setColor('#32d7e0');
      drag(wave(160, 320, 520, 34, false));
      setFx('neon');
      drag(wave(160, 420, 520, 34, true), { pointerType: 'pen' });
      setTool('rect'); drag([[760, 300], [960, 400]]);
      setFx('rainbow'); setTool('ellipse'); drag([[1000, 140], [1180, 260]]);
      setTool('text'); ev('pointerdown', 760, 440); ev('pointerup', 760, 440);
      editing.el.textContent = 'Rainbow שלום'; commitText();
      setFx(''); S.sizes.pen = 4;
      setTool('hl'); setColor('#ffd60a'); drag([[160, 520], [400, 522], [680, 518]]);
      setTool('arrow'); setColor('#34c759'); drag([[760, 140], [960, 260]]);
      setColor('#ff3b30'); setTool('stamp'); ev('pointerdown', 200, 600); ev('pointerup', 200, 600);
      setTool('spot'); S.mouse.x = 1300; S.mouse.y = 500;
      refreshUI(); render(); drawLive();
    } else if (stage === 'flyout') {
      setTool('pen');
      B.color.click();
    } else if (stage === 'board') {
      closeFlyouts();
      toggleBoard();
      S.pages = [newScene({ color: '#ffffff', pattern: 'grid' })]; S.page = 0;
      setTool('pen'); setColor('#000000');
      drag(wave(200, 160, 500, 50, true), { pointerType: 'pen' });
      setTool('note'); ev('pointerdown', 900, 200); ev('pointerup', 900, 200);
      editing.el.textContent = 'Sticky note with some longer text that should wrap'; commitText();
      setTool('eraser'); drag([[440, 100], [440, 240]]);
      setTool('rect'); setColor('#0a84ff'); drag([[250, 320], [520, 480]]);
      setTool('text'); ev('pointerdown', 620, 380); ev('pointerup', 620, 380);
      editing.el.textContent = 'Move me'; commitText();
      // a picture to exercise the image tools
      const c = document.createElement('canvas'); c.width = 240; c.height = 160;
      const x = c.getContext('2d');
      const gr = x.createLinearGradient(0, 0, 240, 160); gr.addColorStop(0, '#ff9500'); gr.addColorStop(1, '#af52de');
      x.fillStyle = gr; x.fillRect(0, 0, 240, 160); x.fillStyle = '#fff'; x.font = '40px Arial'; x.fillText('IMG', 20, 100);
      cur().objects.push({ t: 'image', x: 760, y: 420, w: 240, h: 160, src: c.toDataURL() });
      await sleep(200);
      refreshUI(); render(); drawLive();
      info.strokes = cur().objects.filter((o) => o.t === 'stroke').length;
    } else if (stage === 'select') {
      // move the text with the Select tool, then rotate the rectangle and stretch it by a side square
      setTool('select');
      const before = cur().objects.find((o) => o.t === 'text' && !o.note);
      drag([[640, 395], [660, 420], [700, 470]]);
      const after = cur().objects.find((o) => o.t === 'text' && !o.note);
      info.textMoved = [Math.round(after.x - before.x), Math.round(after.y - before.y)];
      ev('pointerdown', 250, 400); ev('pointerup', 250, 400); // click the rectangle's left edge
      let g = frameGeom(selFrame(), cur().view);
      const knob = g.hs.find((h) => h.rot).p, f = selFrame();
      drag([knob, [knob[0] + 60, knob[1] + 10], [f.cx + 120, f.cy - 120]]);
      info.rectRot = +(cur().objects.find((o) => o.t === 'rect').rot || 0).toFixed(3);
      g = frameGeom(selFrame(), cur().view);
      const side = g.hs.find((h) => h.hx === 1 && h.hy === 0).p;
      drag([side, [side[0] + 30, side[1] + 30], [side[0] + 60, side[1] + 60]]);
      const r = cur().objects.find((o) => o.t === 'rect');
      info.rectSize = [Math.round(Math.abs(r.x2 - r.x1)), Math.round(Math.abs(r.y2 - r.y1))];
      // image: select, flip + grayscale
      const im = cur().objects.find((o) => o.t === 'image');
      S.sel = new Set([im]);
      imageOp(im, 'gray');
      await sleep(250);
      render(); drawLive();
      info.selbar = !selbar.hidden;
    } else if (stage === 'gallery') {
      await flushSave();
      await showGallery();
      info.boards = (await api.invoke('boards-list')).length;
    } else if (stage === 'snip') {
      closeModal();
      S.snipShape = 'ellipse';
      await startSnip('region');
      const sd = (type, x, y) => snipCanvas.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 9, button: 0, buttons: 1, bubbles: true }));
      sd('pointerdown', 500, 250); sd('pointermove', 900, 520);
      info.snip = !!S.snip;
    }
    await sleep(120);
    return { errors: MB.errors.slice(), objects: cur().objects.map((o) => o.t), surface: S.surface, mode: S.mode, undo: cur().undo.length, info };
  };

  // start once every script (extras.js, features.js) has been read
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

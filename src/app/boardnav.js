'use strict';
// The whiteboard has no edges. This file helps to find the way on it: a small map in the corner (the drawing, and a frame for
// what the window shows now), and, when the map is switched off, a button that leads back when the drawing is out of sight.
// app.js tells it when the view moved (viewed), when the drawing changed (changed) and when the interface changed (refresh).
(function () {
  const MB = window.MB, A = MB.app, S = A.S, el = A.el;
  const MW = 184, MH = 116; // the size in the style sheet as well
  const VIEW = '#0a84ff';

  const box = el('div', 'ui'), cv = document.createElement('canvas');
  box.id = 'boardmap'; box.hidden = true;
  box.title = 'Map of the whiteboard: click or drag to go there, the wheel zooms';
  box.appendChild(cv);
  const g = cv.getContext('2d');
  const back = el('button', 'ui');
  back.id = 'boardback'; back.hidden = true;
  back.innerHTML = A.icon('map');
  back.appendChild(el('span', '', 'Back to the drawing'));
  back.onclick = () => A.fitView();
  document.body.append(box, back);

  const onBoard = () => S.surface === 'board' && !S.editor;
  const showMap = () => onBoard() && S.cfg.board.map;

  // ---- the drawing, painted small -------------------------------------------------------------
  let pic = null; // { sc, objs, n, b, k, c }: the picture of page sc; b = its bounds, k = its scale
  let timer = 0;
  function paint() {
    clearTimeout(timer); timer = 0;
    const sc = A.cur(), { dpr } = A.dims(), b = MB.unionBounds(sc.objects);
    const c = pic ? pic.c : document.createElement('canvas');
    pic = { sc, objs: sc.objects, n: sc.objects.length, b, k: 1, c };
    if (!b) { c.width = c.height = 1; return; }
    const k = (pic.k = Math.min((MW * dpr) / Math.max(b.w, 1), (MH * dpr) / Math.max(b.h, 1), 4 * dpr));
    c.width = Math.max(1, Math.ceil(b.w * k) + 4); c.height = Math.max(1, Math.ceil(b.h * k) + 4);
    const p = c.getContext('2d'), least = 1.1 * dpr; // the thinnest line that can still be seen
    p.lineCap = p.lineJoin = 'round';
    for (const o of sc.objects) {
      p.setTransform(k, 0, 0, k, 2 - b.x * k, 2 - b.y * k);
      p.globalAlpha = 1;
      if (o.t === 'stroke') {
        // far fewer points than the stroke has: at this size nobody can tell, and a page full of ink takes a few milliseconds
        const q = o.pts, step = 0.8 / k;
        let x = q[0], y = q[1];
        p.strokeStyle = o.fx === 'rainbow' || o.fx === 'neon' ? `hsl(${o.hue || 0} 90% 55%)` : o.color;
        p.globalAlpha = o.hl ? 0.4 : 1;
        p.lineWidth = Math.max(o.size, least / k);
        p.beginPath(); p.moveTo(x, y);
        for (let i = 3; i < q.length; i += 3) {
          if (Math.abs(q[i] - x) + Math.abs(q[i + 1] - y) < step && i + 3 < q.length) continue;
          x = q[i]; y = q[i + 1]; p.lineTo(x, y);
        }
        p.stroke();
      } else if (o.t === 'blur') {
        p.fillStyle = 'rgba(128,128,128,.5)';
        p.fillRect(Math.min(o.x1, o.x2), Math.min(o.y1, o.y2), Math.abs(o.x2 - o.x1), Math.abs(o.y2 - o.y1));
      } else MB.drawObj(p, o.size && o.size * k < least ? { ...o, size: least / k } : o);
    }
  }
  function changed() {
    if (!showMap() || timer) return;
    timer = setTimeout(() => { timer = 0; if (A.isBusy()) { changed(); return; } if (showMap()) { paint(); drawn = ''; draw(); } }, 350);
  }

  // ---- the map ----------------------------------------------------------------------------------
  const seen = () => { const v = A.cur().view, { W, H } = A.dims(); return { x: -v.x / v.k, y: -v.y / v.k, w: W / v.k, h: H / v.k }; };
  let fixed = null; // while the map is dragged it keeps showing the same area
  function area() {
    if (fixed) return fixed;
    const v = seen(), b = pic.b || v;
    let x0 = Math.min(v.x, b.x), y0 = Math.min(v.y, b.y), x1 = Math.max(v.x + v.w, b.x + b.w), y1 = Math.max(v.y + v.h, b.y + b.h);
    const m = Math.max(x1 - x0, y1 - y0) * 0.06; x0 -= m; y0 -= m; x1 += m; y1 += m;
    const k = Math.min(MW / (x1 - x0), MH / (y1 - y0));
    return { k, x: MW / 2 - ((x0 + x1) / 2) * k, y: MH / 2 - ((y0 + y1) / 2) * k }; // map point = world point * k + x
  }
  let drawn = '';
  function draw() {
    const sc = A.cur(), v = sc.view, { W, H, dpr } = A.dims(), bg = (sc.bg && sc.bg.color) || '#ffffff';
    const now = [v.x, v.y, v.k, W, H, dpr, bg].join();
    if (now === drawn) return;
    drawn = now;
    if (cv.width !== Math.round(MW * dpr) || cv.height !== Math.round(MH * dpr)) { cv.width = Math.round(MW * dpr); cv.height = Math.round(MH * dpr); }
    const a = area(), s = seen();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = bg; g.fillRect(0, 0, MW, MH);
    g.imageSmoothingQuality = 'high';
    if (pic.b) { const q = a.k / pic.k; g.drawImage(pic.c, pic.b.x * a.k + a.x - 2 * q, pic.b.y * a.k + a.y - 2 * q, pic.c.width * q, pic.c.height * q); }
    // what the window shows: a frame that never gets too small to see or to catch
    let w = s.w * a.k, h = s.h * a.k, x = s.x * a.k + a.x, y = s.y * a.k + a.y;
    if (w < 10) { x -= (10 - w) / 2; w = 10; }
    if (h < 8) { y -= (8 - h) / 2; h = 8; }
    g.fillStyle = MB.isDark(bg) ? 'rgba(0,0,0,.35)' : 'rgba(0,0,30,.1)';
    g.beginPath(); g.rect(0, 0, MW, MH); g.rect(x, y, w, h); g.fill('evenodd');
    g.strokeStyle = VIEW; g.lineWidth = 2; g.strokeRect(x, y, w, h);
  }

  // press: go there (or take hold of the frame); drag: the window follows; wheel: zoom
  box.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !pic) return;
    e.preventDefault();
    const r = cv.getBoundingClientRect(), a = area(), s = seen(), { W, H } = A.dims();
    const at = (ev) => [(ev.clientX - r.left - a.x) / a.k, (ev.clientY - r.top - a.y) / a.k];
    const view = (cx, cy) => { const k = A.cur().view.k; return { x: W / 2 - cx * k, y: H / 2 - cy * k, k }; };
    let [x, y] = at(e), dx = 0, dy = 0;
    if (x > s.x && x < s.x + s.w && y > s.y && y < s.y + s.h) { dx = s.x + s.w / 2 - x; dy = s.y + s.h / 2 - y; } // the frame stays under the pointer
    else A.glideTo(view(x, y), 220);
    fixed = a;
    A.startDrag(box, e, (ev) => {
      const [mx, my] = at(ev);
      if (Math.hypot(mx - x, my - y) * a.k < 1) return;
      x = mx; y = my; A.stopGlide();
      const v = A.cur().view, to = view(x + dx, y + dy);
      A.panBy(to.x - v.x, to.y - v.y);
    }, () => { fixed = null; drawn = ''; draw(); });
  });
  box.addEventListener('wheel', (e) => {
    e.preventDefault(); e.stopPropagation();
    const { W, H } = A.dims();
    A.glideZoom(W / 2, H / 2, Math.exp(-e.deltaY * 0.0015), 130);
  }, { passive: false });
  box.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---- where the map stands: the first corner that is free ------------------------------------------
  function place() {
    const { W, H } = A.dims(), rect = (id) => { const n = document.getElementById(id); return n && !n.hidden && n.offsetWidth ? n.getBoundingClientRect() : null; };
    const bar = rect('pagebar'), low = bar ? H - bar.top + 10 : 16, w = MW + 10, h = MH + 10, others = ['toolbar', 'pagebar', 'webcam'].map(rect).filter(Boolean);
    back.style.bottom = low + 'px';
    const free = (x, y) => others.every((r) => x + w + 6 < r.left || r.right + 6 < x || y + h + 6 < r.top || r.bottom + 6 < y);
    const spots = [[W - w - 14, H - h - 16], [14, H - h - 16], [W - w - 14, H - h - low], [14, H - h - low], [W - w - 14, 70], [14, 70]];
    const [x, y] = spots.find((p) => free(...p)) || spots[2];
    box.style.left = x + 'px'; box.style.top = y + 'px';
  }

  // ---- called by app.js --------------------------------------------------------------------------
  // after every repaint; does nothing unless the view, the page or the number of objects is another one now
  let lostKey = '';
  function viewed() {
    if (!onBoard()) return;
    const sc = A.cur();
    if (showMap()) {
      if (!pic || pic.sc !== sc) { paint(); drawn = ''; } else if (pic.objs !== sc.objects || pic.n !== sc.objects.length) changed();
      draw();
      return;
    }
    const v = sc.view, key = [v.x, v.y, v.k, sc.objects.length, S.page].join();
    if (key === lostKey) return;
    lostKey = key;
    back.hidden = !sc.objects.length || !lost(sc);
  }
  function lost(sc) {
    const s = seen();
    for (const o of sc.objects) { const b = MB.bounds(o); if (b.x < s.x + s.w && b.x + b.w > s.x && b.y < s.y + s.h && b.y + b.h > s.y) return false; }
    return true;
  }
  function refresh() {
    box.hidden = !showMap();
    if (box.hidden) { if (pic) { pic.c.width = pic.c.height = 1; pic = null; } drawn = ''; } else back.hidden = true;
    if (!onBoard()) { back.hidden = true; return; }
    lostKey = '';
    place(); viewed();
  }
  function toggle() { S.cfg.board.map = !S.cfg.board.map; A.saveCfg(); A.refreshUI(); }
  MB.nav = { viewed, changed, refresh, place, toggle };
})();

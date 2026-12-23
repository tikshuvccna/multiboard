'use strict';
// Window-control capture, scrolling capture, webcam bubble, DemoType and DemoMirror.
(function () {
  const MB = window.MB, A = MB.app, S = A.S, api = A.api, el = A.el, clamp = A.clamp, sleep = A.sleep;
  const F = (MB.f = {});
  const btn = (label, fn, cls) => { const b = el('button', cls || 'btn', label); b.onclick = fn; return b; };
  const clearToasts = () => document.querySelectorAll('.toast').forEach((t) => t.remove());
  const hold = (on) => { S.hold = Math.max(0, (S.hold || 0) + (on ? 1 : -1)); A.applyInteractivity(); };

  // ======================================================================
  // Capture one control or window: hover, then Enter (↑ picks the larger area)
  // ======================================================================
  let wc = null;
  function wcShow(r) {
    if (!wc || !r) return;
    wc.rect = r;
    const b = wc.box;
    b.style.left = r.x + 'px'; b.style.top = r.y + 'px'; b.style.width = r.w + 'px'; b.style.height = r.h + 'px';
    const d = A.dims();
    b.firstChild.textContent = `${[r.type, r.name].filter(Boolean).join(' · ').slice(0, 60)}  ${Math.round(r.w * d.dpr)} × ${Math.round(r.h * d.dpr)}`;
  }
  async function wcPoll() {
    const me = wc;
    if (!me || me.busy) return;
    me.busy = true;
    try {
      const p = await api.invoke('cursor-pos');
      if (me.locked && Math.hypot(p.x - me.lockAt.x, p.y - me.lockAt.y) < 4) return;
      me.locked = false;
      const r = await api.invoke('wc-at');
      if (wc === me && r) wcShow(r);
    } catch { /* keep looking */ } finally { me.busy = false; }
  }
  function wcEnd() {
    if (!wc) return;
    clearInterval(wc.iv);
    wc.box.remove();
    wc = null;
    api.invoke('wc-stop').catch(() => {});
    hold(false);
  }
  F.captureControl = async () => {
    if (wc) { wcEnd(); return; }
    A.closeFlyouts();
    try { await api.invoke('wc-start'); } catch (err) { A.toast('Window-control capture could not start: ' + (err.message || err)); return; }
    const box = el('div'); box.id = 'wcbox'; box.appendChild(el('span'));
    document.body.appendChild(box);
    wc = { box, rect: null, busy: false, locked: false, lockAt: null, iv: setInterval(wcPoll, 90) };
    hold(true);
    A.toast('Move over a window or control — Enter captures it, ↑ picks the larger area, Esc cancels', [], 7000);
  };
  F.wcKey = async (k) => {
    if (!wc) return;
    if (k === 'esc') { wcEnd(); clearToasts(); return; }
    if (k === 'up') {
      try {
        const r = await api.invoke('wc-up');
        if (wc && r) { wc.locked = true; wc.lockAt = await api.invoke('cursor-pos'); wcShow(r); }
      } catch { /* nothing above */ }
      return;
    }
    if (k === 'enter' && wc.rect) {
      const r = wc.rect;
      wcEnd(); clearToasts();
      await A.sleep(60);
      const src = A.bmpToCanvas(await A.grab(false, true));
      A.handleCapture(A.cropCanvas(src, r));
    }
  };

  // ======================================================================
  // Scrolling capture: scrolls the area under the cursor and stitches the pictures
  // ======================================================================
  const rowHashes = (c) => {
    const w = c.width, h = c.height;
    const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    const hs = new Int32Array(h), info = new Uint8Array(h);
    const step = Math.max(1, Math.floor(w / 200));
    for (let y = 0; y < h; y++) {
      let hash = 17, lo = 255, hi = 0;
      for (let x = 0; x < w; x += step) {
        const i = (y * w + x) * 4, g = (d[i] * 3 + d[i + 1] * 6 + d[i + 2]) / 10;
        hash = (Math.imul(hash, 31) + (g >> 3)) | 0;
        if (g < lo) lo = g; if (g > hi) hi = g;
      }
      hs[y] = hash; info[y] = hi - lo > 24 ? 1 : 0; // plain rows say nothing about how far we scrolled
    }
    return { hs, info };
  };
  // how many pixels did the content move up between two pictures (0 = not at all, -1 = cannot tell)
  function findShift(a, b, h) {
    let same = 0;
    for (let i = 0; i < h; i++) if (a.hs[i] === b.hs[i]) same++;
    if (same >= h * 0.995) return 0;
    let best = -1, bestScore = 0;
    for (let s = 1; s < h - 10; s++) {
      let hit = 0, seen = 0;
      for (let i = 0; i + s < h; i++) {
        if (!b.info[i]) continue;
        seen++;
        if (a.hs[i + s] === b.hs[i]) hit++;
      }
      if (seen >= 10 && hit >= 10 && hit >= seen * 0.8 && hit > bestScore) { best = s; bestScore = hit; }
    }
    return best;
  }
  let scrollAbort = false;
  F.cancelScroll = () => { scrollAbort = true; };
  F.scrollCapture = async (rect) => {
    scrollAbort = false;
    hold(true);
    clearToasts();
    const d = A.dims();
    const shot = async () => {
      const full = A.bmpToCanvas(await A.grab(true));
      return A.cropCanvas(full, rect);
    };
    const parts = [];
    let total = 0, ok = true, note = '';
    try {
      await api.invoke('scroll-esc', true).catch(() => {});
      await sleep(250);
      await api.invoke('helper-warm');
      let prev = await shot();
      let ph = rowHashes(prev);
      const h = prev.height;
      parts.push({ c: prev, from: 0, to: h });
      total = h;
      const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
      let notches = 3, pxPerNotch = 0, fails = 0;
      for (let n = 0; n < 80 && total < 30000 && !scrollAbort; n++) {
        await api.invoke('scroll-step', cx, cy, notches, 1);
        await sleep(480);
        if (scrollAbort) break;
        const cur = await shot();
        const ch = rowHashes(cur);
        const s = findShift(ph, ch, h);
        if (s === 0) break; // nothing moved: the end
        if (s < 0) {
          // lost the overlap (scrolled too far): go back and take smaller steps
          await api.invoke('scroll-step', cx, cy, notches, -1);
          await sleep(480);
          if (++fails > 3 || notches === 1) { ok = false; note = 'The picture could not be matched while scrolling.'; break; }
          notches = Math.max(1, Math.floor(notches / 2));
          prev = await shot(); ph = rowHashes(prev);
          continue;
        }
        parts.push({ c: cur, from: h - s, to: h });
        total += s;
        pxPerNotch = s / notches;
        notches = clamp(Math.floor((h * 0.6) / Math.max(1, pxPerNotch)), 1, 40);
        prev = cur; ph = ch;
      }
    } catch (err) { ok = false; note = String(err.message || err); } finally {
      api.invoke('scroll-esc', false).catch(() => {});
    }
    hold(false);
    if (parts.length < 2 && !ok) { A.toast('Scrolling capture failed: ' + note, [], 6000); return; }
    const out = document.createElement('canvas');
    out.width = parts[0].c.width; out.height = total;
    const x = out.getContext('2d');
    let y = 0;
    for (const p of parts) {
      x.drawImage(p.c, 0, p.from, p.c.width, p.to - p.from, 0, y, p.c.width, p.to - p.from);
      y += p.to - p.from;
    }
    if (!ok) A.toast(note + ' Kept what was captured.', [], 5000);
    A.handleCapture(out);
    if (parts.length < 2) A.toast('The area did not scroll — is it the part that scrolls?', [], 5000);
  };

  // ======================================================================
  // Webcam bubble (it lives in this window, so it is in recordings too)
  // ======================================================================
  let cam = null;
  const SIZES = { S: 130, M: 190, L: 280 };
  function camLayout() {
    if (!cam) return;
    const { W, H } = A.dims();
    const s = cam.size;
    cam.box.style.width = s + 'px';
    cam.box.style.height = (cam.shape === 'circle' ? s : Math.round(s * 0.75)) + 'px';
    cam.box.style.borderRadius = cam.shape === 'circle' ? '50%' : cam.shape === 'round' ? '18px' : '4px';
    cam.box.firstChild.style.transform = cam.mirror ? 'scaleX(-1)' : 'none';
    cam.x = clamp(cam.x, 0, W - s); cam.y = clamp(cam.y, 0, H - cam.box.offsetHeight);
    cam.box.style.left = cam.x + 'px'; cam.box.style.top = cam.y + 'px';
    A.queueRects();
  }
  F.toggleWebcam = async () => {
    if (cam) { cam.stream.getTracks().forEach((t) => t.stop()); cam.box.remove(); cam = null; A.queueRects(); return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: false }); } catch (err) {
      A.toast('No camera available: ' + (err.message || err)); return;
    }
    const { W, H } = A.dims();
    const box = el('div', 'ui hitui'); box.id = 'webcam';
    const v = document.createElement('video'); v.srcObject = stream; v.muted = true; v.autoplay = true;
    box.appendChild(v);
    document.body.appendChild(box);
    cam = { stream, box, size: SIZES.M, shape: 'circle', mirror: true, x: W - SIZES.M - 30, y: H - SIZES.M - 30 };
    try { Object.assign(cam, JSON.parse(localStorage.getItem('webcam') || '{}'), { stream, box }); } catch { /* defaults */ }
    const save = () => { try { localStorage.setItem('webcam', JSON.stringify({ size: cam.size, shape: cam.shape, mirror: cam.mirror, x: cam.x, y: cam.y })); } catch { /* optional */ } };
    camLayout();
    box.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      box.setPointerCapture(e.pointerId);
      const ox = e.clientX - cam.x, oy = e.clientY - cam.y;
      const mv = (ev) => { cam.x = ev.clientX - ox; cam.y = ev.clientY - oy; camLayout(); };
      const up = () => { box.removeEventListener('pointermove', mv); box.removeEventListener('pointerup', up); save(); };
      box.addEventListener('pointermove', mv); box.addEventListener('pointerup', up);
    });
    box.addEventListener('wheel', (e) => { e.preventDefault(); cam.size = clamp(cam.size * (e.deltaY < 0 ? 1.08 : 0.93), 90, 520); camLayout(); save(); }, { passive: false });
    box.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const set = (k, v) => () => { cam[k] = v; camLayout(); save(); };
      MB.x.menuAt(e.clientX, e.clientY, [
        { label: 'Small', fn: set('size', SIZES.S), check: cam.size === SIZES.S }, { label: 'Medium', fn: set('size', SIZES.M), check: cam.size === SIZES.M }, { label: 'Large', fn: set('size', SIZES.L), check: cam.size === SIZES.L },
        '-',
        { label: 'Circle', fn: set('shape', 'circle'), check: cam.shape === 'circle' }, { label: 'Rounded', fn: set('shape', 'round'), check: cam.shape === 'round' }, { label: 'Square', fn: set('shape', 'square'), check: cam.shape === 'square' },
        '-',
        { label: 'Mirror the picture', fn: () => { cam.mirror = !cam.mirror; camLayout(); save(); }, check: cam.mirror },
        { label: 'Turn the webcam off', fn: () => F.toggleWebcam() },
      ]);
    });
    A.toast('Webcam is on — drag it, scroll to resize, right-click for options', [], 4500);
  };

  // ======================================================================
  // A frame around the area being recorded (drawn just outside it, so it is not in the film)
  // ======================================================================
  let recFrame = null;
  F.showRecFrame = (r) => {
    F.hideRecFrame();
    if (!r) return;
    recFrame = el('div'); recFrame.id = 'recframe';
    Object.assign(recFrame.style, { left: r.x - 3 + 'px', top: r.y - 3 + 'px', width: r.w + 6 + 'px', height: r.h + 6 + 'px' });
    document.body.appendChild(recFrame);
  };
  F.hideRecFrame = () => { if (recFrame) { recFrame.remove(); recFrame = null; } };

  // ======================================================================
  // DemoType: type prepared text into whatever program has the focus
  // ======================================================================
  const DT = { text: '', pos: 0, speed: 18 };
  try { Object.assign(DT, JSON.parse(localStorage.getItem('demotype') || '{}')); } catch { /* fresh */ }
  const dtParts = () => DT.text.split(/^[ \t]*\[end\][ \t]*\r?$/m).map((p) => p.replace(/^\r?\n+|\s+$/g, '')).filter((p) => p.length);
  const dtSave = () => { try { localStorage.setItem('demotype', JSON.stringify(DT)); } catch { /* optional */ } };
  F.demoTypeEdit = () => {
    const w = el('div', 'dtbox');
    w.appendChild(el('p', 'dim', 'Write or paste the text. Put [end] on a line of its own to split it into parts: every press of the DemoType key types the next part into the program that has the focus.'));
    const ta = document.createElement('textarea');
    ta.value = DT.text; ta.spellcheck = false; ta.dir = 'ltr'; ta.rows = 14;
    const status = el('p', 'dim');
    const upd = () => { const n = dtParts().length; status.textContent = n ? `${n} part${n > 1 ? 's' : ''} — next to type: part ${Math.min(DT.pos, n - 1) + 1}` : 'No text yet.'; };
    ta.oninput = () => { DT.text = ta.value; DT.pos = 0; dtSave(); upd(); };
    const sp = el('label', 'formrow'), rng = document.createElement('input'), val = el('span', 'dim');
    rng.type = 'range'; rng.min = 0; rng.max = 120; rng.value = DT.speed;
    const shw = () => { val.textContent = rng.value === '0' ? 'instant' : rng.value + ' ms per key'; };
    rng.oninput = () => { DT.speed = +rng.value; shw(); dtSave(); };
    shw(); sp.append(el('span', 'lab', 'Typing speed'), rng, val);
    const file = document.createElement('input'); file.type = 'file'; file.accept = '.txt,.md,.js,.py,.html,.css,.json,.cs,.java,.cpp,.c,.sh,.ps1,.rs,.go'; file.hidden = true;
    file.onchange = async () => { if (file.files[0]) { ta.value = await file.files[0].text(); ta.oninput(); } };
    const bar = el('div', 'dtbar');
    bar.append(
      btn('Load a file…', () => file.click()),
      btn('Start from the beginning', () => { DT.pos = 0; dtSave(); upd(); }),
      btn('Done', () => A.closeModal(), 'btn primary'),
    );
    w.append(ta, sp, status, bar, file);
    A.openModal('DemoType', w);
    upd();
  };
  let typing = false;
  F.demoType = async () => {
    const parts = dtParts();
    if (!parts.length) { F.demoTypeEdit(); return; }
    if (typing) return;
    if (DT.pos >= parts.length) DT.pos = 0;
    const text = parts[DT.pos];
    typing = true;
    try {
      // while drawing, the overlay has the keyboard; hand it back to the program underneath first
      if (S.surface === 'screen' && S.mode === 'draw') { A.setMode('cursor'); await sleep(300); }
      await api.invoke('type-text', text, DT.speed);
      DT.pos++; dtSave();
      A.toast(DT.pos >= parts.length ? 'Typed the last part — the next press starts again' : `Typed part ${DT.pos} of ${parts.length}`, [{ label: 'Edit…', fn: F.demoTypeEdit }], 2600);
    } catch (err) { A.toast('DemoType failed: ' + (err.message || err)); } finally { typing = false; }
  };

  // ======================================================================
  // Pin to screen: floating always-on-top screenshots (drag, scroll to resize, right-click for menu)
  // ======================================================================
  const pins = [];
  function removePin(p) {
    const i = pins.indexOf(p);
    if (i >= 0) pins.splice(i, 1);
    p.box.remove();
    A.queueRects();
  }
  F.pinCanvas = (canvas, rect) => {
    const { W, H, dpr } = A.dims();
    const natW = Math.max(20, Math.round(canvas.width / dpr)), natH = Math.max(20, Math.round(canvas.height / dpr));
    const initScale = Math.min(1, (W * 0.75) / natW, (H * 0.75) / natH);
    const w0 = Math.round(natW * initScale), h0 = Math.round(natH * initScale);
    const box = el('div', 'ui hitui pinbox');
    const im = document.createElement('img');
    im.src = canvas.toDataURL('image/png');
    im.draggable = false;
    const closeBtn = el('button', 'pin-close', '✕');
    closeBtn.title = 'Close pin';
    box.append(im, closeBtn);
    document.body.appendChild(box);
    const p = {
      box, canvas, natW, natH, scale: initScale, opacity: 1,
      x: rect ? clamp(rect.x, 4, Math.max(4, W - w0 - 4)) : Math.round((W - w0) / 2),
      y: rect ? clamp(rect.y, 4, Math.max(4, H - h0 - 4)) : Math.round((H - h0) / 2),
    };
    const layout = () => {
      const dims = A.dims();
      const cw = Math.round(p.natW * p.scale), ch = Math.round(p.natH * p.scale);
      p.x = clamp(p.x, 4 - cw + 40, dims.W - 40);
      p.y = clamp(p.y, 4 - ch + 40, dims.H - 40);
      box.style.left = p.x + 'px'; box.style.top = p.y + 'px';
      box.style.width = cw + 'px'; box.style.height = ch + 'px';
      box.style.opacity = String(p.opacity);
      A.queueRects();
    };
    closeBtn.onclick = (e) => { e.stopPropagation(); removePin(p); };
    box.addEventListener('dblclick', (e) => { e.stopPropagation(); removePin(p); });
    box.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target === closeBtn) return;
      e.stopPropagation();
      box.setPointerCapture(e.pointerId);
      const ox = e.clientX - p.x, oy = e.clientY - p.y;
      const mv = (ev) => { p.x = ev.clientX - ox; p.y = ev.clientY - oy; layout(); };
      const up = () => { box.removeEventListener('pointermove', mv); box.removeEventListener('pointerup', up); };
      box.addEventListener('pointermove', mv); box.addEventListener('pointerup', up);
    });
    box.addEventListener('wheel', (e) => {
      e.preventDefault(); e.stopPropagation();
      const f = e.deltaY < 0 ? 1.08 : 0.92;
      p.scale = clamp(p.scale * f, 0.2, 4);
      layout();
    }, { passive: false });
    box.addEventListener('contextmenu', (e) => {
      e.preventDefault(); e.stopPropagation();
      const setOp = (v) => () => { p.opacity = v; layout(); };
      const items = [
        { label: 'Opacity 100%', fn: setOp(1), check: p.opacity === 1 },
        { label: 'Opacity 80%', fn: setOp(0.8), check: p.opacity === 0.8 },
        { label: 'Opacity 50%', fn: setOp(0.5), check: p.opacity === 0.5 },
        '-',
        { label: 'Copy image', fn: async () => { await api.invoke('copy-image', await A.canvasBytes(p.canvas)); A.toast('Copied to clipboard'); } },
        { label: 'Save image…', fn: () => A.saveCanvas(p.canvas) },
        '-',
        { label: 'Close pin', fn: () => removePin(p) },
      ];
      if (pins.length > 1) items.push({ label: 'Close all pins', fn: () => { while (pins.length) removePin(pins[0]); } });
      MB.x.menuAt(e.clientX, e.clientY, items);
    });
    pins.push(p);
    layout();
    A.toast('Pinned on screen — drag to move, scroll to resize, right-click for options', [], 4000);
  };
  F.pinImageObj = (o) => {
    const im = MB.getImg(o.src);
    if (!im.complete || !im.naturalWidth) return;
    const c = document.createElement('canvas');
    c.width = im.naturalWidth; c.height = im.naturalHeight;
    c.getContext('2d').drawImage(im, 0, 0);
    F.pinCanvas(c);
  };

  // ======================================================================
  // Recent captures history (last 20 screenshots saved on disk)
  // ======================================================================
  F.recordCaptureHistory = async (canvas) => {
    if (A.S.cfg.capture.history === false) return;
    try {
      const k = Math.min(1, 320 / Math.max(1, canvas.width), 200 / Math.max(1, canvas.height));
      const t = document.createElement('canvas');
      t.width = Math.max(1, Math.round(canvas.width * k)); t.height = Math.max(1, Math.round(canvas.height * k));
      t.getContext('2d').drawImage(canvas, 0, 0, t.width, t.height);
      const bytes = await A.captureBytes(canvas);
      await api.invoke('capture-save-hist', bytes, { w: canvas.width, h: canvas.height, thumb: t.toDataURL('image/jpeg', 0.72) });
    } catch { /* non-fatal */ }
  };
  async function loadHistCanvas(id) {
    const buf = await api.invoke('capture-read-hist', id);
    if (!buf) { A.toast('That capture is no longer available'); return null; }
    return A.bmpToCanvas(await createImageBitmap(new Blob([buf], { type: 'image/png' })));
  }
  F.showCaptureHistory = async () => {
    A.closeFlyouts();
    const list = await api.invoke('captures-list');
    const wrap = el('div');
    if (!list.length) {
      wrap.appendChild(el('p', 'dim', 'No recent captures yet.'));
      A.openModal('Recent captures', wrap);
      return;
    }
    const top = el('div', 'formrow right');
    top.appendChild(btn('Clear all', async () => {
      await api.invoke('captures-clear');
      A.closeModal();
      A.toast('Capture history cleared. Pictures already added to a whiteboard are not affected.', [], 5000);
    }, 'btn small'));
    wrap.appendChild(top);
    const grid = el('div', 'wingrid');
    for (const item of list) {
      const card = el('div', 'wincard');
      const im = document.createElement('img');
      if (item.thumb) im.src = item.thumb;
      im.title = 'Click to edit';
      im.onclick = async () => { const c = await loadHistCanvas(item.id); if (c) { A.closeModal(); A.annotateCanvas(c); } };
      const meta = el('div', 'cardfoot');
      meta.append(el('span', '', `${item.w} × ${item.h}`), el('span', '', new Date(item.time).toLocaleTimeString()));
      const acts = el('div', 'hist-acts');
      const act = (label, fn) => btn(label, async () => { const c = await loadHistCanvas(item.id); if (c) fn(c); }, 'btn small');
      acts.append(
        act('Copy', async (c) => { await api.invoke('copy-image', await A.canvasBytes(c)); A.toast('Copied to clipboard'); }),
        act('Edit', (c) => { A.closeModal(); A.annotateCanvas(c); }),
        act('Pin', (c) => { A.closeModal(); F.pinCanvas(c); }),
        act('Save…', (c) => { A.closeModal(); A.saveCanvas(c); }),
        act('OCR', (c) => { A.closeModal(); MB.x.ocr(c); }),
        btn('✕', async () => { await api.invoke('capture-delete-hist', item.id); card.remove(); }, 'btn small'),
      );
      card.append(im, meta, acts);
      grid.appendChild(card);
    }
    wrap.appendChild(grid);
    A.openModal('Recent captures', wrap);
  };

  // ======================================================================
  // Free memory when idle: with nothing on screen, close the drawing window until it is needed
  // ======================================================================
  let quietSince = 0;
  // what is keeping the window awake (empty = nothing)
  F.busy = () => {
    const tb = document.getElementById('toolbar');
    const st = MB.x && MB.x.state ? MB.x.state() : {};
    const why = [];
    if (tb && !tb.hidden) why.push('toolbar'); if (S.mode !== 'cursor') why.push('mode'); if (S.surface !== 'screen') why.push('board');
    if (S.zoom) why.push('zoom'); if (S.rec) why.push('recording'); if (S.timer) why.push('timer'); if (S.snip) why.push('capture');
    if (S.modal || S.search) why.push('dialog'); if (S.dialog) why.push('filedialog'); if (S.hold > 0) why.push('hold'); if (S.spages.some((p) => p.objects.length)) why.push('ink');
    if (cam) why.push('webcam'); if (pins.length) why.push('pin'); if (wc) why.push('control'); if (typing) why.push('typing'); if (st.liveZoom) why.push('livezoom'); if (st.magnifier) why.push('magnifier');
    if (document.querySelector('.toast')) why.push('toast');
    return why;
  };
  setInterval(() => {
    const g = S.cfg.general;
    if (!g.sleepWhenIdle && !S.quiet) { quietSince = 0; return; }
    if (F.busy().length) { quietSince = 0; return; }
    if (!quietSince) { quietSince = Date.now(); return; }
    if (Date.now() - quietSince >= Math.max(5, g.sleepAfter || 60) * 1000) { A.savePrefs(); api.invoke('sleep-window'); }
  }, 2500);

  // ======================================================================
  // DemoMirror: show one monitor, full screen, on another (projector, second screen)
  // ======================================================================
  let mirroring = false;
  F.mirrorClosed = () => { mirroring = false; A.toast('DemoMirror stopped'); };
  F.mirror = async () => {
    if (mirroring) { await api.invoke('mirror-stop'); mirroring = false; A.toast('DemoMirror stopped'); return; }
    let list = [];
    try { list = await api.invoke('displays'); } catch { /* none */ }
    if (list.length < 2) { A.toast('DemoMirror needs two screens — only one is connected'); return; }
    const w = el('div', 'dtbox');
    w.appendChild(el('p', 'dim', 'Shows everything on the first screen — including what you draw — full screen on the second one. Press Esc on the second screen, or use the DemoMirror key again, to stop.'));
    const cur = list.find((d) => d.current) || list[0], other = list.find((d) => d.id !== cur.id);
    const mk = (label, def) => {
      const l = el('label', 'formrow'), s = document.createElement('select');
      for (const d of list) { const o = el('option', '', `Screen ${d.n} — ${d.w} × ${d.h}${d.primary ? ' (main)' : ''}`); o.value = d.id; s.appendChild(o); }
      s.value = String(def.id);
      l.append(el('span', 'lab', label), s); w.appendChild(l);
      return s;
    };
    const from = mk('Show this screen', cur), to = mk('on this screen', other);
    const fl = el('label', 'formrow'), fit = document.createElement('select');
    for (const [v, t] of [['fit', 'Fit the whole screen (black bars if needed)'], ['fill', 'Fill the screen (crop the edges)']]) { const o = el('option', '', t); o.value = v; fit.appendChild(o); }
    fl.append(el('span', 'lab', 'Size'), fit); w.appendChild(fl);
    const bar = el('div', 'dtbar');
    bar.append(btn('Start', async () => {
      try {
        await api.invoke('mirror-start', +from.value, +to.value, fit.value);
        mirroring = true; A.closeModal();
        A.toast('DemoMirror is on', [{ label: 'Stop', fn: F.mirror }], 4000);
      } catch (err) { A.toast(String(err.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); }
    }, 'btn primary'), btn('Cancel', () => A.closeModal()));
    w.appendChild(bar);
    A.openModal('DemoMirror', w);
  };
})();

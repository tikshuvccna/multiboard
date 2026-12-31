'use strict';
// Everything around the drawing surface: settings, colour palette, magnifier,
// protractor, text recognition, picture stamps, screen chooser, picture adjustments.
(function () {
  const MB = window.MB, A = MB.app, S = A.S, api = A.api, el = A.el, clamp = A.clamp;
  const X = (MB.x = {});
  const TAU = Math.PI * 2;
  const btn = (label, fn, cls) => { const b = el('button', cls || 'btn', label); b.onclick = fn; return b; };

  // ---- small pop-up menu at a point ----------------------------------------------
  let ctxMenu = null;
  const closeCtx = () => { if (ctxMenu) { ctxMenu.remove(); ctxMenu = null; A.queueRects(); } };
  X.menuAt = (x, y, items) => {
    closeCtx();
    const m = el('div', 'flyout ctxmenu ui hitui');
    for (const it of items) {
      if (it === '-') { m.appendChild(el('div', 'fly-sep')); continue; }
      const b = el('button', 'row');
      b.appendChild(el('span', '', it.label));
      if (it.check !== undefined) b.appendChild(el('span', 'check', it.check ? '✓' : ''));
      b.onclick = () => { closeCtx(); it.fn(); };
      m.appendChild(b);
    }
    m.addEventListener('pointerdown', (e) => e.stopPropagation());
    document.body.appendChild(m);
    const { W, H } = A.dims();
    m.style.left = clamp(x, 6, W - m.offsetWidth - 6) + 'px';
    m.style.top = clamp(y, 6, H - m.offsetHeight - 6) + 'px';
    // the click that opened the menu is still travelling up to the document
    setTimeout(() => { ctxMenu = m; }, 0);
    A.queueRects();
  };
  document.addEventListener('pointerdown', closeCtx);

  // ---- protractor: corner point, first arm, second arm ----------------------------
  let P = null;
  X.protDown = (x, y) => {
    if (!P || P.stage === 3) P = { c: [x, y], a: [x, y], b: null, stage: 1 };
    else if (P.stage === 1) { P.a = [x, y]; P.b = [x, y]; P.stage = 2; }
    else { P.b = [x, y]; P.stage = 3; }
    A.requestLive();
  };
  X.protMove = (x, y) => {
    if (!P || P.stage === 3) return;
    if (P.stage === 1) P.a = [x, y]; else P.b = [x, y];
    A.requestLive();
  };
  X.drawLive = (c) => {
    if (S.tool !== 'protractor' || !P) return;
    const [cx, cy] = P.c;
    const line = (p) => { c.moveTo(cx, cy); c.lineTo(p[0], p[1]); };
    for (const [col, w] of [['#000', 4], ['#ffd60a', 2]]) {
      c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round';
      c.beginPath(); line(P.a); if (P.b) line(P.b); c.stroke();
    }
    c.fillStyle = '#ffd60a'; c.beginPath(); c.arc(cx, cy, 4, 0, TAU); c.fill();
    if (!P.b) return;
    const a1 = Math.atan2(P.a[1] - cy, P.a[0] - cx), a2 = Math.atan2(P.b[1] - cy, P.b[0] - cx);
    const diff = (a2 - a1 + TAU) % TAU, small = Math.min(diff, TAU - diff);
    const r = Math.min(60, Math.hypot(P.a[0] - cx, P.a[1] - cy) * 0.6, Math.hypot(P.b[0] - cx, P.b[1] - cy) * 0.6);
    c.strokeStyle = '#ffd60a'; c.lineWidth = 2; c.fillStyle = 'rgba(255,214,10,.22)';
    c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, r, a1, a2, diff > Math.PI); c.closePath(); c.fill(); c.stroke();
    const mid = a1 + (diff > Math.PI ? -(TAU - diff) / 2 : diff / 2);
    const text = `${((small * 180) / Math.PI).toFixed(1)}°   (${(360 - (small * 180) / Math.PI).toFixed(1)}°)`;
    c.font = '600 14px "Segoe UI", Arial';
    const tw = c.measureText(text).width + 16;
    const lx = cx + Math.cos(mid) * (r + 26) - tw / 2, ly = cy + Math.sin(mid) * (r + 26) - 13;
    c.fillStyle = 'rgba(20,20,24,.92)'; c.beginPath(); c.roundRect(lx, ly, tw, 26, 6); c.fill();
    c.fillStyle = '#fff'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(text, lx + 8, ly + 13.5);
  };

  // ---- capture sound -----------------------------------------------------------
  let audio = null;
  X.click = () => {
    try {
      audio = audio || new AudioContext();
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = 1400; g.gain.setValueAtTime(0.12, audio.currentTime); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.09);
      o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.1);
    } catch { /* no sound device */ }
  };

  // ---- live magnifier ------------------------------------------------------------
  let mag = null;
  X.toggleMagnifier = async () => {
    if (mag) { stopMag(); return; }
    let stream, src;
    try {
      src = await api.invoke('source-id');
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: src.id, minWidth: src.width, maxWidth: src.width, minHeight: src.height, maxHeight: src.height, maxFrameRate: 30 } },
      });
    } catch (err) { A.toast('The magnifier could not start: ' + (err.message || err)); return; }
    const video = document.createElement('video');
    video.srcObject = stream; video.muted = true;
    await video.play();

    const box = el('div', 'ui hitui');
    box.id = 'mag';
    const head = el('div', 'mag-head');
    const zl = el('span', 'mag-zoom');
    const rng = document.createElement('input');
    rng.type = 'range'; rng.min = 2; rng.max = 20; rng.value = S.cfg.capture.loupeZoom || 6;
    const close = el('button', '', '✕');
    close.onclick = stopMag;
    head.append(el('b', '', 'Magnifier'), zl, rng, close);
    const cv = document.createElement('canvas');
    const size = 300, { dpr } = A.dims();
    cv.width = cv.height = Math.round(size * dpr);
    const info = el('div', 'mag-info');
    box.append(head, cv, info);
    document.body.appendChild(box);
    const c = cv.getContext('2d', { willReadFrequently: true });
    rng.oninput = () => { zl.textContent = rng.value + ' ×'; };
    rng.oninput();
    head.addEventListener('pointerdown', (e) => {
      if (e.target !== head && e.target.tagName !== 'B') return;
      if (e.button !== 0) return;
      const r = box.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top, { W, H } = A.dims();
      // some of the title always stays on the screen, to drag it back with
      A.startDrag(head, e, (ev) => { box.style.left = clamp(ev.clientX - ox, 60 - r.width, W - 60) + 'px'; box.style.top = clamp(ev.clientY - oy, 0, H - 30) + 'px'; box.style.right = 'auto'; A.queueRects(); });
    });
    mag = { stream, box };
    A.queueRects();

    const tick = async () => {
      if (!mag) return;
      try {
        const pos = await api.invoke('cursor-pos');
        const { W, H } = A.dims(), vw = video.videoWidth, vh = video.videoHeight;
        if (vw && mag) {
          const zoom = +rng.value, cw = cv.width, n = cw / zoom;
          const px = Math.floor((src.ox + (pos.x / W) * src.fw) * vw), py = Math.floor((src.oy + (pos.y / H) * src.fh) * vh);
          c.fillStyle = '#000'; c.fillRect(0, 0, cw, cw);
          c.imageSmoothingEnabled = false;
          c.drawImage(video, px - n / 2 + 0.5, py - n / 2 + 0.5, n, n, 0, 0, cw, cw);
          const d = c.getImageData(cw >> 1, cw >> 1, 1, 1).data;
          if (S.cfg.capture.loupeGrid && zoom >= 6) {
            c.strokeStyle = 'rgba(0,0,0,.2)'; c.lineWidth = 1; c.beginPath();
            const off = (cw / 2 - zoom / 2) % zoom;
            for (let g = off; g < cw; g += zoom) { c.moveTo(Math.round(g) + 0.5, 0); c.lineTo(Math.round(g) + 0.5, cw); c.moveTo(0, Math.round(g) + 0.5); c.lineTo(cw, Math.round(g) + 0.5); }
            c.stroke();
          }
          c.strokeStyle = '#ff3b30'; c.lineWidth = 1.5; c.strokeRect(cw / 2 - zoom / 2, cw / 2 - zoom / 2, zoom, zoom);
          const hex = '#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
          info.innerHTML = '';
          const chip = el('i'); chip.style.background = hex;
          info.append(chip, el('span', '', `${hex}   ·   ${px}, ${py}`));
        }
      } catch { /* window is closing */ }
      if (mag) requestAnimationFrame(tick);
    };
    tick();
  };
  function stopMag() {
    if (!mag) return;
    mag.stream.getTracks().forEach((t) => t.stop());
    mag.box.remove();
    mag = null;
    A.queueRects();
  }

  // ---- text recognition ---------------------------------------------------------
  X.ocr = async (canvas) => {
    A.toast('Reading the text…', [], 1600);
    let c = canvas;
    if (c.width < 1400 && c.height < 1400) {
      // small text reads much better when the picture is enlarged first
      const f = Math.min(3, 2800 / Math.max(c.width, c.height));
      c = document.createElement('canvas');
      c.width = Math.round(canvas.width * f); c.height = Math.round(canvas.height * f);
      const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      x.imageSmoothingQuality = 'high'; x.drawImage(canvas, 0, 0, c.width, c.height);
    }
    let res;
    try { res = await api.invoke('ocr', await A.canvasBytes(c)); } catch (err) { A.toast('Text recognition failed: ' + (err.message || err), [], 6000); return; }
    res = (res || []).filter((r) => r.text && r.text.trim());
    const body = el('div', 'ocrbox');
    if (!res.length) {
      body.appendChild(el('p', '', 'No text was found in that area.'));
    } else {
      const ta = document.createElement('textarea');
      ta.dir = 'auto'; ta.value = res[0].text; ta.spellcheck = false;
      const bar = el('div', 'formrow');
      if (res.length > 1) {
        const sel = document.createElement('select');
        res.forEach((r, i) => { const o = el('option', '', r.lang); o.value = i; sel.appendChild(o); });
        sel.onchange = () => { ta.value = res[+sel.value].text; };
        bar.append(el('span', '', 'Language'), sel);
      } else bar.appendChild(el('span', 'dim', 'Recognised as ' + res[0].lang));
      bar.appendChild(btn('Copy', () => { api.invoke('copy-text', ta.value); A.toast('Text copied'); }, 'btn primary'));
      body.append(ta, bar);
      api.invoke('copy-text', res[0].text);
    }
    body.appendChild(el('p', 'dim', 'Uses the text recognition built into Windows. More languages (Hebrew, for example) appear after adding them in Windows Settings → Time & Language → Language.'));
    A.openModal(res.length ? 'Text found — copied to the clipboard' : 'Read text', body);
  };
  const imageCanvas = (o) => {
    const im = MB.getImg(o.src), c = document.createElement('canvas');
    c.width = im.naturalWidth; c.height = im.naturalHeight;
    c.getContext('2d').drawImage(im, 0, 0);
    return c;
  };
  X.ocrImage = (o) => X.ocr(imageCanvas(o));

  // ---- colour palette with every code format ---------------------------------------
  const hexRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const rgbHex = (r, g, b) => '#' + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  function rgbHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    let h = 0, s = 0;
    if (d) {
      s = d / (1 - Math.abs(2 * l - 1));
      h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h = (h * 60 + 360) % 360;
    }
    return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
  }
  function hslRgb(h, s, l) {
    s /= 100; l /= 100;
    const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return [f(0) * 255, f(8) * 255, f(4) * 255];
  }
  const mix = (hex, to, t) => { const a = hexRgb(hex), b = hexRgb(to); return rgbHex(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t); };
  const THEME = ['#000000', '#ffffff', '#880015', '#ed1c24', '#ff7f27', '#fff200', '#22b14c', '#00a2e8', '#3f48cc', '#a349a4'];
  const STANDARD = ['#c00000', '#ff0000', '#ffc000', '#ffff00', '#92d050', '#00b050', '#00b0f0', '#0070c0', '#002060', '#7030a0'];
  const FORMATS = {
    'HTML  #RRGGBB': (r, g, b) => rgbHex(r, g, b).toUpperCase(),
    'html  #rrggbb': (r, g, b) => rgbHex(r, g, b),
    'RGB()': (r, g, b) => `rgb(${r}, ${g}, ${b})`,
    'HSL()': (r, g, b) => { const h = rgbHsl(r, g, b); return `hsl(${h[0]}, ${h[1]}%, ${h[2]}%)`; },
    'C++  0x00BBGGRR': (r, g, b) => '0x00' + rgbHex(b, g, r).slice(1).toUpperCase(),
    'Delphi  $00BBGGRR': (r, g, b) => '$00' + rgbHex(b, g, r).slice(1).toUpperCase(),
    'Decimal  R G B': (r, g, b) => `${r} ${g} ${b}`,
  };
  X.showPalette = (start) => {
    let col = /^#[0-9a-f]{6}$/i.test(start || '') ? start.toLowerCase() : '#22b14c';
    const body = el('div', 'pal');
    const left = el('div', 'pal-left'), right = el('div', 'pal-right');
    const grid = (title, colors, cls) => {
      left.appendChild(el('div', 'fly-label', title));
      const g = el('div', 'pal-grid ' + (cls || ''));
      for (const c of colors) { const b = el('button'); b.style.background = c; b.title = c.toUpperCase(); b.onclick = () => set(c); g.appendChild(b); }
      left.appendChild(g);
    };
    grid('Theme colours', THEME);
    const shades = [];
    for (const t of [0.8, 0.6, 0.4]) for (const c of THEME) shades.push(c === '#ffffff' ? mix(c, '#000000', (1 - t) * 0.35) : c === '#000000' ? mix(c, '#ffffff', t * 0.75) : mix(c, '#ffffff', t));
    for (const t of [0.25, 0.5]) for (const c of THEME) shades.push(c === '#000000' ? mix(c, '#ffffff', 0.25 - t * 0.3) : mix(c, '#000000', c === '#ffffff' ? t * 0.9 : t));
    grid('', shades, 'tight');
    grid('Standard colours', STANDARD);

    const big = document.createElement('input');
    big.type = 'color'; big.className = 'pal-big'; big.title = 'Click to open the full colour chooser';
    big.oninput = () => set(big.value);
    const fields = el('div', 'pal-fields');
    const F = {};
    for (const [k, max] of [['H', 360], ['S', 100], ['L', 100], ['R', 255], ['G', 255], ['B', 255]]) {
      const inp = document.createElement('input');
      inp.type = 'number'; inp.min = 0; inp.max = max;
      inp.oninput = () => {
        const v = (x) => clamp(+F[x].value || 0, 0, +F[x].max);
        if ('HSL'.includes(k)) set(rgbHex(...hslRgb(v('H'), v('S'), v('L'))), k);
        else set(rgbHex(v('R'), v('G'), v('B')), k);
      };
      F[k] = inp;
      const l = el('label', '', k + ' ');
      l.appendChild(inp); fields.appendChild(l);
    }
    const hexIn = document.createElement('input');
    hexIn.className = 'pal-hex'; hexIn.maxLength = 7; hexIn.spellcheck = false;
    hexIn.oninput = () => { let v = hexIn.value.trim(); if (v[0] !== '#') v = '#' + v; if (/^#[0-9a-f]{6}$/i.test(v)) set(v.toLowerCase(), 'hex'); };
    const hl = el('label', 'wide', '# ');
    hl.appendChild(hexIn); fields.appendChild(hl);
    right.append(big, fields);
    body.append(left, right);

    const foot = el('div', 'formrow pal-foot');
    const fmt = document.createElement('select');
    for (const k of Object.keys(FORMATS)) { const o = el('option', '', k); o.value = k; fmt.appendChild(o); }
    try { const last = localStorage.getItem('palFmt'); if (FORMATS[last]) fmt.value = last; } catch { /* optional */ }
    const out = document.createElement('input');
    out.readOnly = true; out.className = 'pal-out';
    out.setAttribute('aria-label', 'Colour code'); fmt.setAttribute('aria-label', 'Colour format');
    fmt.onchange = () => { try { localStorage.setItem('palFmt', fmt.value); } catch { /* optional */ } set(col); };
    foot.append(
      btn('Pick from screen', () => { A.closeModal(); A.startSnip('color'); }),
      fmt, out,
      btn('Copy', () => { api.invoke('copy-text', out.value); A.toast('Copied ' + out.value, [], 1800, col); }),
      btn('Use as pen colour', () => { A.setColor(col); A.closeModal(); }, 'btn primary')
    );
    const wrap = el('div');
    wrap.append(body, foot);

    function set(c, from) {
      col = c;
      const [r, g, b] = hexRgb(c), hsl = rgbHsl(r, g, b);
      big.value = c;
      if (from !== 'hex') hexIn.value = c.slice(1).toUpperCase();
      const vals = { H: hsl[0], S: hsl[1], L: hsl[2], R: r, G: g, B: b };
      // while the user types in H, S or L, leave those three alone (rounding would fight the typing)
      const typingHsl = !!from && 'HSL'.includes(from);
      for (const k of Object.keys(F)) if (k !== from && !(typingHsl && 'HSL'.includes(k))) F[k].value = vals[k];
      out.value = FORMATS[fmt.value](r, g, b);
    }
    set(col);
    A.openModal('Colour palette', wrap);
  };

  // ---- picture stamps ------------------------------------------------------------
  X.showStamps = () => {
    const body = el('div');
    body.appendChild(el('div', 'fly-label', 'Numbered steps'));
    const row = el('div', 'formrow');
    row.append(
      btn('Place numbered steps', () => { A.closeModal(); A.setTool('stamp'); }, 'btn primary'),
      btn('Start again from 1', () => { S.stampN = 1; A.toast('The next step will be 1', [], 1500); })
    );
    body.append(row, el('div', 'fly-label', 'Stamps — drawn in the current colour'));
    const g = el('div', 'stampgrid');
    for (const gl of MB.GLYPHS) {
      const b = el('button');
      const c = document.createElement('canvas');
      c.width = c.height = 88;
      const x = c.getContext('2d');
      x.translate(44, 44); x.scale(2.9, 2.9); x.rotate(gl.rot || 0);
      MB.drawGlyph(x, gl.g, S.color);
      b.appendChild(c);
      b.onclick = () => { S.glyph = gl; A.closeModal(); A.setTool('glyph'); A.toast('Click to place the stamp. Use Select to move, resize or turn it.', [], 3000); };
      g.appendChild(b);
    }
    body.appendChild(g);
    A.openModal('Stamps', body);
  };

  // ---- choose the screen to draw on ----------------------------------------------
  X.showScreens = async () => {
    const list = await api.invoke('displays');
    if (list.length < 2) { A.toast('Only one screen is connected'); return; }
    const grid = el('div', 'wingrid');
    for (const d of list) {
      const b = el('button', 'wincard' + (d.current ? ' current' : ''));
      const im = document.createElement('img');
      if (d.thumb) im.src = d.thumb;
      b.append(im, el('span', '', `Screen ${d.n}  ·  ${d.w} × ${d.h}${d.primary ? '  ·  main' : ''}${d.current ? '  ·  in use' : ''}`));
      b.onclick = async () => { A.closeModal(); await api.invoke('set-display', d.id); A.toast(`Drawing on screen ${d.n}`, [], 2000); };
      grid.appendChild(b);
    }
    A.openModal('Which screen should MultiBoard draw on?', grid);
  };

  // with several monitors and no choice made yet, ask once which one to use
  X.maybeAskScreen = async () => {
    try {
      const count = await api.invoke('display-count');
      if (count > 1 && (S.cfg.general.displayId === null || S.cfg.general.displayId === undefined)) X.showScreens();
    } catch { /* single screen */ }
  };

  // ---- live zoom: a magnified, still-moving picture of the screen ------------------
  // The window is excluded from capture while this runs, so it never films itself.
  // The point under the mouse stays under the mouse, so clicks land where they appear to.
  let lz = null;
  // Windows itself enlarges the screen when it can (livezoom.ps1): nothing is captured, so the picture and the pointer are never behind.
  // Otherwise a live picture of this screen is shown enlarged; it is always a little late.
  let lzWait = null; // starting
  // fixed: the picture stays where it is and the mouse moves inside it, which is calmer for whoever is watching. Asking for the
  // other kind while one is on changes over: follow the mouse to the right place, then hold the picture there.
  // A picture painted by the window cannot do that (a click would land on something else than what is seen under the mouse),
  // so there a fixed zoom is the frozen picture of the screen.
  X.toggleLiveZoom = async (fixed) => {
    fixed = !!fixed;
    if (fixed && S.zoom) { A.fixedZoom(); return; }
    if (lz) {
      if (lz.closing || lz.fixed === fixed) leaveLiveZoom();
      else if (lz.native) { lz.fixed = fixed; api.invoke('lz-fix', fixed); showKind(); }
      else await frozen(lz.target);
      return;
    }
    if (lzWait) { lzWait = null; api.invoke('lz-stop', false); return; } // asked again while it was still starting: do not start
    seenPart = null;
    const me = (lzWait = {}), z = S.cfg.zoom, level = clamp(z.level || 2, 1.25, 8);
    const slow = setTimeout(() => A.toast('Starting live zoom…', [], 1800), 700);
    let native = false, pic = null;
    try {
      native = await api.invoke('lz-start', { level, animate: z.animate, smooth: z.smooth, fixed, pretend: X.pretend });
      if (!native && !fixed && lzWait === me) pic = await livePicture();
    } catch (err) { if (lzWait === me) A.toast('Live zoom could not start: ' + (err.message || err)); }
    clearTimeout(slow);
    if (lzWait !== me) { if (native) api.invoke('lz-stop', false); if (pic) endPicture(pic); return; }
    lzWait = null;
    if (!native && fixed) { await frozen(level); return; }
    if (!native && !pic) return;
    const bar = el('div', 'ui hitui'), label = el('span'), name = el('b');
    bar.id = 'lzbar';
    bar.append(name, btn('−', () => X.liveZoomStep(-1), 'btn small'), label, btn('+', () => X.liveZoomStep(1), 'btn small'), btn('✕', () => leaveLiveZoom(), 'btn small'));
    document.body.appendChild(bar);
    lz = { native, pic, bar, label, name, fixed, k: 1, target: level, frames: 1 };
    label.textContent = level.toFixed(1) + ' ×';
    A.queueRects();
    if (z.keys) api.invoke('lz-keys', true);
    if (pic) showPicture();
    showKind();
    if (seenPart) X.liveZoomView(seenPart); // it was told before the bar was there
    if (!fixed) A.toast(z.keys ? 'Live zoom is on — the screen keeps working. Ctrl+↑ and Ctrl+↓ change the level; the small bar or the shortcut stops it.' : 'Live zoom is on — the screen keeps working. Use the small bar or the shortcut to stop.', [], 4000);
  };
  function frozen(level) {
    A.toast('Fixed zoom: with this screen setup it is a still picture of the screen, ready to draw on. Esc or the same shortcut ends it.', [], 4500);
    return A.fixedZoom(level);
  }
  function showKind() {
    lz.name.textContent = lz.fixed ? 'Fixed zoom' : 'Live zoom';
    if (!lz.fixed) { document.body.classList.remove('lzfixed'); A.queueRects(); }
  }
  // fixed: only a part of the window is seen, so the small bar and the messages go there, at their usual size
  let fixedTold = false, seenPart = null;
  X.liveZoomView = (v) => {
    seenPart = v;
    if (!lz || !lz.fixed) return;
    const { W, H } = A.dims(), st = document.body.style, k = W / v.w, set = (n, x) => st.setProperty('--lz-' + n, x + 'px');
    st.setProperty('--lz-s', 1 / k); set('x', v.x); set('y', v.y);
    set('right', Math.max(0, W - v.x - v.w) + 14 / k); set('bottom', Math.max(0, H - v.y - v.h) + 14 / k);
    set('mid', v.x + v.w / 2); set('top', v.y + 22 / k);
    document.body.classList.add('lzfixed');
    A.queueRects();
    if (fixedTold) return;
    fixedTold = true; // once is enough: others are watching
    const off = A.hk('fixedZoom'), follow = A.hk('liveZoom');
    A.toast(off && follow ? `The picture stays still now. ${off} ends it, ${follow} follows the mouse again.` : 'The picture stays still now. The ✕ in the corner ends it.', [], 3500);
  };
  X.seenPart = () => (lz && lz.fixed ? seenPart : null); // for menus that open next to the pointer
  async function livePicture() {
    const src = await api.invoke('source-id');
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: src.id, minWidth: src.width, maxWidth: src.width, minHeight: src.height, maxHeight: src.height, maxFrameRate: 60 } },
    });
    await api.invoke('protect', true);
    const box = el('div'), video = document.createElement('video');
    box.id = 'livezoom'; box.classList.toggle('sharp', !S.cfg.zoom.smooth);
    video.srcObject = stream; video.muted = true;
    await video.play();
    // the picture is of the whole screen; the window may cover a little less
    const { W, H } = A.dims(), w = W / src.fw, h = H / src.fh;
    video.style.width = w + 'px'; video.style.height = h + 'px';
    box.appendChild(video);
    document.body.insertBefore(box, document.body.firstChild);
    return { stream, box, video, ox: src.ox * w, oy: src.oy * h };
  }
  function endPicture(pic) {
    pic.stream.getTracks().forEach((t) => t.stop());
    pic.box.remove();
    api.invoke('protect', false);
  }
  // the graphics card moves and enlarges the video, so a frame costs next to nothing
  function showPicture() {
    const me = lz, p = lz.pic, { W, H } = A.dims();
    let pos = { x: W / 2, y: H / 2 }, asking = false, then = performance.now();
    const tick = (now) => {
      if (lz !== me) return;
      requestAnimationFrame(tick);
      if (!asking) { asking = true; api.invoke('cursor-pos').then((c) => { pos = c; }, () => {}).then(() => { asking = false; }); } // no frame waits for the answer
      const dt = clamp(now - then, 0, 40); then = now;
      me.k = S.cfg.zoom.animate && Math.abs(me.target - me.k) > 0.004 ? me.k + (me.target - me.k) * (1 - Math.exp(-dt / 60)) : me.target;
      if (me.closing && me.k < 1.01) { X.stopLiveZoom(); return; }
      const x = clamp(pos.x, 0, W), y = clamp(pos.y, 0, H); // the spot under the pointer stays where it is
      p.video.style.transform = `translate(${x - (x + p.ox) * me.k}px, ${y - (y + p.oy) * me.k}px) scale(${me.k})`;
      me.frames++;
    };
    requestAnimationFrame(tick);
  }
  X.liveZoomStep = (dir) => {
    if (!lz || lz.closing) return;
    lz.target = clamp(lz.target * (dir > 0 ? 1.25 : 0.8), 1.25, 8);
    lz.label.textContent = lz.target.toFixed(1) + ' ×';
    if (lz.native) api.invoke('lz-set', lz.target);
  };
  // glide back to normal size, then stop; asking a second time stops at once
  function leaveLiveZoom() {
    if (!lz) return;
    if (lz.native || lz.closing || !S.cfg.zoom.animate) { X.stopLiveZoom(S.cfg.zoom.animate); return; }
    lz.closing = true; lz.target = 1;
  }
  X.stopLiveZoom = (glide) => {
    lzWait = null;
    if (!lz) return;
    const was = lz;
    lz = null;
    api.invoke('lz-keys', false);
    if (was.native) api.invoke('lz-stop', !!glide); else endPicture(was.pic);
    was.bar.remove(); document.body.classList.remove('lzfixed');
    A.queueRects();
  };
  X.state = () => ({ liveZoom: lz ? lz.frames : 0, magnifier: !!mag });

  // ---- startup question: everything, or only capture / record / zoom ------------------
  X.askMode = () => {
    const body = el('div', 'modebox');
    const remember = document.createElement('input');
    remember.type = 'checkbox';
    const pick = (mode) => {
      // "quiet" is its own preset: it hides the toolbar and sleeps when idle for this session, without touching the saved options
      const chosen = mode;
      S.quiet = mode === 'quiet';
      if (mode === 'quiet') mode = 'lite';
      S.runMode = mode;
      if (remember.checked) { S.cfg.general.mode = chosen; A.saveCfg(); }
      A.closeModal(); A.applyToolbarLayout(); A.refreshUI();
      X.maybeAskScreen();
      if (mode === 'lite') A.toast('Capture mode — use the tray icon, the small toolbar or your shortcuts. Change this any time in Settings.', [], 6000);
    };
    const card = (mode, title, text) => {
      const b = el('button', 'modecard');
      b.append(el('b', '', title), el('span', '', text));
      b.onclick = () => pick(mode);
      return b;
    };
    const cards = el('div', 'modecards');
    cards.append(
      card('full', 'Everything', 'Drawing toolbar, whiteboards, capture, recording, zoom and all the tools.'),
      card('lite', 'Capture, record & zoom only', 'No drawing toolbar. Screenshots, the picture editor, recording and zoom, from a small toolbar, the tray icon and shortcuts.'),
      card('quiet', 'Capture only — nothing on screen', 'Just the tray icon and your shortcuts. Uses the least memory: after a quiet minute the window closes until you need it.')
    );
    const lab = el('label', 'formrow');
    lab.append(remember, el('span', '', 'Remember my choice and do not ask again (you can change it in Settings)'));
    body.append(cards, lab);
    A.openModal('How do you want to use MultiBoard now?', body);
  };

  // ---- picture adjustments ---------------------------------------------------------
  function adjusted(im, w, h, v) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.filter = `brightness(${1 + v.b / 100}) contrast(${1 + v.c / 100}) saturate(${1 + v.s / 100}) hue-rotate(${v.h}deg)`;
    x.drawImage(im, 0, 0, w, h);
    x.filter = 'none';
    if (v.r || v.g || v.bl) {
      const d = x.getImageData(0, 0, w, h), p = d.data, fr = 1 + v.r / 100, fg = 1 + v.g / 100, fb = 1 + v.bl / 100;
      for (let i = 0; i < p.length; i += 4) { p[i] *= fr; p[i + 1] *= fg; p[i + 2] *= fb; }
      x.putImageData(d, 0, 0);
    }
    return c;
  }
  X.adjust = (o) => {
    const im = MB.getImg(o.src);
    if (!im.naturalWidth) return;
    const v = { b: 0, c: 0, s: 0, h: 0, r: 0, g: 0, bl: 0 };
    const k = Math.min(1, 420 / im.naturalWidth, 300 / im.naturalHeight);
    const pw = Math.max(1, Math.round(im.naturalWidth * k)), ph = Math.max(1, Math.round(im.naturalHeight * k));
    const body = el('div', 'adjust');
    const holder = el('div', 'adjust-prev');
    const sliders = el('div', 'adjust-sliders');
    const redraw = () => { holder.innerHTML = ''; holder.appendChild(adjusted(im, pw, ph, v)); };
    for (const [key, label, min, max] of [['b', 'Brightness', -100, 100], ['c', 'Contrast', -100, 100], ['s', 'Saturation', -100, 100], ['h', 'Hue', -180, 180], ['r', 'Red', -100, 100], ['g', 'Green', -100, 100], ['bl', 'Blue', -100, 100]]) {
      const r = document.createElement('input');
      r.type = 'range'; r.min = min; r.max = max; r.value = 0;
      const val = el('span', 'dim', '0');
      r.oninput = () => { v[key] = +r.value; val.textContent = r.value; redraw(); };
      const row = el('label', 'formrow');
      row.append(el('span', 'lab', label), r, val);
      sliders.appendChild(row);
    }
    const foot = el('div', 'formrow right');
    foot.append(btn('Cancel', A.closeModal), btn('Apply', () => {
      const c = adjusted(im, im.naturalWidth, im.naturalHeight, v);
      A.closeModal();
      A.replaceOne(o, { ...o, src: c.toDataURL('image/png') });
    }, 'btn primary'));
    body.append(holder, sliders, foot);
    redraw();
    A.openModal('Brightness, contrast and colour', body);
  };
  X.watermark = (o) => {
    const im = MB.getImg(o.src);
    if (!im.naturalWidth) return;
    const body = el('div', 'adjust');
    const text = document.createElement('input');
    text.type = 'text'; text.dir = 'auto'; text.placeholder = 'Watermark text'; text.className = 'wide';
    try { text.value = localStorage.getItem('wmText') || ''; } catch { /* optional */ }
    const where = document.createElement('select');
    for (const [id, label] of [['br', 'Bottom right'], ['bl', 'Bottom left'], ['center', 'Centre'], ['tile', 'Repeated across the picture']]) { const op = el('option', '', label); op.value = id; where.appendChild(op); }
    const r1 = el('label', 'formrow'), r2 = el('label', 'formrow');
    r1.append(el('span', 'lab', 'Text'), text);
    r2.append(el('span', 'lab', 'Position'), where);
    const foot = el('div', 'formrow right');
    foot.append(btn('Cancel', A.closeModal), btn('Add watermark', () => {
      const t = text.value.trim();
      if (!t) return;
      try { localStorage.setItem('wmText', t); } catch { /* optional */ }
      const w = im.naturalWidth, h = im.naturalHeight, c = imageCanvas(o), x = c.getContext('2d');
      const fs = Math.max(12, Math.round(Math.min(w, h) * (where.value === 'center' ? 0.1 : 0.045)));
      x.font = `600 ${fs}px "Segoe UI", Arial, sans-serif`;
      x.fillStyle = S.color; x.globalAlpha = 0.5; x.textBaseline = 'middle';
      if (where.value === 'tile') {
        x.globalAlpha = 0.22; x.textAlign = 'center';
        x.translate(w / 2, h / 2); x.rotate(-Math.PI / 6);
        const stepX = x.measureText(t).width + fs * 3, stepY = fs * 4, R = Math.hypot(w, h);
        for (let yy = -R; yy < R; yy += stepY) for (let xx = -R; xx < R; xx += stepX) x.fillText(t, xx, yy);
      } else if (where.value === 'center') { x.textAlign = 'center'; x.fillText(t, w / 2, h / 2); }
      else { x.textAlign = where.value === 'br' ? 'right' : 'left'; x.fillText(t, where.value === 'br' ? w - fs : fs, h - fs * 1.1); }
      A.closeModal();
      A.replaceOne(o, { ...o, src: c.toDataURL('image/png') });
    }, 'btn primary'));
    body.append(r1, r2, el('p', 'dim', 'The watermark uses the current pen colour.'), foot);
    A.openModal('Watermark', body);
    text.focus();
  };
  X.resizeImage = (o) => {
    const im = MB.getImg(o.src);
    if (!im.naturalWidth) return;
    const w0 = im.naturalWidth, h0 = im.naturalHeight;
    const body = el('div', 'adjust');
    const wIn = document.createElement('input'), hIn = document.createElement('input'), pIn = document.createElement('input');
    wIn.type = hIn.type = pIn.type = 'number';
    wIn.min = hIn.min = '1'; wIn.max = hIn.max = '10000';
    pIn.min = '5'; pIn.max = '500';
    wIn.value = String(w0); hIn.value = String(h0); pIn.value = '100';
    const lock = document.createElement('input');
    lock.type = 'checkbox'; lock.checked = true;
    wIn.oninput = () => {
      const w = clamp(+wIn.value || 1, 1, 10000);
      if (lock.checked) hIn.value = String(Math.max(1, Math.round((w * h0) / w0)));
      pIn.value = String(Math.round((w / w0) * 100));
    };
    hIn.oninput = () => {
      const h = clamp(+hIn.value || 1, 1, 10000);
      if (lock.checked) wIn.value = String(Math.max(1, Math.round((h * w0) / h0)));
      pIn.value = String(Math.round((h / h0) * 100));
    };
    pIn.oninput = () => {
      const p = clamp(+pIn.value || 100, 5, 500) / 100;
      wIn.value = String(Math.max(1, Math.round(w0 * p)));
      hIn.value = String(Math.max(1, Math.round(h0 * p)));
    };
    const mkRow = (lab, inp, suf) => { const r = el('label', 'formrow'); r.append(el('span', 'lab', lab), inp, el('span', 'dim', suf || '')); return r; };
    const lkRow = el('label', 'formrow'); lkRow.append(lock, el('span', '', 'Keep proportions'));
    const foot = el('div', 'formrow right');
    foot.append(btn('Cancel', A.closeModal), btn('Apply', () => {
      const nw = clamp(Math.round(+wIn.value) || w0, 1, 10000), nh = clamp(Math.round(+hIn.value) || h0, 1, 10000);
      const c = document.createElement('canvas'); c.width = nw; c.height = nh;
      const x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
      x.drawImage(im, 0, 0, nw, nh);
      const scaleW = nw / w0, scaleH = nh / h0;
      const ow = o.w * scaleW, oh = o.h * scaleH;
      const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
      A.closeModal();
      A.replaceOne(o, { ...o, src: c.toDataURL('image/png'), w: ow, h: oh, x: cx - ow / 2, y: cy - oh / 2 });
    }, 'btn primary'));
    body.append(mkRow('Width', wIn, 'px'), mkRow('Height', hIn, 'px'), mkRow('Scale', pIn, '%'), lkRow, foot);
    A.openModal('Resize image', body);
    wIn.focus(); wIn.select();
  };

  // ---- settings ------------------------------------------------------------------
  function accelerator(e) {
    const mods = [];
    if (e.ctrlKey) mods.push('Ctrl');
    if (e.altKey) mods.push('Alt');
    if (e.shiftKey) mods.push('Shift');
    if (e.metaKey) mods.push('Super');
    const c = e.code;
    let k = '';
    if (/^Key[A-Z]$/.test(c)) k = c.slice(3);
    else if (/^Digit\d$/.test(c)) k = c.slice(5);
    else if (/^Numpad\d$/.test(c)) k = 'num' + c.slice(6);
    else if (/^F\d{1,2}$/.test(c)) k = c;
    else {
      k = {
        PrintScreen: 'PrintScreen', Space: 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Insert: 'Insert',
        Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', Tab: 'Tab', Enter: 'Return', Backquote: '`', Minus: '-', Equal: '=',
        BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Pause: 'Pause', ScrollLock: 'Scrolllock',
      }[c] || '';
    }
    if (!k) return null;
    // a bare letter or digit as a global shortcut would swallow normal typing
    if (!mods.length && !/^(F\d{1,2}|PrintScreen|Pause|Scrolllock)$/.test(k)) return null;
    return [...mods, k].join('+');
  }

  X.showSettings = async (openTab) => {
    const got = await api.invoke('settings-get');
    const cfg = JSON.parse(JSON.stringify(got.settings));
    const wrap = el('div', 'settings');
    const tabs = el('div', 'set-tabs'), panes = el('div', 'set-panes');
    const paneOf = {};
    const pane = (id, title) => {
      const t = el('button', '', title), p = el('div', 'set-pane');
      t.onclick = () => { for (const k of Object.keys(paneOf)) { paneOf[k].t.classList.toggle('active', k === id); paneOf[k].p.hidden = k !== id; } };
      tabs.appendChild(t); panes.appendChild(p);
      paneOf[id] = { t, p };
      return p;
    };
    const group = (p, title) => { const g = el('fieldset'); g.appendChild(el('legend', '', title)); p.appendChild(g); return g; };
    const check = (p, label, obj, key) => {
      const l = el('label', 'formrow'), c = document.createElement('input');
      c.type = 'checkbox'; c.checked = !!obj[key]; c.onchange = () => { obj[key] = c.checked; };
      l.append(c, el('span', '', label)); p.appendChild(l);
    };
    const select = (p, label, obj, key, opts) => {
      const l = el('label', 'formrow'), s = document.createElement('select');
      for (const [v, text] of opts) { const o = el('option', '', text); o.value = v; s.appendChild(o); }
      s.value = String(obj[key]);
      s.onchange = () => { obj[key] = typeof opts[0][0] === 'number' ? +s.value : s.value; };
      s.setAttribute('aria-label', label);
      l.append(el('span', 'lab', label), s); p.appendChild(l);
      return s;
    };
    const range = (p, label, obj, key, min, max, suffix) => {
      const l = el('label', 'formrow'), r = document.createElement('input'), v = el('span', 'dim');
      r.type = 'range'; r.min = min; r.max = max; r.value = obj[key];
      const show = () => { v.textContent = r.value + (suffix || ''); };
      r.oninput = () => { obj[key] = +r.value; show(); };
      r.setAttribute('aria-label', label);
      show(); l.append(el('span', 'lab', label), r, v); p.appendChild(l);
    };
    const textRow = (p, label, obj, key, browse) => {
      const l = el('div', 'formrow'), t = document.createElement('input');
      t.type = 'text'; t.value = obj[key] || ''; t.className = 'wide'; t.spellcheck = false;
      t.oninput = () => { obj[key] = t.value; };
      t.setAttribute('aria-label', label);
      l.append(el('span', 'lab', label), t);
      if (browse) l.appendChild(btn('…', async () => { const f = await api.invoke(browse); if (f) { t.value = f; obj[key] = f; } }));
      p.appendChild(l);
      return t;
    };

    // General
    let p = pane('general', 'General');
    let g = group(p, 'Starting');
    select(g, 'Interface language', cfg.general, 'lang', [['auto', 'Match Windows'], ['en', 'English'], ['he', 'Hebrew (עברית)']]);
    select(g, 'When MultiBoard starts', cfg.general, 'mode', [['ask', 'Ask what I want to use'], ['full', 'Everything'], ['lite', 'Capture, record & zoom only'], ['quiet', 'Capture only — nothing on screen (tray icon)']]);
    check(g, 'In capture-only mode, show the small toolbar', cfg.general, 'liteToolbar');
    check(g, 'Start MultiBoard when Windows starts', cfg.general, 'startWithWindows');
    check(g, 'Free memory when idle (with no toolbar showing: after a quiet minute only the tray icon stays; the next shortcut brings it back in about a second)', cfg.general, 'sleepWhenIdle');
    g = group(p, 'Appearance');
    select(g, 'Theme', cfg.general, 'theme', [['dark', 'Dark'], ['light', 'Light'], ['auto', 'Match Windows']]);
    check(g, 'While drawing, show the tool next to the mouse pointer', cfg.general, 'toolMark');
    g = group(p, 'Toolbar');
    select(g, 'Direction', cfg.general.toolbar, 'orient', [['v', 'Vertical'], ['h', 'Horizontal']]);
    select(g, 'Position', cfg.general.toolbar, 'dock', [['float', 'Free — drag it anywhere'], ['left', 'Docked left'], ['right', 'Docked right'], ['top', 'Docked top'], ['bottom', 'Docked bottom']]);
    check(g, 'Shrink the toolbar to a single button', cfg.general.toolbar, 'mini');
    g.appendChild(el('p', 'dim', 'A docked toolbar turns to fit its edge. Dragging the toolbar frees it again.'));

    // Capture
    p = pane('capture', 'Capture');
    g = group(p, 'Send captures to');
    select(g, 'After a capture', cfg.capture, 'output', [['ask', 'Clipboard, then let me choose'], ['editor', 'The picture editor'], ['clipboard', 'Clipboard only'], ['file', 'A file in the auto-save folder'], ['saveas', 'Ask where to save'], ['external', 'Another program']]);
    check(g, 'Always copy captures to the clipboard as well', cfg.capture, 'alwaysCopy');
    g = group(p, 'Capture options');
    select(g, 'Wait before capturing', cfg.capture, 'delay', [[0, 'No delay'], [1, '1 second'], [2, '2 seconds'], [3, '3 seconds'], [5, '5 seconds'], [10, '10 seconds']]);
    check(g, 'Darken the area outside the selection', cfg.capture, 'darken');
    check(g, 'Play a sound when capturing', cfg.capture, 'sound');
    check(g, 'Include the mouse pointer in screenshots', cfg.capture, 'cursor');
    check(g, 'Full screen captures the entire display, including the taskbar (otherwise only the area MultiBoard covers)', cfg.capture, 'fullDisplay');
    check(g, 'Keep the last 20 captures in Recent captures (stored on this computer)', cfg.capture, 'history');
    g = group(p, 'Magnifier');
    check(g, 'Show the magnifier while selecting', cfg.capture, 'loupe');
    range(g, 'Zoom', cfg.capture, 'loupeZoom', 2, 16, ' ×');
    check(g, 'Show grid lines', cfg.capture, 'loupeGrid');

    // Zoom: the options ZoomIt has
    p = pane('zoom', 'Zoom');
    g = group(p, 'Zoom the screen and live zoom');
    const levels = [1.25, 1.5, 1.75, 2, 3, 4];
    if (!levels.includes(cfg.zoom.level)) cfg.zoom.level = levels.reduce((a, b) => (Math.abs(b - cfg.zoom.level) < Math.abs(a - cfg.zoom.level) ? b : a), 2);
    select(g, 'Magnification when zooming in', cfg.zoom, 'level', levels.map((n) => [n, n + ' ×']));
    check(g, 'Animate zooming in and out', cfg.zoom, 'animate');
    check(g, 'Smooth the zoomed picture (off: sharp pixels)', cfg.zoom, 'smooth');
    g = group(p, 'Live zoom');
    check(g, 'Ctrl+↑ and Ctrl+↓ change the level while live zoom is on (other programs do not get these two shortcuts until it ends)', cfg.zoom, 'keys');
    g = group(p, 'Fixed zoom');
    g.appendChild(el('p', 'dim', 'The place around the mouse is enlarged and the picture stays still, while the screen keeps working. During live zoom the same shortcut holds the picture where it is.'));
    g = group(p, 'While zoomed');
    g.appendChild(el('p', 'dim', 'The mouse wheel or ↑ ↓ change the level, a click starts drawing, a right-click or Esc leaves.'));

    // Whiteboard
    p = pane('board', 'Whiteboard');
    g = group(p, 'Moving around the whiteboard');
    select(g, 'The mouse wheel', cfg.board, 'wheel', [['zoom', 'Zooms in and out'], ['move', 'Moves the page (Ctrl+wheel zooms)']]);
    check(g, 'Show the small map', cfg.board, 'map');
    g.appendChild(el('p', 'dim', 'The whiteboard has no end. Move around by dragging with the right mouse button, with Space and the mouse, or with the arrow keys. Shift+wheel moves sideways, and Ctrl with an arrow key moves by a whole window.'));

    // Files
    p = pane('file', 'Files');
    g = group(p, 'File name');
    textRow(g, 'Name pattern', cfg.file, 'pattern');
    g.appendChild(el('p', 'dim', '%y year · %m month · %d day · %h hour · %n minute · %s second · %c counter · %u user · %w computer · %t Unix time'));
    select(g, 'File format', cfg.file, 'format', [['png', 'PNG (*.png)'], ['jpg', 'JPEG (*.jpg)'], ['webp', 'WebP (*.webp)']]);
    range(g, 'JPEG quality', cfg.file, 'jpegQuality', 30, 100, '');
    range(g, 'WebP quality', cfg.file, 'webpQuality', 30, 100, '');
    g = group(p, 'Auto save');
    check(g, 'Automatically save every capture', cfg.file, 'autoSave');
    textRow(g, 'Folder', cfg.file, 'folder', 'pick-folder');
    g = group(p, 'Another program');
    textRow(g, 'Program', cfg.file, 'external', 'pick-program');
    textRow(g, 'Parameters', cfg.file, 'externalArgs');
    g.appendChild(el('p', 'dim', 'Leave the program empty to use the Windows default for pictures.'));

    // Hotkeys
    p = pane('hotkeys', 'Hotkeys');
    p.appendChild(el('p', 'dim', 'Click a box and press the key combination. Backspace clears it. These work anywhere in Windows, so prefer combinations other programs do not use.'));
    const hkList = el('div', 'hklist');
    for (const cmd of got.commands) {
      const row = el('div', 'formrow'), inp = document.createElement('input');
      inp.type = 'text'; inp.readOnly = true; inp.className = 'hk'; inp.placeholder = 'None';
      inp.value = cfg.hotkeys[cmd.id] || '';
      const setKey = (v) => { cfg.hotkeys[cmd.id] = v; inp.value = v; };
      inp.addEventListener('keydown', (e) => {
        e.preventDefault(); e.stopPropagation();
        if (e.key === 'Backspace' || e.key === 'Delete') { setKey(''); return; }
        if (e.key === 'Escape') { inp.blur(); return; }
        const a = accelerator(e);
        if (a) setKey(a);
      });
      inp.addEventListener('keyup', (e) => { if (e.code === 'PrintScreen') { const a = accelerator(e); if (a) setKey(a); } });
      inp.setAttribute('aria-label', cmd.label);
      const clr = btn('✕', () => setKey(''), 'btn small');
      clr.setAttribute('aria-label', 'Clear shortcut: ' + cmd.label); clr.title = 'Clear shortcut';
      row.append(el('span', 'lab grow', cmd.label), inp, clr);
      hkList.appendChild(row);
    }
    p.appendChild(hkList);

    const foot = el('div', 'formrow right set-foot');
    foot.append(
      btn('Reset everything', async () => { const r = await api.invoke('settings-reset'); done(r, true); }),
      el('span', 'grow'),
      btn('Cancel', A.closeModal),
      btn('OK', async () => done(await api.invoke('settings-set', cfg)), 'btn primary')
    );
    function done(r) {
      const langBefore = S.cfg.general.lang;
      A.setHK(r);
      if (r.settings.general.lang !== langBefore) { Promise.resolve(MB.flushNow && MB.flushNow()).catch(() => {}).then(() => location.reload()); return; }
      if (S.cfg.general.mode !== 'ask') { S.quiet = S.cfg.general.mode === 'quiet'; S.runMode = S.quiet ? 'lite' : S.cfg.general.mode; }
      A.closeModal(); A.applyToolbarLayout(); A.refreshUI();
      if (r.failed.length) A.toast('These shortcuts are used by another program and are not active: ' + r.failed.join(', '), [], 8000);
      else A.toast('Settings saved', [], 1500);
    }
    const main = el('div', 'set-main');
    main.append(tabs, panes);
    wrap.append(main, foot);
    A.openModal('Settings', wrap);
    (paneOf[openTab] || paneOf.general).t.click();
  };
})();

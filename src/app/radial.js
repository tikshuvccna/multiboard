'use strict';
// Round quick menu (right-click while drawing): tools, colours, thickness and a few actions in reach of the pen.
//   inner ring  = tools        middle ring = the ten number-key colours        outer ring = actions
//   centre      = thickness (− / +, or the mouse wheel over the menu)
(function () {
  const MB = window.MB, A = MB.app, S = A.S, el = A.el, clamp = A.clamp;
  const X = (MB.x = MB.x || {});
  const TAU = Math.PI * 2;

  const R_TOOLS = 80, R_COLORS = 124, R_ACTIONS = 168, R_ALL = 192;

  // [tool id, icon, key, label] — the key letters are the same single keys used inside the modes
  const TOOLS = [
    ['pen', 'pen', 'P', 'Pen'],
    ['hl', 'hl', 'H', 'Highlighter'],
    ['eraser', 'eraser', 'E', 'Eraser'],
    ['text', 'text', 'T', 'Text'],
    ['select', 'cursor', 'V', 'Select'],
    ['laser', 'laser', 'Q', 'Laser pointer'],
    ['spot', 'spot', 'D', 'Spotlight'],
    ['shape', null, '', 'Shapes and lines'],
  ];
  const ACTIONS = [
    ['undo', 'Undo', 'Ctrl+Z', () => A.undo()],
    ['redo', 'Redo', 'Ctrl+Y', () => A.redo()],
    ['trash', 'Erase the page', 'X', () => A.clearAll()],
    ['plus', 'New page', 'Ctrl+N', () => A.newPage()],
    ['region', 'Capture a region', 'S', () => A.startSnip('region')],
    ['board', 'Whiteboard on / off', '', () => A.toggleBoard()],
    ['through', 'Back to the mouse', 'C', () => A.leaveToCursor()],
    ['menu', 'Show / hide the toolbar', 'F6', () => A.toggleToolbar()],
  ];

  let menu = null;
  function close() {
    if (!menu) return;
    menu.remove(); menu = null;
    document.removeEventListener('keydown', onKey, true);
    A.queueRects();
  }
  function onKey(e) {
    if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); return; }
    if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) close(); // any other key goes on to do its normal job
  }

  // put a round button on a ring; angle 0 is the top, going clockwise
  function place(parent, r, i, n, size, cls, title, html, fn, turn) {
    const a = ((i + (turn || 0)) / n) * TAU - Math.PI / 2;
    const b = el('button', 'ri ' + cls);
    b.title = title; b.innerHTML = html;
    b.style.width = b.style.height = size + 'px';
    b.style.left = `calc(50% + ${(Math.cos(a) * r - size / 2).toFixed(1)}px)`;
    b.style.top = `calc(50% + ${(Math.sin(a) * r - size / 2).toFixed(1)}px)`;
    b.onclick = fn;
    parent.appendChild(b);
    return b;
  }
  const keyTag = (k) => (k ? `<i class="k">${k}</i>` : '');

  X.radial = (x, y) => {
    close();
    const { W, H } = A.dims();
    const m = el('div', 'radial ui hitui');
    m.style.width = m.style.height = R_ALL * 2 + 'px';
    // in a fixed zoom only a part of the window is seen: open there, at the usual size
    const v = (X.seenPart && X.seenPart()) || { x: 0, y: 0, w: W, h: H }, s = v.w / W, r = (R_ALL + 4) * s;
    const mid = (n, from, to) => clamp(n, from + r, Math.max(from + r, to - r)) - R_ALL + 'px';
    m.style.left = mid(x, v.x, Math.min(W, v.x + v.w)); m.style.top = mid(y, v.y, Math.min(H, v.y + v.h));
    if (s !== 1) m.style.transform = `scale(${s})`;

    // tools
    TOOLS.forEach(([id, ic, key, label], i) => {
      const isShape = id === 'shape';
      const html = A.icon(isShape ? S.shapeTool : ic) + keyTag(isShape ? A.toolKey(S.shapeTool) : key);
      const active = isShape ? A.isShape(S.tool) : S.tool === id;
      place(m, R_TOOLS, i, TOOLS.length, 40, 'rt' + (active ? ' active' : ''), label, html, () => { close(); A.setTool(isShape ? S.shapeTool : id); });
    });

    // colours (1 to 9 and 0, the same as the number keys)
    A.keyColors.forEach(([k, c, name], i, all) => {
      // half a step round, so a colour sits between two tools instead of right behind one
      const b = place(m, R_COLORS, i, all.length, 30, 'rc' + (c === S.color ? ' active' : ''), name, keyTag(k), () => { close(); A.setColor(c); }, 0.5);
      b.style.background = c;
      b.style.color = A.inkOn(c);
    });

    // actions
    ACTIONS.forEach(([ic, label, key, fn], i) => {
      place(m, R_ACTIONS, i, ACTIONS.length, 34, 'ra', key ? `${label} (${key})` : label, A.icon(ic), () => { close(); fn(); });
    });

    // centre: thickness
    const hub = el('div', 'rhub');
    const dot = el('div', 'rdot'); dot.appendChild(el('i'));
    const paint = () => {
      const s = A.curSize();
      const d = clamp(A.sizeKey(S.tool) === 'text' ? 6 + s * 0.9 : s, 4, 30);
      dot.firstChild.style.width = dot.firstChild.style.height = d + 'px';
      dot.firstChild.style.background = S.color;
    };
    const step = (d) => { A.changeSize(d); paint(); };
    const minus = el('button', 'rb', '−'); minus.title = 'Thinner ( [ )'; minus.onclick = () => step(-1);
    const plus = el('button', 'rb', '+'); plus.title = 'Thicker ( ] )'; plus.onclick = () => step(1);
    hub.append(minus, dot, plus);
    m.appendChild(hub);
    paint();

    m.addEventListener('pointerdown', (e) => e.stopPropagation());
    m.addEventListener('contextmenu', (e) => { e.preventDefault(); close(); });
    m.addEventListener('click', (e) => { if (e.target === m) close(); });
    m.addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation(); step(e.deltaY < 0 ? 1 : -1); }, { passive: false });

    document.body.appendChild(m);
    menu = m;
    document.addEventListener('keydown', onKey, true);
    A.queueRects();
  };
  // a click anywhere outside the menu closes it (clicks inside stop before they get here)
  document.addEventListener('pointerdown', () => { if (menu) setTimeout(close, 0); });
})();

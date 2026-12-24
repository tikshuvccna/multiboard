'use strict';
// The mouse pointer while drawing: a fine cross at the exact spot, and beside it a small picture of what the tool will draw,
// in the current colour (a rectangle for the rectangle tool, an eraser for the eraser, the next number for numbered steps …).
(function () {
  const MB = window.MB;
  const SIZE = 32; // larger pointers are not shown near the edges of a window
  const X = 8, Y = 8; // where the pointer points
  const made = new Map();

  const cross = `<g fill="none" stroke-linecap="round"><g stroke="#fff" stroke-width="3.4"><path d="M8 1.700V5M8 11v3.300M1.700 8H5M11 8h3.300"/><circle cx="8" cy="8" r=".5"/></g>`
    + `<g stroke="#111" stroke-width="1.300"><path d="M8 1.700V5M8 11v3.300M1.700 8H5M11 8h3.300"/><circle cx="8" cy="8" r=".25"/></g></g>`;
  const beam = `<g fill="none" stroke-linecap="round"><path stroke="#fff" stroke-width="3.600" d="M5.500 2C7 2 8 2.500 8 3.500v11c0 1-1 1.500-2.500 1.500M10.500 2C9 2 8 2.500 8 3.500M10.500 16C9 16 8 15.500 8 14.500"/>`
    + `<path stroke="#111" stroke-width="1.400" d="M5.500 2C7 2 8 2.500 8 3.500v11c0 1-1 1.500-2.500 1.500M10.500 2C9 2 8 2.500 8 3.500M10.500 16C9 16 8 15.500 8 14.500"/></g>`;

  const svgUrl = (body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">${body}</svg>`)}")`;

  // the picture of a tool, drawn twice: first wide in a contrasting colour, so that it can be seen on any background
  function badge(m) {
    const at = 'transform="translate(13.800 13.800) scale(.71)" stroke-linecap="round" stroke-linejoin="round"';
    const ink = m.rainbow ? 'url(#r)' : m.color, body = m.solid || (m.filled ? ink : 'none');
    const defs = m.rainbow ? '<defs><linearGradient id="r" gradientUnits="userSpaceOnUse" x1="3" y1="0" x2="21" y2="0"><stop offset="0" stop-color="#ff3b30"/><stop offset=".3" stop-color="#ffd60a"/><stop offset=".55" stop-color="#34c759"/><stop offset=".78" stop-color="#0a84ff"/><stop offset="1" stop-color="#af52de"/></linearGradient></defs>' : '';
    return defs + `<g ${at} fill="${m.solid || m.filled ? m.halo : 'none'}" stroke="${m.halo}" color="${m.halo}" stroke-width="5.600">${m.icon}</g>`
      + `<g ${at} fill="${body}" stroke="${m.edge || ink}" color="${m.edge || m.color}" stroke-width="2.300">${m.icon}</g>`;
  }
  function step(m) {
    const t = String(m.n), size = t.length > 2 ? 7.500 : t.length > 1 ? 9 : 11.500;
    return `<circle cx="22" cy="22" r="8.300" fill="${m.color}" stroke="#fff" stroke-width="1.500"/><circle cx="22" cy="22" r="9.300" fill="none" stroke="#111" stroke-opacity=".55" stroke-width=".8"/>`
      + `<text x="22" y="22.300" text-anchor="middle" dominant-baseline="central" font-family="Segoe UI, Arial, sans-serif" font-weight="600" font-size="${size}" fill="${m.halo}">${t}</text>`;
  }
  // picture stamps are drawn by the program itself, so this one is a bitmap
  function stampUrl(m) {
    const k = 3, c = document.createElement('canvas');
    c.width = c.height = SIZE * k;
    const x = c.getContext('2d');
    x.scale(k, k); x.lineCap = 'round';
    for (const [col, w, r] of [['#fff', 3.4, 1.7], ['#111', 1.3, 0.7]]) {
      x.strokeStyle = x.fillStyle = col; x.lineWidth = w;
      x.beginPath(); for (const [a, b] of [[1.7, 5], [11, 14.3]]) { x.moveTo(X, a); x.lineTo(X, b); x.moveTo(a, Y); x.lineTo(b, Y); } x.stroke();
      x.beginPath(); x.arc(X, Y, r, 0, 6.2832); x.fill();
    }
    x.translate(22, 22); x.scale(0.62, 0.62); x.rotate(m.glyph.rot || 0);
    x.shadowColor = m.halo; x.shadowBlur = 2 * k; // a soft outline
    for (let i = 0; i < 3; i++) MB.drawGlyph(x, m.glyph.g, m.color);
    return `image-set(url("${c.toDataURL('image/png')}") ${k}x)`;
  }

  // m: { tool, icon (SVG shapes on a 24 × 24 field), color, halo, filled, rainbow, n, glyph } -> a value for the CSS "cursor" property
  MB.pointerFor = function (m) {
    const key = [m.tool, m.color, m.filled ? 1 : 0, m.rainbow ? 1 : 0, m.tool === 'stamp' ? m.n : '', m.tool === 'glyph' ? m.glyph.g + '/' + (m.glyph.rot || 0) : ''].join('|');
    let css = made.get(key);
    if (css) return css;
    if (m.tool === 'glyph') css = `${stampUrl(m)} ${X} ${Y}, crosshair`;
    else if (m.tool === 'text') css = `${svgUrl(beam + badge(m))} ${X} 9, text`;
    else css = `${svgUrl(cross + (m.tool === 'stamp' ? step(m) : badge(m)))} ${X} ${Y}, crosshair`;
    if (made.size > 200) made.clear(); // every colour and number makes one
    made.set(key, css);
    return css;
  };
})();

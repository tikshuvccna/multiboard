'use strict';
// Command search ( / or Ctrl+K inside a mode, Shift+Alt+Space from anywhere ): type a few letters, press Enter.
// The menus are the source: every row of every menu is found here by itself (A.menuItems), and extraItems() adds what
// has no row of its own. Texts are searched in Hebrew and in English, whatever the interface language is, and also when
// the keyboard was left on the other language ("yhhnr" finds the same as "טיימר").
(function () {
  const MB = window.MB, A = MB.app, S = A.S, el = A.el, api = A.api;
  const X = (MB.x = MB.x || {});
  const I = window.MB_I18N;
  const T = (s) => (MB.lang === 'he' ? I.translate(s) : s);

  // ---- what can be found ------------------------------------------------------------------
  const GROUPS = ['Main modes', 'Screenshots', 'Colours & magnifier', 'Zoom', 'Screen recording', 'Presenting', 'Tools', 'Shapes and lines', 'Colours', 'Ink style', 'Edit',
    'Pages', 'This page', 'All pages', 'Whiteboards', 'Board background', 'View', 'Picture', 'Toolbar', 'MultiBoard', 'Settings', 'Number keys'];
  const MODES = ['Draw on the screen (on / off)', 'Whiteboard on / off', 'Zoom the screen', 'Exit zoom', 'Live zoom (screen keeps moving)', 'Fixed zoom (the picture stays still)', 'Record the screen', 'Stop recording', 'Break timer', 'Back to the mouse cursor'];
  // menu rows that belong with the main modes when everything is listed
  const REGROUP = {
    'Zoom the screen': 'Main modes', 'Exit zoom': 'Main modes', 'Live zoom (screen keeps moving)': 'Main modes', 'Fixed zoom (the picture stays still)': 'Main modes', 'Record the screen': 'Main modes', 'Stop recording': 'Main modes', 'Break timer': 'Main modes',
    'New page': 'Pages', 'Delete all pages': 'Pages',
  };
  // other words people may look for
  const WORDS = {
    'Draw on the screen (on / off)': 'annotate draw ציור קשקוש כתיבה לצייר לכתוב הערות אנוטציה',
    'Whiteboard on / off': 'board לוח ציור לבן מחיק',
    'Back to the mouse cursor': 'mouse cursor exit stop סמן עכבר יציאה הפסקה רגיל לצאת',
    'Zoom the screen': 'magnify enlarge freeze זום הגדלה הקפאה להגדיל', 'Exit zoom': 'זום', 'Live zoom (screen keeps moving)': 'זום חי magnify',
    'Fixed zoom (the picture stays still)': 'זום קבוע נעול יציב סטטי לא זז magnify lock still static steady hold',
    'Record the screen': 'video movie capture mp4 וידאו סרטון הסרטה להקליט', 'Stop recording': 'video וידאו סרטון', 'Record a region…': 'video וידאו סרטון חלק',
    'Pause recording': 'video הפסקה', 'Record microphone': 'sound audio voice mic קול שמע סאונד',
    'Break timer': 'countdown clock stopwatch שעון עצר סטופר ספירה לאחור הפסקה זמן',
    'Capture region / shape': 'snip screenshot print screen צילום מסך חלק גזירה סניפ לצלם תמונה', 'Capture region to a file': 'snip save screenshot צילום מסך שמירה',
    'Capture full screen': 'screenshot print screen צילום כל המסך שלם', 'Capture a window…': 'screenshot צילום מסך', 'Capture the active window': 'screenshot צילום מסך נוכחי',
    'Capture a window control…': 'screenshot button element כפתור אלמנט', 'Scrolling capture…': 'long page scroll ארוך דף אינטרנט גלילה', 'Capture & pin on screen': 'screenshot float צף נעיצה',
    'Capture fixed-size region': 'screenshot צילום מסך מידה', 'Capture freehand shape': 'screenshot lasso צילום מסך לאסו',
    'Read text from the screen (OCR)': 'text recognition copy זיהוי העתקת טקסט מתמונה', 'Repeat last capture': 'again שוב אותו אזור', 'Recent captures…': 'history היסטוריה קודמים',
    'Colour picker': 'eyedropper hex rgb טפטפת דגימה', 'Colour palette & codes': 'hex rgb hsl קוד', 'Magnifier': 'loupe lens זום לופה',
    'Webcam bubble': 'camera face video מצלמה פנים וידאו', 'Pin / unpin active window': 'always on top תמיד למעלה נעיצה נעץ', 'DemoType — type prepared text': 'auto type הקלדה אוטומטית', 'DemoType text…': 'הקלדה אוטומטית',
    'DemoMirror — show on another screen': 'projector duplicate מקרן שיקוף שכפול מסך',
    'Pen': 'draw brush עיפרון מכחול ציור', 'Highlighter': 'marker yellow טוש סימון הדגשה זרחן', 'Eraser': 'rubber delete גומי מחיקה', 'Select': 'move arrow חץ הזזה סימון', 'Hand': 'pan move canvas יד הזזה גרירה קנבס', 'Text': 'type write כתיבה הקלדה מילים',
    'Sticky note': 'post-it memo ממו מדבקה פתקית', 'Laser pointer': 'dot נקודה אדומה', 'Spotlight': 'focus dark פוקוס החשכה אור', 'Numbered step': 'counter 123 מספרים מונה', 'Picture stamps…': 'sticker emoji check מדבקות אימוג׳י וי',
    'Blur / pixelate area': 'hide censor pixel mosaic צנזור הסתרת פרטים', 'Paint bucket — fill a shape, loop, note or picture': 'fill מילוי צביעה', 'Crosshair & measure': 'distance pixels size מרחק אורך פיקסלים',
    'Protractor (angle)': 'degrees מעלות זוויות', 'Ruler (straight edge)': 'line cm סרגל קו ישר ס״מ', 'Ink to shape': 'recognise smart צורות חכם תיקון זיהוי', 'Fading ink': 'disappear temporary נעלם זמני נמחק לבד', 'Hide ink on screen': 'eye clean הסתרה עין',
    'Filled shapes': 'fill solid מילוי', 'Menu of colours and tools': 'round radial wheel עגול מהיר',
    'Undo': 'back cancel חזרה אחורה לבטל', 'Redo': 'forward קדימה', 'Erase the page': 'clear delete ניקוי נקה מחק הכל', 'Select all': 'הכל סימון', 'Duplicate': 'copy clone עותק', 'Delete the selected objects': 'remove הסרה',
    'Thicker': 'size width bigger עובי גודל גדול רוחב', 'Thinner': 'size width smaller עובי גודל קטן רוחב',
    'New page': 'add blank דף נוסף ריק הוספה', 'Next page': 'forward דף קדימה', 'Previous page': 'back דף אחורה', 'First page': 'דף התחלה', 'Last page': 'דף סוף', 'Delete this page': 'remove דף הסרה', 'Delete all pages': 'דפים clear ניקוי',
    'Save image…': 'export png jpg שמור ייצוא', 'Copy image': 'clipboard העתק', 'Print…': 'printer מדפסת להדפיס', 'This page as PDF…': 'export ייצוא דף', 'This page as SVG…': 'export vector ייצוא וקטורי', 'Open in another program': 'paint edit',
    'All pages as pictures…': 'export png ייצוא דפים', 'All pages as one PDF…': 'export ייצוא דפים', 'Print all pages…': 'printer מדפסת דפים',
    'All whiteboards…': 'gallery manage גלריה ניהול רשימה', 'New whiteboard': 'create יצירה', 'Open project…': 'file load קובץ טעינה', 'Save project…': 'file backup קובץ גיבוי',
    'Settings…': 'options preferences אפשרויות העדפות', 'Shortcuts & help': 'keys keyboard מקשים מקלדת מדריך', 'Choose screen…': 'monitor display צג מסך שני', 'Hide MultiBoard': 'minimise מזעור', 'Quit': 'exit close סגירה לסגור לצאת',
    'Reset toolbar position': 'lost move אבד נעלם מיקום', 'Show / hide the toolbar': 'bar פס כלים', 'Shrink the toolbar to one button': 'mini small מזעור קטן',
    'Settings: Zoom': 'magnification level zoomit animation smooth הגדלה זום רמה אנימציה החלקה', 'Animate zooming in and out': 'zoom animation smooth זום תנועה', 'Smooth the zoomed picture (off: sharp pixels)': 'zoom pixels זום פיקסלים חד',
    'While drawing, show the tool next to the mouse pointer': 'cursor mark icon סמן עכבר סימון צורה', 'Light mode': 'dark white bright theme appearance day night בהיר כהה לילה יום ערכת נושא עיצוב מראה',
    'Settings: Hotkeys': 'keyboard shortcuts change מקשים מקלדת קיצורים שינוי', 'Settings: General': 'language hebrew english startup שפה עברית אנגלית הפעלה התחלה', 'Settings: Capture': 'screenshot output delay צילום פלט השהיה', 'Settings: Files': 'folder name format תיקייה שם פורמט',
    'Fresh space on the right': 'canvas infinite move pan side קנבס ענק אינסופי הזזה הצידה ימינה', 'Fresh space on the left': 'canvas infinite move pan side קנבס ענק אינסופי הזזה הצידה שמאלה', 'Fresh space below': 'canvas infinite move pan down קנבס ענק הזזה למטה', 'Fresh space above': 'canvas infinite move pan up קנבס ענק הזזה למעלה',
    'Small map of the whiteboard': 'canvas infinite overview minimap navigate קנבס ענק אינסופי ניווט מפה', 'Settings: Whiteboard': 'canvas wheel mouse map קנבס גלגלת עכבר מפה',
    'Zoom in': 'bigger enlarge זום גדול', 'Zoom out': 'smaller זום קטן', 'Zoom to 100%': 'reset actual איפוס זום גודל מקורי', 'Fit everything on screen': 'all זום הכל',
    'See-through board — the live screen stays visible behind it': 'transparent opacity שקיפות שקוף', 'Crop': 'cut trim גזירה לחתוך', 'Grayscale': 'black white שחור לבן',
    'Resize…': 'size scale הקטנה הגדלה מידות', 'Rotate 90°': 'turn', 'Original number-key colours': 'reset איפוס צבעים',
  };

  function extraItems() {
    const out = [], onBoard = S.surface === 'board', view = onBoard || !!S.zoom, C = A.cmd;
    const add = (group, ic, label, hint, fn, more) => out.push({ group, ic, label, hint: hint || '', fn, ...more });
    // Main modes
    add('Main modes', 'pen', 'Draw on the screen (on / off)', A.hk('draw'), C.toggleDraw);
    add('Main modes', 'board', 'Whiteboard on / off', A.hk('board'), () => A.toggleBoard());
    add('Main modes', 'through', 'Back to the mouse cursor', 'Esc', A.leaveToCursor);
    // Screenshots that have a key but no menu row
    add('Screenshots', 'region', 'Capture fixed-size region', A.hk('captureFixed'), () => A.startSnip('region', '', 'fixed'));
    add('Screenshots', 'region', 'Capture freehand shape', A.hk('captureFreehand'), () => A.startSnip('region', '', 'free'));
    // Tools, shapes, colours
    for (const [t, ic, label, key] of [['pen', 'pen', 'Pen', 'P'], ['hl', 'hl', 'Highlighter', 'H'], ['eraser', 'eraser', 'Eraser', 'E'], ['text', 'text', 'Text', 'T'], ['select', 'cursor', 'Select', 'V'], ['pan', 'pan', 'Hand', 'Space']]) {
      add('Tools', ic, label, key, () => A.setTool(t));
    }
    add('Tools', 'palette', 'Menu of colours and tools', '', () => { S.mode = 'draw'; A.refreshUI(); const { W, H } = A.dims(); X.radial(W / 2, H / 2); });
    for (const sh of C.SHAPES) add('Shapes and lines', sh, bare(C.SHAPE_NAMES[sh]), A.toolKey(sh), () => A.setTool(sh));
    for (const [k, c, name] of A.keyColors) add('Colours', '', name, k, () => paintWith(c), { chip: c, words: 'colour color צבע' });
    for (const [id, label] of C.FX) add('Ink style', 'fxi', label, '', () => { drawAgain(); C.setFx(id); }, { check: S.fx === id });
    for (const n of C.FADES) add('Ink style', 'timer', `Fading ink: ${n ? n + ' s' : 'off'}`, '', () => { if (n) drawAgain(); C.setFade(n); }, { check: S.fade === n });
    // Edit
    add('Edit', 'undo', 'Undo', 'Ctrl+Z', A.undo);
    add('Edit', 'redo', 'Redo', 'Ctrl+Y', A.redo);
    add('Edit', 'trash', 'Erase the page', 'X', A.clearAll);
    add('Edit', 'plus', 'Thicker', ']', () => A.changeSize(1));
    add('Edit', 'minus', 'Thinner', '[', () => A.changeSize(-1));
    add('Edit', 'cursor', 'Select all', 'Ctrl+A', C.selectAll);
    const withSel = (fn) => () => { if (S.sel.size) fn(); else A.toast('Select something first (V)', [], 2500); };
    add('Edit', 'copy', 'Duplicate', 'Ctrl+D', withSel(C.duplicateSelection));
    add('Edit', 'trash', 'Delete the selected objects', 'Del', withSel(C.deleteSelection));
    add('Edit', 'front', 'Bring to front', '', withSel(() => C.reorderSelection(true)));
    add('Edit', 'back', 'Send to back', '', withSel(() => C.reorderSelection(false)));
    // Pages, view, whiteboards
    add('Pages', 'next', 'Next page', 'PgDn', () => C.pageStep(1));
    add('Pages', 'prev', 'Previous page', 'PgUp', () => C.pageStep(-1));
    add('Pages', 'prev', 'First page', 'Home', () => C.pageTo(0));
    add('Pages', 'next', 'Last page', 'End', () => C.pageTo(Infinity));
    add('Pages', 'trash', 'Delete this page', 'Ctrl+W', C.removePage);
    if (view) {
      add('View', 'plus', 'Zoom in', 'Ctrl +', () => C.zoomBy(1.25));
      add('View', 'minus', 'Zoom out', 'Ctrl −', () => C.zoomBy(0.8));
      add('View', 'zoom', 'Zoom to 100%', 'Ctrl+0', () => C.zoomTo(100));
      if (onBoard) {
        add('View', 'region', 'Fit everything on screen', 'Ctrl+9', C.fitView);
        for (const [ic, label, key, x, y] of [['next', 'Fresh space on the right', 'Ctrl+→', 1, 0], ['prev', 'Fresh space on the left', 'Ctrl+←', -1, 0], ['back', 'Fresh space below', 'Ctrl+↓', 0, 1], ['front', 'Fresh space above', 'Ctrl+↑', 0, -1]]) add('View', ic, label, key, () => C.screenStep(x, y));
        add('View', 'map', 'Small map of the whiteboard', '', MB.nav.toggle, { check: S.cfg.board.map });
      }
    }
    add('Whiteboards', 'plus', 'New whiteboard', '', C.newBoard);
    C.BOARD_BGS.forEach((c, i) => add('Board background', '', bare(C.BG_NAMES[i]), i === 0 ? 'W' : i === 1 ? 'K' : '', () => C.boardWith(() => C.setBoardBg(c)), { chip: c, words: 'board background לוח רקע' }));
    for (const p of C.PATTERNS) add('Board background', 'grid', 'Background: ' + C.PATTERN_NAMES[p], '', () => C.boardWith(() => C.setPattern(p)), { words: { axis: 'graph coordinates גרף מערכת צירים קואורדינטות', lines: 'notebook מחברת שורות', grid: 'squares math משבצות חשבון' }[p] || '' });
    add('Board background', 'glass', 'See-through board — the live screen stays visible behind it', '', () => C.boardWith(C.cycleGlass));
    // Pictures: the selected one, the one in the editor, or the only one on the page
    const idle = !C.picture();
    const pic = (ic, label, fn) => add('Picture', ic, label, '', () => { const o = C.picture(); if (o) { S.sel = new Set([o]); S.tool = 'select'; S.mode = 'draw'; A.refreshUI(); fn(o); } else A.toast('Select a picture first', [], 2500); }, { words: 'picture image photo תמונה', idle });
    pic('crop', 'Crop', C.startCrop);
    pic('region', 'Resize…', (o) => X.resizeImage(o));
    pic('rot90', 'Rotate 90°', (o) => C.imageOp(o, 'rot90'));
    pic('flipH', 'Flip left ↔ right', (o) => C.imageOp(o, 'flipH'));
    pic('flipV', 'Flip top ↔ bottom', (o) => C.imageOp(o, 'flipV'));
    pic('fxi', 'Brightness, contrast, colour…', (o) => X.adjust(o));
    for (const [k, v] of Object.entries(C.FILTERS)) pic('fxi', v[0], (o) => C.imageOp(o, k));
    for (const [k, label] of [['sharpen', 'Sharpen'], ['pixel', 'Pixelate'], ['frame', 'Add frame (pen colour)'], ['shadow', 'Add shadow']]) pic('fxi', label, (o) => C.imageOp(o, k));
    pic('text', 'Watermark…', (o) => X.watermark(o));
    pic('ocr', 'Read text (OCR)', (o) => X.ocrImage(o));
    pic('pin', 'Pin to screen', (o) => MB.f.pinImageObj(o));
    if (S.editor) add('Picture', 'boards', 'Add to board', '', C.editorToBoard);
    // Toolbar and settings
    const bar = (fn) => () => { const t = S.cfg.general.toolbar; fn(t); A.saveCfg(); A.applyToolbarLayout(); A.refreshUI(); };
    add('Toolbar', 'hide', 'Show / hide the toolbar', A.hk('toolbar'), A.toggleToolbar);
    add('Toolbar', 'minus', S.cfg.general.toolbar.mini ? 'Show the toolbar' : 'Shrink the toolbar to one button', '', bar((t) => { t.mini = !t.mini; }));
    for (const [d, label] of [['left', 'Docked left'], ['right', 'Docked right'], ['top', 'Docked top'], ['bottom', 'Docked bottom'], ['float', 'Free — drag it anywhere']]) {
      add('Toolbar', 'window', label, '', bar((t) => { t.dock = d; t.mini = false; }), { check: S.cfg.general.toolbar.dock === d, words: 'toolbar סרגל כלים' });
    }
    for (const [tab, label] of [['general', 'Settings: General'], ['capture', 'Settings: Capture'], ['zoom', 'Settings: Zoom'], ['board', 'Settings: Whiteboard'], ['file', 'Settings: Files'], ['hotkeys', 'Settings: Hotkeys']]) add('Settings', 'gear', label, '', () => X.showSettings(tab));
    for (const [part, key, label] of [['capture', 'cursor', 'Include the mouse pointer in screenshots'], ['capture', 'sound', 'Play a sound when capturing'], ['capture', 'loupe', 'Show the magnifier while selecting'], ['file', 'autoSave', 'Automatically save every capture'],
      ['zoom', 'animate', 'Animate zooming in and out'], ['zoom', 'smooth', 'Smooth the zoomed picture (off: sharp pixels)'], ['general', 'toolMark', 'While drawing, show the tool next to the mouse pointer']]) {
      add('Settings', 'gear', label, '', () => { const o = S.cfg[part]; o[key] = !o[key]; A.saveCfg(); A.showPointer(); A.toast(`${label}: ${o[key] ? 'on' : 'off'}`, [], 2200); }, { check: !!S.cfg[part][key] });
    }
    A.keyColors.forEach(([k, c]) => add('Number keys', '', `Put this colour on key ${k}`, k, () => A.setKeyColor(k, S.color), { chip: c, quiet: true, words: 'assign customise colour שיוך התאמה צבע מקש' }));
    if (A.keyColorsChanged()) add('Number keys', 'repeat', 'Original number-key colours', '', A.resetKeyColors);
    return out;
  }
  const bare = (s) => s.replace(/ \([^)]*\)$/, ''); // "Line (L)" -> "Line": the key has its own place in the row
  // a colour or an ink style is for drawing with: leave mouse mode, and leave tools that have no colour
  function drawAgain() {
    if (S.tool === 'select' && S.sel.size) return; // the selected objects get the colour
    if (['eraser', 'laser', 'spot', 'pan', 'select', 'measure', 'protractor'].includes(S.tool)) A.setTool('pen');
    else if (S.mode !== 'draw') A.setMode('draw');
  }
  function paintWith(c) { drawAgain(); A.setColor(c); }

  // "timer 15", "עמוד 3", "עובי 8", or only a number
  const NUMBERS = [
    { ic: 'timer', words: 'timer break clock minutes min טיימר הפסקה שעון דקות דקה', label: (n) => `Break timer: ${n} min`, ok: (n) => n >= 1 && n <= 999, plain: true, fn: (n) => A.cmd.startTimerFor(n) },
    { ic: 'next', words: 'page go עמוד דף מעבר', label: (n) => `Go to page ${n}`, ok: (n) => n >= 1 && n <= A.cmd.pageCount(), plain: true, fn: (n) => A.cmd.pageTo(n - 1) },
    { ic: 'pen', words: 'thickness width size pen עובי רוחב גודל עט', label: (n) => `Pen thickness: ${n}`, ok: (n) => n >= 1 && n <= 40, plain: true, fn: (n) => A.cmd.setSize('pen', n) },
    { ic: 'hl', words: 'thickness width highlighter עובי רוחב מרקר', label: (n) => `Highlighter width: ${n}`, ok: (n) => n >= 1 && n <= 40, fn: (n) => A.cmd.setSize('hl', n) },
    { ic: 'text', words: 'text font size טקסט גופן פונט גודל', label: (n) => `Text size: ${n}`, ok: (n) => n >= 1 && n <= 40, fn: (n) => A.cmd.setSize('text', n) },
    { ic: 'zoom', words: 'zoom זום הגדלה', label: (n) => `Zoom: ${n}%`, ok: (n) => n >= 10 && n <= 2000 && S.surface === 'board', fn: (n) => A.cmd.zoomTo(n) },
  ];
  function typedValues(q) {
    const out = [], hex = q.trim().match(/^#?([0-9a-f]{6}|[0-9a-f]{3})$/i);
    if (hex && (q.includes('#') || /[a-f]/i.test(hex[1]) && hex[1].length === 6)) {
      const h = hex[1].length === 3 ? hex[1].replace(/./g, '$&$&') : hex[1], c = '#' + h.toLowerCase();
      out.push({ id: '', group: 'Colours', ic: '', chip: c, label: `Pen colour: ${c}`, hint: '', fn: () => paintWith(c) });
    }
    const m = q.match(/\d+/g);
    if (!m || m.length > 1 || q.includes('#')) return out;
    const n = +m[0], rest = words(norm(q.replace(m[0], ' ').replace(/%/g, ' ')));
    for (const d of NUMBERS) {
      const w = words(norm(d.words));
      if (!d.ok(n) || (rest.length ? !rest.every((t) => w.some((x) => match(t, x, false) >= 50)) : !d.plain)) continue;
      out.push({ id: '', group: '', ic: d.ic, label: d.label(n), hint: '', fn: () => d.fn(n) });
    }
    return out;
  }

  // ---- matching ---------------------------------------------------------------------------
  const FINAL = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' };
  // one character in, one character out, so a match can be marked in the original text
  const norm = (s) => String(s).toLowerCase().replace(/[ךםןףץ]/g, (c) => FINAL[c]).replace(/[^\p{L}\p{N}+#]/gu, ' ');
  const words = (s) => s.split(' ').filter(Boolean);
  // the same physical keys on a Hebrew and on an English keyboard
  const EN = "qwertyuiop[]asdfghjkl;'zxcvbnm,./", HE = "/'קראטוןםפ][שדגכעיחלךף,זסבהנמצתץ.";
  const swap = (s, from, to) => [...s.toLowerCase()].map((c) => { const i = from.indexOf(c); return i < 0 ? c : to[i]; }).join('');

  // the forms of a typed word that count as the same: צילומים -> צילום, הטיימר -> טיימר, שמירה <-> שמירת
  function forms(t) {
    const f = [[t, 1]];
    if (/^[\u05d0-\u05ea]+$/.test(t)) {
      if (t.length >= 3 && t.endsWith('ה')) f.push([t.slice(0, -1) + 'ת', 0.95]);
      if (t.length >= 3 && t.endsWith('ת')) f.push([t.slice(0, -1) + 'ה', 0.95]);
      if (t.length >= 5 && /(ימ|ות)$/.test(t)) f.push([t.slice(0, -2), 0.85]);
      if (t.length >= 4 && /^[הולבמשכ]/.test(t)) f.push([t.slice(1), 0.8]);
    } else if (t.length >= 4 && t.endsWith('s')) f.push([t.slice(0, -1), 0.9]);
    return f;
  }
  // is b within `max` typing mistakes of a (a missing, extra, wrong or swapped letter)?
  function near(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return false;
    let p2 = [], p = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const c = [i];
      for (let j = 1; j <= b.length; j++) {
        c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1);
      }
      p2 = p; p = c;
    }
    return p[b.length] <= max;
  }
  function match(t, w, loose) {
    let best = 0;
    for (const [f, k] of forms(t)) {
      const s = w === f ? 100 : w.startsWith(f) ? 85 : f.length >= 2 && w.includes(f) ? 50 : 0;
      if (s * k > best) best = s * k;
    }
    if (!best && loose && t.length >= 4) {
      const max = t.length >= 7 ? 2 : 1;
      if (near(t, w, max) || near(t, w.slice(0, t.length), max)) best = 40;
    }
    return best;
  }
  // which of several equal finds comes first: the everyday ones, before settings and before picture commands with no picture there
  const EVERYDAY = new Set(['Capture region / shape', 'Whiteboard on / off', 'Settings…', 'Print…', 'Save image…', 'New page']);
  const weight = (it) => (it.group === 'Main modes' || EVERYDAY.has(it.label) ? 12 : it.idle ? -40 : it.group === 'Settings' ? -12 : 0);
  // a word that starts with "the" is also found without it: הלוחות -> לוחות
  const labelWords = (s) => { const w = words(norm(s)); return w.concat(w.filter((x) => x.length >= 4 && x[0] === 'ה').map((x) => x.slice(1))); };
  function prepare(it) {
    const other = it.he || I.translate(it.label);
    if (it.id === undefined) it.id = it.group + '/' + it.label;
    it.text = it.text || T(it.label);
    it.wLabel = labelWords(it.label + ' ' + other);
    it.wMore = words(norm((it.words || '') + ' ' + (WORDS[it.label] || WORDS[it.label.replace(/: .*$/, '')] || '')));
    it.wGroup = words(norm(it.group + ' ' + I.translate(it.group)));
    it.nKey = norm(it.hint || '').replace(/ /g, '');
    return it;
  }
  function score(it, q, toks, loose) {
    let sum = 0;
    for (const t of toks) {
      let b = 0;
      for (const w of it.wLabel) b = Math.max(b, match(t, w, loose));
      for (const w of it.wMore) b = Math.max(b, match(t, w, loose) * 0.85);
      for (const w of it.wGroup) b = Math.max(b, match(t, w, false) * 0.4);
      if (!b) return 0;
      sum += b;
    }
    const n = norm(it.text).trim();
    return sum / toks.length + (n === q ? 45 : n.startsWith(q) ? 25 : 0) - Math.min(8, n.length / 8) + weight(it) + (recent.includes(it.id) ? 8 : 0);
  }
  function find(raw) {
    raw = raw.replace(/[\u0591-\u05c7]/g, ''); // vowel points
    const tries = [raw, swap(raw, EN, HE), swap(raw, HE, EN)];
    for (const loose of [false, true]) {
      for (const text of tries) {
        const q = norm(text).trim(), toks = words(q);
        const typed = loose ? [] : typedValues(text).map(prepare);
        if (!toks.length) continue;
        const key = q.replace(/ /g, '');
        const hits = [];
        for (const it of items) {
          // the shortcut itself can be typed as well: "p", "ctrl+s"
          const s = it.nKey && it.nKey === key ? 160 : score(it, q, toks, loose);
          if (s) hits.push([s, it]);
        }
        hits.sort((a, b) => b[0] - a[0]);
        const list = typed.concat(hits.slice(0, 40).map((h) => h[1]));
        if (list.length) return { list, toks };
      }
    }
    return { list: [], toks: [] };
  }

  // ---- recently used ------------------------------------------------------------------------
  let recent = [];
  try { recent = JSON.parse(localStorage.getItem('searchRecent') || '[]').filter((x) => typeof x === 'string').slice(0, 5); } catch { recent = []; }
  function remember(id) {
    if (!id) return;
    recent = [id, ...recent.filter((x) => x !== id)].slice(0, 5);
    try { localStorage.setItem('searchRecent', JSON.stringify(recent)); } catch { /* optional */ }
  }

  // ---- the window ---------------------------------------------------------------------------
  let box = null, input = null, list = null, items = [], shown = [], at = 0;

  function collect() {
    const menu = A.menuItems().filter((m) => m.label !== SELF).map((m) => ({ ...m, group: REGROUP[m.label] || m.group }));
    items = menu.concat(extraItems()).map(prepare);
    const seen = new Set();
    items = items.filter((it) => !seen.has(it.id) && seen.add(it.id));
    const order = (g) => { const i = GROUPS.indexOf(g); return i < 0 ? GROUPS.length : i; };
    items = items.map((it, i) => [it, i]).sort((a, b) => order(a[0].group) - order(b[0].group) || (a[0].group === 'Main modes' ? MODES.indexOf(a[0].label) - MODES.indexOf(b[0].label) : a[1] - b[1])).map((x) => x[0]);
  }
  const SELF = 'Search for any command…';

  // the label with the letters that were typed in bold
  function marked(text, toks) {
    const span = el('span', 'cmdk-label'), n = norm(text);
    if (!toks.length || n.length !== text.length) { span.textContent = text; return span; }
    const on = new Array(text.length).fill(false);
    for (const t of toks) for (const [f] of forms(t)) {
      let i = -1;
      while ((i = n.indexOf(f, i + 1)) >= 0) if (f.length > 1 || i === 0 || n[i - 1] === ' ') { on.fill(true, i, i + f.length); if (f.length === 1) break; }
    }
    for (let i = 0; i < text.length;) {
      let j = i; while (j < text.length && on[j] === on[i]) j++;
      span.appendChild(on[i] ? el('b', '', text.slice(i, j)) : document.createTextNode(text.slice(i, j)));
      i = j;
    }
    return span;
  }
  function draw() {
    const q = input.value.trim();
    list.textContent = ''; shown = []; at = 0;
    const put = (it, toks, withGroup) => {
      const b = el('div', 'row'), i = shown.length;
      b.id = 'cmdk-' + i; b.setAttribute('role', 'option');
      if (it.chip) { const c = el('i', 'cmdk-chip'); c.style.background = it.chip; b.appendChild(c); } else b.insertAdjacentHTML('beforeend', A.icon(it.ic));
      b.appendChild(marked(it.text, toks));
      if (withGroup && it.group) b.appendChild(el('span', 'cmdk-group', T(it.group)));
      b.appendChild(el('span', 'grow'));
      if (it.check) b.appendChild(el('span', 'cmdk-check', '✓'));
      if (it.hint) b.appendChild(el('kbd', '', it.hint));
      b.onclick = () => run(it);
      b.onpointermove = (e) => { if (at !== i && (e.movementX || e.movementY)) choose(i, false); };
      list.appendChild(b); shown.push({ it, b });
    };
    if (q) {
      const r = find(q);
      for (const it of r.list) put(it, r.toks, true);
      if (!r.list.length) list.appendChild(el('div', 'cmdk-none', T('Nothing was found. Try another word — for example: capture, colour, timer.')));
    } else {
      const last = recent.map((id) => items.find((it) => it.id === id)).filter(Boolean);
      if (last.length) { list.appendChild(el('div', 'fly-label', T('Recently used'))); for (const it of last) put(it, [], true); }
      let g = null;
      for (const it of items) {
        if (it.quiet) continue;
        if (it.group !== g) { g = it.group; list.appendChild(el('div', 'fly-label', T(g))); }
        put(it, [], false);
      }
    }
    list.scrollTop = 0;
    choose(0, false);
  }
  function choose(i, scroll) {
    if (!shown.length) { input.removeAttribute('aria-activedescendant'); return; }
    if (shown[at]) { shown[at].b.classList.remove('sel'); shown[at].b.removeAttribute('aria-selected'); }
    at = Math.max(0, Math.min(shown.length - 1, i));
    const b = shown[at].b;
    b.classList.add('sel'); b.setAttribute('aria-selected', 'true');
    input.setAttribute('aria-activedescendant', b.id);
    if (scroll !== false) { if (at === 0) list.scrollTop = 0; else b.scrollIntoView({ block: 'nearest' }); }
  }
  function onKey(e) {
    const n = shown.length, page = Math.max(1, Math.floor(list.clientHeight / 36) - 1);
    e.stopPropagation(); // nothing typed here may reach the single-key shortcuts
    if (e.isComposing) return;
    if (e.key === 'Escape' || (e.ctrlKey && e.code === 'KeyK')) close();
    else if (e.key === 'Enter') { if (shown[at]) run(shown[at].it); }
    else if (e.key === 'ArrowDown') choose(n ? (at + 1) % n : 0);
    else if (e.key === 'ArrowUp') choose(n ? (at + n - 1) % n : 0);
    else if (e.key === 'PageDown') choose(at + page);
    else if (e.key === 'PageUp') choose(at - page);
    else if (e.key === 'Tab') { /* the keyboard stays here */ } else { if (document.activeElement !== input) input.focus(); return; }
    e.preventDefault();
  }
  function close() {
    if (!box) return;
    box.remove(); box = null; items = []; shown = [];
    document.removeEventListener('keydown', onKey, true);
    S.search = false;
    A.applyInteractivity();
  }
  function run(it) {
    // from mouse mode the program underneath gets the keyboard back first; "front" commands act on that program
    const passive = S.mode === 'cursor' && S.surface === 'screen' && !S.zoom;
    remember(it.id);
    close();
    setTimeout(() => {
      Promise.resolve(it.fn()).catch((err) => A.toast(String((err && err.message) || err)));
      if (!it.keep) return;
      // a check mark or a choice inside a menu: say what it is now
      A.refreshUI(); A.savePrefs();
      const now = A.menuItems().map(prepare).find((x) => x.id === it.id);
      if (now) A.toast(now.check === undefined ? now.label : `${now.label}: ${now.check ? 'on' : 'off'}`, [], 2200);
    }, passive ? (FRONT.has(it.label) ? 350 : 60) : 0);
  }
  const FRONT = new Set(['Capture the active window', 'Pin / unpin active window', 'DemoType — type prepared text']);

  X.search = () => {
    if (box) { close(); return; }
    if (S.snip || S.timer || S.dialog || S.hold > 0) return;
    A.cmd.commitEdit();
    if (S.modal) A.closeModal();
    A.closeFlyouts();
    collect();
    box = el('div', 'ui hitui'); box.id = 'cmdk'; box.dataset.notr = '';
    const panel = el('div', 'cmdk-box'), head = el('div', 'cmdk-head'), foot = el('div', 'cmdk-foot');
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); panel.setAttribute('aria-label', T('Search for any command'));
    input = document.createElement('input');
    input.type = 'text'; input.spellcheck = false; input.dir = MB.lang === 'he' ? 'rtl' : 'ltr'; input.placeholder = T('What do you want to do?');
    for (const [k, v] of [['role', 'combobox'], ['aria-expanded', 'true'], ['aria-controls', 'cmdk-list'], ['aria-autocomplete', 'list'], ['aria-label', T('Search for any command')]]) input.setAttribute(k, v);
    input.oninput = draw;
    head.innerHTML = A.icon('search'); head.appendChild(input);
    list = el('div', 'cmdk-list'); list.id = 'cmdk-list'; list.setAttribute('role', 'listbox');
    list.addEventListener('pointerdown', (e) => { if (e.target !== list) e.preventDefault(); }); // keep the keyboard in the box
    for (const [k, t] of [['↑ ↓', 'choose'], ['Enter', 'run'], ['Esc', 'close']]) foot.append(el('kbd', '', k), el('span', '', T(t)));
    foot.appendChild(el('span', 'cmdk-tip', T('Also try: timer 15 · thickness 8 · #ff8800')));
    panel.append(head, list, foot); box.appendChild(panel);
    box.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (e.target === box) close(); });
    box.addEventListener('contextmenu', (e) => e.preventDefault());
    box.addEventListener('wheel', (e) => e.stopPropagation());
    document.body.appendChild(box);
    document.addEventListener('keydown', onKey, true);
    S.search = true;
    A.applyInteractivity();
    draw();
    input.focus();
    // the whiteboards by name; they come from the disk a moment later
    const mine = box;
    api.invoke('boards-list').then((bs) => {
      if (box !== mine || !Array.isArray(bs)) return;
      const more = bs.sort((a, b) => b.updated - a.updated).slice(0, 60).map((b) => {
        const name = b.name || 'Board';
        return prepare({ id: 'board:' + b.id, group: 'Whiteboards', ic: 'board', label: 'Open board: ' + name, text: T('Open board: ') + name, he: I.HE['Open board: '] + name + ' ' + I.translate(name), hint: '', fn: () => A.cmd.switchBoard(b.id) });
      });
      let i = items.length; while (i > 0 && items[i - 1].group !== 'Whiteboards') i--;
      items.splice(i, 0, ...more);
      const keep = at, top = list.scrollTop; // do not move what is under the user's eyes
      draw();
      if (keep && keep < shown.length) { choose(keep, false); list.scrollTop = top; }
    }).catch(() => {});
  };
  X.search.label = SELF;
  X.search.all = () => { // self-test: everything that can be found, and gaps in the word list or the translation
    const was = S.surface, list = [];
    let every = [];
    for (const s of ['board', 'screen']) { S.surface = s; collect(); every = every.concat(items); } // some commands only exist on the whiteboard
    S.surface = was; list.push(...items.map((it) => it.label)); items = every;
    const labels = new Set(items.map((it) => it.label.replace(/^(Fading ink): .*/, '$1')));
    const onlyNow = ['Exit zoom', 'Stop recording', 'Pause recording', 'Original number-key colours'];
    const r = { items: list, unused: Object.keys(WORDS).filter((k) => !labels.has(k) && !onlyNow.includes(k)), untranslated: [...new Set(items.flatMap((it) => [it.label, it.group]))].filter((s) => I.translate(s) === s && s !== 'MultiBoard') };
    items = [];
    return r;
  };
  X.search.test = (q) => { const was = items; collect(); const r = find(q).list.map((it) => it.label); items = was; return r; }; // self-test
})();

'use strict';
// Hebrew interface. The program is written in English; every visible text is looked up here
// and swapped for Hebrew when the language is Hebrew. Texts that are not listed stay English.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MB_I18N = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const HE = {
    // ---- backgrounds, shapes, ink
    'White (W)': 'לבן (W)', 'Black (K)': 'שחור (K)', 'Green chalkboard': 'לוח ירוק', 'Cream paper': 'נייר קרם', 'Navy': 'כחול כהה', 'Graphite': 'גרפיט',
    'Line (L)': 'קו (L)', 'Arrow (A)': 'חץ (A)', 'Double arrow': 'חץ כפול', 'Elbow connector': 'מחבר מרובע', 'Elbow arrow': 'חץ מחבר מרובע',
    'Rectangle (R)': 'מלבן (R)', 'Rounded rectangle': 'מלבן מעוגל', 'Ellipse (O)': 'אליפסה (O)', 'Triangle': 'משולש', 'Diamond': 'מעוין', 'Pentagon': 'מחומש',
    'Hexagon': 'משושה', 'Octagon': 'מתומן', 'Star': 'כוכב', 'Six-point star': 'כוכב בעל שש פינות', 'Burst': 'התפרצות', 'Speech bubble': 'בועת דיבור',
    'Solid': 'רגיל', 'Rainbow': 'קשת', 'Glow': 'זוהר', 'Neon rainbow': 'קשת ניאון',
    // ---- boards
    'Board 1': 'לוח 1', 'Board': 'לוח', 'Not a MultiBoard file': 'זה לא קובץ של MultiBoard', 'That board could not be opened': 'לא ניתן לפתוח את הלוח הזה',
    'New whiteboard': 'לוח חדש', 'Click to rename': 'לחצו לשינוי שם', 'Delete': 'מחיקה', 'Really delete?': 'למחוק באמת?', 'Whiteboards': 'לוחות',
    'Board colour changed': 'צבע הלוח שונה',
    'Click a shape, a closed line, a note or a picture to fill it': 'לחצו על צורה, קו סגור, פתק או תמונה כדי למלא אותם',
    'That line is not closed — draw a full loop to fill it': 'הקו אינו סגור — ציירו לולאה שלמה כדי למלא',
    'This kind of object cannot be filled': 'אי אפשר למלא עצם מסוג זה',
    // ---- picture effects
    'Grayscale': 'גווני אפור', 'Invert colours': 'היפוך צבעים', 'Sepia': 'ספיה', 'Brighter': 'בהיר יותר', 'Darker': 'כהה יותר', 'More contrast': 'ניגודיות גבוהה יותר',
    'More colour': 'יותר צבע', 'Blur': 'טשטוש', 'Drag over the part of the picture you want to keep': 'גררו על החלק בתמונה שרוצים לשמור',
    'Protractor: click the corner point, then the end of each arm': 'מד זווית: לחצו על נקודת הפינה ואז על קצה כל זרוע',
    'Page deleted': 'העמוד נמחק', 'Undo': 'ביטול', 'Saved': 'נשמר', 'Show in folder': 'הצגה בתיקייה',
    // ---- capture
    'Save…': 'שמירה…', 'Edit': 'עריכה', 'Pin': 'הצמדה', 'Read text': 'קריאת טקסט', 'Capture output failed: ': 'פלט הצילום נכשל: ',
    'Capture & pin on screen': 'צילום והצמדה למסך', 'Capture & pin region on screen': 'צילום והצמדת אזור למסך', 'Pin to screen': 'הצמדה למסך',
    'Opacity 100%': 'אטימות 100%', 'Opacity 80%': 'אטימות 80%', 'Opacity 50%': 'אטימות 50%', 'Close pin': 'סגירת ההצמדה', 'Close all pins': 'סגירת כל ההצמדות',
    'Pinned on screen — drag to move, scroll to resize, right-click for options': 'הוצמד למסך — גררו להזזה, גללו לשינוי גודל, קליק ימני לאפשרויות',
    'This page as SVG…': 'העמוד הזה כ-SVG…', 'SVG saved': 'קובץ ה-SVG נשמר', 'SVG export failed: ': 'ייצוא ה-SVG נכשל: ',
    'Click to edit title': 'לחצו לעריכת הכותרת', 'Type a number = minutes  ·  ↑ ↓ adjust (Shift = ±5m)  ·  Space pause  ·  Esc close': 'הקלדת מספר = דקות  ·  ↑ ↓ שינוי זמן (Shift = ±5 דק׳)  ·  רווח השהיה  ·  Esc סגירה',
    'Recent captures…': 'צילומים אחרונים…', 'Recent captures': 'צילומים אחרונים', 'Recent captures history': 'היסטוריית צילומים אחרונים',
    'No recent captures yet.': 'אין צילומים אחרונים עדיין.', 'Clear all': 'ניקוי הכול', 'Capture history cleared': 'היסטוריית הצילומים נוקתה',
    'That capture is no longer available': 'הצילום הזה כבר אינו זמין', 'Click to edit': 'לחצו לעריכה',
    'Pin / unpin active window': 'הצמדת / ביטול הצמדת החלון הפעיל', 'Pin / unpin active window on top': 'הצמדת / ביטול הצמדת החלון הפעיל מעל כולם',
    'Pinned on top: ': 'הוצמד מעל כל החלונות: ', 'Unpinned: ': 'בוטלה הצמדת החלון: ', 'Could not pin window: ': 'לא ניתן להצמיד את החלון: ',
    'Resize…': 'שינוי גודל…', 'Resize image': 'שינוי גודל תמונה', 'Width': 'רוחב', 'Height': 'גובה', 'Scale': 'קנה מידה', 'Keep proportions': 'שמירה על יחס ממדים',
    'Save': 'שמירה', 'Print': 'הדפסה', 'Rotate': 'סיבוב', 'Flip': 'היפוך', 'Colours': 'צבעים', 'Frame': 'מסגרת', 'Shadow': 'צל',
    'Arrow': 'חץ', 'Rect': 'מלבן', 'Pen': 'עט', 'Highlight': 'מרקר', 'Steps': 'שלבים', 'Redo': 'בצע שוב',
    'Could not find the active window: ': 'לא נמצא החלון הפעיל: ', 'No window to capture was found': 'לא נמצא חלון לצילום',
    'Nothing to repeat yet — capture a region first': 'אין מה לחזור עליו עדיין — צלמו אזור קודם', 'Copied to clipboard': 'הועתק ללוח', 'Open folder': 'פתיחת התיקייה',
    'Could not open it: ': 'לא ניתן לפתוח: ', 'PDF export failed: ': 'ייצוא ה-PDF נכשל: ',
    'Rectangle': 'מלבן', 'Ellipse': 'אליפסה', 'Freehand': 'ציור חופשי', 'Fixed size': 'גודל קבוע', 'Esc to cancel': 'Esc לביטול',
    '  — copied, and set as pen colour': '  — הועתק והוגדר כצבע העט', 'All codes…': 'כל הקודים…',
    'No capturable windows found (minimised windows cannot be captured).': 'לא נמצאו חלונות לצילום (אי אפשר לצלם חלונות ממוזערים).',
    'That window could not be captured': 'לא ניתן לצלם את החלון הזה', 'Capture a window': 'צילום חלון',
    'Microphone not available — recording without sound': 'המיקרופון אינו זמין — מקליט בלי קול', 'Recording saved': 'ההקלטה נשמרה', 'Recording could not start: ': 'לא ניתן להתחיל הקלטה: ',
    'Blur works on a frozen picture — use Zoom, the whiteboard, or edit a capture': 'טשטוש פועל על תמונה קפואה — השתמשו בהגדלה, בלוח או בעריכת צילום',
    // ---- toolbar tooltips and menus
    'Drag to move the toolbar': 'גררו כדי להזיז את סרגל הכלים', 'Recording — click to stop': 'מקליט — לחצו כדי לעצור',
    'Use the computer normally — clicks pass through (Esc)': 'עבודה רגילה במחשב — הקליקים עוברים דרך השכבה (Esc)',
    'Hide / show everything drawn (I)': 'הסתרה / הצגה של כל מה שצויר (I)', 'Select — move, resize, rotate (V)': 'בחירה — הזזה, שינוי גודל וסיבוב (V)',
    'Hand — drag to move around the board (Space)': 'יד — גררו כדי לנוע על הלוח (רווח)', 'Pen — pressure sensitive (P)': 'עט — רגיש ללחץ (P)', 'Highlighter (H)': 'מרקר (H)', 'Eraser (E)': 'מחק (E)',
    'Shapes and lines': 'צורות וקווים', 'Filled shapes': 'צורות מלאות', 'Text (T)': 'טקסט (T)', 'More tools': 'עוד כלים',
    'Sticky note': 'פתק דביק', 'Laser pointer': 'מצביע לייזר', 'Spotlight': 'זרקור', 'Numbered step': 'שלב ממוספר', 'Picture stamps…': 'חותמות תמונה…',
    'Blur / pixelate area': 'טשטוש / פיקסול אזור', 'Paint bucket — fill a shape, loop, note or picture': 'דלי צבע — מילוי צורה, לולאה, פתק או תמונה',
    'Crosshair & measure': 'כוונת ומדידה', 'Protractor (angle)': 'מד זווית', 'Ruler (straight edge)': 'סרגל', 'Ink to shape': 'דיו לצורה', 'Hide ink on screen': 'הסתרת הדיו שעל המסך',
    'Colour, ink style & thickness': 'צבע, סגנון דיו ועובי', 'Any colour…': 'כל צבע…', 'Ink style': 'סגנון דיו', 'Highlighter width': 'רוחב מרקר', 'Text size': 'גודל טקסט', 'Pen thickness': 'עובי העט',
    'Undo (Ctrl+Z)': 'ביטול (Ctrl+Z)', 'Redo (Ctrl+Y)': 'ביצוע חוזר (Ctrl+Y)', 'Erase everything (X)': 'מחיקת הכול (X)', 'Whiteboard on / off': 'לוח לבן פעיל / כבוי',
    'Capture, zoom, record': 'צילום, הגדלה, הקלטה', 'Capture region / shape': 'צילום אזור / צורה', 'Capture region to a file': 'צילום אזור לקובץ', 'Capture full screen': 'צילום מסך מלא',
    'Capture a window…': 'צילום חלון…', 'Capture the active window': 'צילום החלון הפעיל', 'Capture a window control…': 'צילום רכיב בחלון…', 'Scrolling capture…': 'צילום עם גלילה…',
    'Repeat last capture': 'חזרה על הצילום האחרון', 'Read text from the screen (OCR)': 'קריאת טקסט מהמסך (OCR)', 'Colour picker': 'בורר צבעים', 'Colour palette & codes': 'לוח צבעים וקודים',
    'Magnifier': 'זכוכית מגדלת', 'Exit zoom': 'יציאה מהגדלה', 'Zoom the screen': 'הגדלת המסך', 'Live zoom (screen keeps moving)': 'הגדלה חיה (המסך ממשיך לזוז)',
    'Stop recording': 'עצירת ההקלטה', 'Record the screen': 'הקלטת המסך', 'Record a region…': 'הקלטת אזור…', 'Resume recording': 'המשך הקלטה', 'Pause recording': 'השהיית הקלטה',
    'Record microphone': 'הקלטת מיקרופון', 'Webcam bubble': 'בועת מצלמת רשת', 'Break timer': 'טיימר הפסקה', 'DemoType — type prepared text': 'DemoType — הקלדת טקסט מוכן',
    'DemoType text…': 'טקסט ל-DemoType…', 'DemoMirror — show on another screen': 'DemoMirror — הצגה על מסך אחר',
    'Menu': 'תפריט', 'Save image…': 'שמירת תמונה…', 'Copy image': 'העתקת תמונה', 'Open in another program': 'פתיחה בתוכנה אחרת', 'Print…': 'הדפסה…',
    'This page as PDF…': 'העמוד הזה כ-PDF…', 'All pages as one PDF…': 'כל העמודים בקובץ PDF אחד…', 'All pages as pictures…': 'כל העמודים כתמונות…', 'Delete all pages': 'מחיקת כל העמודים',
    'All whiteboards…': 'כל הלוחות…', 'Open project…': 'פתיחת פרויקט…', 'Save project…': 'שמירת פרויקט…', 'Choose screen…': 'בחירת מסך…', 'Settings…': 'הגדרות…',
    'Shortcuts & help': 'קיצורים ועזרה', 'Hide MultiBoard': 'הסתרת MultiBoard', 'Quit': 'יציאה',
    'Shrink the toolbar to one button': 'כיווץ סרגל הכלים לכפתור אחד', 'Show the toolbar': 'הצגת סרגל הכלים',
    // ---- ruler and selection bar
    'Horizontal': 'אופקי', 'Vertical': 'אנכי', 'Diagonal 45°': 'אלכסוני 45°', 'Pixels': 'פיקסלים', 'Millimetres': 'מילימטרים', 'Centimetres': 'סנטימטרים', 'Inches': 'אינצ׳ים',
    'Centre on screen': 'מרכוז במסך', 'Hide ruler': 'הסתרת הסרגל', 'Duplicate (Ctrl+D)': 'שכפול (Ctrl+D)', 'Bring to front': 'הבאה לחזית', 'Send to back': 'שליחה אחורה',
    'Crop': 'חיתוך', 'Rotate 90°': 'סיבוב 90°', 'Flip left ↔ right': 'היפוך ימין ↔ שמאל', 'Flip top ↔ bottom': 'היפוך למעלה ↔ למטה', 'Effects': 'אפקטים', 'Delete (Del)': 'מחיקה (Del)',
    'Brightness, contrast, colour…': 'בהירות, ניגודיות, צבע…', 'Sharpen': 'חידוד', 'Pixelate': 'פיקסול', 'Add frame (pen colour)': 'הוספת מסגרת (בצבע העט)', 'Add shadow': 'הוספת צל',
    'Watermark…': 'סימן מים…', 'Read text (OCR)': 'קריאת טקסט (OCR)',
    // ---- board bar
    'All whiteboards — open, create, rename': 'כל הלוחות — פתיחה, יצירה ושינוי שם', 'Any background colour': 'כל צבע רקע', 'Background: plain / grid / dots / lines / axes': 'רקע: חלק / רשת / נקודות / שורות / צירים',
    'Background: ': 'רקע: ', 'See-through board — the live screen stays visible behind it': 'לוח שקוף — המסך החי נשאר גלוי מאחוריו', 'Solid board': 'לוח אטום',
    'Previous page (PgUp)': 'העמוד הקודם (PgUp)', 'Next page (PgDn)': 'העמוד הבא (PgDn)', 'New page': 'עמוד חדש', 'Delete this page': 'מחיקת העמוד הזה',
    'New page (Ctrl+N)': 'עמוד חדש (Ctrl+N)', 'Delete this page (Ctrl+W)': 'מחיקת העמוד הזה (Ctrl+W)', 'Print all pages…': 'הדפסת כל העמודים…', 'Zoom out (Ctrl −)': 'הקטנה (Ctrl −)',
    'Zoom — click to reset to 100% (Ctrl 0)': 'זום — לחצו לאיפוס ל-100% (Ctrl 0)', 'Zoom in (Ctrl +)': 'הגדלה (Ctrl +)', 'Fit everything on screen': 'התאמת הכול למסך',
    'Everything is hidden — click the eye to bring it back': 'הכול מוסתר — לחצו על העין כדי להחזיר',
    // ---- shortcut layout: modes on Shift+Alt, single keys inside a mode, pages, round menu
    'Show / hide the toolbar': 'הצגה / הסתרה של סרגל הכלים', 'Pause / resume recording (active only while recording)': 'השהיה / המשך הקלטה (פעיל רק בזמן הקלטה)',
    'Toolbar hidden. Show it again with: ': 'סרגל הכלים מוסתר. להחזרתו: ', 'Copied': 'הועתק', 'Cut': 'נגזר',
    'Pen': 'עט', 'Highlighter': 'מרקר', 'Eraser': 'מחק', 'Text': 'טקסט', 'Select': 'בחירה', 'Erase the page': 'מחיקת העמוד', 'Erase the page (X)': 'מחיקת העמוד (X)',
    'Capture a region': 'צילום אזור', 'Capture a region (S)': 'צילום אזור (S)', 'Back to the mouse': 'חזרה לעכבר', 'Back to the mouse (C)': 'חזרה לעכבר (C)',
    'Show / hide the toolbar (F6)': 'הצגה / הסתרה של סרגל הכלים (F6)', 'Thinner ( [ )': 'דק יותר ( [ )', 'Thicker ( ] )': 'עבה יותר ( ] )',
    'Anywhere in Windows (main modes)': 'בכל מקום ב-Windows (מצבים ראשיים)', 'Screenshots': 'צילומי מסך', 'Tools (one key, inside a mode)': 'כלים (מקש אחד, בתוך מצב)',
    'Pages (screen drawing and whiteboard)': 'עמודים (ציור על המסך ולוח)', 'Pause / resume the recording': 'השהיה / המשך של ההקלטה',
    'Capture a window control': 'צילום רכיב בחלון', 'Scrolling capture': 'צילום עם גלילה', 'Fixed region · Freehand': 'אזור קבוע · צורה חופשית', 'Pin window · DemoType': 'הצמדת חלון · DemoType',
    'Select · Text · Sticky note': 'בחירה · טקסט · פתק', 'Laser · Spotlight': 'לייזר · זרקור', 'Clear the page · Blur': 'מחיקת העמוד · טשטוש', 'Measure · Paint bucket · Protractor': 'מדידה · דלי צבע · מד זווית',
    'Ruler · Hide ink · Magnifier': 'סרגל · הסתרת דיו · זכוכית מגדלת', 'Hand (move around)': 'יד (תנועה על הלוח)', 'Space+drag  or  right-drag': 'רווח+גרירה  או  גרירה בקליק ימני',
    'C  or  Esc': 'C  או  Esc', 'Colours: black blue red green yellow orange pink purple turquoise white': 'צבעים: שחור כחול אדום ירוק צהוב כתום ורוד סגול טורקיז לבן',
    'Black': 'שחור', 'Yellow': 'צהוב', 'Orange': 'כתום', 'Pink': 'ורוד', 'Purple': 'סגול', 'Turquoise': 'טורקיז', 'White': 'לבן',
    'Could not save this board: ': 'לא ניתן לשמור את הלוח: ', 'That board is damaged: ': 'הלוח הזה פגום: ', 'Could not delete: ': 'לא ניתן למחוק: ', 'Could not save the picture: ': 'לא ניתן לשמור את התמונה: ',
    'Could not save the project: ': 'לא ניתן לשמור את הפרויקט: ', 'Could not read that file: ': 'לא ניתן לקרוא את הקובץ: ', 'Not a picture or MultiBoard project: ': 'לא תמונה ולא פרויקט של MultiBoard: ',
    'One finger moves the view and two fingers zoom. Menu → "Draw with a finger" lets a finger draw.': 'אצבע אחת מזיזה את התצוגה ושתי אצבעות מגדילות. תפריט ← ״ציור באצבע״ מאפשר לצייר באצבע.',
    'Colours & magnifier': 'צבעים וזכוכית מגדלת', 'Screen recording': 'הקלטת מסך', 'Presenting': 'הצגה מול קהל', 'This page': 'העמוד הזה', 'All pages': 'כל העמודים',
    'Editor closed without saving': 'העורך נסגר בלי לשמור', 'Reopen': 'פתיחה מחדש', 'Arrows + Enter: exact selection  ·  Esc to cancel': 'חצים + Enter: בחירה מדויקת  ·  Esc לביטול',
    'While selecting: move by one point · start / finish': 'בזמן בחירת אזור: הזזה בנקודה אחת · התחלה / סיום', 'While selecting: rectangle, ellipse, freehand, fixed': 'בזמן בחירת אזור: מלבן, אליפסה, חופשי, קבוע',
    'Break timer: set the minutes': 'טיימר הפסקה: קביעת הדקות', 'Type a number': 'מקלידים מספר', 'Right-click  or  the Menu key': 'קליק ימני  או  מקש התפריט', 'Bigger / smaller text · text colour while typing': 'טקסט גדול / קטן · צבע טקסט בזמן הקלדה',
    // ---- command search
    'Search for any command': 'חיפוש פעולה', 'Search for any command…': 'חיפוש פעולה…', 'Search for any command ( / )': 'חיפוש פעולה ( / )', 'Search': 'חיפוש', 'What do you want to do?': 'מה רוצים לעשות?', 'Recently used': 'בשימוש לאחרונה',
    'choose': 'בחירה', 'run': 'הפעלה', 'close': 'סגירה', 'Also try: timer 15 · thickness 8 · #ff8800': 'אפשר גם: טיימר 15 · עובי 8 · ‎#ff8800',
    'Nothing was found. Try another word — for example: capture, colour, timer.': 'לא נמצאה פעולה. נסו מילה אחרת, למשל: צילום, צבע, טיימר.',
    'Main modes': 'מצבים ראשיים', 'Board background': 'רקע הלוח', 'View': 'תצוגה', 'Picture': 'תמונה', 'Number keys': 'מקשי המספרים', 'Hand': 'יד', 'Line': 'קו', 'Select all': 'בחירת הכול', 'Duplicate': 'שכפול',
    'Delete the selected objects': 'מחיקת העצמים שנבחרו', 'Thicker': 'עבה יותר', 'Thinner': 'דק יותר', 'Next page': 'העמוד הבא', 'Previous page': 'העמוד הקודם', 'First page': 'העמוד הראשון', 'Last page': 'העמוד האחרון',
    'Zoom in': 'הגדלה', 'Zoom out': 'הקטנה', 'Zoom to 100%': 'חזרה ל-100%', 'Open board: ': 'פתיחת לוח: ', 'Select something first (V)': 'קודם בחרו עצם (V)', 'Select a picture first': 'קודם בחרו תמונה',
    'Settings: General': 'הגדרות: כללי', 'Settings: Capture': 'הגדרות: צילום', 'Settings: Files': 'הגדרות: קבצים', 'Settings: Hotkeys': 'הגדרות: מקשי קיצור',
    'Put this colour on a number key…': 'הצבע הזה על מקש מספר…', 'Original number-key colours': 'חזרה לצבעים המקוריים במקשים', 'The number keys have their original colours again': 'המקשים חזרו לצבעים המקוריים', 'Colours of the number keys': 'הצבעים של מקשי המספרים',
    'Menu of colours and tools': 'תפריט עגול של צבעים וכלים', 'Right-click': 'קליק ימני', 'Drag a copy': 'גרירת עותק', 'Ctrl+drag': 'Ctrl+גרירה', 'Copy · Cut · Paste': 'העתקה · גזירה · הדבקה',
    'Copy the whole picture': 'העתקת כל התמונה', 'Ctrl+C with nothing selected  or  Ctrl+Shift+C': 'Ctrl+C בלי בחירה  או  Ctrl+Shift+C',
    'Save image · All pages · Project': 'שמירת תמונה · כל העמודים · פרויקט', 'Print · Print all pages': 'הדפסה · הדפסת כל העמודים', 'All pages as one PDF': 'כל העמודים בקובץ PDF אחד',
    'New page · Delete page': 'עמוד חדש · מחיקת עמוד', 'Next · Previous page': 'עמוד הבא · קודם', 'First · Last page': 'עמוד ראשון · אחרון', 'Reset the view': 'איפוס התצוגה',
    // ---- help
    'Anywhere in Windows': 'בכל מקום ב-Windows', 'Draw on the screen (on / off)': 'ציור על המסך (פעיל / כבוי)', 'Live zoom': 'הגדלה חיה', 'Every other shortcut': 'כל שאר הקיצורים',
    'Settings → Hotkeys (F10)': 'הגדרות ← מקשי קיצור (F10)', 'Whiteboard': 'לוח לבן', 'Capture a region (to clipboard)': 'צילום אזור (ללוח)', 'Capture a region (to a file)': 'צילום אזור (לקובץ)',
    'Capture the full screen': 'צילום המסך המלא', 'Record the screen (start / stop)': 'הקלטת המסך (התחלה / עצירה)', 'Hide / show MultiBoard': 'הסתרה / הצגה של MultiBoard', 'Tools': 'כלים',
    'Pen · Highlighter · Eraser': 'עט · מרקר · מחק', 'Line · Arrow · Rectangle · Ellipse': 'קו · חץ · מלבן · אליפסה', 'Select · Hand · Text': 'בחירה · יד · טקסט', 'Sticky note · Laser · Spotlight': 'פתק · לייזר · זרקור',
    'Blur · Measure · Ruler · Hide ink': 'טשטוש · מדידה · סרגל · הסתרת דיו', 'Protractor · Magnifier · Settings': 'מד זווית · זכוכית מגדלת · הגדרות', 'Colours: red green blue orange yellow pink': 'צבעים: אדום ירוק כחול כתום צהוב ורוד',
    'Thicker / thinner': 'עבה יותר / דק יותר', 'Ctrl+wheel  or  [ ]': 'Ctrl+גלגלת  או  [ ]', 'Select tool': 'כלי הבחירה', 'Move': 'הזזה', 'Drag the object': 'גררו את העצם', 'Resize': 'שינוי גודל',
    'Drag a square (Shift on a corner = stretch)': 'גררו ריבוע (Shift על פינה = מתיחה)', 'Rotate': 'סיבוב', 'Drag the round knob (Shift = 15° steps)': 'גררו את הכפתור העגול (Shift = צעדים של 15°)',
    'Edit a text or note': 'עריכת טקסט או פתק', 'Double-click it': 'לחיצה כפולה עליו', 'Delete · Duplicate · Select all': 'מחיקה · שכפול · בחירת הכול', 'Recolour': 'צביעה מחדש',
    'Pick a colour or ink style': 'בחרו צבע או סגנון דיו', 'While drawing': 'בזמן ציור', 'Straight line / arrow with the pen': 'קו ישר / חץ עם העט', 'Shift / Ctrl+Shift + drag': 'Shift / Ctrl+Shift + גרירה',
    'Rectangle / ellipse with the pen': 'מלבן / אליפסה עם העט', 'Ctrl / Tab + drag': 'Ctrl / Tab + גרירה', 'Undo · Redo': 'ביטול · ביצוע חוזר', 'Erase everything': 'מחיקת הכול',
    'White board · Black board': 'לוח לבן · לוח שחור', 'Back to the mouse cursor': 'חזרה לסמן העכבר', 'Esc  or  right-click': 'Esc  או  קליק ימני', 'Save image · Copy image': 'שמירת תמונה · העתקת תמונה',
    'Paste an image or text': 'הדבקת תמונה או טקסט', 'Whiteboard & zoom': 'לוח והגדלה', 'Zoom in / out': 'הגדלה / הקטנה', 'Wheel, pinch, Ctrl + / −': 'גלגלת, צביטה, Ctrl + / −', 'Move around': 'תנועה על הלוח',
    'Hand tool, Space+drag, right-drag': 'כלי היד, רווח+גרירה, גרירה בקליק ימני', 'Pages': 'עמודים', 'Rotate the ruler': 'סיבוב הסרגל', 'Wheel over it (Shift = 15°)': 'גלגלת מעליו (Shift = 15°)',
    'Pen tablets: pressure comes through Windows Ink — keep “Use Windows Ink” ticked in Wacom Tablet Properties. The eraser end of the pen erases automatically. Every shortcut that works anywhere in Windows can be changed in Settings → Hotkeys (F10).':
      'לוחות ציור: הלחץ מגיע דרך Windows Ink — השאירו את ״Use Windows Ink״ מסומן במאפייני הטאבלט של Wacom. הצד המוחק של העט מוחק אוטומטית. את מקשי הקיצור הכלליים אפשר לשנות בהגדרות (F10).',
    'These shortcuts are taken by another program and are not active: ': 'הקיצורים האלה תפוסים בידי תוכנה אחרת ואינם פעילים: ', 'MultiBoard — shortcuts': 'MultiBoard — קיצורי מקשים',
    'Project saved': 'הפרויקט נשמר', 'Could not open that file: ': 'לא ניתן לפתוח את הקובץ: ', 'Shortcuts already used by another program: ': 'קיצורים שכבר בשימוש בתוכנה אחרת: ',
    // ---- magnifier, OCR, palette
    'The magnifier could not start: ': 'לא ניתן להפעיל את הזכוכית המגדלת: ', 'Reading the text…': 'קורא את הטקסט…', 'Text recognition failed: ': 'זיהוי הטקסט נכשל: ', 'No text was found in that area.': 'לא נמצא טקסט באזור הזה.',
    'Language': 'שפה', 'Recognised as ': 'זוהה כ-', 'Copy': 'העתקה', 'Text copied': 'הטקסט הועתק',
    'Uses the text recognition built into Windows. More languages (Hebrew, for example) appear after adding them in Windows Settings → Time & Language → Language.':
      'משתמש בזיהוי הטקסט המובנה ב-Windows. שפות נוספות (למשל עברית) מופיעות לאחר הוספתן ב-הגדרות Windows ← זמן ושפה ← שפה.',
    'Text found — copied to the clipboard': 'נמצא טקסט — הועתק ללוח', 'Theme colours': 'צבעי ערכת נושא', 'Standard colours': 'צבעים רגילים', 'Click to open the full colour chooser': 'לחצו לפתיחת בורר הצבעים המלא',
    'Pick from screen': 'בחירה מהמסך', 'Copied ': 'הועתק ', 'Use as pen colour': 'שימוש כצבע העט', 'Colour palette': 'לוח צבעים', 'Numbered steps': 'שלבים ממוספרים', 'Place numbered steps': 'הנחת שלבים ממוספרים',
    'Start again from 1': 'התחלה מחדש מ-1', 'The next step will be 1': 'השלב הבא יהיה 1', 'Stamps — drawn in the current colour': 'חותמות — מצוירות בצבע הנוכחי',
    'Click to place the stamp. Use Select to move, resize or turn it.': 'לחצו כדי להניח את החותמת. בכלי הבחירה אפשר להזיז, לשנות גודל ולסובב.', 'Stamps': 'חותמות',
    // ---- screens, modes
    'Only one screen is connected': 'מחובר מסך אחד בלבד', 'Which screen should MultiBoard draw on?': 'על איזה מסך MultiBoard צריך לצייר?', 'Live zoom could not start: ': 'לא ניתן להפעיל הגדלה חיה: ',
    'Live zoom is on — the screen keeps working. Use the small bar or the shortcut to stop.': 'ההגדלה החיה פועלת — המסך ממשיך לעבוד. השתמשו בסרגל הקטן או בקיצור כדי לעצור.',
    'Capture mode — use the tray icon, the small toolbar or your shortcuts. Change this any time in Settings.': 'מצב צילום — השתמשו בסמל במגש, בסרגל הקטן או בקיצורים. אפשר לשנות בכל עת בהגדרות.',
    'Everything': 'הכול', 'Drawing toolbar, whiteboards, capture, recording, zoom and all the tools.': 'סרגל ציור, לוחות, צילום, הקלטה, הגדלה וכל הכלים.',
    'Capture, record & zoom only': 'צילום, הקלטה והגדלה בלבד', 'No drawing toolbar. Screenshots, the picture editor, recording and zoom, from a small toolbar, the tray icon and shortcuts.': 'בלי סרגל ציור. צילומי מסך, עורך תמונות, הקלטה והגדלה — מסרגל קטן, מהסמל במגש ומקיצורים.',
    'Capture only — nothing on screen': 'צילום בלבד — בלי כלום על המסך', 'Just the tray icon and your shortcuts. Uses the least memory: after a quiet minute the window closes until you need it.': 'רק הסמל במגש והקיצורים. חוסך הכי הרבה זיכרון: אחרי דקה של שקט החלון נסגר עד שצריך אותו.',
    'Remember my choice and do not ask again (you can change it in Settings)': 'זכרו את הבחירה שלי ואל תשאלו שוב (אפשר לשנות בהגדרות)', 'How do you want to use MultiBoard now?': 'איך תרצו להשתמש ב-MultiBoard עכשיו?',
    // ---- picture adjustments, watermark
    'Brightness': 'בהירות', 'Contrast': 'ניגודיות', 'Saturation': 'רוויה', 'Hue': 'גוון', 'Green': 'ירוק', 'Blue': 'כחול', 'Cancel': 'ביטול', 'Apply': 'החלה', 'OK': 'אישור', 'Brightness, contrast and colour': 'בהירות, ניגודיות וצבע',
    'plain': 'חלק', 'grid': 'רשת', 'dots': 'נקודות', 'lines': 'שורות', 'x / y axes': 'צירי x / y', 'right-click for options': 'קליק ימני לאפשרויות', 'instant': 'מיידי',
    'Watermark text': 'טקסט סימן המים', 'Bottom right': 'למטה מימין', 'Bottom left': 'למטה משמאל', 'Centre': 'מרכז', 'Repeated across the picture': 'חוזר על פני כל התמונה', 'Text': 'טקסט',
    'Position': 'מיקום', 'Add watermark': 'הוספת סימן מים', 'The watermark uses the current pen colour.': 'סימן המים משתמש בצבע העט הנוכחי.', 'Watermark': 'סימן מים', 'Red': 'אדום',
    // ---- settings
    'General': 'כללי', 'Starting': 'הפעלה', 'When MultiBoard starts': 'כש-MultiBoard מופעל', 'Ask what I want to use': 'לשאול במה אני רוצה להשתמש', 'In capture-only mode, show the small toolbar': 'במצב צילום בלבד — להציג את הסרגל הקטן',
    'Start MultiBoard when Windows starts': 'להפעיל את MultiBoard עם הפעלת Windows',
    'Free memory when idle (with no toolbar showing: after a quiet minute only the tray icon stays; the next shortcut brings it back in about a second)': 'לפנות זיכרון כשהתוכנה לא בשימוש (כשאין סרגל על המסך: אחרי דקה של שקט נשאר רק הסמל במגש; הקיצור הבא מחזיר אותה תוך כשנייה)',
    'Toolbar': 'סרגל כלים', 'Direction': 'כיוון', 'Free — drag it anywhere': 'חופשי — גררו לכל מקום', 'Docked left': 'מעוגן לשמאל', 'Docked right': 'מעוגן לימין', 'Docked top': 'מעוגן למעלה', 'Docked bottom': 'מעוגן למטה',
    'Shrink the toolbar to a single button': 'כיווץ הסרגל לכפתור אחד', 'A docked toolbar turns to fit its edge. Dragging the toolbar frees it again.': 'סרגל מעוגן מסתובב כך שיתאים לקצה. גרירה של הסרגל משחררת אותו שוב.',
    'Capture': 'צילום', 'Send captures to': 'לאן לשלוח צילומים', 'After a capture': 'אחרי צילום', 'Clipboard, then let me choose': 'ללוח, ואז לתת לי לבחור', 'The picture editor': 'עורך התמונות', 'Clipboard only': 'ללוח בלבד',
    'A file in the auto-save folder': 'קובץ בתיקיית השמירה האוטומטית', 'Ask where to save': 'לשאול היכן לשמור', 'Another program': 'תוכנה אחרת', 'Always copy captures to the clipboard as well': 'תמיד להעתיק צילומים גם ללוח',
    'Capture options': 'אפשרויות צילום', 'Wait before capturing': 'המתנה לפני צילום', 'No delay': 'בלי השהיה', 'Darken the area outside the selection': 'החשכת האזור שמחוץ לבחירה', 'Play a sound when capturing': 'השמעת צליל בצילום',
    'Include the mouse pointer in screenshots': 'לכלול את סמן העכבר בצילומי מסך', 'Show the magnifier while selecting': 'הצגת זכוכית מגדלת בזמן בחירה', 'Zoom': 'הגדלה', 'Show grid lines': 'הצגת קווי רשת',
    'Files': 'קבצים', 'File name': 'שם קובץ', 'Name pattern': 'תבנית שם', '%y year · %m month · %d day · %h hour · %n minute · %s second · %c counter · %u user · %w computer · %t Unix time': '%y שנה · %m חודש · %d יום · %h שעה · %n דקה · %s שנייה · %c מונה · %u משתמש · %w מחשב · %t זמן Unix',
    'File format': 'סוג קובץ', 'JPEG quality': 'איכות JPEG', 'WebP quality': 'איכות WebP', 'Auto save': 'שמירה אוטומטית', 'Automatically save every capture': 'לשמור כל צילום אוטומטית', 'Folder': 'תיקייה',
    'Program': 'תוכנה', 'Parameters': 'פרמטרים', 'Leave the program empty to use the Windows default for pictures.': 'השאירו ריק כדי להשתמש בברירת המחדל של Windows לתמונות.',
    'Hotkeys': 'מקשי קיצור', 'Click a box and press the key combination. Backspace clears it. These work anywhere in Windows, so prefer combinations other programs do not use.': 'לחצו על תיבה והקישו את צירוף המקשים. Backspace מנקה. הקיצורים עובדים בכל מקום ב-Windows, לכן העדיפו צירופים שתוכנות אחרות לא משתמשות בהם.',
    'None': 'ללא', 'Reset everything': 'איפוס הכול', 'These shortcuts are used by another program and are not active: ': 'הקיצורים האלה בשימוש בידי תוכנה אחרת ואינם פעילים: ', 'Settings saved': 'ההגדרות נשמרו', 'Settings': 'הגדרות',
    'Interface language': 'שפת הממשק', 'Match Windows': 'כמו Windows', 'English': 'אנגלית', 'Hebrew (עברית)': 'עברית',
    // ---- new features
    'Window-control capture could not start: ': 'לא ניתן להתחיל צילום רכיב: ', 'Move over a window or control — Enter captures it, ↑ picks the larger area, Esc cancels': 'עברו עם העכבר על חלון או רכיב — Enter מצלם אותו, ↑ בוחר שטח גדול יותר, Esc מבטל',
    'The picture could not be matched while scrolling.': 'לא ניתן היה לחבר את התמונות בזמן הגלילה.', 'Scrolling capture failed: ': 'צילום הגלילה נכשל: ', ' Kept what was captured.': ' נשמר מה שצולם.',
    'The area did not scroll — is it the part that scrolls?': 'האזור לא נגלל — האם זה החלק שנגלל?', 'No camera available: ': 'אין מצלמה זמינה: ', 'Small': 'קטן', 'Medium': 'בינוני', 'Large': 'גדול',
    'Circle': 'עיגול', 'Rounded': 'מעוגל', 'Square': 'ריבוע', 'Mirror the picture': 'היפוך תמונה (מראה)', 'Turn the webcam off': 'כיבוי מצלמת הרשת', 'Webcam is on — drag it, scroll to resize, right-click for options': 'מצלמת הרשת פועלת — גררו, גללו לשינוי גודל, קליק ימני לאפשרויות',
    'Write or paste the text. Put [end] on a line of its own to split it into parts: every press of the DemoType key types the next part into the program that has the focus.': 'כתבו או הדביקו את הטקסט. שימו [end] בשורה נפרדת כדי לחלק לחלקים: כל לחיצה על מקש DemoType מקלידה את החלק הבא בתוכנה שנמצאת בפוקוס.',
    'No text yet.': 'אין טקסט עדיין.', 'Typing speed': 'מהירות הקלדה', 'Load a file…': 'טעינת קובץ…', 'Start from the beginning': 'התחלה מההתחלה', 'Done': 'סיום', 'DemoType': 'DemoType',
    'Typed the last part — the next press starts again': 'הוקלד החלק האחרון — הלחיצה הבאה מתחילה מחדש', 'Edit…': 'עריכה…', 'DemoType failed: ': 'DemoType נכשל: ', 'DemoMirror stopped': 'DemoMirror הופסק',
    'DemoMirror needs two screens — only one is connected': 'DemoMirror דורש שני מסכים — מחובר רק אחד', 'Shows everything on the first screen — including what you draw — full screen on the second one. Press Esc on the second screen, or use the DemoMirror key again, to stop.': 'מציג את כל מה שעל המסך הראשון — כולל מה שמציירים — במסך מלא על המסך השני. לעצירה לחצו Esc במסך השני או הקישו שוב את מקש DemoMirror.',
    'Show this screen': 'הצגת המסך הזה', 'on this screen': 'על המסך הזה', 'Fit the whole screen (black bars if needed)': 'התאמת כל המסך (עם פסים שחורים אם צריך)', 'Fill the screen (crop the edges)': 'מילוי המסך (חיתוך הקצוות)', 'Size': 'גודל', 'Start': 'התחלה',
    'DemoMirror is on': 'DemoMirror פועל', 'Stop': 'עצירה', 'DemoMirror': 'DemoMirror', 'Load a file': 'טעינת קובץ', 'Close': 'סגירה', 'Break': 'הפסקה', '↑ ↓ adjust the time  ·  Esc to close': '↑ ↓ שינוי הזמן  ·  Esc לסגירה',
    // ---- QA fixes
    'Add to board': 'הוספה ללוח', 'Added to your whiteboard as a page': 'נוסף ללוח כעמוד', 'Reset toolbar position': 'איפוס מיקום סרגל הכלים',
    'Draw with a finger (instead of moving the view)': 'ציור באצבע (במקום הזזת התצוגה)', 'A finger now draws': 'האצבע מציירת עכשיו', 'A finger now moves the view': 'האצבע מזיזה עכשיו את התצוגה',
    'Pause': 'השהיה', 'Resume': 'המשך', '− 1 min': '− דקה', '+ 1 min': '+ דקה', '1 minute less': 'דקה פחות', '1 minute more': 'דקה יותר',
    'Retry now': 'ניסיון חוזר', 'Save project…': 'שמירת פרויקט…', 'Undo is no longer available — that board is not open any more': 'הביטול אינו זמין עוד — הלוח הזה כבר לא פתוח',
    'That file is empty': 'הקובץ ריק', 'This file has no pages': 'בקובץ אין עמודים', 'This file is not a valid MultiBoard project': 'הקובץ אינו פרויקט MultiBoard תקין',
    'This file has a damaged page': 'בקובץ יש עמוד פגום', 'This file has damaged drawing objects': 'בקובץ יש אובייקטי ציור פגומים', 'That picture could not be read': 'לא ניתן לקרוא את התמונה',
    'Clear shortcut': 'ניקוי קיצור', 'Colour code': 'קוד צבע', 'Colour format': 'פורמט צבע', 'Close': 'סגירה',
    'Keep the last 20 captures in Recent captures (stored on this computer)': 'שמירת 20 הצילומים האחרונים ב"צילומים אחרונים" (נשמר במחשב הזה)',
    'Full screen captures the entire display, including the taskbar (otherwise only the area MultiBoard covers)': 'צילום מסך מלא כולל את כל התצוגה, גם שורת המשימות (אחרת רק האזור ש-MultiBoard מכסה)',
    'Capture only — nothing on screen (tray icon)': 'צילום בלבד — שום דבר על המסך (סמל במגש)',
    'Capture history cleared. Pictures already added to a whiteboard are not affected.': 'היסטוריית הצילומים נמחקה. תמונות שכבר נוספו ללוח לא הושפעו.',
    'This exports whiteboard pages. Open a whiteboard first (the screen drawing is not part of it).': 'הפעולה מייצאת עמודי לוח. פתחו קודם לוח (הציור על המסך אינו חלק ממנו).',
    // ---- shortcut labels (also used by the tray menu)
    'Live zoom (the screen keeps moving)': 'הגדלה חיה (המסך ממשיך לזוז)', 'Whiteboard (on / off)': 'לוח לבן (פעיל / כבוי)', 'White board': 'לוח לבן', 'Black board': 'לוח שחור',
    'Hide / show all ink': 'הסתרה / הצגה של כל הדיו', 'Hide / show MultiBoard completely': 'הסתרה / הצגה מלאה של MultiBoard', 'Capture region (uses the output setting)': 'צילום אזור (לפי הגדרת הפלט)',
    'Capture region (second key)': 'צילום אזור (מקש נוסף)', 'Capture a window': 'צילום חלון', 'Capture fixed-size region': 'צילום אזור בגודל קבוע', 'Capture freehand shape': 'צילום צורה חופשית',
    'Capture a window control (hover and press Enter)': 'צילום רכיב בחלון (מעבר עם העכבר ו-Enter)', 'Scrolling capture (pick the area that scrolls)': 'צילום עם גלילה (בחרו את האזור שנגלל)',
    'Record a region of the screen': 'הקלטת אזור מהמסך', 'Webcam bubble (on / off)': 'בועת מצלמת רשת (פעילה / כבויה)', 'DemoType: type the next prepared text': 'DemoType: הקלדת הטקסט המוכן הבא',
    'DemoMirror: show this screen on another monitor': 'DemoMirror: הצגת המסך הזה על מסך אחר', 'Colour palette': 'לוח צבעים', 'Ruler': 'סרגל', 'Protractor': 'מד זווית',
    'Pause / resume recording': 'השהיה / המשך הקלטה', 'Choose which screen to draw on': 'בחירת המסך לציור', 
    'DemoType — type the next prepared text': 'DemoType — הקלדת הטקסט המוכן הבא', 'Paint bucket': 'דלי צבע',
    'Draw on screen': 'ציור על המסך', 'Zoom': 'הגדלה', 'Capture region': 'צילום אזור', 'Capture window…': 'צילום חלון…', 'Record screen (start / stop)': 'הקלטת מסך (התחלה / עצירה)', 'Show / hide': 'הצגה / הסתרה',
  };

  // texts that contain numbers or names: [pattern, builder]
  const PATTERNS = [
    [/^Capturing in (\d+)…$/, (m) => `מצלם בעוד ${m[1]}…`],
    [/^Captured (.+) — saved$/, (m) => `צולם ${m[1]} — נשמר`],
    [/^Captured (.+) — copied to clipboard$/, (m) => `צולם ${m[1]} — הועתק ללוח`],
    [/^All (\d+) pages deleted$/, (m) => `כל ${m[1]} העמודים נמחקו`],
    [/^PDF saved \((\d+) pages?\)$/, (m) => `ה-PDF נשמר (${m[1]} עמודים)`],
    [/^(\d+) pictures? saved$/, (m) => `${m[1]} תמונות נשמרו`],
    [/^Fading ink: off$/, () => 'דיו נמוג: כבוי'],
    [/^Fading ink: (\d+) s$/, (m) => `דיו נמוג: ${m[1]} שניות`],
    [/^MultiBoard is ready — (.+) to draw, (.+) to zoom, (.+) to find any command$/, (m) => `MultiBoard מוכן — ${m[1]} לציור, ${m[2]} להגדלה, ${m[3]} לחיפוש פעולה`],
    [/^Break timer: (\d+) min$/, (m) => (m[1] === '1' ? 'טיימר הפסקה: דקה אחת' : `טיימר הפסקה: ${m[1]} דקות`)],
    [/^Go to page (\d+)$/, (m) => `מעבר לעמוד ${m[1]}`],
    [/^Pen thickness: (\d+)$/, (m) => `עובי העט: ${m[1]}`],
    [/^Highlighter width: (\d+)$/, (m) => `רוחב מרקר: ${m[1]}`],
    [/^Text size: (\d+)$/, (m) => `גודל טקסט: ${m[1]}`],
    [/^Zoom: (\d+)%$/, (m) => `זום: ${m[1]}%`],
    [/^Pen colour: (#\w+)$/, (m) => `צבע העט: \u200e${m[1]}`],
    [/^Put this colour on key (\d)$/, (m) => `הצבע הזה על מקש ${m[1]}`],
    [/^Key (\d) now has this colour$/, (m) => `הצבע נמצא עכשיו על מקש ${m[1]}`],
    [/^(.+): (on|off)$/, (m) => `${translate(m[1])}: ${m[2] === 'on' ? 'פעיל' : 'כבוי'}`],
    [/^MultiBoard is ready — (.+) to draw, (.+) to zoom, F1 for all shortcuts$/, (m) => `MultiBoard מוכן — ${m[1]} לציור, ${m[2]} להגדלה, F1 לכל הקיצורים`],
    [/^(.+)  ·  rgb\((.+)\)(  — copied, and set as pen colour)$/, (m) => `${m[1]}  ·  rgb(${m[2]})  — הועתק והוגדר כצבע העט`],
    [/^Screen (\d+)(.*)$/, (m) => `מסך ${m[1]}${m[2].replace('main', 'ראשי').replace('in use', 'בשימוש').replace('(ראשי)', '(ראשי)')}`],
    [/^Board (\d+)$/, (m) => `לוח ${m[1]}`],
    [/^Drawing on screen (\d+)$/, (m) => `מצייר על מסך ${m[1]}`],
    [/^See-through board: (\d+)% of the live screen shows$/, (m) => `לוח שקוף: ${m[1]}% מהמסך החי נראה`],
    [/^(\d+) parts? — next to type: part (\d+)$/, (m) => `${m[1]} חלקים — הבא להקלדה: חלק ${m[2]}`],
    [/^Typed part (\d+) of (\d+)$/, (m) => `הוקלד חלק ${m[1]} מתוך ${m[2]}`],
    [/^(\d+) seconds?$/, (m) => (m[1] === '1' ? 'שנייה אחת' : `${m[1]} שניות`)],
    [/^(\d+) ms per key$/, (m) => `${m[1]} מ״ש למקש`],
    [/^(\d+) \/ (\d+)$/, null],
    [/^Brightness (.+)$/, null],
  ].filter((p) => p[1]);

  const PREFIXES = Object.keys(HE).filter((k) => k.length > 4 && /(: |[a-z] )$/.test(k)).sort((a, b) => b.length - a.length);

  function translate(s) {
    if (typeof s !== 'string' || s.length < 2) return s;
    const t = s.trim();
    if (!t) return s;
    let r = HE[t];
    if (r !== undefined) return s.replace(t, () => r);
    r = HE[s];
    if (r !== undefined) return r;
    for (const [re, fn] of PATTERNS) {
      const m = t.match(re);
      if (m) return s.replace(t, () => fn(m));
    }
    for (const p of PREFIXES) if (s.startsWith(p) && s.length > p.length) return HE[p] + translate(s.slice(p.length));
    return s;
  }

  return { HE, translate, isHebrewLocale: (loc) => /^he\b/i.test(String(loc || '')) };
});

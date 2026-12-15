'use strict';
// Applies the Hebrew texts (src/i18n.js) to everything the program shows, including
// menus and messages created later, and flips menus and dialogs to right-to-left.
(function () {
  const MB = (window.MB = window.MB || {});
  const I = window.MB_I18N;
  let observer = null;
  MB.lang = 'en';
  const SKIP = '.textedit, [contenteditable], textarea, [data-notr], script, style';

  function tr(node) {
    const p = node.parentElement;
    if (!p || p.closest(SKIP)) return;
    const v = node.nodeValue, t = I.translate(v);
    if (t !== v) node.nodeValue = t;
  }
  function attrs(el) {
    for (const a of ['title', 'placeholder', 'aria-label']) {
      const v = el.getAttribute && el.getAttribute(a);
      if (v) { const t = I.translate(v); if (t !== v) el.setAttribute(a, t); }
    }
  }
  function tree(root) {
    if (root.nodeType === 3) { tr(root); return; }
    if (root.nodeType !== 1) return;
    attrs(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let n;
    while ((n = w.nextNode())) { if (n.nodeType === 3) tr(n); else attrs(n); }
  }

  // lang: 'auto' | 'en' | 'he'; locale: the Windows display language
  MB.initLang = (lang, locale) => {
    const he = lang === 'he' || (lang !== 'en' && I.isHebrewLocale(locale));
    MB.lang = he ? 'he' : 'en';
    document.documentElement.classList.toggle('rtl', he);
    document.documentElement.lang = he ? 'he' : 'en';
    if (!he || observer) return;
    tree(document.body);
    // the untouched default timer title is interface text; anything the user typed is not
    const tt = document.querySelector('.timer-title');
    if (tt && tt.textContent.trim() === 'Break') tt.textContent = I.translate('Break');
    observer = new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'childList') m.addedNodes.forEach(tree);
        else if (m.type === 'characterData') tr(m.target);
        else if (m.type === 'attributes') attrs(m.target);
      }
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['title', 'placeholder', 'aria-label'] });
  };
})();

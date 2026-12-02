/* ============ GRILL KING – accessibility menu ============
   Builds the floating button + panel on every page that loads style.css.
   Choices are kept in this browser only (localStorage "gk-a11y").
   The stop-animations button is wired in main.js (home page only). */
(function () {
  'use strict';
  var root = document.documentElement, base = document.currentScript.getAttribute('src').replace(/js\/a11y\.js.*$/, '');
  var KEY = 'gk-a11y', st = { size: 0, contrast: false, links: false };
  try { var s = JSON.parse(localStorage.getItem(KEY) || '{}'); st.size = Math.max(0, Math.min(3, +s.size || 0)); st.contrast = !!s.contrast; st.links = !!s.links; } catch (e) {}

  var box = document.createElement('aside');
  box.className = 'a11y'; box.setAttribute('aria-label', 'תפריט נגישות');
  box.innerHTML =
    '<button type="button" class="a11y__btn" aria-expanded="false" aria-controls="a11yPanel" aria-label="תפריט נגישות" title="נגישות">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="4.2" r="2.2"/><path d="M3.6 7.6l5.6 1.2v4.1L7.1 20.6l2 .7L12 14.6l2.9 6.7 2-.7-2.1-7.7V8.8l5.6-1.2-.4-2L14 7h-4L4 5.6z"/></svg></button>' +
    '<div class="a11y__panel" id="a11yPanel" hidden>' +
      '<h2>נגישות</h2>' +
      '<div class="a11y__size" role="group" aria-label="גודל הטקסט"><button type="button" data-size="-1" aria-label="הקטנת הטקסט">א−</button><span role="status"></span><button type="button" data-size="1" aria-label="הגדלת הטקסט">א+</button></div>' +
      '<button type="button" data-flag="contrast">ניגודיות גבוהה</button>' +
      '<button type="button" data-flag="links">הדגשת קישורים</button>' +
      (window.GK ? '<button type="button" id="motionBtn" aria-pressed="false">עצירת אנימציות</button>' : '') +
      '<button type="button" data-reset>איפוס</button>' +
      '<a href="' + base + 'accessibility/">הצהרת נגישות</a>' +
    '</div>';
  document.body.appendChild(box);
  var btn = box.querySelector('.a11y__btn'), panel = box.querySelector('.a11y__panel');

  function apply(save) {
    for (var i = 1; i < 4; i++) root.classList.toggle('a11y-size' + i, st.size === i);
    ['contrast', 'links'].forEach(function (k) {
      root.classList.toggle('a11y-' + k, st[k]);
      box.querySelector('[data-flag=' + k + ']').setAttribute('aria-pressed', st[k]);
    });
    box.querySelector('.a11y__size span').textContent = (100 + st.size * 15) + '%';
    if (!save) return;
    try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {}
    window.dispatchEvent(new Event('resize')); // re-measure the menu tabs and canvases
  }
  apply();

  function open(on) { panel.hidden = !on; btn.setAttribute('aria-expanded', on); }
  btn.addEventListener('click', function () { open(panel.hidden); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) { open(false); btn.focus(); } });
  document.addEventListener('pointerdown', function (e) { if (!box.contains(e.target)) open(false); });
  box.addEventListener('focusout', function (e) { if (e.relatedTarget && !box.contains(e.relatedTarget)) open(false); });
  panel.addEventListener('click', function (e) {
    var t = e.target.closest('button'); if (!t) return;
    if (t.dataset.size) st.size = Math.max(0, Math.min(3, st.size + +t.dataset.size));
    else if (t.dataset.flag) st[t.dataset.flag] = !st[t.dataset.flag];
    else if (t.hasAttribute('data-reset')) {
      st = { size: 0, contrast: false, links: false };
      var m = document.getElementById('motionBtn'); if (m && m.getAttribute('aria-pressed') === 'true') m.click();
    } else return;
    apply(true);
  });
})();

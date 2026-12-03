/*
 * Grill King – quote calculation + rendering.
 * Shared by the CRM desktop app (preview + PDF) and the website signing page (grillking.net/q/).
 * Keep the two copies identical: GRILL KING CRM/app/shared/ → GRILL KING/q/
 */
(function (root) {
  'use strict';

  var VAT_DEFAULT = 18;

  function num(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }
  function round2(n) { return Math.round(n * 100) / 100; }

  function lineTotal(line, guests) {
    var qty = line.mode === 'perGuest' ? num(guests) : num(line.qty);
    return round2(qty * num(line.price));
  }

  function calc(q) {
    var guests = num(q.event && q.event.guests);
    var subtotal = 0;
    (q.lines || []).forEach(function (l) { subtotal += lineTotal(l, guests); });
    var d = q.discount || {};
    var discount = d.type === 'percent' ? subtotal * num(d.value) / 100 : num(d.value);
    discount = Math.min(Math.max(discount, 0), subtotal);
    var beforeVat = subtotal - discount;
    var vatRate = q.vatRate == null || q.vatRate === '' ? VAT_DEFAULT : num(q.vatRate);
    var vat = beforeVat * vatRate / 100;
    var exact = round2(beforeVat + vat);
    // Rounding of the final amount (incl. VAT) – always DOWN (in the customer's favour).
    // Off unless roundTotal is explicitly true, so older quotes don't change.
    var step = num(q.roundStep) || 10;
    var total = q.roundTotal === true && exact > 0 ? Math.floor(round2(exact / step) + 1e-9) * step : exact;
    var depositPct = q.depositPct == null || q.depositPct === '' ? 20 : num(q.depositPct);
    return {
      subtotal: round2(subtotal), discount: round2(discount), beforeVat: round2(beforeVat),
      vatRate: vatRate, vat: round2(vat), exact: exact, rounding: round2(total - exact), total: round2(total),
      depositPct: depositPct, deposit: round2(total * depositPct / 100),
      perGuest: guests ? round2(beforeVat / guests) : 0
    };
  }

  function money(n) {
    var v = round2(num(n));
    return '₪' + v.toLocaleString('he-IL', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function fmtDate(v) {
    if (!v) return '';
    var m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m && String(v).length <= 10) return m[3] + '/' + m[2] + '/' + m[1];
    var d = new Date(v);
    if (isNaN(d)) return String(v);
    return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear();
  }

  function dayName(v) {
    var m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return '';
    return ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'][new Date(+m[1], +m[2] - 1, +m[3]).getDay()];
  }

  /**
   * render(quote, opts) → HTML string (wrap in an element with class "gkq-root").
   * opts: { company, terms, logo (url), signature: {name, at, image}, forPrint }
   */
  function render(q, opts) {
    opts = opts || {};
    var co = opts.company || q.company || {};
    var t = calc(q);
    var c = q.customer || {}, ev = q.event || {};
    var h = [];

    h.push('<article class="gkq" dir="rtl">');
    h.push('<header class="gkq-head">' +
      (opts.logo ? '<img class="gkq-logo" src="' + esc(opts.logo) + '" alt="Grill King">' : '<div class="gkq-brand">GRILL KING</div>') +
      '<div class="gkq-title"><span>הצעת מחיר</span>' +
      '<b>מס׳ ' + esc(q.number || 'טיוטה') + '</b>' +
      '<small>' + esc(fmtDate(q.issuedAt || q.createdAt || new Date())) + (q.validDays ? ' · בתוקף ' + esc(q.validDays) + ' ימים' : '') + '</small></div>' +
      '</header>');

    h.push('<section class="gkq-parties">' +
      '<div><h3>לכבוד</h3><p><b>' + esc(c.name) + '</b>' + (c.role ? '<br>' + esc(c.role) : '') + (c.company ? '<br>' + esc(c.company) : '') +
      (c.businessId ? '<br>ח״פ / ע״מ: <span dir="ltr">' + esc(c.businessId) + '</span>' : '') + (c.address ? '<br>' + esc(c.address) : '') +
      (c.phone ? '<br><span dir="ltr">' + esc(c.phone) + '</span>' : '') + (c.email ? '<br>' + esc(c.email) : '') + '</p></div>' +
      '<div><h3>פרטי האירוע</h3><dl>' +
      (ev.type ? '<dt>אירוע</dt><dd>' + esc(ev.type) + '</dd>' : '') +
      (ev.date ? '<dt>תאריך</dt><dd>' + esc(fmtDate(ev.date)) + (dayName(ev.date) ? ' (יום ' + dayName(ev.date) + ')' : '') + (ev.time ? ' · ' + esc(ev.time) : '') + '</dd>' : '') +
      (ev.city || ev.venue ? '<dt>מיקום</dt><dd>' + esc([ev.city, ev.venue].filter(Boolean).join(' · ')) + '</dd>' : '') +
      (ev.guests ? '<dt>סועדים</dt><dd>' + esc(ev.guests) + (num(ev.veg) ? ' (מתוכם ' + esc(ev.veg) + ' צמחונים)' : '') + (num(ev.kids) ? ' · ' + esc(ev.kids) + ' ילדים' : '') + '</dd>' : '') +
      '</dl></div></section>');

    if (q.intro) h.push('<p class="gkq-intro">' + esc(q.intro).replace(/\n/g, '<br>') + '</p>');

    var menu = (q.menu || []).filter(function (g) { return g.items && g.items.length; });
    if (menu.length) {
      h.push('<section class="gkq-sec"><h2>התפריט' + (q.packageName ? ' · מסלול ' + esc(q.packageName) : '') + '</h2><div class="gkq-menu">');
      menu.forEach(function (g) {
        h.push('<div class="gkq-mgroup"><h4>' + esc(g.title) + '</h4><ul>' +
          g.items.map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul></div>');
      });
      h.push('</div></section>');
    }

    h.push('<section class="gkq-sec"><h2>פירוט המחיר</h2><table class="gkq-table"><thead><tr>' +
      '<th>פריט</th><th>כמות</th><th>מחיר</th><th>סה״כ</th></tr></thead><tbody>');
    (q.lines || []).forEach(function (l) {
      var qty = l.mode === 'perGuest' ? num(ev.guests) : num(l.qty);
      var free = !num(l.price);
      h.push('<tr><td><b>' + esc(l.name) + '</b>' + (l.desc ? '<small>' + esc(l.desc) + '</small>' : '') + '</td>' +
        '<td>' + (free && qty === 1 && l.mode !== 'perGuest' ? '' : esc(qty) + (l.mode === 'perGuest' ? ' סועדים' : '')) + '</td>' +
        '<td>' + (free ? '' : money(l.price) + (l.mode === 'perGuest' ? '<small>לסועד</small>' : '')) + '</td>' +
        '<td>' + (free ? 'כלול' : money(lineTotal(l, ev.guests))) + '</td></tr>');
    });
    h.push('</tbody></table>');

    h.push('<div class="gkq-totals"><dl>' +
      (t.discount ? '<dt>סכום ביניים</dt><dd>' + money(t.subtotal) + '</dd><dt>הנחה' + (q.discount && q.discount.type === 'percent' ? ' (' + esc(q.discount.value) + '%)' : '') + '</dt><dd>−' + money(t.discount) + '</dd>' : '') +
      '<dt>סה״כ לפני מע״מ</dt><dd>' + money(t.beforeVat) + '</dd>' +
      '<dt>מע״מ ' + esc(t.vatRate) + '%</dt><dd>' + money(t.vat) + '</dd>' +
      (t.rounding ? '<dt>עיגול</dt><dd>' + (t.rounding < 0 ? '−' : '+') + money(Math.abs(t.rounding)) + '</dd>' : '') +
      '<dt class="gkq-grand">סה״כ לתשלום</dt><dd class="gkq-grand">' + money(t.total) + '</dd>' +
      (t.depositPct ? '<dt>מקדמה בחתימה (' + esc(t.depositPct) + '%)</dt><dd>' + money(t.deposit) + '</dd>' : '') +
      '</dl>' + (t.perGuest ? '<p class="gkq-pp">' + money(t.perGuest) + ' לסועד לפני מע״מ</p>' : '') + '</div></section>');

    if (q.notes) h.push('<section class="gkq-sec"><h2>הערות</h2><p class="gkq-pre">' + esc(q.notes) + '</p></section>');

    var terms = q.terms || opts.terms;
    if (terms) h.push('<section class="gkq-sec gkq-terms"><h2>תנאים</h2><p class="gkq-pre">' + esc(terms) + '</p></section>');

    var sig = opts.signature;
    h.push('<section class="gkq-sign"><h2>אישור הזמנה</h2>');
    if (sig && sig.image) {
      h.push('<div class="gkq-signed"><img src="' + esc(sig.image) + '" alt="חתימה"><p>נחתם דיגיטלית ע״י <b>' + esc(sig.name) + '</b><br>' +
        esc(fmtDate(sig.at)) + ' ' + esc(new Date(sig.at).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })) + '</p></div>');
    } else {
      h.push('<p>אני מאשר/ת את הצעת המחיר ואת התנאים המפורטים בה.</p><div class="gkq-lines">' +
        '<span>שם: ____________________</span><span>תאריך: ____________</span><span>חתימה: ____________________</span></div>');
    }
    h.push('</section>');

    h.push('<footer class="gkq-foot">' + esc([co.name || 'גריל קינג', co.tagline, co.phone, co.email, co.website, co.businessId ? 'ע.מ ' + co.businessId : ''].filter(Boolean).join(' · ')) + '</footer>');
    h.push('</article>');
    return h.join('');
  }

  root.GKQuote = { calc: calc, render: render, money: money, lineTotal: lineTotal, fmtDate: fmtDate, esc: esc };
})(typeof window !== 'undefined' ? window : this);

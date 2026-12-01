/**
 * GRILL KING – קליטת פניות מהאתר
 * כל פנייה נשמרת כשורה בגיליון "פניות" + נשלח מייל התראה.
 *
 * התקנה: ראו google-apps-script/README.md
 */

// מי יקבל מייל על כל פנייה חדשה. ריק = בעל הגיליון.
// אפשר כמה כתובות מופרדות בפסיק: 'a@x.com,b@y.com'
var NOTIFY_EMAIL = '';

var SHEET_NAME = 'פניות';
var HEADERS = [
  'תאריך פנייה', 'מקור', 'שם', 'טלפון', 'אימייל', 'סוג אירוע', 'תאריך אירוע', 'שעה',
  'עיר', 'סוג מקום', 'אורחים', 'צמחונים', 'ילדים', 'מסלול', 'מחיר מסלול לאדם',
  'שדרוגים', 'הפקה וכשרות', 'הערכה לאדם', 'הערכה לפני מע"מ', 'הערכה כולל מע"מ', 'הערות', 'סטטוס'
];

function doPost(e) {
  try {
    var d = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    // הגנה מספאם: שדה מלכודת שמשתמש אמיתי לא ממלא
    if (d.website) return json_({ ok: true });
    if (!d.name || !d.phone) return json_({ ok: false, error: 'missing name/phone' });

    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      var sh = sheet_();
      sh.appendRow([
        new Date(), d.source || '', d.name, "'" + d.phone, d.email || '', d.type || '', d.date || '', d.time || '',
        d.city || '', d.venue || '', num_(d.guests), num_(d.veg), num_(d.kids), d.pkg || '', num_(d.pkgPrice),
        (d.addons || []).join(', '), (d.extras || []).join(', '), num_(d.perPerson), num_(d.total), num_(d.totalVat),
        d.notes || '', 'חדש'
      ]);
    } finally { lock.releaseLock(); }

    notify_(d);
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

// בדיקה מהדפדפן: פתיחת כתובת ה-Web App מחזירה ok
function doGet() { return json_({ ok: true, service: 'grill-king-leads' }); }

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold').setBackground('#2a1006').setFontColor('#ffd36b');
    sh.setFrozenRows(1);
    sh.setRightToLeft(true);
    sh.getRange('A:A').setNumberFormat('dd/MM/yyyy HH:mm');
    sh.getRange('S:T').setNumberFormat('₪#,##0');
  }
  return sh;
}

function notify_(d) {
  var to = NOTIFY_EMAIL || Session.getEffectiveUser().getEmail();
  if (!to) return;
  var money = function (n) { return n ? '₪' + Number(n).toLocaleString('he-IL') : '—'; };
  var rows = [
    ['שם', d.name], ['טלפון', d.phone], ['אימייל', d.email], ['סוג אירוע', d.type],
    ['תאריך', [d.date, d.time].filter(String).join(' · ')], ['מיקום', [d.city, d.venue].filter(String).join(' · ')],
    ['אורחים', d.guests + (d.veg ? ' (צמחונים: ' + d.veg + ')' : '') + (d.kids ? ' (ילדים: ' + d.kids + ')' : '')],
    ['מסלול', d.pkg ? d.pkg + ' – ' + money(d.pkgPrice) + ' לאדם' : ''],
    ['שדרוגים', (d.addons || []).join(', ')], ['הפקה וכשרות', (d.extras || []).join(', ')],
    ['הערכה', d.total ? money(d.total) + ' + מע"מ (' + money(d.perPerson) + ' לאדם)' : ''],
    ['הערות', d.notes], ['מקור', d.source]
  ].filter(function (r) { return r[1]; });

  var phone = String(d.phone || '').replace(/\D/g, '').replace(/^0/, '972');
  var html = '<div dir="rtl" style="font-family:Arial,sans-serif;font-size:15px;color:#222">' +
    '<h2 style="color:#c2410c;margin:0 0 12px">👑 פנייה חדשה מהאתר</h2><table cellpadding="6" style="border-collapse:collapse">' +
    rows.map(function (r) { return '<tr><td style="color:#777;white-space:nowrap">' + esc_(r[0]) + '</td><td><b>' + esc_(r[1]) + '</b></td></tr>'; }).join('') +
    '</table><p style="margin-top:16px"><a href="tel:' + esc_(d.phone) + '">📞 להתקשר</a> &nbsp;|&nbsp; ' +
    '<a href="https://wa.me/' + phone + '">💬 וואטסאפ ללקוח</a> &nbsp;|&nbsp; <a href="' + SpreadsheetApp.getActiveSpreadsheet().getUrl() + '">📊 לגיליון</a></p></div>';

  MailApp.sendEmail({
    to: to,
    subject: '🔥 פנייה חדשה: ' + d.name + (d.type ? ' – ' + d.type : '') + (d.guests ? ' – ' + d.guests + ' אורחים' : ''),
    htmlBody: html,
    replyTo: d.email || undefined,
    name: 'Grill King – אתר'
  });
}

function num_(v) { return v === '' || v == null ? '' : Number(v); }
function esc_(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// הרצה ידנית מהעורך כדי לאשר הרשאות ולבדוק שהכל עובד
function testLead() {
  doPost({ postData: { contents: JSON.stringify({
    source: 'בדיקה', name: 'בדיקה', phone: '050-0000000', type: 'יום הולדת', guests: 40,
    pkg: 'גולד', pkgPrice: 260, perPerson: 260, total: 10400, totalVat: 12272, notes: 'פנייה לבדיקה – אפשר למחוק'
  }) } });
}

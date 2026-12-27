/**
 * Teaching Inquiry receiver for the Joseph Jin site.
 * Setup (one time, done by Joseph in his own Google account):
 * 1. Create a Google Sheet named "Teaching Inquiries". Extensions > Apps Script. Paste this file.
 * 2. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 * 3. Copy the web app URL into INQUIRY_ENDPOINT in main.js.
 * The notification email goes to the account that owns the script, so no
 * email address ever appears on the public site.
 */
function doPost(e) {
  var p = e.parameter || {};
  if (p.website) return ok_(); // honeypot
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(['Received', 'Name', 'Email', 'Phone', 'Lessons for', 'Age', 'Level', 'Format', 'Message', 'Lang']);
  }
  var row = [new Date(), p.name, p.email, p.phone, p.who, p.age, p.level, p.format, p.message, p.lang]
    .map(function (v) { return typeof v === 'string' ? v.slice(0, 2000).replace(/^[=+\-@]/, "'$&") : v; });
  sheet.appendRow(row);
  var me = Session.getEffectiveUser().getEmail();
  MailApp.sendEmail({
    to: me,
    replyTo: p.email,
    subject: 'New lesson inquiry: ' + (p.name || ''),
    body: [
      'Name: ' + p.name, 'Email: ' + p.email, 'Phone: ' + (p.phone || '-'),
      'Lessons for: ' + p.who, 'Age: ' + (p.age || '-'), 'Level: ' + p.level,
      'Format: ' + p.format, '', p.message || ''
    ].join('\n')
  });
  return ok_();
}
function ok_() { return ContentService.createTextOutput('ok'); }

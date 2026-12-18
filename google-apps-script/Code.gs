/**
 * SMART ББЖМ — Google Apps Script веб-қолданбасы (Google Sheets API-ге балама).
 *
 * Орнату:
 * 1. Google Drive-та SMART_BBJM_RESULTS атты Google Sheets кестесін ашыңыз.
 * 2. «Кеңейтімдер → Apps Script» (Extensions → Apps Script) мәзірін ашып, осы кодты Code.gs ішіне қойыңыз.
 * 3. «Жоба баптаулары → Script properties» бөліміне SECRET атты қасиет қосып, ұзын кездейсоқ мән жазыңыз.
 *    Дәл осы мәнді сайттың APPS_SCRIPT_SECRET айнымалысына жазасыз.
 * 4. «Deploy → New deployment → Web app»: Execute as = Me, Who has access = Anyone. URL-ді көшіріп,
 *    сайттың APPS_SCRIPT_URL айнымалысына жазыңыз.
 * Кесте тек құпия кілтті білетін сервер арқылы ғана оқылады/жазылады.
 *
 * Кодты жаңарту (URL өзгермейді): кодты толық ауыстырып сақтаңыз → «Deploy → Manage deployments» →
 * қарындаш белгісі → Version: «New version» → Deploy.
 */

function doPost(e) {
  var out;
  try {
    var req = JSON.parse(e.postData.contents);
    var secret = String(PropertiesService.getScriptProperties().getProperty('SECRET') || '').trim();
    if (!secret) throw new Error('unauthorized: Script properties ішінде SECRET қасиеті табылмады (атауы дәл SECRET болуы керек)');
    if (String(req.secret || '').trim() !== secret) throw new Error('unauthorized: SECRET мәні Vercel-дегі APPS_SCRIPT_SECRET мәнімен сәйкес емес');
    out = handle_(req);
    out.ok = true;
  } catch (err) {
    out = { ok: false, error: String(err && err.message ? err.message : err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return ContentService.createTextOutput(JSON.stringify({ ok: true, service: 'SMART BBJM' })).setMimeType(ContentService.MimeType.JSON);
}

function sheet_(name) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange('A:Z').setNumberFormat('@'); // мәндер мәтін ретінде сақталады (уақыт, ID өзгермейді)
  }
  return sh;
}

function values_(sh) {
  var last = sh.getLastRow();
  if (last === 0) return [];
  return sh.getRange(1, 1, last, Math.max(sh.getLastColumn(), 1)).getDisplayValues();
}

function kvFind_(sh, key) {
  if (!key || sh.getLastRow() === 0) return null;
  return sh.getRange(1, 1, sh.getLastRow(), 1).createTextFinder(key).matchEntireCell(true).findNext();
}

function kvCleanup_(sh) {
  var last = sh.getLastRow();
  if (last === 0) return;
  var times = sh.getRange(1, 2, last, 1).getValues();
  var limit = Date.now() - 2 * 86400000;
  for (var i = last; i >= 1; i--) {
    var t = Date.parse(String(times[i - 1][0]));
    if (t && t < limit) sh.deleteRow(i);
  }
}

function handle_(req) {
  var tab = String(req.tab || '');
  if (!tab) throw new Error('tab required');
  var sh = sheet_(tab);

  if (req.action === 'read') return { rows: values_(sh) };
  if (req.action === 'kvGet') {
    var cell = kvFind_(sh, String(req.key || ''));
    return { value: cell ? String(sh.getRange(cell.getRow(), 3).getValue() || '') : '' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (req.action === 'append') {
      var rows = values_(sh);
      if (rows.length === 0) {
        sh.appendRow(req.headers);
        sh.getRange(1, 1, 1, req.headers.length).setFontWeight('bold').setBackground('#4f46e5').setFontColor('#ffffff');
        sh.setFrozenRows(1);
      } else if (req.dedupCol >= 0) {
        for (var i = 1; i < rows.length; i++) {
          if (rows[i][req.dedupCol] === req.key) return { duplicate: true };
        }
      }
      sh.appendRow(req.row);
      return { duplicate: false };
    }
    // Оқушының аралық жауаптары: бір кілт — бір жол (A: кілт, B: уақыт, C: мән). Бос мән — жазбаны өшіру.
    if (req.action === 'kvPut') {
      var key = String(req.key || '');
      if (!key) throw new Error('key required');
      var val = String(req.value || '');
      var found = kvFind_(sh, key);
      if (found) {
        if (val) sh.getRange(found.getRow(), 1, 1, 3).setValues([[key, new Date().toISOString(), val]]);
        else sh.deleteRow(found.getRow());
      } else if (val) {
        sh.appendRow([key, new Date().toISOString(), val]);
      }
      // Анда-санда 2 тәуліктен ескі жазбаларды тазалаймыз
      if (Math.random() < 0.02) kvCleanup_(sh);
      return {};
    }
    if (req.action === 'overwrite') {
      sh.clearContents();
      var data = req.rows || [];
      if (data.length) {
        var width = 0;
        data.forEach(function (r) { width = Math.max(width, r.length); });
        var norm = data.map(function (r) { var x = r.slice(); while (x.length < width) x.push(''); return x; });
        sh.getRange(1, 1, norm.length, width).setValues(norm);
      }
      return {};
    }
  } finally {
    lock.releaseLock();
  }
  throw new Error('unknown action');
}

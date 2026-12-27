/**
 * Web Induksi PPG — Google Apps Script Backend (Code.gs)
 * ----------------------------------------------------------------
 * Setup Produksi:
 * 1. Buat Google Spreadsheet baru & Root Folder Google Drive.
 * 2. Buka Extensions > Apps Script di Spreadsheet, paste seluruh file ini.
 * 3. Buka Project Settings > Script Properties, tambahkan:
 *    - SPREADSHEET_ID   : ID Google Sheets
 *    - ROOT_FOLDER_ID   : ID Root Folder Google Drive
 *    - ADMIN_USERNAME   : admin
 *    - ADMIN_PASSWORD   : admin123  (atau ADMIN_PASSWORD_HASH dalam SHA-256)
 *    - WOS_SERVICE_TOKEN: (opsional) token WOS-... dari Web Induk
 * 4. Jalankan fungsi `updateSheets()` untuk membuat / menggeser kolom sheet tanpa menimpa data.
 * 5. Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 * 6. Salin URL Web App (/exec) dan masukkan ke Environment Variable Cloudflare: VITE_GAS_WEBAPP_URL.
 */

var SCHEMAS_ = {
  Users: ['id', 'account_no', 'password_hash', 'nik_last4', 'full_name', 'role', 'email', 'phone', 'prodi', 'source', 'is_active', 'created_at'],
  WosConfig: ['id', 'service_name', 'base_url', 'endpoint_path', 'token_hash', 'token_preview', 'token_status', 'last_sync_at', 'last_sync_count'],
  WosLogs: ['id', 'timestamp', 'method', 'endpoint', 'status_code', 'records_count', 'message'],
  Induksi: ['id', 'code', 'title', 'description', 'start_at', 'end_at', 'location_name', 'lat', 'lng', 'radius_m', 'attendance_mode', 'ba_reporter_scheme', 'task_folder_url', 'recording_folder_url', 'status', 'drive_folder_id', 'tasks_folder_id', 'ba_folder_id', 'created_by'],
  Plotting: ['id', 'induksi_id', 'facilitator_id', 'participant_id', 'is_ketua_kelas', 'participant_folder_id', 'assigned_at', 'assigned_by'],
  Attendance: ['id', 'induksi_id', 'participant_id', 'mode', 'status', 'recorded_by', 'lat', 'lng', 'accuracy_m', 'distance_m', 'is_within_radius', 'note', 'recorded_at'],
  Assignments: ['id', 'induksi_id', 'code', 'title', 'description', 'due_at', 'max_score', 'max_edits', 'allow_revision', 'status', 'fields_json', 'created_at', 'updated_at'],
  Submissions: ['id', 'assignment_id', 'induksi_id', 'participant_id', 'answers_json', 'files_json', 'status', 'score', 'feedback', 'grading_history_json', 'edit_count', 'graded_by', 'graded_at', 'submitted_at'],
  StudiKasusBank: ['id', 'code', 'title', 'category', 'case_text', 'min_chars', 'max_chars', 'created_at'],
  StudiKasusSchedule: ['id', 'induksi_id', 'facilitator_id', 'paket_id', 'start_at', 'end_at', 'updated_at'],
  BATemplates: ['id', 'induksi_id', 'title', 'header_instansi', 'header_fakultas', 'doc_prefix', 'closing_text', 'extra_fields_json', 'signature_config_json', 'updated_by', 'updated_at'],
  BeritaAcara: ['id', 'template_id', 'induksi_id', 'facilitator_id', 'doc_number', 'autofill_snapshot_json', 'manual_fields_json', 'status', 'drive_file_id', 'drive_url', 'signed_at'],
};

function getConfig_() {
  const props = PropertiesService.getScriptProperties();
  return {
    spreadsheetId: props.getProperty('SPREADSHEET_ID'),
    rootFolderId: props.getProperty('ROOT_FOLDER_ID'),
    adminUsername: props.getProperty('ADMIN_USERNAME') || 'admin',
    adminPassword: props.getProperty('ADMIN_PASSWORD') || '',
    adminPasswordHash: props.getProperty('ADMIN_PASSWORD_HASH') || '',
  };
}

function getSpreadsheet_() {
  return SpreadsheetApp.openById(getConfig_().spreadsheetId);
}

function sha256Hex_(text) {
  const raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text || ''), Utilities.Charset.UTF_8);
  return raw
    .map(function (b) {
      const v = b < 0 ? b + 256 : b;
      return ('0' + v.toString(16)).slice(-2);
    })
    .join('');
}

/**
 * Non-destructive sheet schema updater:
 * Tidak menimpa kolom yang sudah ada. Jika ada kolom baru di posisi tertentu,
 * fungsi ini menyisipkan kolom (insertColumnBefore) sehingga kolom & data lama bergeser ke kanan.
 */
function syncSheetSchema_(sheet, expectedHeaders) {
  const lastCol = sheet.getLastColumn();
  if (lastCol === 0) {
    sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
    sheet.setFrozenRows(1);
    return { sheet: sheet.getName(), inserted: expectedHeaders.length };
  }

  let insertedCount = 0;
  for (let i = 0; i < expectedHeaders.length; i++) {
    const targetHeader = expectedHeaders[i];
    const currentLastCol = sheet.getLastColumn();
    const currentHeaders = sheet.getRange(1, 1, 1, currentLastCol).getValues()[0].map(function (h) {
      return String(h || '').trim();
    });

    if (currentHeaders[i] === targetHeader) {
      continue;
    }

    const existingIdx = currentHeaders.indexOf(targetHeader);
    if (existingIdx === -1) {
      // Kolom baru belum ada -> sisipkan kolom di posisi i+1 (menggeser kolom lama ke kanan!)
      if (i + 1 <= currentLastCol) {
        sheet.insertColumnBefore(i + 1);
      }
      sheet.getRange(1, i + 1).setValue(targetHeader);
      insertedCount++;
    }
    // Jika kolom sudah ada di posisi lain, biarkan datanya aman tanpa menimpa
  }
  sheet.setFrozenRows(1);
  return { sheet: sheet.getName(), inserted: insertedCount };
}

/** Jalankan fungsi ini dari editor Apps Script untuk membuat / memperbarui struktur sheet */
function updateSheets() {
  const ss = getSpreadsheet_();
  const report = [];
  Object.keys(SCHEMAS_).forEach(function (name) {
    let sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
    }
    report.push(syncSheetSchema_(sheet, SCHEMAS_[name]));
  });
  return report;
}

function initializeSheets() {
  return updateSheets();
}

function nowWibIso_() {
  return Utilities.formatDate(new Date(), 'Asia/Jakarta', "yyyy-MM-dd'T'HH:mm:ss'+07:00'");
}

function getOrCreateFolder_(parentFolder, name) {
  const iter = parentFolder.getFoldersByName(name);
  if (iter.hasNext()) return iter.next();
  return parentFolder.createFolder(name);
}

function ensureInduksiFolders_(induksiCode, induksiTitle) {
  const root = DriveApp.getFolderById(getConfig_().rootFolderId);
  const folderName = induksiCode + ' - ' + induksiTitle;
  const sessionFolder = getOrCreateFolder_(root, folderName);
  getOrCreateFolder_(sessionFolder, '01_Administrasi_&_Plotting');
  getOrCreateFolder_(sessionFolder, '02_Absensi');
  const tasksFolder = getOrCreateFolder_(sessionFolder, '03_Tugas_Mahasiswa');
  const baFolder = getOrCreateFolder_(sessionFolder, '04_Berita_Acara');
  getOrCreateFolder_(sessionFolder, '05_Lampiran_&_Dokumentasi');

  return {
    drive_folder_id: sessionFolder.getId(),
    tasks_folder_id: tasksFolder.getId(),
    tasks_folder_url: tasksFolder.getUrl(),
    ba_folder_id: baFolder.getId(),
  };
}

function ensureParticipantFolder_(tasksFolderId, accountNo, fullName) {
  const tasksFolder = DriveApp.getFolderById(tasksFolderId);
  const folderName = accountNo + ' - ' + fullName;
  const pFolder = getOrCreateFolder_(tasksFolder, folderName);
  return pFolder.getId();
}

function uploadBase64File_(folderId, fileName, mimeType, base64Data) {
  const folder = DriveApp.getFolderById(folderId);
  const decoded = Utilities.base64Decode(base64Data);
  const blob = Utilities.newBlob(decoded, mimeType || 'application/octet-stream', fileName);
  const file = folder.createFile(blob);
  return {
    id: file.getId(),
    name: file.getName(),
    size: file.getSize(),
    url: file.getUrl(),
  };
}

function pullParticipantsFromWos_(baseUrl, endpointPath) {
  const props = PropertiesService.getScriptProperties();
  const token = props.getProperty('WOS_SERVICE_TOKEN');
  if (!token) {
    throw new Error('WOS_SERVICE_TOKEN belum diatur di Script Properties.');
  }
  const url = String(baseUrl || '').replace(/\/$/, '') + String(endpointPath || '');
  const res = UrlFetchApp.fetch(url, {
    method: 'get',
    headers: {
      Authorization: 'Bearer ' + token,
      'X-Service-Token': token,
      Accept: 'application/json',
    },
    muteHttpExceptions: true,
  });
  const code = res.getResponseCode();
  const text = res.getContentText();
  if (code < 200 || code >= 300) {
    throw new Error('WOS merespons HTTP ' + code + ': ' + text.slice(0, 200));
  }
  return JSON.parse(text);
}

function generateBaFromGoogleDoc_(templateDocId, targetFolderId, outputName, replacements) {
  const templateFile = DriveApp.getFileById(templateDocId);
  const targetFolder = DriveApp.getFolderById(targetFolderId);
  const copy = templateFile.makeCopy(outputName, targetFolder);
  const doc = DocumentApp.openById(copy.getId());
  const body = doc.getBody();

  Object.keys(replacements || {}).forEach(function (key) {
    const val = replacements[key] === undefined || replacements[key] === null ? '-' : String(replacements[key]);
    body.replaceText('\\{\\{\\s*' + key + '\\s*\\}\\}', val);
  });

  doc.saveAndClose();
  const pdfBlob = copy.getAs(MimeType.PDF).setName(outputName + '.pdf');
  const pdfFile = targetFolder.createFile(pdfBlob);

  if (replacements && replacements.facilitator_email) {
    MailApp.sendEmail({
      to: replacements.facilitator_email,
      subject: '[Web Induksi] Berita Acara Terbit — ' + (replacements.nama_induksi || outputName),
      htmlBody:
        '<p>Yth. <b>' +
        (replacements.nama_fasilitator || 'Fasilitator') +
        '</b>,</p>' +
        '<p>Berita Acara kegiatan <b>' +
        (replacements.nama_induksi || '-') +
        '</b> telah diterbitkan.</p><p>File PDF terlampir.</p>',
      attachments: [pdfBlob],
    });
  }

  return {
    doc_id: copy.getId(),
    pdf_id: pdfFile.getId(),
    pdf_url: pdfFile.getUrl(),
    emailed_to: (replacements && replacements.facilitator_email) || null,
  };
}

function authenticateUser_(accountNo, password) {
  const cfg = getConfig_();
  const normAccount = String(accountNo || '').trim().toLowerCase();
  const passStr = String(password || '').trim();

  // 1. Cek Admin dari Script Properties (disimpan aman di server Apps Script, bukan di Git)
  if (normAccount === cfg.adminUsername.toLowerCase()) {
    const passHash = sha256Hex_(passStr);
    const validAdmin =
      (cfg.adminPasswordHash && passHash === cfg.adminPasswordHash) ||
      (cfg.adminPassword && passStr === cfg.adminPassword);
    if (!validAdmin) return null;
    return {
      id: 'adm-main',
      accountNo: cfg.adminUsername,
      fullName: 'Administrator PPG',
      role: 'admin',
      email: '',
      isActive: true,
    };
  }

  // 2. Cek Fasilitator / Peserta dari Sheet Users
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName('Users');
  if (!sheet || sheet.getLastRow() < 2) return null;
  const rows = sheet.getDataRange().getValues();
  const headers = rows[0];
  const idx = function (col) {
    return headers.indexOf(col);
  };
  const passHash = sha256Hex_(passStr);

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const rowAcc = String(row[idx('account_no')] || '').trim().toLowerCase();
    const rowHash = String(row[idx('password_hash')] || '').trim();
    const isActive = row[idx('is_active')] !== false && String(row[idx('is_active')]).toUpperCase() !== 'FALSE';
    if (rowAcc === normAccount && isActive && (rowHash === passHash || rowHash === passStr)) {
      return {
        id: row[idx('id')],
        accountNo: row[idx('account_no')],
        fullName: row[idx('full_name')],
        role: row[idx('role')],
        email: row[idx('email')],
        prodi: row[idx('prodi')],
        isActive: true,
      };
    }
  }
  return null;
}

function jsonResponse_(ok, message, data) {
  return ContentService.createTextOutput(
    JSON.stringify({
      ok: ok,
      message: message,
      data: data || null,
      timezone: 'Asia/Jakarta (WIB)',
      timestamp: nowWibIso_(),
    })
  ).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return jsonResponse_(true, 'Web Induksi PPG API aktif (WIB)', { version: '2.0.0' });
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    const action = body.action;
    const payload = body.payload || {};

    switch (action) {
      case 'auth.login': {
        const user = authenticateUser_(payload.accountNo, payload.password);
        if (!user) return jsonResponse_(false, 'Nomor Akun / Username atau Password tidak sesuai.');
        return jsonResponse_(true, 'Login berhasil', { user: user });
      }
      case 'schema.update': {
        const report = updateSheets();
        return jsonResponse_(true, 'Struktur sheet diperbarui aman (menggeser kolom jika perlu)', report);
      }
      case 'ba.generateFromTemplate': {
        const out = generateBaFromGoogleDoc_(
          payload.template_doc_id,
          payload.ba_folder_id,
          payload.output_name || 'Berita_Acara',
          payload.replacements || {}
        );
        return jsonResponse_(true, 'Berita Acara PDF berhasil digenerate dari template Google Docs', out);
      }
      case 'wos.pullParticipants': {
        const result = pullParticipantsFromWos_(payload.base_url, payload.endpoint_path);
        return jsonResponse_(true, 'Berhasil menarik data mahasiswa dari Web Of Services', result);
      }
      case 'induksi.createFolders': {
        const folders = ensureInduksiFolders_(payload.code, payload.title);
        return jsonResponse_(true, 'Struktur folder sesi Induksi dibuat', folders);
      }
      case 'plotting.ensureParticipantFolder': {
        const id = ensureParticipantFolder_(payload.tasks_folder_id, payload.account_no, payload.full_name);
        return jsonResponse_(true, 'Folder peserta siap', { participant_folder_id: id });
      }
      case 'submission.uploadFile': {
        const meta = uploadBase64File_(
          payload.folder_id,
          payload.file_name,
          payload.mime_type,
          payload.base64
        );
        return jsonResponse_(true, 'File berhasil diunggah ke Google Drive', meta);
      }
      default:
        return jsonResponse_(false, 'Action belum dikenal: ' + action);
    }
  } catch (err) {
    return jsonResponse_(false, 'Server error: ' + err.message);
  }
}

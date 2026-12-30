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
  Users: ['id', 'account_no', 'nim', 'password_hash', 'nik_last4', 'full_name', 'role', 'email', 'prodi', 'kelas', 'nama_wali_kelas', 'nomor_wali_kelas', 'source', 'is_active', 'created_at'],
  Induksi: ['id', 'code', 'title', 'description', 'start_at', 'end_at', 'location_name', 'lat', 'lng', 'radius_m', 'attendance_mode', 'ba_reporter_scheme', 'task_folder_url', 'recording_folder_url', 'kelas_task_urls_json', 'kelas_recording_urls_json', 'status', 'drive_folder_id', 'tasks_folder_id', 'ba_folder_id', 'created_by'],
  Plotting: ['id', 'induksi_id', 'facilitator_id', 'participant_id', 'nama_kelas', 'link_zoom', 'id_zoom', 'password_zoom', 'exec_start_at', 'exec_end_at', 'exec_date', 'exec_start_time', 'exec_end_time', 'is_ketua_kelas', 'participant_folder_id', 'assigned_at', 'assigned_by'],
  Attendance: ['id', 'induksi_id', 'participant_id', 'mode', 'status', 'recorded_by', 'lat', 'lng', 'accuracy_m', 'distance_m', 'is_within_radius', 'note', 'recorded_at'],
  Assignments: ['id', 'induksi_id', 'code', 'title', 'description', 'due_at', 'max_score', 'max_edits', 'allow_revision', 'status', 'fields_json', 'created_at', 'updated_at'],
  Submissions: ['id', 'assignment_id', 'induksi_id', 'participant_id', 'answers_json', 'files_json', 'folder_url', 'file_links', 'link_access_status', 'status', 'score', 'nilai_akhir', 'feedback', 'grading_history_json', 'edit_count', 'graded_by', 'graded_at', 'submitted_at'],
  StudiKasusBank: ['id', 'code', 'title', 'category', 'case_text', 'min_chars', 'max_chars', 'created_at'],
  StudiKasusSchedule: ['id', 'induksi_id', 'facilitator_id', 'paket_id', 'start_at', 'end_at', 'updated_at'],
  BATemplates: ['id', 'induksi_id', 'title', 'header_instansi', 'header_fakultas', 'doc_prefix', 'closing_text', 'extra_fields_json', 'signature_config_json', 'updated_by', 'updated_at'],
  BeritaAcara: ['id', 'template_id', 'induksi_id', 'facilitator_id', 'doc_number', 'autofill_snapshot_json', 'manual_fields_json', 'status', 'drive_file_id', 'drive_url', 'signed_at'],
  ClassFolders: ['id', 'induksi_id', 'induksi_code', 'kelas', 'task_folder_id', 'task_folder_url', 'recording_folder_id', 'recording_folder_url', 'updated_at'],
  Settings: ['key', 'value_json', 'updated_at'],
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

/**
 * Trigger otomatis saat Google Spreadsheet dibuka: memunculkan menu "Web Induksi PPG"
 * agar Admin bisa langsung memperbarui struktur atau me-reset seluruh data dari Sheet.
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Web Induksi PPG')
    .addItem('🔄 Perbarui Struktur Sheet (Aman)', 'updateSheets')
    .addSeparator()
    .addItem('🗑️ Reset Seluruh Data Database', 'resetDatabaseFromSheet')
    .addToUi();
}

function resetDatabaseFromSheet() {
  const ui = SpreadsheetApp.getUi();
  const res = ui.alert(
    'Konfirmasi Reset Database',
    'Seluruh data di sheet Users, Induksi, Plotting, Attendance, Assignments, Submissions, StudiKasusBank, StudiKasusSchedule, dan BeritaAcara akan dihapus (header tetap aman).\n\nLanjutkan reset?',
    ui.ButtonSet.YES_NO
  );
  if (res !== ui.Button.YES) return;
  const out = resetAllDatabase_(null);
  SpreadsheetApp.getActiveSpreadsheet().toast(
    'Reset selesai: ' + out.clearedSheets + ' sheet dibersihkan.',
    'Web Induksi PPG',
    5
  );
}

function nowWibIso_() {
  return Utilities.formatDate(new Date(), 'Asia/Jakarta', "yyyy-MM-dd'T'HH:mm:ss'+07:00'");
}

function getOrCreateFolder_(parentFolder, name) {
  const iter = parentFolder.getFoldersByName(name);
  while (iter.hasNext()) {
    const f = iter.next();
    if (!f.isTrashed()) return f;
  }
  return parentFolder.createFolder(name);
}

function shareFolderView_(folder) {
  try {
    folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) {}
  return folder;
}

function listChildFoldersMap_(parentFolder) {
  const map = {};
  const byId = {};
  const iter = parentFolder.getFolders();
  while (iter.hasNext()) {
    const f = iter.next();
    if (!f.isTrashed()) {
      const info = { id: f.getId(), url: f.getUrl(), name: f.getName(), folder: f };
      map[f.getName()] = info;
      byId[info.id] = info;
    }
  }
  return { byName: map, byId: byId };
}

function createFoldersBatchParallel_(specs) {
  // specs: [{ parentId, name, meta }]
  if (!specs || specs.length === 0) return [];
  const token = ScriptApp.getOAuthToken();
  const out = [];
  const BATCH = 40;
  for (let i = 0; i < specs.length; i += BATCH) {
    const slice = specs.slice(i, i + BATCH);
    const reqs = slice.map(function (sp) {
      return {
        url: 'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink',
        method: 'post',
        contentType: 'application/json',
        headers: { Authorization: 'Bearer ' + token },
        payload: JSON.stringify({
          name: sp.name,
          mimeType: 'application/vnd.google-apps.folder',
          parents: [sp.parentId],
        }),
        muteHttpExceptions: true,
      };
    });
    const responses = UrlFetchApp.fetchAll(reqs);
    responses.forEach(function (res, idx) {
      const sp = slice[idx];
      if (res.getResponseCode() >= 200 && res.getResponseCode() < 300) {
        const parsed = JSON.parse(res.getContentText());
        out.push({
          id: parsed.id,
          name: parsed.name || sp.name,
          url: parsed.webViewLink || ('https://drive.google.com/drive/folders/' + parsed.id),
          meta: sp.meta,
        });
      } else {
        const fallback = DriveApp.getFolderById(sp.parentId).createFolder(sp.name);
        out.push({
          id: fallback.getId(),
          name: fallback.getName(),
          url: fallback.getUrl(),
          meta: sp.meta,
        });
      }
    });
  }
  return out;
}

function ensureInduksiFolders_(induksiCode, induksiTitle, classesList) {
  const root = DriveApp.getFolderById(getConfig_().rootFolderId);
  const folderName = induksiCode + ' - ' + induksiTitle;
  const sessionFolder = shareFolderView_(getOrCreateFolder_(root, folderName));
  getOrCreateFolder_(sessionFolder, '01_Administrasi');
  getOrCreateFolder_(sessionFolder, '02_Absensi');
  const tasksFolder = shareFolderView_(getOrCreateFolder_(sessionFolder, '03_Tugas_Mahasiswa'));
  const baFolder = shareFolderView_(getOrCreateFolder_(sessionFolder, '04_Berita_Acara'));
  const docsFolder = shareFolderView_(getOrCreateFolder_(sessionFolder, '05_Lampiran_&_Dokumentasi'));

  const classes = Array.from(
    new Set(
      (Array.isArray(classesList) ? classesList : [])
        .map(function (c) { return String(c || '').trim(); })
        .filter(Boolean)
    )
  );

  // Indeks folder kelas yang sudah ada dalam 1x pass & buat yang kurang secara paralel
  const existingTaskMap = listChildFoldersMap_(tasksFolder).byName;
  const existingDocMap = listChildFoldersMap_(docsFolder).byName;
  const toCreate = [];
  classes.forEach(function (cleanKelas) {
    if (!existingTaskMap[cleanKelas]) {
      toCreate.push({ parentId: tasksFolder.getId(), name: cleanKelas, meta: { kind: 'task', kelas: cleanKelas } });
    }
    if (!existingDocMap[cleanKelas]) {
      toCreate.push({ parentId: docsFolder.getId(), name: cleanKelas, meta: { kind: 'rec', kelas: cleanKelas } });
    }
  });
  if (toCreate.length > 0) {
    const created = createFoldersBatchParallel_(toCreate);
    created.forEach(function (c) {
      if (c.meta.kind === 'task') existingTaskMap[c.meta.kelas] = c;
      else existingDocMap[c.meta.kelas] = c;
    });
  }

  const kelasTaskUrls = {};
  const kelasRecordingUrls = {};
  const kelasFolders = [];
  classes.forEach(function (cleanKelas) {
    const tInfo = existingTaskMap[cleanKelas];
    const rInfo = existingDocMap[cleanKelas];
    const tId = tInfo ? tInfo.id : '';
    const tUrl = tInfo ? tInfo.url : '';
    const rId = rInfo ? rInfo.id : '';
    const rUrl = rInfo ? rInfo.url : '';
    if (tUrl) kelasTaskUrls[cleanKelas] = tUrl;
    if (rUrl) kelasRecordingUrls[cleanKelas] = rUrl;
    kelasFolders.push({
      kelas: cleanKelas,
      task_folder_id: tId,
      task_folder_url: tUrl,
      recording_folder_id: rId,
      recording_folder_url: rUrl,
    });
  });

  return {
    drive_folder_id: sessionFolder.getId(),
    drive_folder_url: sessionFolder.getUrl(),
    tasks_folder_id: tasksFolder.getId(),
    tasks_folder_url: tasksFolder.getUrl(),
    ba_folder_id: baFolder.getId(),
    ba_folder_url: baFolder.getUrl(),
    recording_folder_url: docsFolder.getUrl(),
    kelas_task_urls: kelasTaskUrls,
    kelas_recording_urls: kelasRecordingUrls,
    kelas_folders: kelasFolders,
  };
}

function ensureParticipantFolder_(tasksFolderId, accountNo, fullName, kelasName) {
  const tasksFolder = DriveApp.getFolderById(tasksFolderId);
  const cleanKelas = String(kelasName || '').trim();
  const targetParent = cleanKelas ? shareFolderView_(getOrCreateFolder_(tasksFolder, cleanKelas)) : tasksFolder;
  const folderName = String(accountNo || '').trim() + ' - ' + String(fullName || '').trim();
  const pFolder = getOrCreateFolder_(targetParent, folderName);
  return pFolder.getId();
}

function ensurePlottingFoldersBatch_(payload) {
  const tasksFolderId = payload.tasks_folder_id;
  if (!tasksFolderId) {
    throw new Error('tasks_folder_id belum tersedia untuk sesi ini.');
  }
  const tasksFolder = DriveApp.getFolderById(tasksFolderId);
  const items = payload.items || [];
  if (items.length === 0) return { count: 0, folders: [] };

  // 1. Indeks seluruh folder kelas yang sudah ada dalam 1x pass & buat yang kurang secara paralel
  const classIndex = listChildFoldersMap_(tasksFolder).byName;
  const neededClasses = {};
  items.forEach(function (it) {
    const cleanKelas = String(it.kelas || 'Umum').trim() || 'Umum';
    if (!classIndex[cleanKelas]) neededClasses[cleanKelas] = true;
  });
  const missingClassSpecs = Object.keys(neededClasses).map(function (k) {
    return { parentId: tasksFolderId, name: k, meta: k };
  });
  if (missingClassSpecs.length > 0) {
    createFoldersBatchParallel_(missingClassSpecs).forEach(function (c) {
      classIndex[c.meta] = { id: c.id, url: c.url, name: c.name, folder: DriveApp.getFolderById(c.id) };
    });
  }

  // 2. Indeks seluruh folder peserta per kelas dalam 1x pass per kelas
  const participantIndexByClass = {};
  Object.keys(classIndex).forEach(function (k) {
    if (classIndex[k] && classIndex[k].folder) {
      participantIndexByClass[k] = listChildFoldersMap_(classIndex[k].folder);
    } else {
      participantIndexByClass[k] = { byName: {}, byId: {} };
    }
  });

  // 3. Cocokkan yang sudah ada vs yang perlu dibuat secara paralel sekaligus
  const results = [];
  const toCreateSpecs = [];
  items.forEach(function (it) {
    const cleanKelas = String(it.kelas || 'Umum').trim() || 'Umum';
    const cleanAcc = String(it.account_no || '').trim();
    const cleanName = String(it.full_name || '').trim();
    const folderName = (cleanAcc && cleanName)
      ? (cleanAcc + ' - ' + cleanName)
      : (cleanAcc || cleanName || String(it.participant_id || 'Peserta'));
    const pMap = participantIndexByClass[cleanKelas] || { byName: {}, byId: {} };

    let matched = it.existing_folder_id ? pMap.byId[it.existing_folder_id] : null;
    if (matched) {
      if (matched.name !== folderName && matched.folder) {
        try { matched.folder.setName(folderName); matched.name = folderName; } catch (e) {}
      }
    } else if (pMap.byName[folderName]) {
      matched = pMap.byName[folderName];
    }

    if (matched) {
      results.push({
        id: it.plotting_id,
        participant_id: it.participant_id,
        participant_folder_id: matched.id,
        participant_folder_url: matched.url,
        folder_name: matched.name,
      });
    } else {
      toCreateSpecs.push({
        parentId: classIndex[cleanKelas].id,
        name: folderName,
        meta: { plotting_id: it.plotting_id, participant_id: it.participant_id },
      });
    }
  });

  // 4. Buat seluruh folder peserta yang belum ada SECARA PARALEL sekaligus via UrlFetchApp.fetchAll
  if (toCreateSpecs.length > 0) {
    createFoldersBatchParallel_(toCreateSpecs).forEach(function (c) {
      results.push({
        id: c.meta.plotting_id,
        participant_id: c.meta.participant_id,
        participant_folder_id: c.id,
        participant_folder_url: c.url,
        folder_name: c.name,
      });
    });
  }

  return { count: results.length, folders: results };
}

function uploadBase64File_(folderId, fileName, mimeType, base64Data) {
  const folder = DriveApp.getFolderById(folderId);
  const decoded = Utilities.base64Decode(base64Data);
  const blob = Utilities.newBlob(decoded, mimeType || 'application/octet-stream', fileName);
  const file = folder.createFile(blob);
  shareFolderView_(file);
  return {
    id: file.getId(),
    name: file.getName(),
    size: file.getSize(),
    url: file.getUrl(),
  };
}

function uploadFilesBatchToParticipantFolder_(payload) {
  let targetFolder = null;
  let folderId = payload.folder_id || '';
  let resolvedKelas = (payload.kelas && payload.kelas !== 'Umum') ? String(payload.kelas).trim() : '';
  let resolvedAcc = String(payload.account_no || '').trim();
  let resolvedName = String(payload.full_name || '').trim();

  // Selalu validasi kelas, nama, & participant_folder_id langsung dari Sheet agar akurat
  if (payload.participant_id && (!resolvedKelas || !resolvedAcc || !resolvedName || !folderId)) {
    try {
      const uRows = readSheetObjects_('Users');
      for (let i = 0; i < uRows.length; i++) {
        if (String(uRows[i].id) === String(payload.participant_id)) {
          if (!resolvedKelas && uRows[i].kelas) resolvedKelas = String(uRows[i].kelas).trim();
          if (!resolvedAcc && uRows[i].account_no) resolvedAcc = String(uRows[i].account_no).trim();
          if (!resolvedName && uRows[i].full_name) resolvedName = String(uRows[i].full_name).trim();
          break;
        }
      }
      if (!folderId && payload.induksi_id) {
        const pRows = readSheetObjects_('Plotting');
        for (let j = 0; j < pRows.length; j++) {
          if (
            String(pRows[j].induksi_id) === String(payload.induksi_id) &&
            String(pRows[j].participant_id) === String(payload.participant_id) &&
            pRows[j].participant_folder_id
          ) {
            folderId = String(pRows[j].participant_folder_id).trim();
            break;
          }
        }
      }
    } catch (e) {}
  }

  if (folderId) {
    try {
      const f = DriveApp.getFolderById(folderId);
      if (!f.isTrashed()) targetFolder = f;
    } catch (e) {}
  }
  if (!targetFolder) {
    let tasksFolderId = payload.tasks_folder_id || '';
    if (!tasksFolderId && payload.induksi_id) {
      const indRows = readSheetObjects_('Induksi');
      for (let i = 0; i < indRows.length; i++) {
        if (String(indRows[i].id) === String(payload.induksi_id)) {
          tasksFolderId = indRows[i].tasks_folder_id || '';
          break;
        }
      }
    }
    if (!tasksFolderId) {
      const rootId = getConfig_().rootFolderId;
      if (rootId) {
        const root = DriveApp.getFolderById(rootId);
        const sf = getOrCreateFolder_(root, (payload.induksi_code || 'Induksi') + ' - ' + (payload.induksi_title || payload.induksi_code || 'Sesi'));
        tasksFolderId = shareFolderView_(getOrCreateFolder_(sf, '03_Tugas_Mahasiswa')).getId();
      }
    }
    if (tasksFolderId) {
      const pId = ensureParticipantFolder_(
        tasksFolderId,
        resolvedAcc || payload.participant_id || 'Peserta',
        resolvedName || 'Peserta',
        resolvedKelas || 'Umum'
      );
      targetFolder = DriveApp.getFolderById(pId);
    }
  }
  if (!targetFolder) {
    throw new Error('Folder tujuan peserta di Google Drive tidak ditemukan.');
  }

  const targetFolderId = targetFolder.getId();
  const files = payload.files || [];
  if (files.length === 0) return { folder_id: targetFolderId, files: [] };

  const token = ScriptApp.getOAuthToken();
  const boundary = '-------314159265358979323846';
  const reqs = files.map(function (f) {
    const metadata = JSON.stringify({
      name: f.file_name || 'lampiran',
      parents: [targetFolderId],
    });
    const decoded = Utilities.base64Decode(f.base64 || '');
    const head = Utilities.newBlob(
      '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + metadata + '\r\n' +
      '--' + boundary + '\r\nContent-Type: ' + (f.mime_type || 'application/octet-stream') + '\r\n\r\n'
    );
    const tail = Utilities.newBlob('\r\n--' + boundary + '--');
    const bytes = head.getBytes().concat(decoded).concat(tail.getBytes());
    return {
      url: 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,webViewLink',
      method: 'post',
      contentType: 'multipart/related; boundary=' + boundary,
      headers: { Authorization: 'Bearer ' + token },
      payload: bytes,
      muteHttpExceptions: true,
    };
  });

  const responses = UrlFetchApp.fetchAll(reqs);
  const uploaded = responses.map(function (res, idx) {
    const src = files[idx];
    if (res.getResponseCode() >= 200 && res.getResponseCode() < 300) {
      const parsed = JSON.parse(res.getContentText());
      return {
        fieldId: src.fieldId || '',
        id: parsed.id,
        name: parsed.name || src.file_name,
        size: Number(parsed.size || 0),
        url: parsed.webViewLink || ('https://drive.google.com/file/d/' + parsed.id + '/view'),
        previewUrl: 'https://drive.google.com/file/d/' + parsed.id + '/preview',
      };
    }
    const fb = uploadBase64File_(targetFolderId, src.file_name, src.mime_type, src.base64);
    return {
      fieldId: src.fieldId || '',
      id: fb.id,
      name: fb.name,
      size: fb.size,
      url: fb.url,
      previewUrl: 'https://drive.google.com/file/d/' + fb.id + '/preview',
    };
  });

  // Buka izin baca (Anyone with the link) secara paralel agar iframe Preview langsung tampil tanpa error akses
  const permReqs = uploaded
    .filter(function (u) { return u && u.id; })
    .map(function (u) {
      return {
        url: 'https://www.googleapis.com/drive/v3/files/' + u.id + '/permissions',
        method: 'post',
        contentType: 'application/json',
        headers: { Authorization: 'Bearer ' + token },
        payload: JSON.stringify({ role: 'reader', type: 'anyone' }),
        muteHttpExceptions: true,
      };
    });
  if (permReqs.length > 0) {
    try { UrlFetchApp.fetchAll(permReqs); } catch (e) {}
  }

  return { folder_id: targetFolderId, folder_url: targetFolder.getUrl(), files: uploaded };
}

function checkLinksAccessibility_(urls) {
  const list = Array.isArray(urls) ? urls.filter(Boolean) : [];
  if (list.length === 0) return { results: [] };
  const reqs = list.map(function (u) {
    return {
      url: String(u).trim(),
      method: 'get',
      followRedirects: false,
      muteHttpExceptions: true,
    };
  });
  const responses = UrlFetchApp.fetchAll(reqs);
  const results = responses.map(function (res, idx) {
    const rawUrl = String(list[idx]).trim();
    const code = res.getResponseCode();
    const headers = res.getAllHeaders ? res.getAllHeaders() : {};
    const loc = String(headers.Location || headers.location || '');
    if (code >= 200 && code < 300) {
      return { url: rawUrl, accessible: true, label: 'Dapat Diakses (Terbuka)' };
    }
    if (code >= 300 && code < 400) {
      if (loc.indexOf('accounts.google.com') >= 0 || loc.indexOf('ServiceLogin') >= 0) {
        return { url: rawUrl, accessible: false, label: 'Tidak Ada Akses (Privat / Perlu Izin)' };
      }
      return { url: rawUrl, accessible: true, label: 'Dapat Diakses (Terbuka)' };
    }
    if (code === 401 || code === 403) {
      return { url: rawUrl, accessible: false, label: 'Tidak Ada Akses (Privat / Perlu Izin)' };
    }
    if (code === 404) {
      return { url: rawUrl, accessible: false, label: 'Link Tidak Ditemukan (404)' };
    }
    return { url: rawUrl, accessible: false, label: 'Gagal Akses (HTTP ' + code + ')' };
  });
  return { results: results };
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

function insertImageAtPlaceholder_(body, tagRegexStr, imageBlob, widthPx, heightPx, imgOpts) {
  const found = body.findText(tagRegexStr);
  if (!found || !imageBlob) return false;
  const el = found.getElement();
  const parent = el.getParent();
  el.asText().deleteText(found.getStartOffset(), found.getEndOffsetInclusive());
  if (parent.getType() === DocumentApp.ElementType.PARAGRAPH) {
    const para = parent.asParagraph();
    const o = imgOpts || {};
    const wPt = widthPx ? Math.round(Number(widthPx) * 0.75) : null;
    const hPt = heightPx ? Math.round(Number(heightPx) * 0.75) : null;

    if (o.behindText) {
      try {
        const pImg = para.addPositionedImage(imageBlob);
        try { pImg.setLayout(DocumentApp.PositionedLayout.ABOVE_TEXT); } catch (err) {}
        if (wPt) pImg.setWidth(wPt);
        if (hPt) pImg.setHeight(hPt);
        const baseLeft = o.align === 'right' ? 90 : o.align === 'left' ? 0 : 30;
        pImg.setLeftOffset(baseLeft + (Number(o.offsetX) || 0) * 0.75);
        pImg.setTopOffset((Number(o.offsetY) || 0) * 0.75);
        return true;
      } catch (e) {
        // Fallback ke inline image jika addPositionedImage tidak didukung di dalam sel
      }
    }

    const img = para.insertInlineImage(0, imageBlob);
    if (o.keepAspect && wPt) {
      const origW = img.getWidth() || wPt;
      const origH = img.getHeight() || wPt;
      img.setWidth(wPt);
      img.setHeight(Math.round(origH * (wPt / origW)));
    } else {
      if (wPt) img.setWidth(wPt);
      if (hPt) img.setHeight(hPt);
    }
    if (o.align === 'left') para.setAlignment(DocumentApp.HorizontalAlignment.LEFT);
    else if (o.align === 'right') para.setAlignment(DocumentApp.HorizontalAlignment.RIGHT);
    else if (o.align === 'center') para.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
    if (o.offsetX) para.setIndentStart(Math.max(0, Number(o.offsetX) * 0.75));
    if (o.offsetY && Number(o.offsetY) > 0) para.setSpacingBefore(Number(o.offsetY) * 0.75);
    if (o.offsetY && Number(o.offsetY) < 0) para.setSpacingAfter(Math.abs(Number(o.offsetY)) * 0.75);
  }
  return true;
}

function linkifyUrlsInSection_(sec) {
  if (!sec) return;
  let search = sec.findText('https?://[^\\s]+');
  while (search) {
    const el = search.getElement().asText();
    const s = search.getStartOffset();
    const e = search.getEndOffsetInclusive();
    const urlText = el.getText().slice(s, e + 1);
    el.setLinkUrl(s, e, urlText);
    el.setForegroundColor(s, e, '#1d4ed8');
    el.setUnderline(s, e, true);
    search = sec.findText('https?://[^\\s]+', search);
  }
}

function insertTableAtPlaceholder_(body, tagRegexStr, headers, rows, colWidthsPt, centerCols, fontSizePt) {
  const found = body.findText(tagRegexStr);
  if (!found) return false;
  const el = found.getElement();
  const parent = el.getParent();
  const isPara = parent.getType() === DocumentApp.ElementType.PARAGRAPH;
  const origAlign = isPara ? parent.asParagraph().getAlignment() : null;
  const idx = isPara ? body.getChildIndex(parent) : -1;
  el.asText().deleteText(found.getStartOffset(), found.getEndOffsetInclusive());
  const tableData = [headers].concat(rows && rows.length > 0 ? rows : [headers.map(function () { return '-'; })]);
  const table = idx >= 0 ? body.insertTable(idx + 1, tableData) : body.appendTable(tableData);
  try {
    const tblAttrs = {};
    tblAttrs[DocumentApp.Attribute.FONT_SIZE] = fontSizePt || 8.5;
    if (origAlign) tblAttrs[DocumentApp.Attribute.HORIZONTAL_ALIGNMENT] = origAlign;
    table.setAttributes(tblAttrs);
    table.setBorderWidth(0.5);
    table.setBorderColor('#94a3b8');
    if (Array.isArray(colWidthsPt)) {
      for (let c = 0; c < colWidthsPt.length && c < headers.length; c++) {
        table.setColumnWidth(c, colWidthsPt[c]);
      }
    }
    // Style hanya baris header (5-7 sel) agar eksekusi super cepat (< 2 detik meski 100+ baris)
    const headerRow = table.getRow(0);
    for (let c = 0; c < headerRow.getNumCells(); c++) {
      const cell = headerRow.getCell(c);
      cell.setBackgroundColor('#f1f5f9');
      cell.setPaddingTop(3);
      cell.setPaddingBottom(3);
      cell.setPaddingLeft(3.5);
      cell.setPaddingRight(3.5);
      cell.editAsText().setBold(true);
    }
  } catch (e) {}
  return true;
}

function enableRepeatTableHeaders_(docId) {
  try {
    const token = ScriptApp.getOAuthToken();
    const docRes = UrlFetchApp.fetch(
      'https://docs.googleapis.com/v1/documents/' + docId + '?fields=body.content(startIndex,table(rows,columns))',
      {
        headers: { Authorization: 'Bearer ' + token },
        muteHttpExceptions: true,
      }
    );
    if (docRes.getResponseCode() !== 200) return;
    const docJson = JSON.parse(docRes.getContentText() || '{}');
    const content = (docJson.body && docJson.body.content) || [];
    const requests = [];
    content.forEach(function (el) {
      if (el.table && el.startIndex !== undefined && el.table.rows >= 2 && el.table.columns >= 4) {
        requests.push({
          updateTableRowStyle: {
            tableStartLocation: { index: el.startIndex },
            rowIndices: [0],
            tableRowStyle: { tableHeader: true, preventOverflow: true },
            fields: 'tableHeader,preventOverflow',
          },
        });
      }
    });
    if (requests.length > 0) {
      UrlFetchApp.fetch('https://docs.googleapis.com/v1/documents/' + docId + ':batchUpdate', {
        method: 'post',
        contentType: 'application/json',
        headers: { Authorization: 'Bearer ' + token },
        payload: JSON.stringify({ requests: requests }),
        muteHttpExceptions: true,
      });
    }
  } catch (e) {}
}

function copyGoogleDocFromTemplate_(templateDocId, targetFolder, outputName) {
  try {
    const templateFile = DriveApp.getFileById(templateDocId);
    return templateFile.makeCopy(outputName, targetFolder);
  } catch (e) {
    // Cek cache base doc yang sudah dikonversi agar generate cepat
    const cache = CacheService.getScriptCache();
    const cacheKey = 'tpl_base_doc_' + templateDocId;
    const cachedBaseId = cache.get(cacheKey);
    if (cachedBaseId) {
      try {
        const baseFile = DriveApp.getFileById(cachedBaseId);
        if (!baseFile.isTrashed()) {
          return baseFile.makeCopy(outputName, targetFolder);
        }
      } catch (err) {}
    }

    // Fallback untuk file Google Docs yang hanya diberikan akses "Lihat" (View-only link)
    const exportUrl = 'https://docs.google.com/document/d/' + templateDocId + '/export?format=docx';
    let res = UrlFetchApp.fetch(exportUrl, {
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
      muteHttpExceptions: true,
    });
    if (res.getResponseCode() !== 200) {
      res = UrlFetchApp.fetch(exportUrl, { muteHttpExceptions: true });
    }
    if (res.getResponseCode() !== 200) {
      throw new Error(
        'Tidak dapat mengakses template Google Docs (HTTP ' +
          res.getResponseCode() +
          '). Pastikan link Docs diset "Siapa saja yang memiliki link dapat melihat".'
      );
    }

    const docxBlob = res.getBlob();
    const boundary = '-------314159265358979323846';
    const metadata = JSON.stringify({
      name: outputName,
      mimeType: 'application/vnd.google-apps.document',
      parents: [targetFolder.getId()],
    });
    const bodyParts = [
      Utilities.newBlob(
        '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + metadata + '\r\n'
      ),
      Utilities.newBlob(
        '--' + boundary + '\r\nContent-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document\r\n\r\n'
      ),
      docxBlob,
      Utilities.newBlob('\r\n--' + boundary + '--'),
    ];
    let bytes = [];
    bodyParts.forEach(function (part) {
      bytes = bytes.concat(part.getBytes());
    });

    const uploadRes = UrlFetchApp.fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
      {
        method: 'post',
        contentType: 'multipart/related; boundary=' + boundary,
        headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
        payload: bytes,
        muteHttpExceptions: true,
      }
    );
    if (uploadRes.getResponseCode() < 200 || uploadRes.getResponseCode() >= 300) {
      throw new Error('Gagal membuat salinan Google Docs baru: ' + uploadRes.getContentText());
    }
    const created = JSON.parse(uploadRes.getContentText());
    try { cache.put(cacheKey, created.id, 600); } catch (err) {}
    return DriveApp.getFileById(created.id);
  }
}

function generateBaFromGoogleDoc_(templateDocId, targetFolderId, outputName, replacements, extraOpts) {
  let targetFolder = null;
  try {
    if (targetFolderId) targetFolder = DriveApp.getFolderById(targetFolderId);
  } catch (e) {}
  if (!targetFolder) {
    try {
      const rootId = getConfig_().rootFolderId;
      if (rootId) targetFolder = DriveApp.getFolderById(rootId);
    } catch (e) {}
  }
  if (!targetFolder) {
    targetFolder = DriveApp.getRootFolder();
  }
  const copy = copyGoogleDocFromTemplate_(templateDocId, targetFolder, outputName);
  const doc = DocumentApp.openById(copy.getId());
  const body = doc.getBody();
  const header = doc.getHeader();
  const footer = doc.getFooter();

  const sections = [body];
  if (header) sections.push(header);
  if (footer) sections.push(footer);

  const reservedVisualTags = {
    'tanda tangan': true,
    'tanda tangan dosen': true,
    'tanda tangan fasilitator': true,
    'ttd': true,
    'ttd dosen': true,
    'ttd fasilitator': true,
    'qr code': true,
    'data presensi': true,
    'data tugas': true,
    'rekapitulasi nilai': true,
    'dokumentasi': true,
  };

  const opts = extraOpts || {};
  const isSigOnly = Boolean(opts.signature_only);

  if (!isSigOnly) {
    Object.keys(replacements || {}).forEach(function (key) {
      if (reservedVisualTags[String(key || '').trim().toLowerCase()]) return;
      const val =
        replacements[key] === undefined || replacements[key] === null ? '-' : String(replacements[key]);
      const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pattern = '\\{\\{\\s*' + escapedKey + '\\s*\\}\\}';
      sections.forEach(function (sec) {
        sec.replaceText(pattern, val);
      });
    });

    // Aktifkan hyperlink pada URL di body dokumen
    try { linkifyUrlsInSection_(body); } catch (e) {}

    // Sisipkan gambar Dokumentasi full lebar halaman (proporsi asli) + catat jika gagal
    var docImagesMissing = [];
    if (Array.isArray(opts.documentation_images) && opts.documentation_images.length > 0) {
      opts.documentation_images.forEach(function (docImg) {
        try {
          if (!docImg || !docImg.dataUrl || String(docImg.dataUrl).indexOf('base64,') < 0) {
            docImagesMissing.push((docImg && (docImg.name || docImg.tagKey)) || 'Dokumentasi');
            return;
          }
          const mimeMatch = String(docImg.dataUrl).match(/^data:([^;]+);base64,/);
          const mime = mimeMatch ? mimeMatch[1] : 'image/png';
          const b64 = String(docImg.dataUrl).split('base64,')[1];
          const imgBlob = Utilities.newBlob(Utilities.base64Decode(b64), mime, docImg.name || 'dokumentasi.png');
          const tagPattern = docImg.tagKey
            ? '\\{\\{\\s*' + String(docImg.tagKey).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\}\\}'
            : '\\{\\{\\s*Dokumentasi\\s*\\}\\}';
          const ok = insertImageAtPlaceholder_(body, tagPattern, imgBlob, 600, null, { keepAspect: true, align: 'center' });
          if (!ok) {
            docImagesMissing.push(docImg.name || docImg.tagKey || 'Dokumentasi');
          }
        } catch (e) {
          docImagesMissing.push((docImg && (docImg.name || docImg.tagKey)) || 'Dokumentasi');
        }
      });
    } else {
      sections.forEach(function (sec) {
        try { sec.replaceText('\\{\\{\\s*Dokumentasi\\s*\\}\\}', '-'); } catch (e) {}
      });
    }
  }

  // Sisipkan gambar Tanda Tangan sesuai ukuran custom (Behind Text agar tidak menggeser teks)
  if (opts.signature_base64 && String(opts.signature_base64).indexOf('base64,') >= 0) {
    try {
      const b64 = String(opts.signature_base64).split('base64,')[1];
      const sigBlob = Utilities.newBlob(Utilities.base64Decode(b64), 'image/png', 'ttd.png');
      const w = Number(opts.sig_width_px) || 160;
      const h = Number(opts.sig_height_px) || 72;
      const sigImgOpts = {
        behindText: opts.behind_text !== false,
        align: opts.sig_align || 'center',
        offsetX: Number(opts.sig_offset_x) || 0,
        offsetY: Number(opts.sig_offset_y) || 0,
      };
      if (!insertImageAtPlaceholder_(body, '\\{\\{\\s*(?:TTD|Tanda Tangan|Tanda Tangan Dosen|Tanda Tangan Fasilitator|TTD Dosen|TTD Fasilitator)\\s*\\}\\}', sigBlob, w, h, sigImgOpts)) {
        const p = body.appendParagraph('');
        const img = p.appendInlineImage(sigBlob);
        img.setWidth(Math.round(w * 0.75));
        img.setHeight(Math.round(h * 0.75));
      }
    } catch (e) {}
  }

  if (!isSigOnly) {
    // Sisipkan QR Code hanya jika ada {{QR Code}} di dokumen
    if (opts.verification_url && body.findText('\\{\\{\\s*QR Code\\s*\\}\\}')) {
      try {
        const qrRes = UrlFetchApp.fetch(
          'https://quickchart.io/qr?size=140&text=' + encodeURIComponent(opts.verification_url),
          { muteHttpExceptions: true }
        );
        if (qrRes.getResponseCode() === 200) {
          insertImageAtPlaceholder_(body, '\\{\\{\\s*QR Code\\s*\\}\\}', qrRes.getBlob(), 90, 90);
        }
      } catch (e) {}
    }

    // Sisipkan Tabel {{Data Presensi}} jika disediakan (kolom press, hanya Nama yang wrap)
    if (Array.isArray(opts.peserta_rows)) {
      try {
        const pRows = opts.peserta_rows.map(function (r, idx) {
          return [String(idx + 1), String(r.accountNo || '-'), String(r.nim || r.accountNo || '-'), String(r.fullName || '-'), String(r.status || '-')];
        });
        insertTableAtPlaceholder_(
          body,
          '\\{\\{\\s*Data Presensi\\s*\\}\\}',
          ['No', 'Nomor Akun', 'NIM', 'Nama Lengkap', 'Keterangan'],
          pRows,
          [22, 86, 66, 196, 80],
          [0],
          8.5
        );
      } catch (e) {}
    }

    // Sisipkan Tabel {{Data Tugas}} & {{Rekapitulasi Nilai}} (lengkap dengan nilai per item & catatan)
    if (Array.isArray(opts.task_rows)) {
      try {
        const tRows = opts.task_rows.map(function (r, idx) {
          const finalSc = r.finalScore !== undefined && r.finalScore !== null ? r.finalScore : r.nilaiAkhir;
          return [
            String(idx + 1),
            String(r.accountNo || '-'),
            String(r.nim || r.accountNo || '-'),
            String(r.fullName || '-'),
            String(r.bidangStudi || '-'),
            String(r.statusLabel || '-'),
            String(finalSc !== null && finalSc !== undefined && finalSc !== '' ? finalSc : '-'),
          ];
        });
        const headers = ['No', 'Nomor Akun', 'NIM', 'Nama Lengkap', 'Bidang Studi', 'Status', 'Nilai Akhir'];
        const taskWidths = [20, 72, 56, 114, 72, 96, 40];
        const hasTaskTbl = insertTableAtPlaceholder_(body, '\\{\\{\\s*Data Tugas\\s*\\}\\}', headers, tRows, taskWidths, [0, 6], 8);

        const detailRows = opts.task_rows.map(function (r, idx) {
          const finalSc = r.finalScore !== undefined && r.finalScore !== null ? r.finalScore : r.nilaiAkhir;
          return [
            String(idx + 1),
            String(r.accountNo || '-'),
            String(r.fullName || '-'),
            String(r.detailNilai || '-'),
            String(r.feedback || '-'),
            String(finalSc !== null && finalSc !== undefined && finalSc !== '' ? finalSc : '-'),
          ];
        });
        const detailHeaders = ['No', 'Nomor Akun', 'Nama Lengkap', 'Rincian Nilai & Catatan Per Tugas', 'Catatan Umum Dosen', 'Nilai Akhir'];
        const detailWidths = [20, 70, 96, 160, 84, 40];
        const hasRekapTag = insertTableAtPlaceholder_(body, '\\{\\{\\s*Rekapitulasi Nilai\\s*\\}\\}', detailHeaders, detailRows, detailWidths, [0, 5], 7.5);

        // Jika template hanya punya {{Data Tugas}} tanpa {{Rekapitulasi Nilai}} dan ada rincian nilai/catatan, sisipkan tabel rincian di bawahnya
        const hasAnyDetail = opts.task_rows.some(function (r) {
          return (r.detailNilai && r.detailNilai !== '-') || (r.feedback && r.feedback !== '-');
        });
        if (hasTaskTbl && !hasRekapTag && hasAnyDetail) {
          const tbls = body.getTables();
          if (tbls.length > 0) {
            const insertPos = body.getChildIndex(tbls[tbls.length - 1]) + 1;
            const titleP = body.insertParagraph(insertPos, 'Rincian Nilai & Catatan Penilaian Dosen:');
            titleP.editAsText().setBold(true).setFontSize(9);
            titleP.setSpacingBefore(8);
            titleP.setSpacingAfter(4);
            const dt = body.insertTable(insertPos + 1, [detailHeaders].concat(detailRows));
            try {
              const dtAttrs = {};
              dtAttrs[DocumentApp.Attribute.FONT_SIZE] = 7.5;
              dt.setAttributes(dtAttrs);
              dt.setBorderWidth(0.5);
              dt.setBorderColor('#94a3b8');
              for (let c = 0; c < detailWidths.length; c++) {
                dt.setColumnWidth(c, detailWidths[c]);
              }
              const hRow = dt.getRow(0);
              for (let c = 0; c < hRow.getNumCells(); c++) {
                const cell = hRow.getCell(c);
                cell.setBackgroundColor('#f1f5f9');
                cell.setPaddingTop(3);
                cell.setPaddingBottom(3);
                cell.editAsText().setBold(true);
              }
            } catch (e) {}
          }
        }
      } catch (e) {}
    }
    // Mitigasi pintar: hanya sisipkan PageBreak jika sisa ruang di halaman tabel tidak muat (~155pt)
    // sehingga jika masih muat di bawah tabel, penutup & TTD tetap berada di halaman yang sama
    try {
      const closingFound = body.findText('Demikian Berita Acara');
      if (closingFound) {
        let node = closingFound.getElement();
        while (node && node.getParent() && node.getParent().getType() !== DocumentApp.ElementType.BODY_SECTION) {
          node = node.getParent();
        }
        if (node && node.getParent() && node.getParent().getType() === DocumentApp.ElementType.BODY_SECTION) {
          const closingIdx = body.getChildIndex(node);
          if (closingIdx > 0) {
            const prevChild = body.getChild(closingIdx - 1);
            const hasPrevBreak =
              prevChild.getType() === DocumentApp.ElementType.PAGE_BREAK ||
              (prevChild.getType() === DocumentApp.ElementType.PARAGRAPH &&
                prevChild.asParagraph().findElement(DocumentApp.ElementType.PAGE_BREAK) !== null);
            if (!hasPrevBreak) {
              const tables = body.getTables();
              let lastTbl = null;
              for (let ti = tables.length - 1; ti >= 0; ti--) {
                if (body.getChildIndex(tables[ti]) < closingIdx) {
                  lastTbl = tables[ti];
                  break;
                }
              }
              if (lastTbl && lastTbl.getNumRows() > 0) {
                const nRows = lastTbl.getNumRows();
                let estHeightPt = 22; // header
                const rowsData = Array.isArray(opts.task_rows) ? opts.task_rows : [];
                if (rowsData.length > 0 && nRows >= rowsData.length) {
                  for (let ri = 0; ri < rowsData.length; ri++) {
                    const rObj = rowsData[ri] || {};
                    const nameLen = String(rObj.fullName || '').length;
                    const prodiLen = String(rObj.bidangStudi || '').length;
                    const lines = Math.max(1, Math.ceil(nameLen / 22), Math.ceil(prodiLen / 18));
                    estHeightPt += 8 + lines * 9.5;
                  }
                } else {
                  estHeightPt += (nRows - 1) * 19;
                }
                const pageUsablePt = 415;
                const remPt = estHeightPt % pageUsablePt;
                // Closing + TTD butuh ~155pt; hanya pindah halaman jika sisa ruang < 155pt (remPt > 260)
                if (remPt > 260) {
                  body.insertPageBreak(closingIdx);
                }
              }
            }
          }
        }
      }
    } catch (e) {}
  }

  doc.saveAndClose();
  if (!isSigOnly) {
    enableRepeatTableHeaders_(copy.getId());
  }
  const pdfBlob = copy.getAs(MimeType.PDF).setName(outputName + '.pdf');
  const pdfFile = targetFolder.createFile(pdfBlob);
  try {
    pdfFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) {}
  // Hapus file Google Docs mentah sementara ke Trash/Sampah setelah PDF berhasil dibuat
  try {
    copy.setTrashed(true);
  } catch (e) {}

  return {
    doc_id: copy.getId(),
    doc_url: copy.getUrl(),
    pdf_file_id: pdfFile.getId(),
    pdf_id: pdfFile.getId(),
    pdf_url: pdfFile.getUrl(),
    preview_url: 'https://drive.google.com/file/d/' + pdfFile.getId() + '/preview',
    doc_images_missing: typeof docImagesMissing !== 'undefined' ? docImagesMissing : [],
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
  const passNoZero = /^\d+$/.test(passStr) ? passStr.replace(/^0+/, '') : passStr;
  const passHashNoZero = passNoZero !== passStr ? sha256Hex_(passNoZero) : passHash;
  const normAccNoZero = /^\d+$/.test(normAccount) ? normAccount.replace(/^0+/, '') : normAccount;

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const rowAccRaw = String(row[idx('account_no')] || '').trim();
    const rowAcc = rowAccRaw.toLowerCase();
    const rowAccNoZero = /^\d+$/.test(rowAcc) ? rowAcc.replace(/^0+/, '') : rowAcc;
    const rowHash = String(row[idx('password_hash')] || '').trim();
    const rowNikLast4 = String(row[idx('nik_last4')] || '').trim();
    const rowRole = String(row[idx('role')] || 'peserta').trim();
    const isActive = row[idx('is_active')] !== false && String(row[idx('is_active')]).toUpperCase() !== 'FALSE';

    const accMatched = rowAcc === normAccount || (normAccNoZero && rowAccNoZero === normAccNoZero);
    const corruptedMaskHash = rowNikLast4 ? sha256Hex_('••••' + rowNikLast4) : '';
    const autoHealDosen =
      rowRole === 'fasilitator' &&
      corruptedMaskHash &&
      rowHash === corruptedMaskHash &&
      (passStr === rowAccRaw || passNoZero === rowAccNoZero);

    const passMatched =
      rowHash === passHash ||
      rowHash === passHashNoZero ||
      rowHash === passStr ||
      autoHealDosen;

    if (accMatched && isActive && passMatched) {
      if (autoHealDosen) {
        try {
          sheet.getRange(r + 1, idx('password_hash') + 1).setValue(passHash);
        } catch (e) {}
      }
      return {
        id: row[idx('id')],
        accountNo: rowAccRaw,
        fullName: row[idx('full_name')],
        role: rowRole,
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

// --- GENERIC FAST BATCH SHEET HELPERS ---

function readSheetObjects_(sheetName) {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const values = sheet.getDataRange().getValues();
  const headers = values[0].map(function (h) {
    return String(h || '').trim();
  });
  const out = [];
  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    if (row.join('').trim() === '') continue;
    const obj = {};
    for (let c = 0; c < headers.length; c++) {
      if (headers[c]) obj[headers[c]] = row[c];
    }
    out.push(obj);
  }
  return out;
}

const TEXT_NUMBER_COLS_ = {
  id: true,
  account_no: true,
  nim: true,
  nik_last4: true,
  nomor_wali_kelas: true,
  id_zoom: true,
  password_zoom: true,
  exec_start_at: true,
  exec_end_at: true,
  exec_date: true,
  exec_start_time: true,
  exec_end_time: true,
  doc_number: true,
  code: true,
  induksi_id: true,
  facilitator_id: true,
  participant_id: true,
  assignment_id: true,
  template_id: true,
  paket_id: true,
  recorded_by: true,
  graded_by: true,
  assigned_by: true,
  created_by: true,
};

function applyTextFormatForColumns_(sheet, headers, startRow, numRows) {
  if (numRows < 1) return;
  for (let c = 0; c < headers.length; c++) {
    if (TEXT_NUMBER_COLS_[headers[c]]) {
      sheet.getRange(startRow, c + 1, numRows, 1).setNumberFormat('@');
    }
  }
}

function upsertBatchRows_(sheetName, keyCol, records) {
  const list = records || [];
  if (list.length === 0) return { count: 0, updated: 0, inserted: 0 };

  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    updateSheets();
    sheet = ss.getSheetByName(sheetName);
  }
  let lastCol = sheet.getLastColumn();
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });

  // Kolom dinamis otomatis untuk penilaian per sub-tugas (sub_1_nilai, sub_1_catatan, dst.)
  if (sheetName === 'Submissions') {
    const newDynCols = [];
    list.forEach(function (rec) {
      Object.keys(rec || {}).forEach(function (k) {
        if ((k.indexOf('sub_') === 0 || k === 'nilai_akhir') && headers.indexOf(k) < 0 && newDynCols.indexOf(k) < 0) {
          newDynCols.push(k);
        }
      });
    });
    if (newDynCols.length > 0) {
      sheet.getRange(1, lastCol + 1, 1, newDynCols.length).setValues([newDynCols]);
      newDynCols.forEach(function (c) { headers.push(c); });
      lastCol = headers.length;
    }
  }

  const keyIdx = headers.indexOf(keyCol);

  // Format seluruh kolom nomor/ID menjadi Teks (@) agar angka 0 di depan & 16 digit tidak hilang
  const maxRows = Math.max(sheet.getLastRow(), 2);
  applyTextFormatForColumns_(sheet, headers, 2, maxRows - 1);

  const lastRow = sheet.getLastRow();
  const existingData =
    lastRow >= 2 ? sheet.getRange(2, 1, lastRow - 1, headers.length).getValues() : [];
  const rowIndexByKey = {};
  if (keyIdx >= 0) {
    for (let i = 0; i < existingData.length; i++) {
      const k = String(existingData[i][keyIdx] || '').trim();
      if (k) rowIndexByKey[k] = i;
    }
  }

  let updated = 0;
  const toAppend = [];

  for (let r = 0; r < list.length; r++) {
    const rec = list[r] || {};
    const kVal = String(rec[keyCol] || '').trim();

    if (kVal && rowIndexByKey[kVal] !== undefined) {
      const existingRow = existingData[rowIndexByKey[kVal]];
      const mergedRow = headers.map(function (h, cIdx) {
        if (!Object.prototype.hasOwnProperty.call(rec, h)) {
          return existingRow[cIdx];
        }
        const v = rec[h] !== undefined && rec[h] !== null ? rec[h] : '';
        return TEXT_NUMBER_COLS_[h] && v !== '' ? String(v) : v;
      });
      existingData[rowIndexByKey[kVal]] = mergedRow;
      updated++;
    } else {
      const rowValues = headers.map(function (h) {
        const v = rec[h] !== undefined && rec[h] !== null ? rec[h] : '';
        return TEXT_NUMBER_COLS_[h] && v !== '' ? String(v) : v;
      });
      toAppend.push(rowValues);
    }
  }

  if (updated > 0 && existingData.length > 0) {
    applyTextFormatForColumns_(sheet, headers, 2, existingData.length);
    sheet.getRange(2, 1, existingData.length, headers.length).setValues(existingData);
  }
  if (toAppend.length > 0) {
    const appendStart = Math.max(sheet.getLastRow() + 1, 2);
    applyTextFormatForColumns_(sheet, headers, appendStart, toAppend.length);
    sheet.getRange(appendStart, 1, toAppend.length, headers.length).setValues(toAppend);
  }

  invalidateDbCache_();
  return { count: list.length, updated: updated, inserted: toAppend.length };
}

function upsertSheetRow_(sheetName, keyCol, recordObj) {
  return upsertBatchRows_(sheetName, keyCol, [recordObj]);
}

function deleteSheetRowsByCol_(sheetName, colName, matchValue) {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return 0;
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });
  const colIdx = headers.indexOf(colName);
  if (colIdx < 0) return 0;
  const vals = sheet.getRange(2, colIdx + 1, sheet.getLastRow() - 1, 1).getValues();
  let deleted = 0;
  for (let i = vals.length - 1; i >= 0; i--) {
    if (String(vals[i][0] || '').trim() === String(matchValue || '').trim()) {
      sheet.deleteRow(i + 2);
      deleted++;
    }
  }
  if (deleted > 0) invalidateDbCache_();
  return deleted;
}

function upsertUsersBatch_(usersArray) {
  const list = usersArray || [];
  const existingById = {};
  try {
    readSheetObjects_('Users').forEach(function (r) {
      if (r.id) existingById[String(r.id)] = r;
    });
  } catch (e) {}

  const records = list.map(function (u) {
    const prev = existingById[String(u.id)] || {};
    const rawCandidate = String(u.nik || u.password || '').trim();
    const isMasked = !rawCandidate || rawCandidate.indexOf('•') >= 0;
    const passRaw = !isMasked
      ? rawCandidate
      : !prev.password_hash
      ? String(u.accountNo || '').trim()
      : '';
    const nikLast4 = !isMasked
      ? (passRaw.length >= 4 ? passRaw.slice(-4) : passRaw)
      : (prev.nik_last4 || (passRaw.length >= 4 ? passRaw.slice(-4) : passRaw));
    const finalHash = u.password_hash
      ? u.password_hash
      : !isMasked && passRaw
      ? sha256Hex_(passRaw)
      : prev.password_hash || (passRaw ? sha256Hex_(passRaw) : '');
    return {
      id: u.id,
      account_no: String(u.accountNo || ''),
      nim: String(u.nim || u.accountNo || ''),
      password_hash: finalHash,
      nik_last4: String(nikLast4 || ''),
      full_name: u.fullName,
      role: u.role,
      email: u.email || '',
      prodi: u.prodi || '',
      kelas: u.kelas || '',
      nama_wali_kelas: u.namaWaliKelas || '',
      nomor_wali_kelas: String(u.nomorWaliKelas || ''),
      source: u.source || 'manual',
      is_active: u.isActive !== false,
      created_at: u.createdAt || nowWibIso_(),
    };
  });
  return upsertBatchRows_('Users', 'id', records);
}

function cacheGetJson_(key) {
  try {
    const cache = CacheService.getScriptCache();
    const meta = cache.get(key + '_meta');
    if (meta) {
      const count = Number(meta);
      const keys = [];
      for (let i = 0; i < count; i++) keys.push(key + '_' + i);
      const parts = cache.getAll(keys);
      let joined = '';
      for (let i = 0; i < count; i++) {
        if (!parts[key + '_' + i]) return null;
        joined += parts[key + '_' + i];
      }
      return JSON.parse(joined);
    }
    const raw = cache.get(key);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function cachePutJson_(key, obj, ttlSec) {
  try {
    const cache = CacheService.getScriptCache();
    const str = JSON.stringify(obj);
    const chunkSize = 85000;
    const ttl = ttlSec || 90;
    if (str.length <= chunkSize) {
      cache.put(key, str, ttl);
      return;
    }
    const count = Math.ceil(str.length / chunkSize);
    if (count > 8) return; // Batas aman cache
    const map = {};
    map[key + '_meta'] = String(count);
    for (let i = 0; i < count; i++) {
      map[key + '_' + i] = str.slice(i * chunkSize, (i + 1) * chunkSize);
    }
    cache.putAll(map, ttl);
  } catch (e) {}
}

function invalidateDbCache_() {
  try {
    const cache = CacheService.getScriptCache();
    const keys = ['db_pull_all_v1', 'db_pull_all_v1_meta'];
    for (let i = 0; i < 8; i++) keys.push('db_pull_all_v1_' + i);
    cache.removeAll(keys);
  } catch (e) {}
}

function pullAllDatabase_() {
  const cached = cacheGetJson_('db_pull_all_v1');
  if (cached) return cached;

  const safeParse = function (str, fallback) {
    try {
      return str ? JSON.parse(str) : fallback;
    } catch (e) {
      return fallback;
    }
  };

  const users = readSheetObjects_('Users').map(function (r) {
    return {
      id: r.id,
      accountNo: String(r.account_no || ''),
      nim: String(r.nim || r.account_no || ''),
      nik: r.nik_last4 ? '••••' + String(r.nik_last4) : '',
      fullName: String(r.full_name || ''),
      role: String(r.role || 'peserta'),
      email: String(r.email || ''),
      prodi: String(r.prodi || ''),
      kelas: String(r.kelas || ''),
      namaWaliKelas: String(r.nama_wali_kelas || ''),
      nomorWaliKelas: String(r.nomor_wali_kelas || ''),
      source: String(r.source || 'sheet'),
      isActive: r.is_active !== false && String(r.is_active).toUpperCase() !== 'FALSE',
      createdAt: r.created_at || '',
    };
  });

  const classFolders = readSheetObjects_('ClassFolders').map(function (r) {
    return {
      id: r.id,
      induksiId: r.induksi_id,
      induksiCode: r.induksi_code || '',
      kelas: String(r.kelas || '').trim(),
      taskFolderId: r.task_folder_id || '',
      taskFolderUrl: r.task_folder_url || '',
      recordingFolderId: r.recording_folder_id || '',
      recordingFolderUrl: r.recording_folder_url || '',
      updatedAt: r.updated_at || '',
    };
  });

  const induksiList = readSheetObjects_('Induksi').map(function (r) {
    const kTask = safeParse(r.kelas_task_urls_json, {});
    const kRec = safeParse(r.kelas_recording_urls_json, {});
    classFolders.forEach(function (cf) {
      if (cf.induksiId === r.id && cf.kelas) {
        if (cf.taskFolderUrl) kTask[cf.kelas] = cf.taskFolderUrl;
        if (cf.recordingFolderUrl) kRec[cf.kelas] = cf.recordingFolderUrl;
      }
    });
    return {
      id: r.id,
      code: r.code,
      title: r.title,
      description: r.description,
      startAt: r.start_at,
      endAt: r.end_at,
      locationName: r.location_name,
      lat: Number(r.lat || -6.3065),
      lng: Number(r.lng || 106.7538),
      radiusM: Number(r.radius_m || 250),
      attendanceMode: r.attendance_mode || 'gps',
      baReporterScheme: r.ba_reporter_scheme || 'inherit',
      taskFolderUrl: r.task_folder_url || '',
      recordingFolderUrl: r.recording_folder_url || '',
      kelasTaskUrls: kTask,
      kelasRecordingUrls: kRec,
      driveFolderId: r.drive_folder_id || '',
      tasksFolderId: r.tasks_folder_id || '',
      baFolderId: r.ba_folder_id || '',
      status: r.status || 'open',
    };
  });

  const plottingRaw = readSheetObjects_('Plotting');
  const ketuaKelasByInduksi = {};
  const plotting = plottingRaw.map(function (r) {
    if (r.is_ketua_kelas === true || String(r.is_ketua_kelas).toUpperCase() === 'TRUE') {
      ketuaKelasByInduksi[r.induksi_id] = r.participant_id;
    }
    return {
      id: r.id,
      induksiId: r.induksi_id,
      facilitatorId: r.facilitator_id,
      participantId: r.participant_id,
      namaKelas: String(r.nama_kelas || ''),
      linkZoom: String(r.link_zoom || ''),
      idZoom: String(r.id_zoom || ''),
      passwordZoom: String(r.password_zoom || ''),
      execStartAt: String(r.exec_start_at || ''),
      execEndAt: String(r.exec_end_at || ''),
      execDate: String(r.exec_date || ''),
      execStartTime: String(r.exec_start_time || ''),
      execEndTime: String(r.exec_end_time || ''),
      participantFolderId: r.participant_folder_id || '',
    };
  });

  const attendance = readSheetObjects_('Attendance').map(function (r) {
    return {
      id: r.id,
      induksiId: r.induksi_id,
      participantId: r.participant_id,
      mode: r.mode,
      status: r.status,
      recordedBy: r.recorded_by,
      lat: r.lat !== '' ? Number(r.lat) : undefined,
      lng: r.lng !== '' ? Number(r.lng) : undefined,
      accuracyM: r.accuracy_m !== '' ? Number(r.accuracy_m) : undefined,
      distanceM: r.distance_m !== '' ? Number(r.distance_m) : undefined,
      isWithinRadius: r.is_within_radius === true || String(r.is_within_radius).toUpperCase() === 'TRUE',
      note: r.note || '',
      recordedAt: r.recorded_at,
    };
  });

  const assignments = readSheetObjects_('Assignments').map(function (r) {
    const parsedFields = safeParse(r.fields_json, []);
    const isArray = Array.isArray(parsedFields);
    return {
      id: r.id,
      induksiId: r.induksi_id,
      code: r.code,
      title: r.title,
      description: r.description,
      dueAt: r.due_at,
      maxScore: Number(r.max_score || 100),
      maxEdits: r.max_edits !== '' ? Number(r.max_edits) : 1,
      allowRevision: r.allow_revision !== false,
      status: r.status || 'published',
      fields: isArray ? parsedFields : (parsedFields.fields || []),
      gradingMode: isArray ? 'per_item' : (parsedFields.gradingMode || 'per_item'),
      gradingEvaluator: isArray ? 'dosen' : (parsedFields.gradingEvaluator || 'dosen'),
      systemScale: isArray ? null : (parsedFields.systemScale || null),
      autoSystemSubmitScore: isArray ? true : (parsedFields.autoSystemSubmitScore !== false),
      displayForDosen: isArray ? 'quantitative' : (parsedFields.displayForDosen || 'qualitative'),
      displayForPeserta: isArray ? 'quantitative' : (parsedFields.displayForPeserta || 'quantitative'),
      rubricEnabled: isArray ? true : (parsedFields.rubricEnabled !== false),
      rubric: isArray ? null : (parsedFields.rubric || null),
    };
  });

  const submissions = readSheetObjects_('Submissions').map(function (r) {
    const parsedAnswers = safeParse(r.answers_json, {});
    return {
      id: r.id,
      assignmentId: r.assignment_id,
      induksiId: r.induksi_id,
      participantId: r.participant_id,
      answers: parsedAnswers,
      files: safeParse(r.files_json, []),
      folderUrl: r.folder_url || '',
      fileLinks: r.file_links || '',
      linkAccessStatus: r.link_access_status || '',
      revisionDueAt: parsedAnswers._revisionDueAt || '',
      status: r.status || 'submitted',
      score: r.score !== '' && r.score !== null ? Number(r.score) : null,
      feedback: r.feedback || '',
      gradingHistory: safeParse(r.grading_history_json, []),
      editCount: Number(r.edit_count || 0),
      gradedBy: r.graded_by || null,
      gradedAt: r.graded_at || null,
      submittedAt: r.submitted_at || null,
    };
  });

  const studiKasusBank = readSheetObjects_('StudiKasusBank').map(function (r) {
    return {
      id: r.id,
      code: r.code,
      title: r.title,
      category: r.category,
      caseText: r.case_text,
      minChars: Number(r.min_chars || 150),
      maxChars: Number(r.max_chars || 1500),
      createdAt: r.created_at,
    };
  });

  const studiKasusSchedules = readSheetObjects_('StudiKasusSchedule').map(function (r) {
    let activated = [];
    try {
      if (String(r.start_at || '').trim().indexOf('[') === 0) {
        activated = JSON.parse(r.start_at);
      }
    } catch (err) {}
    if (!Array.isArray(activated) || activated.length === 0) {
      activated = r.paket_id ? [r.paket_id] : [];
    }
    return {
      id: r.id,
      induksiId: r.induksi_id,
      facilitatorId: r.facilitator_id,
      paketId: r.paket_id,
      activatedPaketIds: activated,
      durationMinutes: Number(r.duration_minutes || r.end_at || 30),
      startAt: r.start_at,
      endAt: r.end_at,
      updatedAt: r.updated_at,
    };
  });

  const beritaAcara = readSheetObjects_('BeritaAcara').map(function (r) {
    return {
      id: r.id,
      templateId: r.template_id,
      induksiId: r.induksi_id,
      facilitatorId: r.facilitator_id || null,
      docNumber: r.doc_number,
      autoSnapshot: safeParse(r.autofill_snapshot_json, {}),
      manualValues: safeParse(r.manual_fields_json, {}),
      status: r.status || 'published',
      driveFileId: r.drive_file_id || '',
      driveUrl: r.drive_url || '',
      signedAt: r.signed_at,
    };
  });

  const settingsRows = readSheetObjects_('Settings');
  const settingsMap = {};
  settingsRows.forEach(function (r) {
    if (r.key) {
      settingsMap[r.key] = safeParse(r.value_json, null);
    }
  });
  const driveSiteSettings = readDriveJsonSetting_('siteSettings');
  const driveBaTemplate = readDriveJsonSetting_('baTemplate');
  const driveBaByInduksi = readDriveJsonSetting_('baTemplatesByInduksi');
  const driveFixations = readDriveJsonSetting_('fixations');

  const snapshot = {
    users: users,
    induksiList: induksiList,
    plotting: plotting,
    ketuaKelasByInduksi: ketuaKelasByInduksi,
    attendance: attendance,
    assignments: assignments,
    submissions: submissions,
    studiKasusBank: studiKasusBank,
    studiKasusSchedules: studiKasusSchedules,
    beritaAcara: beritaAcara,
    classFolders: classFolders,
    siteSettings: driveSiteSettings || settingsMap.siteSettings || null,
    baTemplate: driveBaTemplate || settingsMap.baTemplate || null,
    baTemplatesByInduksi: driveBaByInduksi || settingsMap.baTemplatesByInduksi || null,
    fixations: driveFixations || settingsMap.fixations || {},
  };
  cachePutJson_('db_pull_all_v1', snapshot, 90);
  return snapshot;
}

function readGoogleDocTemplate_(docId) {
  if (!docId) throw new Error('ID Google Docs tidak ditemukan pada URL.');
  const doc = DocumentApp.openById(docId);
  const text = doc.getBody().getText() || '';
  let html = '';
  try {
    const res = UrlFetchApp.fetch(
      'https://docs.google.com/document/d/' + docId + '/export?format=html',
      {
        headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
        muteHttpExceptions: true,
      }
    );
    if (res.getResponseCode() === 200) {
      const fullHtml = res.getContentText();
      const bodyMatch = fullHtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
      const styleMatch = fullHtml.match(/<style[^>]*>([\s\S]*?)<\/style>/i);
      html =
        (styleMatch ? '<style>' + styleMatch[1] + '</style>' : '') +
        (bodyMatch ? bodyMatch[1] : fullHtml);
    }
  } catch (e) {
    // Abaikan jika export html gagal; fallback tetap ada text
  }
  return {
    doc_id: docId,
    title: doc.getName(),
    text: text,
    html: html,
  };
}

function saveDriveJsonSetting_(key, valueObj) {
  const rootId = getConfig_().rootFolderId;
  if (!rootId || !key) return;
  const folder = DriveApp.getFolderById(rootId);
  const fileName = '_web_induksi_' + key + '.json';
  const jsonStr = JSON.stringify(valueObj || {});
  const iter = folder.getFilesByName(fileName);
  let targetFile = null;
  while (iter.hasNext()) {
    const f = iter.next();
    if (!f.isTrashed()) {
      targetFile = f;
      break;
    }
  }
  if (targetFile) {
    targetFile.setContent(jsonStr);
  } else {
    folder.createFile(fileName, jsonStr, MimeType.PLAIN_TEXT);
  }
  try {
    CacheService.getScriptCache().remove('drive_setting_' + key);
  } catch (e) {}
  invalidateDbCache_();
}

function readDriveJsonSetting_(key) {
  try {
    const cache = CacheService.getScriptCache();
    const cached = cache.get('drive_setting_' + key);
    if (cached) return JSON.parse(cached);
    const rootId = getConfig_().rootFolderId;
    if (!rootId || !key) return null;
    const folder = DriveApp.getFolderById(rootId);
    const iter = folder.getFilesByName('_web_induksi_' + key + '.json');
    let targetFile = null;
    while (iter.hasNext()) {
      const f = iter.next();
      if (!f.isTrashed()) {
        targetFile = f;
        break;
      }
    }
    if (!targetFile) return null;
    const raw = targetFile.getBlob().getDataAsString() || 'null';
    if (raw.length < 90000) {
      try { cache.put('drive_setting_' + key, raw, 300); } catch (e) {}
    }
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function resetAllDatabase_(keepAdminUser) {
  invalidateDbCache_();
  const ss = getSpreadsheet_();
  const sheetsToClear = [
    'Users',
    'Induksi',
    'Plotting',
    'Attendance',
    'Assignments',
    'Submissions',
    'StudiKasusBank',
    'StudiKasusSchedule',
    'BeritaAcara',
    'ClassFolders',
  ];
  let clearedCount = 0;
  sheetsToClear.forEach(function (name) {
    const sheet = ss.getSheetByName(name);
    if (sheet && sheet.getLastRow() >= 2) {
      const numRows = sheet.getLastRow() - 1;
      const numCols = Math.max(sheet.getLastColumn(), 1);
      sheet.getRange(2, 1, numRows, numCols).clearContent();
      clearedCount++;
    }
  });
  if (keepAdminUser && keepAdminUser.id) {
    upsertUsersBatch_([keepAdminUser]);
  }
  try {
    saveDriveJsonSetting_('fixations', {});
  } catch (e) {}
  return { clearedSheets: clearedCount };
}

function doGet() {
  return jsonResponse_(true, 'Web Induksi PPG API aktif (WIB)', { version: '2.0.0' });
}

/**
 * Mengirim notifikasi email resmi Berita Acara ke Dosen yang bersangkutan
 * dengan desain modern + lampiran PDF hasil generate.
 */
function resolveSessionBaFolderId_(payload) {
  if (payload && payload.ba_folder_id) return payload.ba_folder_id;
  try {
    const indRows = readSheetObjects_('Induksi');
    for (let i = 0; i < indRows.length; i++) {
      const r = indRows[i];
      if (
        (payload.induksi_id && String(r.id) === String(payload.induksi_id)) ||
        (payload.induksi_code && String(r.code) === String(payload.induksi_code))
      ) {
        if (r.ba_folder_id) return r.ba_folder_id;
        if (r.drive_folder_id) {
          const sf = DriveApp.getFolderById(r.drive_folder_id);
          return shareFolderView_(getOrCreateFolder_(sf, '04_Berita_Acara')).getId();
        }
      }
    }
  } catch (e) {}
  try {
    const rootId = getConfig_().rootFolderId;
    if (rootId && payload.induksi_code) {
      const root = DriveApp.getFolderById(rootId);
      const folderName = payload.induksi_code + ' - ' + (payload.induksi_title || payload.induksi_code);
      const sf = getOrCreateFolder_(root, folderName);
      return shareFolderView_(getOrCreateFolder_(sf, '04_Berita_Acara')).getId();
    }
  } catch (e) {}
  return getConfig_().rootFolderId;
}

function resolveSessionDocKelasFolderId_(payload) {
  const cleanKelas = String(payload.kelas_name || '').trim();
  // 1. Cek dari ClassFolders sheet
  if (payload.induksi_id && cleanKelas && cleanKelas !== '-') {
    try {
      const cfRows = readSheetObjects_('ClassFolders');
      for (let i = 0; i < cfRows.length; i++) {
        if (
          String(cfRows[i].induksi_id) === String(payload.induksi_id) &&
          String(cfRows[i].kelas || '').trim().toLowerCase() === cleanKelas.toLowerCase() &&
          cfRows[i].recording_folder_id
        ) {
          const f = DriveApp.getFolderById(cfRows[i].recording_folder_id);
          if (!f.isTrashed()) return f.getId();
        }
      }
    } catch (e) {}
  }
  // 2. Cek dari recording_folder_url jika langsung menunjuk subfolder kelas
  if (payload.recording_folder_url) {
    try {
      const m = String(payload.recording_folder_url).match(/\/folders\/([a-zA-Z0-9_-]+)/);
      if (m && m[1]) {
        const f = DriveApp.getFolderById(m[1]);
        if (!f.isTrashed()) {
          if (cleanKelas && cleanKelas !== '-' && f.getName().toLowerCase() !== cleanKelas.toLowerCase()) {
            return shareFolderView_(getOrCreateFolder_(f, cleanKelas)).getId();
          }
          return f.getId();
        }
      }
    } catch (e) {}
  }
  // 3. Fallback dari drive_folder_id di sheet Induksi -> 05_Lampiran_&_Dokumentasi -> <Kelas>
  try {
    const indRows = readSheetObjects_('Induksi');
    for (let i = 0; i < indRows.length; i++) {
      const r = indRows[i];
      if (
        (payload.induksi_id && String(r.id) === String(payload.induksi_id)) ||
        (payload.induksi_code && String(r.code) === String(payload.induksi_code))
      ) {
        if (r.drive_folder_id) {
          const sf = DriveApp.getFolderById(r.drive_folder_id);
          const docsF = shareFolderView_(getOrCreateFolder_(sf, '05_Lampiran_&_Dokumentasi'));
          return cleanKelas && cleanKelas !== '-'
            ? shareFolderView_(getOrCreateFolder_(docsF, cleanKelas)).getId()
            : docsF.getId();
        }
      }
    }
  } catch (e) {}
  return '';
}

function sendBaEmailNotification_(payload) {
  const to = String(payload.recipient_email || '').trim();
  const docNum = payload.doc_number || '-';
  const subject =
    payload.subject ||
    '[Web Induksi PPG] Berita Acara Terbit — ' + (payload.induksi_code || '') + ' (' + docNum + ')';

  const cleanSesi = String(payload.induksi_code || 'Induksi').replace(/[\\/:*?"<>|]+/g, ' ').trim();
  const cleanKelas = String(payload.kelas_name || '').replace(/[\\/:*?"<>|]+/g, ' ').trim();
  const safeName =
    cleanKelas && cleanKelas !== '-'
      ? 'BA_' + cleanSesi + '_' + cleanKelas
      : 'BA_' + cleanSesi;

  let pdfBlob = null;
  let pdfUrl = payload.pdf_url || '';
  let pdfFileId = '';
  try {
    const targetFolderId = resolveSessionBaFolderId_(payload);
    const baDir = DriveApp.getFolderById(targetFolderId);
    // Hapus file dengan nama sama jika ada agar tidak menumpuk
    const dupIter = baDir.getFilesByName(safeName + '.pdf');
    while (dupIter.hasNext()) {
      try { dupIter.next().setTrashed(true); } catch (err) {}
    }

    if (payload.existing_pdf_file_id) {
      try {
        const existingPdf = DriveApp.getFileById(payload.existing_pdf_file_id);
        existingPdf.setName(safeName + '.pdf');
        existingPdf.moveTo(baDir);
        shareFolderView_(existingPdf);
        pdfFileId = existingPdf.getId();
        pdfUrl = 'https://drive.google.com/uc?export=download&id=' + pdfFileId;
        pdfBlob = existingPdf.getBlob();
      } catch (moveErr) {
        pdfFileId = '';
      }
    }

    if (!pdfFileId && payload.template_doc_id && targetFolderId) {
      const gen = generateBaFromGoogleDoc_(
        payload.template_doc_id,
        targetFolderId,
        safeName,
        payload.replacements || {},
        {
          signature_base64: payload.signature_base64 || '',
          sig_width_px: payload.sig_width_px || 160,
          sig_height_px: payload.sig_height_px || 72,
          behind_text: payload.behind_text !== false,
          sig_align: payload.sig_align || 'center',
          sig_offset_x: payload.sig_offset_x || 0,
          sig_offset_y: payload.sig_offset_y || 0,
          verification_url: payload.verification_url || '',
          peserta_rows: payload.peserta_rows || null,
          task_rows: payload.task_rows || null,
          documentation_images: payload.documentation_images || [],
        }
      );
      pdfFileId = gen.pdf_file_id || '';
      pdfUrl = pdfFileId ? ('https://drive.google.com/uc?export=download&id=' + pdfFileId) : (gen.pdf_url || pdfUrl);
      pdfBlob = DriveApp.getFileById(gen.pdf_file_id).getBlob();
    } else if (!pdfFileId) {
      const pdfHtml =
        '<html><body style="font-family:Arial,sans-serif;padding:28px;color:#0f172a;line-height:1.6;">' +
        '<h2 style="text-align:center;margin-bottom:4px;">BERITA ACARA PELAKSANAAN KEGIATAN INDUKSI</h2>' +
        '<p style="text-align:center;color:#475569;margin-top:0;">Nomor: <b>' + docNum + '</b></p>' +
        '<hr style="border:none;border-top:2px solid #0f172a;margin:16px 0;" />' +
        '<table style="width:100%;border-collapse:collapse;font-size:13px;">' +
        '<tr><td style="padding:6px 0;width:160px;color:#475569;">Kegiatan</td><td><b>' + (payload.induksi_code || '') + ' — ' + (payload.induksi_title || '') + '</b></td></tr>' +
        '<tr><td style="padding:6px 0;color:#475569;">Pelaksanaan</td><td>' + (payload.hari_tanggal || '-') + ' (' + (payload.waktu || '-') + ' • ' + (payload.durasi || '-') + ')</td></tr>' +
        '<tr><td style="padding:6px 0;color:#475569;">Bidang Studi</td><td>' + (payload.bidang_studi || '-') + '</td></tr>' +
        '<tr><td style="padding:6px 0;color:#475569;">Dosen Pengampu</td><td>' + (payload.recipient_name || 'Dosen') + '</td></tr>' +
        '<tr><td style="padding:6px 0;color:#475569;">Kehadiran</td><td>' + (payload.hadir || 0) + ' / ' + (payload.total_peserta || 0) + ' peserta</td></tr>' +
        '</table>' +
        '<p style="margin-top:20px;font-size:12px;color:#64748b;">Dokumen ini digenerate otomatis oleh Portal Web Induksi PPG FITK UIN Jakarta (WIB).</p>' +
        '</body></html>';
      pdfBlob = Utilities.newBlob(pdfHtml, MimeType.HTML).getAs(MimeType.PDF).setName(safeName + '.pdf');
      if (targetFolderId) {
        const savedPdf = baDir.createFile(pdfBlob);
        shareFolderView_(savedPdf);
        pdfFileId = savedPdf.getId();
        pdfUrl = 'https://drive.google.com/uc?export=download&id=' + pdfFileId;
      }
    }

    // Simpan file gambar dokumentasi dari Dosen ke 05_Lampiran_&_Dokumentasi / <Kelas> / <file>
    if (Array.isArray(payload.documentation_images) && payload.documentation_images.length > 0) {
      try {
        const docKelasFolderId = resolveSessionDocKelasFolderId_(payload);
        if (docKelasFolderId) {
          const docKelasDir = DriveApp.getFolderById(docKelasFolderId);
          payload.documentation_images.forEach(function (docImg, idx) {
            try {
              if (!docImg || !docImg.dataUrl || String(docImg.dataUrl).indexOf('base64,') < 0) return;
              const mimeMatch = String(docImg.dataUrl).match(/^data:([^;]+);base64,/);
              const mime = mimeMatch ? mimeMatch[1] : 'image/png';
              const b64 = String(docImg.dataUrl).split('base64,')[1];
              const ext = mime.indexOf('jpeg') >= 0 || mime.indexOf('jpg') >= 0 ? 'jpg' : 'png';
              const imgName = docImg.name || ('Dokumentasi_' + (cleanKelas || cleanSesi) + '_' + (idx + 1) + '.' + ext);
              const dupDoc = docKelasDir.getFilesByName(imgName);
              while (dupDoc.hasNext()) {
                try { dupDoc.next().setTrashed(true); } catch (err) {}
              }
              const savedImg = docKelasDir.createFile(
                Utilities.newBlob(Utilities.base64Decode(b64), mime, imgName)
              );
              shareFolderView_(savedImg);
            } catch (imgErr) {}
          });
        }
      } catch (docErr) {}
    }

    // Bersihkan seluruh file preview TEMP setelah PDF resmi terbit ke 04_Berita_Acara
    if (Array.isArray(payload.temp_preview_ids)) {
      payload.temp_preview_ids.forEach(function (tid) {
        if (tid && String(tid) !== String(pdfFileId)) {
          try {
            DriveApp.getFileById(tid).setTrashed(true);
          } catch (err) {}
        }
      });
    }

    if (payload.ba_id && pdfFileId) {
      const existingBas = readSheetObjects_('BeritaAcara');
      const hasBaRow = existingBas.some(function (b) {
        return String(b.id || '') === String(payload.ba_id);
      });
      if (hasBaRow) {
        upsertSheetRow_('BeritaAcara', 'id', {
          id: payload.ba_id,
          drive_file_id: pdfFileId,
          drive_url: pdfUrl,
        });
      }
    }
  } catch (e) {
    // Abaikan error pembuatan PDF fallback agar email tetap terkirim
  }
  if (!to) {
    return { sent: false, reason: 'Email Dosen kosong', pdf_file_id: pdfFileId, pdf_url: pdfUrl };
  }

  const htmlBody =
    '<div style="background:#f8fafc;padding:24px;font-family:Arial,sans-serif;color:#0f172a;">' +
    '<div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">' +
    '<div style="background:linear-gradient(135deg,#6d28d9,#4f46e5);padding:24px 28px;color:#ffffff;">' +
    '<p style="margin:0;font-size:11px;letter-spacing:1.2px;text-transform:uppercase;opacity:0.85;">PPG FITK UIN Syarif Hidayatullah Jakarta</p>' +
    '<h2 style="margin:6px 0 0;font-size:20px;">Berita Acara Induksi Telah Terbit</h2>' +
    '</div>' +
    '<div style="padding:24px 28px;line-height:1.6;font-size:14px;">' +
    '<p style="margin-top:0;">Yth. <b>' + (payload.recipient_name || 'Bapak/Ibu Dosen') + '</b>,</p>' +
    '<p>Berita Acara pelaksanaan kegiatan induksi berikut telah berhasil diterbitkan, diarsipkan ke Google Drive, dan dilampirkan dalam format PDF pada email ini:</p>' +
    '<table style="width:100%;border-collapse:collapse;margin:16px 0;background:#f8fafc;border-radius:12px;">' +
    '<tr><td style="padding:8px 14px;color:#64748b;font-size:13px;">Nomor Surat</td><td style="padding:8px 14px;font-weight:bold;">' + docNum + '</td></tr>' +
    '<tr><td style="padding:8px 14px;color:#64748b;font-size:13px;">Kegiatan</td><td style="padding:8px 14px;">' + (payload.induksi_code || '') + ' — ' + (payload.induksi_title || '') + '</td></tr>' +
    '<tr><td style="padding:8px 14px;color:#64748b;font-size:13px;">Pelaksanaan</td><td style="padding:8px 14px;">' + (payload.hari_tanggal || '-') + '</td></tr>' +
    '<tr><td style="padding:8px 14px;color:#64748b;font-size:13px;">Bidang Studi</td><td style="padding:8px 14px;">' + (payload.bidang_studi || '-') + '</td></tr>' +
    '<tr><td style="padding:8px 14px;color:#64748b;font-size:13px;">Kehadiran</td><td style="padding:8px 14px;"><b>' + (payload.hadir || 0) + '</b> / ' + (payload.total_peserta || 0) + ' peserta</td></tr>' +
    '</table>' +
    '<div style="margin:20px 0;">' +
    (pdfUrl ? '<a href="' + pdfUrl + '" style="display:inline-block;padding:10px 18px;background:#6d28d9;color:#ffffff;text-decoration:none;border-radius:10px;font-weight:bold;font-size:13px;margin-right:8px;">Unduh / Lihat PDF</a>' : '') +
    (payload.task_folder_url ? '<a href="' + payload.task_folder_url + '" style="display:inline-block;padding:10px 16px;background:#eef2ff;color:#4338ca;text-decoration:none;border-radius:10px;font-weight:bold;font-size:13px;margin-right:8px;">Folder Tugas Kelas</a>' : '') +
    (payload.recording_folder_url ? '<a href="' + payload.recording_folder_url + '" style="display:inline-block;padding:10px 16px;background:#f0f9ff;color:#0369a1;text-decoration:none;border-radius:10px;font-weight:bold;font-size:13px;">Folder Rekaman Kelas</a>' : '') +
    '</div>' +
    (payload.verification_url
      ? '<p style="font-size:12px;color:#475569;">Verifikasi Keabsahan QR Code: <a href="' + payload.verification_url + '">' + payload.verification_url + '</a></p>'
      : '') +
    '<p style="font-size:11px;color:#94a3b8;margin-bottom:0;border-top:1px solid #e2e8f0;padding-top:14px;">Dikirim otomatis oleh Web Induksi PPG FITK UIN Jakarta (WIB).</p>' +
    '</div></div></div>';

  const mailOptions = {
    to: to,
    subject: subject,
    htmlBody: htmlBody,
  };
  if (pdfBlob) {
    mailOptions.attachments = [pdfBlob];
  }
  MailApp.sendEmail(mailOptions);

  return { sent: true, recipient: to, pdf_url: pdfUrl, sent_at: nowWibIso_() };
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
      case 'db.pullAll': {
        const snapshot = pullAllDatabase_();
        return jsonResponse_(true, 'Database berhasil disinkronkan dari Google Sheets', snapshot);
      }
      case 'db.resetAll': {
        const resetRes = resetAllDatabase_(payload.keepAdminUser || null);
        return jsonResponse_(true, 'Seluruh data di Google Sheets berhasil di-reset', resetRes);
      }
      case 'settings.save': {
        const key = String(payload.key || '');
        const val = payload.value || {};
        saveDriveJsonSetting_(key, val);
        const jsonStr = JSON.stringify(val);
        if (jsonStr.length <= 45000) {
          upsertSheetRow_('Settings', 'key', {
            key: key,
            value_json: jsonStr,
            updated_at: nowWibIso_(),
          });
        }
        return jsonResponse_(true, 'Pengaturan disimpan ke Drive & Google Sheets');
      }
      case 'settings.pullPublic': {
        let siteSettings = readDriveJsonSetting_('siteSettings');
        if (!siteSettings) {
          const rows = readSheetObjects_('Settings');
          rows.forEach(function (r) {
            if (r.key === 'siteSettings') {
              try {
                siteSettings = JSON.parse(r.value_json || 'null');
              } catch (err) {}
            }
          });
        }
        return jsonResponse_(true, 'Public settings', { siteSettings: siteSettings });
      }
      case 'ba.verifyPublic': {
        const docNum = String(payload.docNumber || '').trim().toLowerCase();
        if (!docNum) {
          return jsonResponse_(false, 'Nomor surat kosong.');
        }
        const baRows = readSheetObjects_('BeritaAcara');
        let matched = null;
        for (let i = 0; i < baRows.length; i++) {
          const r = baRows[i];
          if (String(r.doc_number || '').trim().toLowerCase() === docNum) {
            let snap = {};
            try {
              snap = JSON.parse(r.autofill_snapshot_json || '{}');
            } catch (err) {}
            matched = {
              id: r.id,
              docNumber: r.doc_number,
              signedAt: r.signed_at,
              status: r.status || 'published',
              autoSnapshot: {
                induksiCode: snap.induksiCode || '-',
                induksiTitle: snap.induksiTitle || '-',
                bidangStudi: snap.bidangStudi || '-',
                facilitatorName: snap.facilitatorName || '-',
                reporterName: snap.reporterName || snap.facilitatorName || '-',
                reporterRole: snap.reporterRole || 'Dosen',
                hariTanggal: snap.hariTanggal || '',
                execTime: snap.execTime || '-',
                locationName: snap.locationName || '-',
                startAt: snap.startAt || r.signed_at || '',
                hadir: snap.hadir || 0,
                totalPeserta: snap.totalPeserta || 0,
              },
            };
            break;
          }
        }
        if (!matched) {
          return jsonResponse_(false, 'Nomor surat tidak ditemukan di database.');
        }
        return jsonResponse_(true, 'Dokumen sah & terverifikasi', { beritaAcara: matched });
      }
      case 'users.upsertBatch': {
        const res = upsertUsersBatch_(payload.users || []);
        return jsonResponse_(true, 'Data user disimpan ke sheet Users', res);
      }
      case 'users.delete': {
        const delU = deleteSheetRowsByCol_('Users', 'id', payload.id);
        deleteSheetRowsByCol_('Plotting', 'participant_id', payload.id);
        deleteSheetRowsByCol_('Plotting', 'facilitator_id', payload.id);
        return jsonResponse_(true, 'User dihapus dari Google Sheets', { deleted: delU });
      }
      case 'entity.upsert': {
        upsertSheetRow_(payload.sheet, payload.keyCol || 'id', payload.record || {});
        return jsonResponse_(true, 'Data disimpan ke sheet ' + payload.sheet);
      }
      case 'entity.upsertBatch': {
        const batchRes = upsertBatchRows_(payload.sheet, payload.keyCol || 'id', payload.records || []);
        return jsonResponse_(true, 'Batch data disimpan ke sheet ' + payload.sheet, batchRes);
      }
      case 'entity.delete': {
        const cnt = deleteSheetRowsByCol_(payload.sheet, payload.keyCol || 'id', payload.keyVal);
        return jsonResponse_(true, 'Data dihapus dari sheet ' + payload.sheet, { deleted: cnt });
      }
      case 'ba.sendEmailNotification': {
        const mailRes = sendBaEmailNotification_(payload);
        return jsonResponse_(true, 'Notifikasi email Berita Acara diproses', mailRes);
      }
      case 'ba.generateFromTemplate': {
        // Preview sementara disimpan di folder _TEMP_Preview dan otomatis masuk sampah saat preview baru/terbit
        const isPreview = String(payload.output_name || '').indexOf('Preview_') === 0;
        let targetFolder = payload.ba_folder_id || getConfig_().rootFolderId;
        if (isPreview) {
          if (payload.prev_preview_file_id) {
            try {
              DriveApp.getFileById(payload.prev_preview_file_id).setTrashed(true);
            } catch (err) {}
          }
          const rootId = getConfig_().rootFolderId;
          if (rootId) {
            try {
              targetFolder = getOrCreateFolder_(DriveApp.getFolderById(rootId), '_TEMP_Preview').getId();
            } catch (err) {
              targetFolder = rootId;
            }
          }
        }
        const out = generateBaFromGoogleDoc_(
          payload.template_doc_id,
          targetFolder,
          payload.output_name || 'Berita_Acara',
          payload.replacements || {},
          {
            signature_base64: payload.signature_base64 || '',
            sig_width_px: payload.sig_width_px || 160,
            sig_height_px: payload.sig_height_px || 72,
            behind_text: payload.behind_text !== false,
            signature_only: Boolean(payload.signature_only),
            sig_align: payload.sig_align || 'center',
            sig_offset_x: payload.sig_offset_x || 0,
            sig_offset_y: payload.sig_offset_y || 0,
            verification_url: payload.verification_url || '',
            peserta_rows: payload.peserta_rows || null,
            task_rows: payload.task_rows || null,
            documentation_images: payload.documentation_images || [],
          }
        );
        return jsonResponse_(true, 'Berita Acara PDF berhasil digenerate dari template Google Docs', out);
      }
      case 'ba.readTemplateDoc': {
        const docRes = readGoogleDocTemplate_(payload.doc_id);
        return jsonResponse_(true, 'Template Google Docs berhasil dibaca', docRes);
      }
      case 'wos.pullParticipants': {
        const result = pullParticipantsFromWos_(payload.base_url, payload.endpoint_path);
        return jsonResponse_(true, 'Berhasil menarik data mahasiswa dari Web Of Services', result);
      }
      case 'induksi.createFolders': {
        const folders = ensureInduksiFolders_(payload.code, payload.title, payload.classes || []);
        if (payload.induksi_id && Array.isArray(folders.kelas_folders) && folders.kelas_folders.length > 0) {
          const now = nowWibIso_();
          const cfRecords = folders.kelas_folders.map(function (kf) {
            return {
              id: payload.induksi_id + '__' + kf.kelas,
              induksi_id: payload.induksi_id,
              induksi_code: payload.code || '',
              kelas: kf.kelas,
              task_folder_id: kf.task_folder_id || '',
              task_folder_url: kf.task_folder_url || '',
              recording_folder_id: kf.recording_folder_id || '',
              recording_folder_url: kf.recording_folder_url || '',
              updated_at: now,
            };
          });
          upsertBatchRows_('ClassFolders', 'id', cfRecords);
        }
        return jsonResponse_(true, 'Struktur folder sesi Induksi dibuat & direkam per kelas', folders);
      }
      case 'plotting.ensureParticipantFolder': {
        const id = ensureParticipantFolder_(payload.tasks_folder_id, payload.account_no, payload.full_name, payload.kelas);
        return jsonResponse_(true, 'Folder peserta siap', { participant_folder_id: id });
      }
      case 'plotting.ensureFoldersBatch': {
        const batchOut = ensurePlottingFoldersBatch_(payload);
        return jsonResponse_(true, 'Folder peserta batch dibuat di Google Drive', batchOut);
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
      case 'submission.uploadFilesBatch': {
        const batchUpload = uploadFilesBatchToParticipantFolder_(payload);
        return jsonResponse_(true, 'Seluruh file berhasil diunggah ke folder kelas & peserta di Google Drive', batchUpload);
      }
      case 'submission.checkLinks': {
        const checked = checkLinksAccessibility_(payload.urls || []);
        return jsonResponse_(true, 'Pemeriksaan akses link selesai', checked);
      }
      case 'drive.trashFiles': {
        const ids = Array.isArray(payload.file_ids) ? payload.file_ids : [];
        let trashed = 0;
        ids.forEach(function (fid) {
          if (!fid) return;
          try {
            DriveApp.getFileById(String(fid)).setTrashed(true);
            trashed++;
          } catch (e) {}
        });
        return jsonResponse_(true, 'File lama dipindahkan ke Sampah', { trashed: trashed });
      }
      default:
        return jsonResponse_(false, 'Action belum dikenal: ' + action);
    }
  } catch (err) {
    return jsonResponse_(false, 'Server error: ' + err.message);
  }
}

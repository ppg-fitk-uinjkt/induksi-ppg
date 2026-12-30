import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { SEED_DATA } from '../data/seedData.js';
import { applyFaviconAndTitle, applyThemeColor } from '../utils/theme.js';
import { callGasApi, getGasUrl } from '../utils/gasClient.js';
import { nowWibIso, slugify } from '../utils/geo.js';

const STORAGE_KEY = 'web_induksi_ppg_state_v4';
const SESSION_KEY = 'web_induksi_ppg_session_v4';
const BACKUP_KEY = 'web_induksi_last_backup_at_v4';

const AppContext = createContext(null);

function loadInitialState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...SEED_DATA,
        ...parsed,
        baTemplate: { ...SEED_DATA.baTemplate, ...(parsed.baTemplate || {}) },
        baTemplatesByInduksi: { ...(parsed.baTemplatesByInduksi || {}) },
        studiKasusBank: Array.isArray(parsed.studiKasusBank) ? parsed.studiKasusBank : [],
        studiKasusSchedules: Array.isArray(parsed.studiKasusSchedules)
          ? parsed.studiKasusSchedules
          : [],
        siteSettings: { ...SEED_DATA.siteSettings, ...(parsed.siteSettings || {}) },
        ketuaKelasByInduksi: { ...(parsed.ketuaKelasByInduksi || {}) },
        fixations: { ...(parsed.fixations || {}) },
        wosConfig: { ...SEED_DATA.wosConfig, ...(parsed.wosConfig || {}) },
      };
    }
  } catch {
    // ignore storage errors
  }
  return SEED_DATA;
}

function loadInitialUserId() {
  try {
    return localStorage.getItem(SESSION_KEY) || null;
  } catch {
    return null;
  }
}

export function AppProvider({ children }) {
  const [data, setData] = useState(loadInitialState);
  const [currentUserId, setCurrentUserId] = useState(loadInitialUserId);
  const [inspectAdminId, setInspectAdminId] = useState(null);
  const [syncingDb, setSyncingDb] = useState(false);
  const [lastBackupAt, setLastBackupAt] = useState(() => {
    try {
      return localStorage.getItem(BACKUP_KEY) || null;
    } catch {
      return null;
    }
  });
  const [toasts, setToasts] = useState([]);

  const pushToast = useCallback((message, type = 'success') => {
    const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Helper fire-and-forget ke Google Apps Script jika VITE_GAS_WEBAPP_URL dikonfigurasi
  const pushToGas = useCallback((action, payload) => {
    if (!getGasUrl()) return;
    callGasApi(action, payload).catch(() => {
      // Tetap jaga UI responsif; error jaringan bisa dilihat saat Sinkron Database
    });
  }, []);

  const syncFromDatabase = useCallback(
    async (silent = false) => {
      if (!getGasUrl()) return false;
      setSyncingDb(true);
      try {
        const res = await callGasApi('db.pullAll', {});
        if (res?.ok && res?.data) {
          setData((prev) => {
            // Pertahankan sesi admin yang login via Script Properties (bukan dari sheet Users)
            const currentAdmin = prev.users.find(
              (u) => u.id === currentUserId && u.role === 'admin'
            );
            const remoteUsers = Array.isArray(res.data.users) ? res.data.users : [];
            const mergedUsers =
              currentAdmin && !remoteUsers.some((u) => u.id === currentAdmin.id)
                ? [currentAdmin, ...remoteUsers]
                : remoteUsers;

            const dedupSubsMap = new Map();
            (res.data.submissions || []).forEach((s) => {
              const key = `${s.assignmentId}::${s.participantId}`;
              const prevSub = dedupSubsMap.get(key);
              if (!prevSub) {
                dedupSubsMap.set(key, s);
                return;
              }
              const sTime = String(s.gradedAt || s.submittedAt || '');
              const pTime = String(prevSub.gradedAt || prevSub.submittedAt || '');
              if (
                (s.status === 'graded' && prevSub.status !== 'graded') ||
                (s.status === prevSub.status && sTime >= pTime)
              ) {
                dedupSubsMap.set(key, s);
              }
            });

            return {
              ...prev,
              users: mergedUsers,
              induksiList: res.data.induksiList || [],
              plotting: res.data.plotting || [],
              ketuaKelasByInduksi: res.data.ketuaKelasByInduksi || {},
              attendance: res.data.attendance || [],
              assignments: res.data.assignments || [],
              submissions: Array.from(dedupSubsMap.values()),
              studiKasusBank: res.data.studiKasusBank || [],
              studiKasusSchedules: res.data.studiKasusSchedules || [],
              beritaAcara: res.data.beritaAcara || [],
              classFolders: res.data.classFolders || [],
              emailOutbox:
                (res.data.beritaAcara || []).length === 0
                  ? []
                  : (prev.emailOutbox || []).filter((e) =>
                      (res.data.beritaAcara || []).some((b) => b.id === e.baId)
                    ),
              siteSettings: res.data.siteSettings
                ? { ...(prev.siteSettings || SEED_DATA.siteSettings), ...res.data.siteSettings }
                : prev.siteSettings,
              baTemplate: res.data.baTemplate
                ? { ...(prev.baTemplate || SEED_DATA.baTemplate), ...res.data.baTemplate }
                : prev.baTemplate,
              baTemplatesByInduksi: res.data.baTemplatesByInduksi
                ? { ...(prev.baTemplatesByInduksi || {}), ...res.data.baTemplatesByInduksi }
                : prev.baTemplatesByInduksi,
              fixations: res.data.fixations || prev.fixations || {},
            };
          });
          if (!silent) {
            pushToast('Data berhasil disinkronkan dari Google Sheets.', 'success');
          }
          return true;
        }
        return false;
      } catch (err) {
        if (!silent) {
          pushToast(`Gagal sinkron Google Sheets: ${err.message}`, 'warning');
        }
        return false;
      } finally {
        setSyncingDb(false);
      }
    },
    [currentUserId, pushToast]
  );

  // Tarik data terbaru dari Google Sheets otomatis saat halaman dibuka & saat tab kembali aktif
  useEffect(() => {
    if (!getGasUrl()) return;
    if (currentUserId) {
      syncFromDatabase(true);
      let lastFocusSync = Date.now();
      const handleFocusSync = () => {
        if (document.visibilityState === 'hidden') return;
        const now = Date.now();
        if (now - lastFocusSync > 20000) {
          lastFocusSync = now;
          syncFromDatabase(true);
        }
      };
      window.addEventListener('focus', handleFocusSync);
      document.addEventListener('visibilitychange', handleFocusSync);
      return () => {
        window.removeEventListener('focus', handleFocusSync);
        document.removeEventListener('visibilitychange', handleFocusSync);
      };
    } else {
      callGasApi('settings.pullPublic', {})
        .then((res) => {
          if (res?.ok && res?.data?.siteSettings) {
            setData((prev) => ({
              ...prev,
              siteSettings: { ...SEED_DATA.siteSettings, ...res.data.siteSettings },
            }));
          }
        })
        .catch(() => {});
    }
  }, [currentUserId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore quota errors
    }
  }, [data]);

  useEffect(() => {
    try {
      if (currentUserId) {
        localStorage.setItem(SESSION_KEY, currentUserId);
      } else {
        localStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // ignore
    }
  }, [currentUserId]);

  useEffect(() => {
    const settings = data.siteSettings || SEED_DATA.siteSettings;
    applyThemeColor(settings.primaryColor);
    applyFaviconAndTitle(settings);
  }, [data.siteSettings]);

  const currentUser = useMemo(
    () => data.users.find((u) => u.id === currentUserId) || null,
    [data.users, currentUserId]
  );

  const login = useCallback(
    async (accountNo, password) => {
      const normalized = accountNo.trim().toLowerCase();
      const passTrim = password.trim();

      // 1. Jika terhubung ke Google Apps Script (Cloudflare production), verifikasi ke server GAS
      if (getGasUrl()) {
        try {
          const res = await callGasApi('auth.login', {
            accountNo: accountNo.trim(),
            password: passTrim,
          });
          if (res?.ok && res?.data?.user) {
            const remoteUser = res.data.user;
            setData((prev) => {
              const filtered = prev.users.filter(
                (u) =>
                  u.id !== remoteUser.id &&
                  u.accountNo.toLowerCase() !== remoteUser.accountNo.toLowerCase()
              );
              return { ...prev, users: [remoteUser, ...filtered] };
            });
            setCurrentUserId(remoteUser.id);
            pushToast(`Selamat datang, ${remoteUser.fullName}!`, 'success');
            return { ok: true, user: remoteUser };
          }
          return { ok: false, message: res?.message || 'Username atau password salah.' };
        } catch (err) {
          return { ok: false, message: `Gagal terhubung ke Apps Script: ${err.message}` };
        }
      }

      // 2. Mode lokal tanpa GAS: cek kredensial dari .env.local (VITE_ADMIN_USER / VITE_ADMIN_PASS) atau data lokal
      const envAdminUser = (import.meta.env.VITE_ADMIN_USER || '').trim().toLowerCase();
      const envAdminPass = (import.meta.env.VITE_ADMIN_PASS || '').trim();
      if (envAdminUser && envAdminPass && normalized === envAdminUser && passTrim === envAdminPass) {
        const adminObj = {
          id: 'adm-env',
          accountNo: import.meta.env.VITE_ADMIN_USER.trim(),
          fullName: 'Administrator PPG',
          role: 'admin',
          email: '',
          isActive: true,
        };
        setData((prev) => {
          const exists = prev.users.some((u) => u.id === adminObj.id);
          return exists ? prev : { ...prev, users: [adminObj, ...prev.users] };
        });
        setCurrentUserId(adminObj.id);
        pushToast(`Selamat datang, ${adminObj.fullName}!`, 'success');
        return { ok: true, user: adminObj };
      }

      const found = data.users.find(
        (u) =>
          u.accountNo.toLowerCase() === normalized &&
          u.nik === passTrim &&
          u.isActive !== false
      );
      if (!found) {
        return {
          ok: false,
          message:
            'Username / Nomor Akun atau Password tidak sesuai. (Pastikan VITE_GAS_WEBAPP_URL atau .env.local sudah diatur).',
        };
      }
      setCurrentUserId(found.id);
      pushToast(`Selamat datang, ${found.fullName}!`, 'success');
      return { ok: true, user: found };
    },
    [data.users, pushToast]
  );

  const isReadOnlyInspect = Boolean(inspectAdminId);

  const switchDemoUser = useCallback(
    (userId) => {
      const target = data.users.find((u) => u.id === userId && u.isActive !== false);
      if (!target) {
        pushToast('Akun tujuan belum tersedia atau sedang non-aktif.', 'warning');
        return;
      }
      setInspectAdminId(null);
      setCurrentUserId(target.id);
      pushToast(`Beralih ke ${target.role.toUpperCase()}: ${target.fullName}`, 'info');
    },
    [data.users, pushToast]
  );

  const inspectUserAsAdmin = useCallback(
    (targetUserId) => {
      const target = data.users.find((u) => u.id === targetUserId);
      if (!target || currentUser?.role !== 'admin') return;
      setInspectAdminId(currentUser.id);
      setCurrentUserId(target.id);
      pushToast(
        `Mode Lihat Saja: meninjau progres ${target.fullName} (${target.role}).`,
        'info'
      );
    },
    [data.users, currentUser, pushToast]
  );

  const exitAdminInspect = useCallback(() => {
    if (!inspectAdminId) return;
    setCurrentUserId(inspectAdminId);
    setInspectAdminId(null);
    pushToast('Kembali ke sesi Admin.', 'info');
  }, [inspectAdminId, pushToast]);

  const logout = useCallback(() => {
    setInspectAdminId(null);
    setCurrentUserId(null);
    pushToast('Anda telah keluar dari portal.', 'info');
  }, [pushToast]);

  const exportBackupJson = useCallback(() => {
    const exportedAt = nowWibIso();
    const payload = {
      app: 'Web Induksi PPG',
      version: 1,
      exportedAt,
      data,
    };
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const stamp = exportedAt.slice(0, 19).replace(/[:T]/g, '-');
    const a = document.createElement('a');
    a.href = url;
    a.download = `Backup_Web_Induksi_${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    setLastBackupAt(exportedAt);
    try {
      localStorage.setItem(BACKUP_KEY, exportedAt);
    } catch {
      // ignore
    }
    pushToast('Backup data berhasil diunduh (.json). Menu Reset Data kini terbuka.', 'success');
    return exportedAt;
  }, [data, pushToast]);

  const restoreBackupJson = useCallback(
    (parsed) => {
      const incoming = parsed?.data;
      if (!incoming || typeof incoming !== 'object' || !Array.isArray(incoming.users)) {
        pushToast('Format file backup tidak valid atau rusak.', 'warning');
        return false;
      }
      const restored = {
        ...SEED_DATA,
        ...incoming,
        baTemplate: { ...SEED_DATA.baTemplate, ...(incoming.baTemplate || {}) },
        baTemplatesByInduksi: { ...(incoming.baTemplatesByInduksi || {}) },
        studiKasusBank: Array.isArray(incoming.studiKasusBank) ? incoming.studiKasusBank : [],
        studiKasusSchedules: Array.isArray(incoming.studiKasusSchedules)
          ? incoming.studiKasusSchedules
          : [],
        siteSettings: { ...SEED_DATA.siteSettings, ...(incoming.siteSettings || {}) },
        ketuaKelasByInduksi: { ...(incoming.ketuaKelasByInduksi || {}) },
        wosConfig: { ...SEED_DATA.wosConfig, ...(incoming.wosConfig || {}) },
      };
      // Pastikan akun admin yang sedang login tetap ada di daftar users
      if (currentUser?.role === 'admin' && !restored.users.some((u) => u.id === currentUser.id)) {
        restored.users = [currentUser, ...restored.users];
      }
      setData(restored);
      pushToast('Data berhasil di-restore dari file backup!', 'success');
      return true;
    },
    [currentUser, pushToast]
  );

  const resetDemoData = useCallback(() => {
    if (!lastBackupAt) {
      pushToast('Reset ditolak: harap lakukan Backup Data terlebih dahulu sebelum Reset!', 'warning');
      return false;
    }
    const adminKeep =
      currentUser?.role === 'admin'
        ? currentUser
        : SEED_DATA.users.find((u) => u.role === 'admin');
    const nextSeed = adminKeep
      ? {
          ...SEED_DATA,
          fixations: {},
          users: SEED_DATA.users.some((u) => u.id === adminKeep.id)
            ? SEED_DATA.users
            : [adminKeep, ...SEED_DATA.users],
        }
      : { ...SEED_DATA, fixations: {} };

    setData(nextSeed);
    setCurrentUserId(adminKeep?.id || 'adm-1');
    setLastBackupAt(null);
    try {
      localStorage.removeItem(BACKUP_KEY);
    } catch {
      // ignore
    }
    pushToGas('db.resetAll', { keepAdminUser: adminKeep || null });
    pushToast('Seluruh data di web & Google Sheets berhasil di-reset (tersisa akun Admin).', 'info');
    return true;
  }, [lastBackupAt, currentUser, pushToast, pushToGas]);

  // --- ADMIN: USER / FACILITATOR MANAGEMENT ---
  const saveUserAccount = useCallback(
    (userPayload) => {
      const normalizedNo = userPayload.accountNo.trim().toUpperCase();
      const conflict = data.users.some(
        (u) => u.accountNo.toUpperCase() === normalizedNo && u.id !== userPayload.id
      );
      if (conflict) {
        pushToast(`Nomor Akun "${normalizedNo}" sudah digunakan.`, 'warning');
        return false;
      }
      const existing = data.users.find((u) => u.id === userPayload.id);
          const rolePrefix =
            userPayload.role === 'admin'
              ? 'adm'
              : userPayload.role === 'monitoring'
              ? 'mon'
              : userPayload.role === 'fasilitator'
              ? 'fas'
              : 'pes';
          const savedUser = existing
        ? { ...existing, ...userPayload, accountNo: normalizedNo }
        : {
            ...userPayload,
            id: userPayload.id || `${rolePrefix}-${Date.now()}`,
            accountNo: normalizedNo,
            isActive: userPayload.isActive !== false,
            source: userPayload.source || 'manual',
            createdAt: nowWibIso(),
          };
      setData((prev) => ({
        ...prev,
        users: existing
          ? prev.users.map((u) => (u.id === savedUser.id ? savedUser : u))
          : [...prev.users, savedUser],
      }));
      const gasUser = { ...savedUser };
      if (!gasUser.nik || String(gasUser.nik).includes('•')) {
        delete gasUser.nik;
      }
      pushToGas('users.upsertBatch', { users: [gasUser] });
      pushToast(`Akun "${userPayload.fullName}" berhasil disimpan.`, 'success');
      return true;
    },
    [data.users, pushToast, pushToGas]
  );

  const toggleUserActive = useCallback(
    (userId) => {
      const target = data.users.find((u) => u.id === userId);
      const updatedUser = target ? { ...target, isActive: target.isActive === false } : null;
      setData((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === userId ? { ...u, isActive: u.isActive === false } : u)),
      }));
      if (updatedUser) {
        const gasUser = { ...updatedUser };
        if (!gasUser.nik || String(gasUser.nik).includes('•')) {
          delete gasUser.nik;
        }
        pushToGas('users.upsertBatch', { users: [gasUser] });
      }
      pushToast('Status akun berhasil diperbarui.', 'info');
    },
    [data.users, pushToast, pushToGas]
  );

  const deleteUserAccount = useCallback(
    (userId) => {
      setData((prev) => ({
        ...prev,
        users: prev.users.filter((u) => u.id !== userId),
        plotting: prev.plotting.filter((p) => p.facilitatorId !== userId && p.participantId !== userId),
        attendance: prev.attendance.filter((a) => a.participantId !== userId),
        submissions: prev.submissions.filter((s) => s.participantId !== userId),
      }));
      pushToGas('users.delete', { id: userId });
      pushToast('Akun dihapus dari sistem.', 'info');
    },
    [pushToast, pushToGas]
  );

  const importFacilitatorsBatch = useCallback(
    (rows = []) => {
      let added = 0;
      let updated = 0;
      const changedUsers = [];
      const nextUsers = [...data.users];

      rows.forEach((row) => {
        const accountNo = String(row.accountNo || '').trim().toUpperCase();
        if (!accountNo || !row.fullName) return;
        const idx = nextUsers.findIndex(
          (u) => u.role === 'fasilitator' && u.accountNo.toUpperCase() === accountNo
        );
        const payload = {
          accountNo,
          fullName: row.fullName,
          nik: row.nik || accountNo.toLowerCase(),
          prodi: row.prodi || '-',
          email: row.email || '',
          role: 'fasilitator',
          source: 'excel',
          isActive: row.isActive !== false,
        };
        if (idx >= 0) {
          const merged = { ...nextUsers[idx], ...payload };
          nextUsers[idx] = merged;
          changedUsers.push(merged);
          updated += 1;
        } else {
          const created = {
            ...payload,
            id: `fas-${accountNo}-${Date.now()}-${Math.random().toString(36).slice(2, 4)}`,
            createdAt: nowWibIso(),
          };
          nextUsers.push(created);
          changedUsers.push(created);
          added += 1;
        }
      });

      setData((prev) => ({ ...prev, users: nextUsers }));
      if (changedUsers.length > 0) {
        pushToGas('users.upsertBatch', { users: changedUsers });
      }
      pushToast(
        `Import Excel Fasilitator selesai: ${added} baru, ${updated} diperbarui.`,
        'success'
      );
      return { added, updated };
    },
    [data.users, pushToast, pushToGas]
  );

  const importParticipantsBatch = useCallback(
    (rows = []) => {
      let addedCount = 0;
      let updatedCount = 0;
      const changedUsers = [];
      const nextUsers = [...data.users];

      rows.forEach((row) => {
        const accountNo = String(row.accountNo || '').trim().toUpperCase();
        if (!accountNo) return;
        const idx = nextUsers.findIndex(
          (u) => u.role === 'peserta' && u.accountNo.toUpperCase() === accountNo
        );
        const payload = {
          accountNo,
          nim: String(row.nim || accountNo).trim(),
          nik: String(row.nik || '').trim(),
          fullName: String(row.fullName || '').trim(),
          prodi: row.prodi || '-',
          kelas: row.kelas || '',
          namaWaliKelas: row.namaWaliKelas || '',
          nomorWaliKelas: row.nomorWaliKelas || '',
          role: 'peserta',
          source: 'excel',
          isActive: true,
        };
        if (idx >= 0) {
          const merged = { ...nextUsers[idx], ...payload };
          nextUsers[idx] = merged;
          changedUsers.push(merged);
          updatedCount += 1;
        } else {
          const created = {
            ...payload,
            id: `pes-${accountNo}-${Date.now()}-${Math.random().toString(36).slice(2, 4)}`,
            createdAt: nowWibIso(),
          };
          nextUsers.push(created);
          changedUsers.push(created);
          addedCount += 1;
        }
      });

      setData((prev) => ({ ...prev, users: nextUsers }));
      if (changedUsers.length > 0) {
        pushToGas('users.upsertBatch', { users: changedUsers });
      }
      pushToast(
        `Berhasil impor ${addedCount} baru & ${updatedCount} diperbarui ke Data Peserta Induksi.`,
        'success'
      );
      return { addedCount, updatedCount };
    },
    [data.users, pushToast, pushToGas]
  );

  const fixateSessionData = useCallback(
    (induksiId, facilitatorId, kind) => {
      if (!induksiId || !facilitatorId || (kind !== 'attendance' && kind !== 'grading')) return false;
      const key = `${induksiId}::${facilitatorId}`;
      const now = nowWibIso();
      const prevEntry = (data.fixations || {})[key] || {};
      const nextEntry = {
        ...prevEntry,
        ...(kind === 'attendance'
          ? { attendanceFixedAt: prevEntry.attendanceFixedAt || now }
          : { gradingFixedAt: prevEntry.gradingFixedAt || now }),
      };
      const nextFixations = {
        ...(data.fixations || {}),
        [key]: nextEntry,
      };
      setData((prev) => ({
        ...prev,
        fixations: nextFixations,
      }));
      pushToGas('settings.save', { key: 'fixations', value: nextFixations });
      pushToast(
        kind === 'attendance'
          ? 'Presensi berhasil difixasi dan dikunci permanen.'
          : 'Penilaian tugas berhasil difixasi dan dikunci permanen.',
        'success'
      );
      return true;
    },
    [data.fixations, pushToast, pushToGas]
  );

  const unfixateSessionData = useCallback(
    (induksiId, facilitatorId, kind) => {
      if (!induksiId || !facilitatorId || (kind !== 'attendance' && kind !== 'grading')) return false;
      const key = `${induksiId}::${facilitatorId}`;
      const prevEntry = (data.fixations || {})[key] || {};
      const nextEntry = { ...prevEntry };
      if (kind === 'attendance') {
        delete nextEntry.attendanceFixedAt;
      } else {
        delete nextEntry.gradingFixedAt;
      }
      const nextFixations = { ...(data.fixations || {}) };
      if (!nextEntry.attendanceFixedAt && !nextEntry.gradingFixedAt) {
        delete nextFixations[key];
      } else {
        nextFixations[key] = nextEntry;
      }
      setData((prev) => ({
        ...prev,
        fixations: nextFixations,
      }));
      pushToGas('settings.save', { key: 'fixations', value: nextFixations });
      pushToast(
        kind === 'attendance'
          ? 'Fixasi Presensi dibatalkan. Daftar hadir kini dapat diperbarui kembali.'
          : 'Fixasi Tugas dibatalkan. Penilaian tugas kini dapat diperbarui kembali.',
        'info'
      );
      return true;
    },
    [data.fixations, pushToast, pushToGas]
  );

  const updateSiteSettings = useCallback(
    (patch, toastMsg = 'Pengaturan tampilan & branding berhasil disimpan.') => {
      const nextSettings = {
        ...(data.siteSettings || SEED_DATA.siteSettings),
        ...patch,
      };
      setData((prev) => ({
        ...prev,
        siteSettings: nextSettings,
      }));
      pushToGas('settings.save', { key: 'siteSettings', value: nextSettings });
      if (toastMsg) pushToast(toastMsg, 'success');
    },
    [data.siteSettings, pushToast, pushToGas]
  );

  const setKetuaKelas = useCallback(
    (induksiId, participantId) => {
      setData((prev) => ({
        ...prev,
        ketuaKelasByInduksi: {
          ...(prev.ketuaKelasByInduksi || {}),
          [induksiId]: participantId || null,
        },
      }));
      const ketuaRecords = data.plotting
        .filter((p) => p.induksiId === induksiId)
        .map((p) => ({
          id: p.id,
          induksi_id: p.induksiId,
          facilitator_id: p.facilitatorId,
          participant_id: p.participantId,
          nama_kelas: p.namaKelas || '',
          link_zoom: p.linkZoom || '',
          id_zoom: p.idZoom || '',
          password_zoom: p.passwordZoom || '',
          exec_start_at: p.execStartAt || '',
          exec_end_at: p.execEndAt || '',
          exec_date: p.execDate || '',
          exec_start_time: p.execStartTime || '',
          exec_end_time: p.execEndTime || '',
          is_ketua_kelas: p.participantId === participantId,
          participant_folder_id: p.participantFolderId || '',
          assigned_at: p.assignedAt || nowWibIso(),
          assigned_by: p.assignedBy || currentUser?.id || 'adm-1',
        }));
      if (ketuaRecords.length > 0) {
        pushToGas('entity.upsertBatch', {
          sheet: 'Plotting',
          keyCol: 'id',
          records: ketuaRecords,
        });
      }
      pushToast(
        participantId
          ? 'Ketua Kelas berhasil ditetapkan untuk sesi ini.'
          : 'Penetapan Ketua Kelas dihapus.',
        'success'
      );
    },
    [data.plotting, currentUser?.id, pushToast, pushToGas]
  );

  // --- ADMIN: INDUKSI & PLOTTING ---
  const ensureAutoDriveLinks = (item) => {
    if (item.status !== 'open') return item;
    // Jika GAS terhubung, jangan buat URL palsu; folder dibuat asli oleh Google Apps Script
    if (getGasUrl()) return item;
    const slug = slugify(item.code || item.title || 'induksi');
    return {
      ...item,
      taskFolderUrl:
        item.taskFolderUrl?.trim() ||
        `https://drive.google.com/drive/folders/auto-${slug}-tugas-mahasiswa`,
      recordingFolderUrl:
        item.recordingFolderUrl?.trim() ||
        `https://drive.google.com/drive/folders/auto-${slug}-rekaman-induksi`,
    };
  };

  const toInduksiRecord = useCallback(
    (x) => ({
      id: x.id,
      code: x.code || '',
      title: x.title || '',
      description: x.description || '',
      start_at: x.startAt || '',
      end_at: x.endAt || '',
      location_name: x.locationName || '',
      lat: x.lat ?? '',
      lng: x.lng ?? '',
      radius_m: x.radiusM ?? 150,
      attendance_mode: x.attendanceMode || 'both',
      ba_reporter_scheme: x.baReporterScheme || 'facilitator',
      task_folder_url: x.taskFolderUrl || '',
      recording_folder_url: x.recordingFolderUrl || '',
      kelas_task_urls_json: JSON.stringify(x.kelasTaskUrls || {}),
      kelas_recording_urls_json: JSON.stringify(x.kelasRecordingUrls || {}),
      status: x.status || 'draft',
      drive_folder_id: x.driveFolderId || '',
      tasks_folder_id: x.tasksFolderId || '',
      ba_folder_id: x.baFolderId || '',
      created_by: x.createdBy || currentUser?.id || 'adm-1',
    }),
    [currentUser?.id]
  );

  const provisionDriveFolders = useCallback(
    async (induksiObj, plotsToProvision = []) => {
      if (!getGasUrl() || !induksiObj?.code) return null;
      try {
        const userMap = new Map(data.users.map((u) => [u.id, u]));
        const classes = Array.from(
          new Set(
            plotsToProvision
              .map((p) => (userMap.get(p.participantId)?.kelas || '').trim())
              .filter(Boolean)
          )
        );
        const res = await callGasApi('induksi.createFolders', {
          induksi_id: induksiObj.id,
          code: induksiObj.code,
          title: induksiObj.title || induksiObj.code,
          classes,
        });
        if (!res?.ok || !res?.data) return null;

        const d = res.data;
        const enriched = {
          ...induksiObj,
          driveFolderId: d.drive_folder_id || induksiObj.driveFolderId || '',
          tasksFolderId: d.tasks_folder_id || induksiObj.tasksFolderId || '',
          baFolderId: d.ba_folder_id || induksiObj.baFolderId || '',
          taskFolderUrl: d.tasks_folder_url || induksiObj.taskFolderUrl || '',
          recordingFolderUrl: d.recording_folder_url || induksiObj.recordingFolderUrl || '',
          kelasTaskUrls: d.kelas_task_urls || induksiObj.kelasTaskUrls || {},
          kelasRecordingUrls: d.kelas_recording_urls || induksiObj.kelasRecordingUrls || {},
        };

        setData((prev) => ({
          ...prev,
          induksiList: prev.induksiList.map((x) => (x.id === enriched.id ? enriched : x)),
        }));

        await callGasApi('entity.upsert', {
          sheet: 'Induksi',
          keyCol: 'id',
          record: toInduksiRecord(enriched),
        });

        // Buat & validasi folder masing-masing peserta di dalam 03_Tugas_Mahasiswa/<Kelas> secara bertahap (chunk 25)
        if (enriched.tasksFolderId && plotsToProvision.length > 0) {
          const items = plotsToProvision
            .map((p) => {
              const u = userMap.get(p.participantId);
              if (!u) return null;
              return {
                plotting_id: p.id,
                participant_id: p.participantId,
                account_no: u.accountNo,
                full_name: u.fullName,
                kelas: (u.kelas || '').trim() || 'Umum',
                existing_folder_id: p.participantFolderId || '',
              };
            })
            .filter(Boolean);

          const folderByPlotId = new Map();
          const CHUNK_SIZE = 150;
          const chunkReqs = [];
          for (let i = 0; i < items.length; i += CHUNK_SIZE) {
            const chunk = items.slice(i, i + CHUNK_SIZE);
            chunkReqs.push(
              callGasApi('plotting.ensureFoldersBatch', {
                tasks_folder_id: enriched.tasksFolderId,
                items: chunk,
              })
            );
          }
          const chunkResults = await Promise.all(chunkReqs);
          chunkResults.forEach((pRes) => {
            if (pRes?.ok && Array.isArray(pRes?.data?.folders)) {
              pRes.data.folders.forEach((f) => {
                if (f.id && f.participant_folder_id) {
                  folderByPlotId.set(f.id, f.participant_folder_id);
                }
              });
            }
          });

          if (folderByPlotId.size > 0) {
            const updatedPlots = plotsToProvision.map((p) => ({
              ...p,
              participantFolderId: folderByPlotId.get(p.id) || p.participantFolderId || '',
            }));
            setData((prev) => ({
              ...prev,
              plotting: prev.plotting.map((p) =>
                folderByPlotId.has(p.id)
                  ? { ...p, participantFolderId: folderByPlotId.get(p.id) }
                  : p
              ),
            }));
            await callGasApi('entity.upsertBatch', {
              sheet: 'Plotting',
              keyCol: 'id',
              records: updatedPlots.map((p) => ({
                id: p.id,
                induksi_id: p.induksiId,
                facilitator_id: p.facilitatorId,
                participant_id: p.participantId,
                nama_kelas: p.namaKelas || '',
                link_zoom: p.linkZoom || '',
                id_zoom: p.idZoom || '',
                password_zoom: p.passwordZoom || '',
                exec_start_at: p.execStartAt || '',
                exec_end_at: p.execEndAt || '',
                exec_date: p.execDate || '',
                exec_start_time: p.execStartTime || '',
                exec_end_time: p.execEndTime || '',
                is_ketua_kelas: data.ketuaKelasByInduksi?.[enriched.id] === p.participantId,
                participant_folder_id: p.participantFolderId || '',
                assigned_at: p.assignedAt || nowWibIso(),
                assigned_by: p.assignedBy || currentUser?.id || 'adm-1',
              })),
            });
          }

          if (folderByPlotId.size < items.length) {
            pushToast(
              `Peringatan: ${folderByPlotId.size} dari ${items.length} folder peserta tervalidasi. Silakan klik Sinkron ulang jika belum lengkap.`,
              'warning'
            );
          }
        }

        return enriched;
      } catch (err) {
        pushToast(`Gagal membuat folder Google Drive: ${err.message}`, 'warning');
        return null;
      }
    },
    [data.users, data.ketuaKelasByInduksi, currentUser?.id, pushToast, toInduksiRecord]
  );

  const syncDriveFoldersForInduksi = useCallback(
    async (induksiId) => {
      const ind = data.induksiList.find((x) => x.id === induksiId);
      if (!ind) return false;
      if (!getGasUrl()) {
        pushToast('Hubungkan VITE_GAS_WEBAPP_URL terlebih dahulu untuk membuat folder asli di Google Drive.', 'warning');
        return false;
      }
      const plots = data.plotting.filter((p) => p.induksiId === induksiId);
      const res = await provisionDriveFolders(ind, plots);
      if (res) {
        pushToast(
          `Folder Google Drive "${ind.code}" & ${plots.length} folder peserta berhasil dibuat/disinkronkan.`,
          'success'
        );
        return true;
      }
      return false;
    },
    [data.induksiList, data.plotting, provisionDriveFolders, pushToast]
  );

  const saveInduksi = useCallback(
    (item) => {
      const prepared = ensureAutoDriveLinks({
        ...item,
        id: item.id || `ind-${Date.now()}`,
      });
      setData((prev) => {
        const exists = prev.induksiList.some((x) => x.id === prepared.id);
        const nextList = exists
          ? prev.induksiList.map((x) => (x.id === prepared.id ? { ...x, ...prepared } : x))
          : [prepared, ...prev.induksiList];
        return { ...prev, induksiList: nextList };
      });
      pushToGas('entity.upsert', {
        sheet: 'Induksi',
        keyCol: 'id',
        record: toInduksiRecord(prepared),
      });
      if (getGasUrl() && prepared.status === 'open') {
        const plots = data.plotting.filter((p) => p.induksiId === prepared.id);
        provisionDriveFolders(prepared, plots);
      }
      pushToast(`Sesi "${item.code}" berhasil disimpan & folder Drive disiapkan.`, 'success');
    },
    [data.plotting, pushToast, pushToGas, toInduksiRecord, provisionDriveFolders]
  );

  const updateInduksiPatch = useCallback(
    (induksiId, patch, toastMsg) => {
      const existing = data.induksiList.find((x) => x.id === induksiId);
      const updated = existing ? ensureAutoDriveLinks({ ...existing, ...patch }) : null;
      setData((prev) => ({
        ...prev,
        induksiList: prev.induksiList.map((x) =>
          x.id === induksiId ? ensureAutoDriveLinks({ ...x, ...patch }) : x
        ),
      }));
      if (updated) {
        pushToGas('entity.upsert', {
          sheet: 'Induksi',
          keyCol: 'id',
          record: toInduksiRecord(updated),
        });
        if (getGasUrl() && updated.status === 'open' && !updated.driveFolderId) {
          const plots = data.plotting.filter((p) => p.induksiId === updated.id);
          provisionDriveFolders(updated, plots);
        }
      }
      if (toastMsg) pushToast(toastMsg, 'success');
    },
    [data.induksiList, data.plotting, pushToast, pushToGas, toInduksiRecord, provisionDriveFolders]
  );

  const assignPlotting = useCallback(
    (induksiId, facilitatorId, participantIds, extras = {}) => {
      const now = nowWibIso();
      const replacedRows = data.plotting.filter(
        (p) => p.induksiId === induksiId && participantIds.includes(p.participantId)
      );
      const prevByPid = new Map(replacedRows.map((r) => [r.participantId, r]));
      const added = participantIds.map((pid) => {
        const prevPlot = prevByPid.get(pid);
        return {
          id: `plt-${induksiId}-${pid}-${Date.now()}`,
          induksiId,
          facilitatorId,
          participantId: pid,
          namaKelas:
            extras.namaKelas !== undefined
              ? String(extras.namaKelas || '').trim()
              : prevPlot?.namaKelas || '',
          linkZoom:
            extras.linkZoom !== undefined
              ? String(extras.linkZoom || '').trim()
              : prevPlot?.linkZoom || '',
          idZoom:
            extras.idZoom !== undefined
              ? String(extras.idZoom || '').trim()
              : prevPlot?.idZoom || '',
          passwordZoom:
            extras.passwordZoom !== undefined
              ? String(extras.passwordZoom || '').trim()
              : prevPlot?.passwordZoom || '',
          execStartAt:
            extras.execStartAt !== undefined
              ? String(extras.execStartAt || '').trim()
              : prevPlot?.execStartAt || '',
          execEndAt:
            extras.execEndAt !== undefined
              ? String(extras.execEndAt || '').trim()
              : prevPlot?.execEndAt || '',
          execDate:
            extras.execDate !== undefined
              ? String(extras.execDate || '').trim()
              : prevPlot?.execDate || '',
          execStartTime:
            extras.execStartTime !== undefined
              ? String(extras.execStartTime || '').trim()
              : prevPlot?.execStartTime || '',
          execEndTime:
            extras.execEndTime !== undefined
              ? String(extras.execEndTime || '').trim()
              : prevPlot?.execEndTime || '',
          assignedAt: now,
          assignedBy: currentUser?.id || 'adm-1',
        };
      });
      setData((prev) => {
        const remaining = prev.plotting.filter(
          (p) => !(p.induksiId === induksiId && participantIds.includes(p.participantId))
        );
        return { ...prev, plotting: [...remaining, ...added] };
      });
      replacedRows.forEach((r) => {
        pushToGas('entity.delete', { sheet: 'Plotting', keyCol: 'id', keyVal: r.id });
      });
      if (added.length > 0) {
        pushToGas('entity.upsertBatch', {
          sheet: 'Plotting',
          keyCol: 'id',
          records: added.map((p) => ({
            id: p.id,
            induksi_id: p.induksiId,
            facilitator_id: p.facilitatorId,
            participant_id: p.participantId,
            nama_kelas: p.namaKelas || '',
            link_zoom: p.linkZoom || '',
            id_zoom: p.idZoom || '',
            password_zoom: p.passwordZoom || '',
            exec_start_at: p.execStartAt || '',
            exec_end_at: p.execEndAt || '',
            exec_date: p.execDate || '',
            exec_start_time: p.execStartTime || '',
            exec_end_time: p.execEndTime || '',
            is_ketua_kelas: data.ketuaKelasByInduksi?.[induksiId] === p.participantId,
            participant_folder_id: '',
            assigned_at: p.assignedAt,
            assigned_by: p.assignedBy,
          })),
        });
      }
      pushToast(`${participantIds.length} peserta berhasil diplotting & folder pribadi disiapkan.`, 'success');
    },
    [data.plotting, data.ketuaKelasByInduksi, currentUser?.id, pushToast, pushToGas]
  );

  const updatePlottingMeta = useCallback(
    (induksiId, participantId, patch = {}) => {
      const target = data.plotting.find(
        (p) => p.induksiId === induksiId && p.participantId === participantId
      );
      if (!target) {
        pushToast('Peserta belum diplotting pada sesi ini.', 'warning');
        return false;
      }
      const updated = {
        ...target,
        namaKelas:
          patch.namaKelas !== undefined ? String(patch.namaKelas || '').trim() : target.namaKelas || '',
        linkZoom:
          patch.linkZoom !== undefined ? String(patch.linkZoom || '').trim() : target.linkZoom || '',
        idZoom:
          patch.idZoom !== undefined ? String(patch.idZoom || '').trim() : target.idZoom || '',
        passwordZoom:
          patch.passwordZoom !== undefined
            ? String(patch.passwordZoom || '').trim()
            : target.passwordZoom || '',
        execStartAt:
          patch.execStartAt !== undefined
            ? String(patch.execStartAt || '').trim()
            : target.execStartAt || '',
        execEndAt:
          patch.execEndAt !== undefined
            ? String(patch.execEndAt || '').trim()
            : target.execEndAt || '',
        execDate:
          patch.execDate !== undefined ? String(patch.execDate || '').trim() : target.execDate || '',
        execStartTime:
          patch.execStartTime !== undefined
            ? String(patch.execStartTime || '').trim()
            : target.execStartTime || '',
        execEndTime:
          patch.execEndTime !== undefined
            ? String(patch.execEndTime || '').trim()
            : target.execEndTime || '',
      };
      setData((prev) => ({
        ...prev,
        plotting: prev.plotting.map((p) => (p.id === target.id ? updated : p)),
      }));
      pushToGas('entity.upsert', {
        sheet: 'Plotting',
        keyCol: 'id',
        record: {
          id: updated.id,
          induksi_id: updated.induksiId,
          facilitator_id: updated.facilitatorId,
          participant_id: updated.participantId,
          nama_kelas: updated.namaKelas || '',
          link_zoom: updated.linkZoom || '',
          id_zoom: updated.idZoom || '',
          password_zoom: updated.passwordZoom || '',
          exec_start_at: updated.execStartAt || '',
          exec_end_at: updated.execEndAt || '',
          exec_date: updated.execDate || '',
          exec_start_time: updated.execStartTime || '',
          exec_end_time: updated.execEndTime || '',
          is_ketua_kelas: data.ketuaKelasByInduksi?.[induksiId] === participantId,
          participant_folder_id: updated.participantFolderId || '',
          assigned_at: updated.assignedAt || nowWibIso(),
          assigned_by: updated.assignedBy || currentUser?.id || 'adm-1',
        },
      });
      pushToast('Informasi Kelas & Zoom peserta berhasil diperbarui.', 'success');
      return true;
    },
    [data.plotting, data.ketuaKelasByInduksi, currentUser?.id, pushToast, pushToGas]
  );

  const updateFacilitatorPlottingMeta = useCallback(
    (induksiId, facilitatorId, patch = {}) => {
      const targets = data.plotting.filter(
        (p) => p.induksiId === induksiId && p.facilitatorId === facilitatorId
      );
      if (targets.length === 0) {
        pushToast('Belum ada peserta yang diplotting pada Dosen ini.', 'warning');
        return false;
      }
      const targetIds = new Set(targets.map((t) => t.id));
      const updatedRecords = targets.map((t) => ({
        ...t,
        namaKelas:
          patch.namaKelas !== undefined ? String(patch.namaKelas || '').trim() : t.namaKelas || '',
        linkZoom:
          patch.linkZoom !== undefined ? String(patch.linkZoom || '').trim() : t.linkZoom || '',
        idZoom:
          patch.idZoom !== undefined ? String(patch.idZoom || '').trim() : t.idZoom || '',
        passwordZoom:
          patch.passwordZoom !== undefined
            ? String(patch.passwordZoom || '').trim()
            : t.passwordZoom || '',
        execStartAt:
          patch.execStartAt !== undefined
            ? String(patch.execStartAt || '').trim()
            : t.execStartAt || '',
        execEndAt:
          patch.execEndAt !== undefined
            ? String(patch.execEndAt || '').trim()
            : t.execEndAt || '',
        execDate:
          patch.execDate !== undefined ? String(patch.execDate || '').trim() : t.execDate || '',
        execStartTime:
          patch.execStartTime !== undefined
            ? String(patch.execStartTime || '').trim()
            : t.execStartTime || '',
        execEndTime:
          patch.execEndTime !== undefined
            ? String(patch.execEndTime || '').trim()
            : t.execEndTime || '',
      }));
      const updatedMap = new Map(updatedRecords.map((u) => [u.id, u]));

      setData((prev) => ({
        ...prev,
        plotting: prev.plotting.map((p) => (targetIds.has(p.id) ? updatedMap.get(p.id) : p)),
      }));

      pushToGas('entity.upsertBatch', {
        sheet: 'Plotting',
        keyCol: 'id',
        records: updatedRecords.map((updated) => ({
          id: updated.id,
          induksi_id: updated.induksiId,
          facilitator_id: updated.facilitatorId,
          participant_id: updated.participantId,
          nama_kelas: updated.namaKelas || '',
          link_zoom: updated.linkZoom || '',
          id_zoom: updated.idZoom || '',
          password_zoom: updated.passwordZoom || '',
          exec_start_at: updated.execStartAt || '',
          exec_end_at: updated.execEndAt || '',
          exec_date: updated.execDate || '',
          exec_start_time: updated.execStartTime || '',
          exec_end_time: updated.execEndTime || '',
          is_ketua_kelas: data.ketuaKelasByInduksi?.[induksiId] === updated.participantId,
          participant_folder_id: updated.participantFolderId || '',
          assigned_at: updated.assignedAt || nowWibIso(),
          assigned_by: updated.assignedBy || currentUser?.id || 'adm-1',
        })),
      });
      pushToast(
        `Kelas & Zoom untuk ${updatedRecords.length} peserta bimbingan berhasil diperbarui.`,
        'success'
      );
      return true;
    },
    [data.plotting, data.ketuaKelasByInduksi, currentUser?.id, pushToast, pushToGas]
  );

  const removePlotting = useCallback(
    (induksiId, participantId) => {
      const removed = data.plotting.filter(
        (p) => p.induksiId === induksiId && p.participantId === participantId
      );
      setData((prev) => ({
        ...prev,
        plotting: prev.plotting.filter(
          (p) => !(p.induksiId === induksiId && p.participantId === participantId)
        ),
      }));
      removed.forEach((r) => {
        pushToGas('entity.delete', { sheet: 'Plotting', keyCol: 'id', keyVal: r.id });
      });
      pushToast('Plotting peserta dihapus dari sesi ini.', 'info');
    },
    [data.plotting, pushToast, pushToGas]
  );

  const importPlottingBatch = useCallback(
    (validRows = []) => {
      if (validRows.length === 0) return;
      const now = nowWibIso();
      const pairKeys = new Set(
        validRows.map((r) => `${r.matchedInduksi.id}::${r.matchedPeserta.id}`)
      );
      const replacedRows = data.plotting.filter((p) =>
        pairKeys.has(`${p.induksiId}::${p.participantId}`)
      );
      const added = validRows.map((r) => ({
        id: `plt-${r.matchedInduksi.id}-${r.matchedPeserta.id}-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 4)}`,
        induksiId: r.matchedInduksi.id,
        facilitatorId: r.matchedFas.id,
        participantId: r.matchedPeserta.id,
        namaKelas: String(r.namaKelas || '').trim(),
        linkZoom: String(r.linkZoom || '').trim(),
        idZoom: String(r.idZoom || '').trim(),
        passwordZoom: String(r.passwordZoom || '').trim(),
        execStartAt: String(r.execStartAt || '').trim(),
        execEndAt: String(r.execEndAt || '').trim(),
        execDate: String(r.execDate || '').trim(),
        execStartTime: String(r.execStartTime || '').trim(),
        execEndTime: String(r.execEndTime || '').trim(),
        isKetuaKelas: Boolean(r.isKetuaKelas),
        assignedAt: now,
        assignedBy: currentUser?.id || 'adm-1',
      }));

      setData((prev) => {
        const remaining = prev.plotting.filter(
          (p) => !pairKeys.has(`${p.induksiId}::${p.participantId}`)
        );
        const nextKetua = { ...(prev.ketuaKelasByInduksi || {}) };
        validRows.forEach((r) => {
          if (r.isKetuaKelas) {
            nextKetua[r.matchedInduksi.id] = r.matchedPeserta.id;
          }
        });

        return {
          ...prev,
          plotting: [...remaining, ...added],
          ketuaKelasByInduksi: nextKetua,
        };
      });

      replacedRows.forEach((r) => {
        pushToGas('entity.delete', { sheet: 'Plotting', keyCol: 'id', keyVal: r.id });
      });
      if (added.length > 0) {
        pushToGas('entity.upsertBatch', {
          sheet: 'Plotting',
          keyCol: 'id',
          records: added.map((p) => ({
            id: p.id,
            induksi_id: p.induksiId,
            facilitator_id: p.facilitatorId,
            participant_id: p.participantId,
            nama_kelas: p.namaKelas || '',
            link_zoom: p.linkZoom || '',
            id_zoom: p.idZoom || '',
            password_zoom: p.passwordZoom || '',
            exec_start_at: p.execStartAt || '',
            exec_end_at: p.execEndAt || '',
            exec_date: p.execDate || '',
            exec_start_time: p.execStartTime || '',
            exec_end_time: p.execEndTime || '',
            is_ketua_kelas: p.isKetuaKelas,
            participant_folder_id: '',
            assigned_at: p.assignedAt,
            assigned_by: p.assignedBy,
          })),
        });
      }

      pushToast(
        `${validRows.length} plotting peserta berhasil diimpor dari Excel & folder pribadi disiapkan.`,
        'success'
      );
    },
    [data.plotting, currentUser?.id, pushToast, pushToGas]
  );

  const saveAssignment = useCallback(
    (assignment) => {
      const now = nowWibIso();
      const saved = {
        ...assignment,
        id: assignment.id || `asg-${Date.now()}`,
        createdAt: assignment.createdAt || now,
        updatedAt: now,
      };
      setData((prev) => {
        const exists = prev.assignments.some((a) => a.id === saved.id);
        const nextAssignments = exists
          ? prev.assignments.map((a) => (a.id === saved.id ? saved : a))
          : [saved, ...prev.assignments];
        return { ...prev, assignments: nextAssignments };
      });
      pushToGas('entity.upsert', {
        sheet: 'Assignments',
        keyCol: 'id',
        record: {
          id: saved.id,
          induksi_id: saved.induksiId || '',
          code: saved.code || '',
          title: saved.title || '',
          description: saved.description || '',
          due_at: saved.dueAt || '',
          max_score: saved.maxScore ?? 100,
          max_edits: saved.maxEdits ?? 1,
          allow_revision: saved.allowRevision !== false,
          status: saved.status || 'active',
          fields_json: JSON.stringify({
            fields: saved.fields || [],
            gradingMode: saved.gradingMode || 'per_item',
            gradingEvaluator: saved.gradingEvaluator || 'dosen',
            systemScale: saved.systemScale || null,
            autoSystemSubmitScore: saved.autoSystemSubmitScore !== false,
            displayForDosen: saved.displayForDosen || 'qualitative',
            displayForPeserta: saved.displayForPeserta || 'quantitative',
            rubricEnabled: saved.rubricEnabled !== false,
            rubric: saved.rubric || null,
          }),
          created_at: saved.createdAt,
          updated_at: saved.updatedAt,
        },
      });
      pushToast(`Penugasan "${assignment.title}" berhasil disimpan.`, 'success');
    },
    [pushToast, pushToGas]
  );

  const deleteAssignment = useCallback(
    (assignmentId) => {
      setData((prev) => ({
        ...prev,
        assignments: prev.assignments.filter((a) => a.id !== assignmentId),
      }));
      pushToGas('entity.delete', { sheet: 'Assignments', keyCol: 'id', keyVal: assignmentId });
      pushToast('Penugasan berhasil dihapus.', 'info');
    },
    [pushToast, pushToGas]
  );

  // --- ADMIN & FASILITATOR: BANK SOAL & JADWAL STUDI KASUS ---
  const saveStudiKasusPaket = useCallback(
    (paket) => {
      const saved = {
        ...paket,
        id: paket.id || `skp-${Date.now()}`,
        createdAt: paket.createdAt || nowWibIso(),
      };
      setData((prev) => {
        const list = prev.studiKasusBank || [];
        const exists = list.some((p) => p.id === saved.id);
        const next = exists
          ? list.map((p) => (p.id === saved.id ? { ...p, ...saved } : p))
          : [saved, ...list];
        return { ...prev, studiKasusBank: next };
      });
      pushToGas('entity.upsert', {
        sheet: 'StudiKasusBank',
        keyCol: 'id',
        record: {
          id: saved.id,
          code: saved.code || '',
          title: saved.title || '',
          category: saved.category || '',
          case_text: saved.caseText || '',
          min_chars: saved.minChars ?? 0,
          max_chars: saved.maxChars ?? 0,
          created_at: saved.createdAt,
        },
      });
      pushToast(`Paket Studi Kasus "${paket.title}" berhasil disimpan ke Bank Soal.`, 'success');
    },
    [pushToast, pushToGas]
  );

  const deleteStudiKasusPaket = useCallback(
    (paketId) => {
      setData((prev) => ({
        ...prev,
        studiKasusBank: (prev.studiKasusBank || []).filter((p) => p.id !== paketId),
      }));
      pushToGas('entity.delete', { sheet: 'StudiKasusBank', keyCol: 'id', keyVal: paketId });
      pushToast('Paket Studi Kasus dihapus dari Bank Soal.', 'info');
    },
    [pushToast, pushToGas]
  );

  const saveStudiKasusSchedule = useCallback(
    (schedule) => {
      if (isReadOnlyInspect) {
        pushToast('Mode Lihat Saja (Admin): tidak dapat mengubah jadwal Studi Kasus.', 'warning');
        return;
      }
      const existing = (data.studiKasusSchedules || []).find(
        (s) =>
          s.induksiId === schedule.induksiId &&
          s.facilitatorId === schedule.facilitatorId
      );
      const prevActivated = Array.isArray(existing?.activatedPaketIds)
        ? existing.activatedPaketIds
        : existing?.paketId
        ? [existing.paketId]
        : [];
      const activatedPaketIds = schedule.paketId
        ? prevActivated.includes(schedule.paketId)
          ? prevActivated
          : [...prevActivated, schedule.paketId]
        : prevActivated;
      const saved = {
        ...schedule,
        id: existing?.id || schedule.id || `sks-${Date.now()}`,
        activatedPaketIds,
        durationMinutes: Math.max(1, Number(schedule.durationMinutes) || 30),
        updatedAt: nowWibIso(),
      };
      setData((prev) => {
        const list = prev.studiKasusSchedules || [];
        const remaining = list.filter(
          (s) =>
            !(
              s.induksiId === schedule.induksiId &&
              s.facilitatorId === schedule.facilitatorId
            )
        );
        return {
          ...prev,
          studiKasusSchedules: [saved, ...remaining],
        };
      });
      pushToGas('entity.upsert', {
        sheet: 'StudiKasusSchedule',
        keyCol: 'id',
        record: {
          id: saved.id,
          induksi_id: saved.induksiId,
          facilitator_id: saved.facilitatorId,
          paket_id: saved.paketId,
          start_at: JSON.stringify(saved.activatedPaketIds),
          end_at: String(saved.durationMinutes),
          duration_minutes: saved.durationMinutes,
          updated_at: saved.updatedAt,
        },
      });
      pushToast('Paket soal & timer Studi Kasus berhasil ditetapkan untuk peserta bimbingan.', 'success');
    },
    [data.studiKasusSchedules, isReadOnlyInspect, pushToast, pushToGas]
  );

  const saveBATemplate = useCallback(
    (template, induksiId = null) => {
      // Pangkas rawHtml besar jika sudah ada sourceDocId agar selalu muat di Google Sheets Settings & Drive JSON
      const compactTpl = template?.sourceDocId
        ? { ...template, rawHtml: '' }
        : template;
      if (!induksiId) {
        setData((prev) => ({ ...prev, baTemplate: compactTpl }));
        pushToGas('settings.save', { key: 'baTemplate', value: compactTpl });
        pushToast('Master Template Berita Acara berhasil diperbarui & disimpan ke database.', 'success');
      } else {
        const prevMap = data.baTemplatesByInduksi || {};
        const compactedPrev = Object.fromEntries(
          Object.entries(prevMap).map(([k, v]) => [
            k,
            v?.sourceDocId ? { ...v, rawHtml: '' } : v,
          ])
        );
        const nextByInduksi = {
          ...compactedPrev,
          [induksiId]: { ...compactTpl, followMaster: compactTpl?.followMaster === true ? true : false },
        };
        setData((prev) => ({
          ...prev,
          baTemplatesByInduksi: nextByInduksi,
        }));
        pushToGas('settings.save', { key: 'baTemplatesByInduksi', value: nextByInduksi });
        pushToast(
          compactTpl?.followMaster === false
            ? 'Template Berita Acara khusus sesi ini berhasil disimpan ke database.'
            : 'Sesi ini diatur mengikuti Master Template Berita Acara.',
          'success'
        );
      }
    },
    [data.baTemplatesByInduksi, pushToast, pushToGas]
  );

  const toAttendanceRecord = useCallback(
    (a) => ({
      id: a.id,
      induksi_id: a.induksiId,
      participant_id: a.participantId,
      mode: a.mode || 'gps',
      status: a.status || 'hadir',
      recorded_by: a.recordedBy || a.participantId,
      lat: a.lat ?? '',
      lng: a.lng ?? '',
      accuracy_m: a.accuracyM ?? '',
      distance_m: a.distanceM ?? '',
      is_within_radius: a.isWithinRadius ?? '',
      note: a.note || '',
      recorded_at: a.recordedAt || nowWibIso(),
    }),
    []
  );

  const toSubmissionRecord = useCallback(
    (s) => {
      const itemScores = s.answers?._itemScores || {};
      const itemNotes = s.answers?._itemNotes || {};
      const dynamicSubCols = {};
      Object.keys(itemScores).forEach((key, idx) => {
        dynamicSubCols[`sub_${idx + 1}_nilai`] = itemScores[key] ?? '';
        dynamicSubCols[`sub_${idx + 1}_catatan`] = itemNotes[key] ?? '';
      });

      const filesList = Array.isArray(s.files) ? s.files : [];
      const cleanAnswers = s.answers || {};
      const urlAnswers = Object.entries(cleanAnswers)
        .filter(([k, v]) => !k.startsWith('_') && typeof v === 'string' && /^https?:\/\//i.test(v.trim()))
        .map(([, v]) => v.trim());
      const rebuiltFileLinks =
        s.fileLinks ||
        [
          ...filesList.filter((f) => f?.url).map((f, i) => `${i + 1}. ${f.name}: ${f.url}`),
          ...urlAnswers.map((u, i) => `${filesList.length + i + 1}. Link: ${u}`),
        ].join('\n');
      const rebuiltLinkAccess =
        s.linkAccessStatus ||
        (filesList.some((f) => f?.url) ? 'File Drive internal: Dapat Diakses' : '');

      return {
        id: s.id,
        assignment_id: s.assignmentId,
        induksi_id: s.induksiId,
        participant_id: s.participantId,
        answers_json: JSON.stringify(cleanAnswers),
        files_json: JSON.stringify(filesList),
        folder_url: s.folderUrl || '',
        file_links: rebuiltFileLinks,
        link_access_status: rebuiltLinkAccess,
        status: s.status || 'submitted',
        score: s.score ?? '',
        nilai_akhir: s.score ?? '',
        feedback: s.feedback || '',
        grading_history_json: JSON.stringify(s.gradingHistory || []),
        edit_count: s.editCount ?? 0,
        graded_by: s.gradedBy || '',
        graded_at: s.gradedAt || '',
        submitted_at: s.submittedAt || '',
        ...dynamicSubCols,
      };
    },
    []
  );

  // --- ATTENDANCE ACTIONS ---
  const submitGpsAttendance = useCallback(
    (record) => {
      if (isReadOnlyInspect) {
        pushToast('Mode Lihat Saja (Admin): tidak dapat mengisi absensi.', 'warning');
        return;
      }
      const replaced = data.attendance.filter(
        (a) => a.induksiId === record.induksiId && a.participantId === record.participantId
      );
      const saved = {
        ...record,
        id: replaced[0]?.id || `att-${Date.now()}`,
        mode: 'gps',
        recordedAt: nowWibIso(),
      };
      setData((prev) => {
        const filtered = prev.attendance.filter(
          (a) => !(a.induksiId === record.induksiId && a.participantId === record.participantId)
        );
        return {
          ...prev,
          attendance: [saved, ...filtered],
        };
      });
      pushToGas('entity.upsert', {
        sheet: 'Attendance',
        keyCol: 'id',
        record: toAttendanceRecord(saved),
      });
      pushToast(
        record.isWithinRadius
          ? 'Presensi berhasil tercatat (Dalam Radius).'
          : 'Presensi tercatat dengan status Di Luar Radius (menunggu verifikasi).',
        record.isWithinRadius ? 'success' : 'warning'
      );
    },
    [data.attendance, isReadOnlyInspect, pushToast, pushToGas, toAttendanceRecord]
  );

  const saveFacilitatorAttendanceBatch = useCallback(
    (induksiId, entries, recorderId) => {
      if (isReadOnlyInspect) {
        pushToast('Mode Lihat Saja (Admin): tidak dapat mengubah absensi.', 'warning');
        return;
      }
      const now = nowWibIso();
      const targetIds = new Set(entries.map((e) => e.participantId));
      const added = entries.map((e) => {
        const existing = data.attendance.find(
          (a) => a.induksiId === induksiId && a.participantId === e.participantId
        );
        return {
          id: existing?.id || `att-${induksiId}-${e.participantId}-${Date.now()}`,
          induksiId,
          participantId: e.participantId,
          mode: 'facilitator',
          status: e.status,
          recordedBy: recorderId,
          note: e.note || '',
          recordedAt: now,
        };
      });
      setData((prev) => {
        const remaining = prev.attendance.filter(
          (a) => !(a.induksiId === induksiId && targetIds.has(a.participantId))
        );
        return { ...prev, attendance: [...added, ...remaining] };
      });
      if (added.length > 0) {
        pushToGas('entity.upsertBatch', {
          sheet: 'Attendance',
          keyCol: 'id',
          records: added.map(toAttendanceRecord),
        });
      }
      pushToast('Daftar presensi peserta berhasil disimpan.', 'success');
    },
    [data.attendance, isReadOnlyInspect, pushToast, pushToGas, toAttendanceRecord]
  );

  // --- SUBMISSION & GRADING ---
  const submitAssignment = useCallback(
    async ({ assignmentId, induksiId, participantId, answers, files }) => {
      if (isReadOnlyInspect) {
        pushToast('Mode Lihat Saja (Admin): tidak dapat mengirim/mengedit tugas.', 'warning');
        return { ok: false, message: 'Mode Lihat Saja' };
      }

      const rawAnswers = answers && typeof answers === 'object' ? answers : {};
      const rawFiles = Array.isArray(files) ? files : [];
      const hasAnyAnswer = Object.entries(rawAnswers).some(([k, v]) => {
        if (k.startsWith('_')) return false;
        if (Array.isArray(v)) return v.length > 0;
        return v !== undefined && v !== null && String(v).trim() !== '';
      });
      if (!hasAnyAnswer && rawFiles.length === 0) {
        pushToast(
          'Tidak dapat mengirim tugas kosong. Harap isi jawaban atau unggah file terlebih dahulu.',
          'warning'
        );
        return { ok: false, message: 'Tugas kosong' };
      }

      const existing = data.submissions.find(
        (s) => s.assignmentId === assignmentId && s.participantId === participantId
      );
      const nextEditCount =
        existing && existing.status !== 'upload_failed'
          ? (existing.editCount ?? 0) + 1
          : existing?.editCount ?? 0;

      let finalFiles = [...rawFiles];
      let resolvedFolderUrl = existing?.folderUrl || '';
      const uploadErrors = [];

      if (getGasUrl() && finalFiles.length > 0) {
        const toUpload = finalFiles
          .map((f, idx) => ({ f, idx }))
          .filter(
            ({ f }) =>
              f?.dataUrl &&
              String(f.dataUrl).includes('base64,') &&
              !f.driveFileId
          );

        // Deteksi file baru yang tidak memiliki dataUrl (gagal dibaca browser)
        finalFiles.forEach((f, idx) => {
          if (!f?.driveFileId && !f?.url && (!f?.dataUrl || !String(f.dataUrl).includes('base64,'))) {
            uploadErrors.push(`${f?.name || `File ${idx + 1}`}: gagal membaca isi file dari perangkat`);
          }
        });

        if (toUpload.length > 0) {
          const pUser = data.users.find((u) => u.id === participantId);
          const induksiObj = data.induksiList.find((i) => i.id === induksiId);
          const plotObj = data.plotting.find(
            (p) => p.induksiId === induksiId && p.participantId === participantId
          );
          // Upload paralel 1 file per request agar tidak melewati batas ukuran payload Apps Script dan berjalan cepat
          const uploadPromises = toUpload.map(({ f, idx }) =>
            callGasApi('submission.uploadFilesBatch', {
              folder_id: plotObj?.participantFolderId || '',
              tasks_folder_id: induksiObj?.tasksFolderId || '',
              induksi_id: induksiId,
              induksi_code: induksiObj?.code || '',
              induksi_title: induksiObj?.title || '',
              participant_id: participantId,
              account_no: pUser?.accountNo || '',
              full_name: pUser?.fullName || '',
              kelas: (pUser?.kelas || '').trim() || '',
              files: [
                {
                  fieldId: f.fieldId || '',
                  file_name: f.name || 'lampiran',
                  mime_type: f.type || 'application/octet-stream',
                  base64: String(f.dataUrl).split('base64,')[1],
                },
              ],
            })
              .then((uploadRes) => ({
                idx,
                fileName: f.name || 'lampiran',
                folderUrl: uploadRes?.data?.folder_url || '',
                up: uploadRes?.ok ? uploadRes?.data?.files?.[0] : null,
                errMsg: uploadRes?.ok
                  ? uploadRes?.data?.files?.[0]?.id
                    ? ''
                    : 'Server tidak mengembalikan ID file Drive'
                  : uploadRes?.message || 'Gagal mengunggah ke Drive',
              }))
              .catch((err) => ({
                idx,
                fileName: f.name || 'lampiran',
                folderUrl: '',
                up: null,
                errMsg: err?.message || 'Koneksi terputus saat upload',
              }))
          );
          const results = await Promise.all(uploadPromises);
          results.forEach(({ idx, fileName, folderUrl, up, errMsg }) => {
            if (folderUrl && !resolvedFolderUrl) resolvedFolderUrl = folderUrl;
            if (up?.id) {
              finalFiles[idx] = {
                name: up.name || finalFiles[idx].name,
                size: up.size || finalFiles[idx].size,
                type: finalFiles[idx].type || '',
                fieldId: finalFiles[idx].fieldId || '',
                driveFileId: up.id,
                url: up.url,
                previewUrl: up.previewUrl,
              };
            } else {
              uploadErrors.push(`${fileName}: ${errMsg}`);
              finalFiles[idx] = {
                name: finalFiles[idx].name,
                size: finalFiles[idx].size,
                type: finalFiles[idx].type || '',
                fieldId: finalFiles[idx].fieldId || '',
                uploadError: errMsg,
              };
            }
          });
        }
      }

      // Pastikan tidak ada dataUrl base64 raksasa atau blob URL tersimpan ke sheet Submissions
      const sanitizedFiles = finalFiles.map((f) => {
        const clean = { ...f };
        delete clean.dataUrl;
        if (clean.previewUrl && String(clean.previewUrl).startsWith('blob:')) {
          delete clean.previewUrl;
        }
        return clean;
      });

      // Hapus file lama di Drive jika peserta mengganti/menghapus file saat edit (hanya jika upload baru sukses)
      if (uploadErrors.length === 0 && getGasUrl() && existing?.files?.length) {
        const keptIds = new Set(sanitizedFiles.map((f) => f.driveFileId).filter(Boolean));
        const removedIds = existing.files
          .map((f) => f.driveFileId)
          .filter((id) => id && !keptIds.has(id));
        if (removedIds.length > 0) {
          callGasApi('drive.trashFiles', { file_ids: removedIds }).catch(() => {});
        }
      }

      // Kumpulkan link URL yang diinput peserta & cek keterbacaan aksesnya
      const cleanAnswers = { ...rawAnswers };
      delete cleanAnswers._revisionDueAt;
      const urlEntries = Object.entries(cleanAnswers)
        .filter(([k, v]) => !k.startsWith('_') && typeof v === 'string' && /^https?:\/\//i.test(v.trim()))
        .map(([k, v]) => ({ fieldId: k, url: v.trim() }));

      let linkAccessStatus = '';
      if (uploadErrors.length > 0) {
        linkAccessStatus = `GAGAL UPLOAD: ${uploadErrors.join('; ')}`;
      } else if (getGasUrl() && urlEntries.length > 0) {
        try {
          const chk = await callGasApi('submission.checkLinks', {
            urls: urlEntries.map((u) => u.url),
          });
          if (chk?.ok && Array.isArray(chk?.data?.results)) {
            const accessMap = {};
            const summaryLines = [];
            chk.data.results.forEach((r, idx) => {
              accessMap[r.url] = { accessible: r.accessible, label: r.label };
              summaryLines.push(`${idx + 1}. ${r.url} -> ${r.label}`);
            });
            cleanAnswers._linkAccess = accessMap;
            linkAccessStatus = summaryLines.join('\n');
          }
        } catch {
          // ignore
        }
      } else if (sanitizedFiles.some((f) => f.url)) {
        linkAccessStatus = 'File Drive internal: Dapat Diakses';
      }

      const fileLinkLines = [
        ...sanitizedFiles
          .filter((f) => f.url)
          .map((f, i) => `${i + 1}. ${f.name}: ${f.url}`),
        ...sanitizedFiles
          .filter((f) => !f.url && f.uploadError)
          .map((f, i) => `${i + 1}. [GAGAL UPLOAD] ${f.name}: ${f.uploadError}`),
        ...urlEntries.map((u, i) => `${sanitizedFiles.length + i + 1}. Link: ${u.url}`),
      ].join('\n');

      const targetAsg = data.assignments.find((a) => a.id === assignmentId);
      const hasStudiKasusField = (targetAsg?.fields || []).some(
        (f) => f.type === 'studi_kasus'
      );
      const stuPlot = data.plotting.find(
        (p) => p.induksiId === induksiId && p.participantId === participantId
      );
      const skSched = hasStudiKasusField
        ? (data.studiKasusSchedules || []).find(
            (sc) => sc.induksiId === induksiId && sc.facilitatorId === stuPlot?.facilitatorId
          )
        : null;
      const activePaketId = skSched?.paketId || '';
      const activatedPaketIds = Array.isArray(skSched?.activatedPaketIds)
        ? skSched.activatedPaketIds
        : activePaketId
        ? [activePaketId]
        : [];

      const isAutoSystemGrade =
        uploadErrors.length === 0 &&
        targetAsg?.gradingEvaluator === 'system' &&
        targetAsg?.autoSystemSubmitScore !== false;
      const systemPassScore = (() => {
        const sc = Array.isArray(targetAsg?.systemScale) ? targetAsg.systemScale : [];
        if (sc.length === 0) return targetAsg?.maxScore ?? 100;
        return Math.max(...sc.map((x) => Number(x.quantitative || 0)));
      })();

      if (hasStudiKasusField && activePaketId) {
        const prevPaketAnswers = existing?.answers?._paketAnswers || {};
        const prevPaketScores = existing?.answers?._paketScores || {};
        const skPromptVals = {};
        ['sk_masalah', 'sk_upaya', 'sk_hasil', 'sk_refleksi'].forEach((k) => {
          if (cleanAnswers[k] !== undefined) skPromptVals[k] = cleanAnswers[k];
        });
        cleanAnswers._paketAnswers = {
          ...prevPaketAnswers,
          [activePaketId]: skPromptVals,
        };
        if (isAutoSystemGrade) {
          cleanAnswers._paketScores = {
            ...prevPaketScores,
            [activePaketId]: systemPassScore,
          };
        } else if (Object.keys(prevPaketScores).length > 0) {
          cleanAnswers._paketScores = prevPaketScores;
        }
      }

      let computedSystemScore = systemPassScore;
      if (isAutoSystemGrade && hasStudiKasusField && activatedPaketIds.length > 0) {
        const pScores = cleanAnswers._paketScores || {};
        const total = activatedPaketIds.reduce(
          (acc, pid) => acc + (pScores[pid] !== undefined ? Number(pScores[pid]) : 0),
          0
        );
        computedSystemScore = Math.round((total / activatedPaketIds.length) * 10) / 10;
      }

      const nextStatus =
        uploadErrors.length > 0
          ? 'upload_failed'
          : isAutoSystemGrade
          ? 'graded'
          : 'submitted';
      const nextSub = {
        id: existing?.id || `sub-${assignmentId}-${participantId}`,
        assignmentId,
        induksiId,
        participantId,
        answers: cleanAnswers,
        files: sanitizedFiles,
        folderUrl: resolvedFolderUrl,
        fileLinks: fileLinkLines,
        linkAccessStatus,
        revisionDueAt: '',
        status: nextStatus,
        score: isAutoSystemGrade ? computedSystemScore : existing?.score ?? null,
        feedback: isAutoSystemGrade
          ? existing?.feedback || 'Dinilai otomatis oleh sistem (Sudah Mengumpulkan)'
          : existing?.feedback || '',
        gradedBy: isAutoSystemGrade ? 'system' : existing?.gradedBy || null,
        gradedAt: isAutoSystemGrade ? nowWibIso() : existing?.gradedAt || null,
        gradingHistory: existing?.gradingHistory || [],
        editCount: nextEditCount,
        submittedAt: nowWibIso(),
      };

      setData((prev) => {
        const remaining = prev.submissions.filter(
          (s) => !(s.assignmentId === assignmentId && s.participantId === participantId)
        );
        return { ...prev, submissions: [nextSub, ...remaining] };
      });

      if (getGasUrl()) {
        try {
          const upsertRes = await callGasApi('entity.upsert', {
            sheet: 'Submissions',
            keyCol: 'id',
            record: toSubmissionRecord(nextSub),
          });
          if (!upsertRes?.ok) {
            pushToast(
              `Gagal menyimpan tugas ke server: ${upsertRes?.message || 'Cek koneksi internet'}. Silakan kirim ulang.`,
              'warning'
            );
            return { ok: false, message: upsertRes?.message || 'Gagal simpan server' };
          }
        } catch (err) {
          pushToast(
            `Koneksi ke server terputus saat menyimpan tugas: ${err?.message || 'Network error'}. Silakan kirim ulang.`,
            'warning'
          );
          return { ok: false, message: err?.message || 'Network error' };
        }
      }

      if (uploadErrors.length > 0) {
        pushToast(
          `Upload file gagal (${uploadErrors.join('; ')}). Status tercatat Gagal Upload — silakan perbaiki dan kirim ulang.`,
          'warning'
        );
        return { ok: false, message: uploadErrors.join('; ') };
      }

      pushToast('Tugas berhasil dikumpulkan (WIB) & masuk ke folder Google Drive Anda.', 'success');
      return { ok: true, submission: nextSub };
    },
    [data.submissions, data.users, data.induksiList, data.plotting, data.assignments, data.studiKasusSchedules, isReadOnlyInspect, pushToast, toSubmissionRecord]
  );

  const gradeSubmission = useCallback(
    ({
      submissionId,
      assignmentId,
      induksiId,
      participantId,
      score,
      status,
      feedback,
      gradedBy,
      itemScores,
      itemNotes,
      paketScores,
      revisionDueAt,
    }) => {
      if (isReadOnlyInspect) {
        pushToast('Mode Lihat Saja (Admin): tidak dapat menyimpan penilaian.', 'warning');
        return;
      }
      const numericScore = score === '' || score === null ? null : Number(score);
      const effectiveStatus =
        numericScore !== null && !Number.isNaN(numericScore) && status === 'revision'
          ? 'graded'
          : status;
      const cleanRevDue =
        effectiveStatus === 'revision' && revisionDueAt ? String(revisionDueAt).trim() : '';
      const now = nowWibIso();
      const existing = data.submissions.find(
        (s) =>
          (submissionId && s.id === submissionId) ||
          (s.assignmentId === assignmentId && s.participantId === participantId)
      );

      let savedSub;
      if (existing) {
        const prevHist = Array.isArray(existing.gradingHistory)
          ? existing.gradingHistory
          : existing.score !== null && existing.score !== undefined
          ? [
              {
                attempt: 1,
                score: existing.score,
                feedback: existing.feedback || '',
                gradedAt: existing.gradedAt || now,
              },
            ]
          : [];
        const nextHist = [
          ...prevHist,
          {
            attempt: prevHist.length + 1,
            score: numericScore,
            feedback,
            gradedAt: now,
          },
        ];
        const mergedAnswers = {
          ...(existing.answers || {}),
          ...(itemScores ? { _itemScores: itemScores } : {}),
          ...(itemNotes ? { _itemNotes: itemNotes } : {}),
          ...(paketScores ? { _paketScores: { ...(existing.answers?._paketScores || {}), ...paketScores } } : {}),
        };
        if (cleanRevDue) mergedAnswers._revisionDueAt = cleanRevDue;
        else delete mergedAnswers._revisionDueAt;

        savedSub = {
          ...existing,
          answers: mergedAnswers,
          score: numericScore,
          status: effectiveStatus,
          revisionDueAt: cleanRevDue,
          feedback,
          gradedBy,
          gradedAt: now,
          gradingHistory: nextHist,
        };
        setData((prev) => ({
          ...prev,
          submissions: [
            savedSub,
            ...prev.submissions.filter(
              (s) =>
                s.id !== existing.id &&
                !(s.assignmentId === assignmentId && s.participantId === participantId)
            ),
          ],
        }));
      } else {
        const newAnswers = {
          ...(itemScores ? { _itemScores: itemScores } : {}),
          ...(itemNotes ? { _itemNotes: itemNotes } : {}),
          ...(paketScores ? { _paketScores: paketScores } : {}),
        };
        if (cleanRevDue) newAnswers._revisionDueAt = cleanRevDue;
        savedSub = {
          id: `sub-${assignmentId}-${participantId}`,
          assignmentId,
          induksiId,
          participantId,
          answers: newAnswers,
          files: [],
          status: effectiveStatus,
          revisionDueAt: cleanRevDue,
          score: numericScore,
          feedback,
          gradedBy,
          gradedAt: now,
          submittedAt: null,
          editCount: 0,
          gradingHistory: [
            {
              attempt: 1,
              score: numericScore,
              feedback,
              gradedAt: now,
            },
          ],
        };
        setData((prev) => ({
          ...prev,
          submissions: [savedSub, ...prev.submissions],
        }));
      }

      pushToGas('entity.upsert', {
        sheet: 'Submissions',
        keyCol: 'id',
        record: toSubmissionRecord(savedSub),
      });
      pushToast('Penilaian tugas berhasil disimpan.', 'success');
    },
    [data.submissions, isReadOnlyInspect, pushToast, pushToGas, toSubmissionRecord]
  );

  const gradeSubmissionsBatch = useCallback(
    (entries = [], gradedBy) => {
      if (isReadOnlyInspect) {
        pushToast('Mode Lihat Saja (Admin): tidak dapat mengimpor penilaian.', 'warning');
        return 0;
      }
      if (entries.length === 0) return 0;
      const now = nowWibIso();
      const nextSubs = [...data.submissions];
      const changedSubs = [];

      entries.forEach((entry) => {
        const isRevision = entry.status === 'revision';
        const numericScore =
          entry.score === '' || entry.score === null || entry.score === undefined
            ? null
            : Number(entry.score);
        if (!isRevision && (numericScore === null || Number.isNaN(numericScore))) return;
        const cleanRevDue =
          isRevision && entry.revisionDueAt ? String(entry.revisionDueAt).trim() : '';

        const idx = nextSubs.findIndex(
          (s) => s.assignmentId === entry.assignmentId && s.participantId === entry.participantId
        );
        if (idx >= 0) {
          const existing = nextSubs[idx];
          const prevHist = Array.isArray(existing.gradingHistory) ? existing.gradingHistory : [];
          const nextAnswers = {
            ...(existing.answers || {}),
            ...(entry.itemScores ? { _itemScores: entry.itemScores } : {}),
            ...(entry.itemNotes ? { _itemNotes: entry.itemNotes } : {}),
          };
          if (cleanRevDue) nextAnswers._revisionDueAt = cleanRevDue;
          else delete nextAnswers._revisionDueAt;
          const updated = {
            ...existing,
            answers: nextAnswers,
            revisionDueAt: cleanRevDue,
            score: numericScore,
            status: entry.status || 'graded',
            feedback:
              entry.feedback !== undefined ? entry.feedback : existing.feedback ?? '',
            gradedBy,
            gradedAt: now,
            gradingHistory: [
              ...prevHist,
              {
                attempt: prevHist.length + 1,
                score: numericScore,
                feedback: entry.feedback || '',
                gradedAt: now,
              },
            ],
          };
          nextSubs[idx] = updated;
          changedSubs.push(updated);
        } else {
          const newAnswers = {
            ...(entry.itemScores ? { _itemScores: entry.itemScores } : {}),
            ...(entry.itemNotes ? { _itemNotes: entry.itemNotes } : {}),
            ...(cleanRevDue ? { _revisionDueAt: cleanRevDue } : {}),
          };
          const created = {
            id: `sub-${entry.assignmentId}-${entry.participantId}-${Date.now()}-${Math.random()
              .toString(36)
              .slice(2, 4)}`,
            assignmentId: entry.assignmentId,
            induksiId: entry.induksiId,
            participantId: entry.participantId,
            answers: newAnswers,
            revisionDueAt: cleanRevDue,
            files: [],
            status: entry.status || 'graded',
            score: numericScore,
            feedback: entry.feedback || '',
            gradedBy,
            gradedAt: now,
            submittedAt: null,
            editCount: 0,
            gradingHistory: [
              { attempt: 1, score: numericScore, feedback: entry.feedback || '', gradedAt: now },
            ],
          };
          nextSubs.unshift(created);
          changedSubs.push(created);
        }
      });

      setData((prev) => ({ ...prev, submissions: nextSubs }));
      if (changedSubs.length > 0) {
        pushToGas('entity.upsertBatch', {
          sheet: 'Submissions',
          keyCol: 'id',
          records: changedSubs.map(toSubmissionRecord),
        });
      }
      pushToast(`${changedSubs.length} nilai peserta berhasil diimpor dari Excel.`, 'success');
      return changedSubs.length;
    },
    [data.submissions, isReadOnlyInspect, pushToast, pushToGas, toSubmissionRecord]
  );

  // --- BERITA ACARA + AUTO EMAIL NOTIFICATION TO DOSEN ---
  const generateBeritaAcara = useCallback(
    (baPayload) => {
      if (isReadOnlyInspect) {
        pushToast('Mode Lihat Saja (Admin): tidak dapat menerbitkan Berita Acara.', 'warning');
        return null;
      }
      if (currentUser?.role !== 'admin') {
        const alreadySent = data.beritaAcara.some(
          (b) =>
            b.induksiId === baPayload.induksiId &&
            (b.facilitatorId === baPayload.facilitatorId ||
              (baPayload.createdById && b.createdById === baPayload.createdById))
        );
        if (alreadySent) {
          pushToast(
            'Berita Acara untuk sesi ini sudah diterbitkan & dikirim ke email. Tidak dapat membuat ulang.',
            'warning'
          );
          return null;
        }
      }
      const now = nowWibIso();
      const saved = {
        ...baPayload,
        id: baPayload.id || `ba-${Date.now()}`,
        signedAt: now,
        status: 'published',
      };

      setData((prev) => {
        const remaining = prev.beritaAcara.filter((b) => b.id !== saved.id);
        // Cari fasilitator yang bersangkutan (pengirim BA atau fasilitator kelompok pada sesi tersebut)
        let fasUser = prev.users.find(
          (u) => u.id === (saved.facilitatorId || saved.autoSnapshot?.facilitatorId)
        );
        if (!fasUser && saved.autoSnapshot?.facilitatorName) {
          fasUser = prev.users.find(
            (u) => u.role === 'fasilitator' && u.fullName === saved.autoSnapshot.facilitatorName
          );
        }
        const recipientEmail =
          fasUser?.email || saved.autoSnapshot?.facilitatorEmail || '';
        const recipientName =
          fasUser?.fullName || saved.autoSnapshot?.facilitatorName || 'Fasilitator';

        const emailLog = {
          id: `mail-${Date.now()}`,
          baId: saved.id,
          docNumber: saved.docNumber,
          induksiId: saved.induksiId,
          induksiCode: saved.autoSnapshot?.induksiCode || '-',
          recipientId: fasUser?.id || null,
          recipientName,
          recipientEmail: recipientEmail || '(email fasilitator belum diisi)',
          subject: `[Web Induksi] Berita Acara Terbit — ${saved.autoSnapshot?.induksiCode || ''} (${saved.docNumber})`,
          reporterRole: saved.reporterRole || 'Dosen',
          reporterName: saved.autoSnapshot?.reporterName || '-',
          sentAt: now,
          status: recipientEmail ? 'sent' : 'no_email',
        };

        // Jika backend GAS terhubung, kirim email asli ke email Dosen yang bersangkutan
        if (getGasUrl() && recipientEmail) {
          const origin = typeof window !== 'undefined' ? window.location.origin : '';
          const rawBaseVerify = prev.siteSettings?.verificationBaseUrl?.trim() || '';
          const baseVerify = rawBaseVerify
            ? `${rawBaseVerify.replace(/\/$/, '')}${
                rawBaseVerify.includes('verify=')
                  ? rawBaseVerify.endsWith('=')
                    ? ''
                    : '&verify='
                  : rawBaseVerify.includes('?')
                  ? '&verify='
                  : '/?verify='
              }`
            : `${origin}/?verify=`;
          const verifyUrl = `${baseVerify}${encodeURIComponent(saved.docNumber || '')}`;
          callGasApi('ba.sendEmailNotification', {
            ba_id: saved.id,
            induksi_id: saved.induksiId,
            kelas_name: saved.autoSnapshot?.kelasName || '',
            existing_pdf_file_id: saved.driveFileId || '',
            temp_preview_ids: saved.tempPreviewIds || [],
            recipient_email: recipientEmail,
            recipient_name: recipientName,
            doc_number: saved.docNumber,
            induksi_code: saved.autoSnapshot?.induksiCode || '',
            induksi_title: saved.autoSnapshot?.induksiTitle || '',
            hari_tanggal: saved.autoSnapshot?.hariTanggal || '',
            waktu: saved.autoSnapshot?.execTime || '',
            durasi: saved.autoSnapshot?.execDuration || '',
            bidang_studi: saved.autoSnapshot?.bidangStudi || '-',
            hadir: saved.autoSnapshot?.hadir ?? 0,
            total_peserta: saved.autoSnapshot?.totalPeserta ?? 0,
            task_folder_url: saved.autoSnapshot?.taskFolderUrl || '',
            recording_folder_url: saved.autoSnapshot?.recordingFolderUrl || '',
            template_doc_id: saved.templateSnapshot?.sourceDocId || '',
            ba_folder_id: saved.autoSnapshot?.baFolderId || '',
            replacements: saved.replacements || {},
            signature_base64: saved.facilitatorSignature || '',
            sig_width_px: saved.signatureConfig?.widthPx || 160,
            sig_height_px: saved.signatureConfig?.heightPx || 72,
            behind_text: saved.signatureConfig?.behindText !== false,
            sig_align: saved.signatureConfig?.align || 'center',
            sig_offset_x: saved.signatureConfig?.offsetX || 0,
            sig_offset_y: saved.signatureConfig?.offsetY || 0,
            verification_url: verifyUrl,
            peserta_rows: saved.autoSnapshot?.pesertaRows || [],
            task_rows: saved.autoSnapshot?.taskRows || [],
            documentation_images: saved.documentationImages || [],
          })
            .then((mailRes) => {
              const pdfFileId = mailRes?.data?.pdf_file_id;
              const pdfUrl = mailRes?.data?.pdf_url;
              if (pdfFileId || pdfUrl) {
                setData((cur) => ({
                  ...cur,
                  beritaAcara: cur.beritaAcara.map((b) =>
                    b.id === saved.id
                      ? {
                          ...b,
                          driveFileId: pdfFileId || b.driveFileId || '',
                          driveUrl:
                            (pdfFileId
                              ? `https://drive.google.com/uc?export=download&id=${pdfFileId}`
                              : pdfUrl) || b.driveUrl || '',
                        }
                      : b
                  ),
                }));
              }
            })
            .catch(() => {
              // Abaikan error jaringan agar penyimpanan lokal tetap aman
            });
        }

        return {
          ...prev,
          beritaAcara: [saved, ...remaining],
          emailOutbox: [emailLog, ...(prev.emailOutbox || [])],
        };
      });

      let snapStr = JSON.stringify(saved.autoSnapshot || {});
      if (snapStr.length > 45000) {
        const compactSnap = {
          ...(saved.autoSnapshot || {}),
          pesertaRows: [],
          taskRows: [],
          rekapRows: [],
        };
        snapStr = JSON.stringify(compactSnap);
      }

      pushToGas('entity.upsert', {
        sheet: 'BeritaAcara',
        keyCol: 'id',
        record: {
          id: saved.id,
          template_id: saved.templateId || '',
          induksi_id: saved.induksiId,
          facilitator_id: saved.facilitatorId || '',
          doc_number: saved.docNumber || '',
          autofill_snapshot_json: snapStr,
          manual_fields_json: JSON.stringify(saved.manualFields || {}),
          status: saved.status || 'published',
          drive_file_id: saved.driveFileId || '',
          drive_url: saved.driveUrl || '',
          signed_at: saved.signedAt,
        },
      });

      pushToast(
        'Berita Acara terbit, diarsipkan ke Drive & notifikasi dikirim ke email Dosen.',
        'success'
      );
      return saved;
    },
    [isReadOnlyInspect, pushToast, pushToGas]
  );

  const value = {
    data,
    currentUser,
    isReadOnlyInspect,
    syncingDb,
    syncFromDatabase,
    toasts,
    pushToast,
    dismissToast,
    login,
    switchDemoUser,
    inspectUserAsAdmin,
    exitAdminInspect,
    logout,
    lastBackupAt,
    exportBackupJson,
    restoreBackupJson,
    resetDemoData,
    saveUserAccount,
    toggleUserActive,
    deleteUserAccount,
    importFacilitatorsBatch,
    importParticipantsBatch,
    updateSiteSettings,
    fixateSessionData,
    unfixateSessionData,
    setKetuaKelas,
    saveInduksi,
    updateInduksiPatch,
    syncDriveFoldersForInduksi,
    assignPlotting,
    updatePlottingMeta,
    updateFacilitatorPlottingMeta,
    removePlotting,
    importPlottingBatch,
    saveAssignment,
    deleteAssignment,
    saveStudiKasusPaket,
    deleteStudiKasusPaket,
    saveStudiKasusSchedule,
    saveBATemplate,
    submitGpsAttendance,
    saveFacilitatorAttendanceBatch,
    submitAssignment,
    gradeSubmission,
    gradeSubmissionsBatch,
    generateBeritaAcara,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

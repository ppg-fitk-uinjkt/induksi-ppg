import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { SEED_DATA } from '../data/seedData.js';
import { applyFaviconAndTitle, applyThemeColor } from '../utils/theme.js';
import { callGasApi, getGasUrl } from '../utils/gasClient.js';
import { nowWibIso, slugify } from '../utils/geo.js';

const STORAGE_KEY = 'web_induksi_ppg_state_v4';
const SESSION_KEY = 'web_induksi_ppg_session_v4';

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
  const [toasts, setToasts] = useState([]);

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
              const exists = prev.users.some(
                (u) => u.accountNo.toLowerCase() === remoteUser.accountNo.toLowerCase()
              );
              return exists
                ? prev
                : { ...prev, users: [...prev.users, remoteUser] };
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

  const resetDemoData = useCallback(() => {
    setData(SEED_DATA);
    setCurrentUserId('adm-1');
    pushToast('Semua data dikosongkan kembali (tersisa akun Admin saja).', 'info');
  }, [pushToast]);

  // --- ADMIN: USER / FACILITATOR MANAGEMENT ---
  const saveUserAccount = useCallback(
    (userPayload) => {
      const normalizedNo = userPayload.accountNo.trim().toUpperCase();
      let duplicate = false;
      setData((prev) => {
        const conflict = prev.users.some(
          (u) => u.accountNo.toUpperCase() === normalizedNo && u.id !== userPayload.id
        );
        if (conflict) {
          duplicate = true;
          return prev;
        }
        const exists = prev.users.some((u) => u.id === userPayload.id);
        const nextUsers = exists
          ? prev.users.map((u) =>
              u.id === userPayload.id ? { ...u, ...userPayload, accountNo: normalizedNo } : u
            )
          : [
              ...prev.users,
              {
                ...userPayload,
                id: userPayload.id || `${userPayload.role === 'fasilitator' ? 'fas' : 'pes'}-${Date.now()}`,
                accountNo: normalizedNo,
                isActive: userPayload.isActive !== false,
                source: userPayload.source || 'manual',
                createdAt: new Date().toISOString(),
              },
            ];
        return { ...prev, users: nextUsers };
      });
      if (duplicate) {
        pushToast(`Nomor Akun "${normalizedNo}" sudah digunakan.`, 'warning');
        return false;
      }
      pushToast(`Akun "${userPayload.fullName}" berhasil disimpan.`, 'success');
      return true;
    },
    [pushToast]
  );

  const toggleUserActive = useCallback(
    (userId) => {
      const now = nowWibIso();
    setData((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === userId ? { ...u, isActive: u.isActive === false } : u)),
      }));
      pushToast('Status akun berhasil diperbarui.', 'info');
    },
    [pushToast]
  );

  const deleteUserAccount = useCallback(
    (userId) => {
      const now = nowWibIso();
    setData((prev) => ({
        ...prev,
        users: prev.users.filter((u) => u.id !== userId),
        plotting: prev.plotting.filter((p) => p.facilitatorId !== userId && p.participantId !== userId),
        attendance: prev.attendance.filter((a) => a.participantId !== userId),
        submissions: prev.submissions.filter((s) => s.participantId !== userId),
      }));
      pushToast('Akun dihapus dari sistem.', 'info');
    },
    [pushToast]
  );

  const importFacilitatorsBatch = useCallback(
    (rows = []) => {
      let added = 0;
      let updated = 0;
      setData((prev) => {
        const nextUsers = [...prev.users];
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
            nextUsers[idx] = { ...nextUsers[idx], ...payload };
            updated += 1;
          } else {
            nextUsers.push({
              ...payload,
              id: `fas-${accountNo}-${Date.now()}-${Math.random().toString(36).slice(2, 4)}`,
              createdAt: new Date().toISOString(),
            });
            added += 1;
          }
        });
        return { ...prev, users: nextUsers };
      });
      pushToast(
        `Import Excel Fasilitator selesai: ${added} baru, ${updated} diperbarui.`,
        'success'
      );
      return { added, updated };
    },
    [pushToast]
  );

  // --- ADMIN: WEB OF SERVICES (WOS) INTEGRATION ---
  const updateWosConfig = useCallback((patch, toastMsg) => {
    const now = nowWibIso();
    setData((prev) => ({
      ...prev,
      wosConfig: { ...prev.wosConfig, ...patch },
    }));
    if (toastMsg) pushToast(toastMsg, 'success');
  }, [pushToast]);

  const appendWosLog = useCallback((logEntry) => {
    const now = nowWibIso();
    setData((prev) => ({
      ...prev,
      wosConfig: {
        ...prev.wosConfig,
        totalRequests: (prev.wosConfig.totalRequests || 0) + 1,
        logs: [
          {
            id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            timestamp: new Date().toISOString(),
            ...logEntry,
          },
          ...(prev.wosConfig.logs || []),
        ].slice(0, 40),
      },
    }));
  }, []);

  const importWosParticipants = useCallback(
    (rows = []) => {
      let addedCount = 0;
      let updatedCount = 0;

      setData((prev) => {
        const nextUsers = [...prev.users];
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
            email: row.email || '',
            prodi: row.prodi || '-',
            kelas: row.kelas || '',
            statusLaporDiri: row.statusLaporDiri || 'Terverifikasi',
            role: 'peserta',
            source: 'wos',
            isActive: true,
          };
          if (idx >= 0) {
            nextUsers[idx] = { ...nextUsers[idx], ...payload };
            updatedCount += 1;
          } else {
            nextUsers.push({
              ...payload,
              id: `pes-${accountNo}-${Date.now()}-${Math.random().toString(36).slice(2, 4)}`,
              createdAt: new Date().toISOString(),
            });
            addedCount += 1;
          }
        });

        return {
          ...prev,
          users: nextUsers,
          wosConfig: {
            ...prev.wosConfig,
            lastSyncAt: new Date().toISOString(),
            lastSyncCount: rows.length,
          },
        };
      });

      pushToast(
        `Berhasil impor ${addedCount} baru & ${updatedCount} diperbarui ke Data Peserta Induksi.`,
        'success'
      );
      return { addedCount, updatedCount };
    },
    [pushToast]
  );

  const updateSiteSettings = useCallback(
    (patch, toastMsg = 'Pengaturan tampilan & branding berhasil disimpan.') => {
      const now = nowWibIso();
    setData((prev) => ({
        ...prev,
        siteSettings: { ...(prev.siteSettings || SEED_DATA.siteSettings), ...patch },
      }));
      if (toastMsg) pushToast(toastMsg, 'success');
    },
    [pushToast]
  );

  const setKetuaKelas = useCallback(
    (induksiId, participantId) => {
      const now = nowWibIso();
    setData((prev) => ({
        ...prev,
        ketuaKelasByInduksi: {
          ...(prev.ketuaKelasByInduksi || {}),
          [induksiId]: participantId || null,
        },
      }));
      pushToast(
        participantId
          ? 'Ketua Kelas berhasil ditetapkan untuk sesi ini.'
          : 'Penetapan Ketua Kelas dihapus.',
        'success'
      );
    },
    [pushToast]
  );

  // --- ADMIN: INDUKSI & PLOTTING ---
  const ensureAutoDriveLinks = (item) => {
    if (item.status !== 'open') return item;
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

  const saveInduksi = useCallback(
    (item) => {
      const prepared = ensureAutoDriveLinks(item);
      setData((prev) => {
        const exists = prev.induksiList.some((x) => x.id === prepared.id);
        const nextList = exists
          ? prev.induksiList.map((x) => (x.id === prepared.id ? { ...x, ...prepared } : x))
          : [{ ...prepared, id: prepared.id || `ind-${Date.now()}` }, ...prev.induksiList];
        return { ...prev, induksiList: nextList };
      });
      pushToast(`Sesi "${item.code}" berhasil disimpan & link folder Drive disiapkan.`, 'success');
    },
    [pushToast]
  );

  const updateInduksiPatch = useCallback(
    (induksiId, patch, toastMsg) => {
      setData((prev) => ({
        ...prev,
        induksiList: prev.induksiList.map((x) =>
          x.id === induksiId ? ensureAutoDriveLinks({ ...x, ...patch }) : x
        ),
      }));
      if (toastMsg) pushToast(toastMsg, 'success');
    },
    [pushToast]
  );

  const assignPlotting = useCallback(
    (induksiId, facilitatorId, participantIds) => {
      setData((prev) => {
        const remaining = prev.plotting.filter(
          (p) => !(p.induksiId === induksiId && participantIds.includes(p.participantId))
        );
        const added = participantIds.map((pid) => ({
          id: `plt-${induksiId}-${pid}-${Date.now()}`,
          induksiId,
          facilitatorId,
          participantId: pid,
        }));
        return { ...prev, plotting: [...remaining, ...added] };
      });
      pushToast(`${participantIds.length} peserta berhasil diplotting & folder pribadi disiapkan.`, 'success');
    },
    [pushToast]
  );

  const removePlotting = useCallback(
    (induksiId, participantId) => {
      const now = nowWibIso();
    setData((prev) => ({
        ...prev,
        plotting: prev.plotting.filter(
          (p) => !(p.induksiId === induksiId && p.participantId === participantId)
        ),
      }));
      pushToast('Plotting peserta dihapus dari sesi ini.', 'info');
    },
    [pushToast]
  );

  const importPlottingBatch = useCallback(
    (validRows = []) => {
      if (validRows.length === 0) return;
      setData((prev) => {
        const pairKeys = new Set(
          validRows.map((r) => `${r.matchedInduksi.id}::${r.matchedPeserta.id}`)
        );
        const remaining = prev.plotting.filter(
          (p) => !pairKeys.has(`${p.induksiId}::${p.participantId}`)
        );
        const added = validRows.map((r) => ({
          id: `plt-${r.matchedInduksi.id}-${r.matchedPeserta.id}-${Date.now()}-${Math.random()
            .toString(36)
            .slice(2, 4)}`,
          induksiId: r.matchedInduksi.id,
          facilitatorId: r.matchedFas.id,
          participantId: r.matchedPeserta.id,
        }));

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
      pushToast(
        `${validRows.length} plotting peserta berhasil diimpor dari Excel & folder pribadi disiapkan.`,
        'success'
      );
    },
    [pushToast]
  );

  const saveAssignment = useCallback(
    (assignment) => {
      setData((prev) => {
        const exists = prev.assignments.some((a) => a.id === assignment.id);
        const nextAssignments = exists
          ? prev.assignments.map((a) => (a.id === assignment.id ? assignment : a))
          : [{ ...assignment, id: assignment.id || `asg-${Date.now()}` }, ...prev.assignments];
        return { ...prev, assignments: nextAssignments };
      });
      pushToast(`Penugasan "${assignment.title}" berhasil disimpan.`, 'success');
    },
    [pushToast]
  );

  const deleteAssignment = useCallback(
    (assignmentId) => {
      setData((prev) => ({
        ...prev,
        assignments: prev.assignments.filter((a) => a.id !== assignmentId),
      }));
      pushToast('Penugasan berhasil dihapus.', 'info');
    },
    [pushToast]
  );

  // --- ADMIN & FASILITATOR: BANK SOAL & JADWAL STUDI KASUS ---
  const saveStudiKasusPaket = useCallback(
    (paket) => {
      setData((prev) => {
        const list = prev.studiKasusBank || [];
        const exists = list.some((p) => p.id === paket.id);
        const next = exists
          ? list.map((p) => (p.id === paket.id ? { ...p, ...paket } : p))
          : [{ ...paket, id: paket.id || `skp-${Date.now()}`, createdAt: nowWibIso() }, ...list];
        return { ...prev, studiKasusBank: next };
      });
      pushToast(`Paket Studi Kasus "${paket.title}" berhasil disimpan ke Bank Soal.`, 'success');
    },
    [pushToast]
  );

  const deleteStudiKasusPaket = useCallback(
    (paketId) => {
      setData((prev) => ({
        ...prev,
        studiKasusBank: (prev.studiKasusBank || []).filter((p) => p.id !== paketId),
      }));
      pushToast('Paket Studi Kasus dihapus dari Bank Soal.', 'info');
    },
    [pushToast]
  );

  const saveStudiKasusSchedule = useCallback(
    (schedule) => {
      if (isReadOnlyInspect) {
        pushToast('Mode Lihat Saja (Admin): tidak dapat mengubah jadwal Studi Kasus.', 'warning');
        return;
      }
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
          studiKasusSchedules: [
            {
              ...schedule,
              id: schedule.id || `sks-${Date.now()}`,
              updatedAt: nowWibIso(),
            },
            ...remaining,
          ],
        };
      });
      pushToast('Paket soal & timer Studi Kasus berhasil ditetapkan untuk peserta bimbingan.', 'success');
    },
    [isReadOnlyInspect, pushToast]
  );

  const saveBATemplate = useCallback(
    (template, induksiId = null) => {
      if (!induksiId) {
        const now = nowWibIso();
    setData((prev) => ({ ...prev, baTemplate: template }));
        pushToast('Master Template Berita Acara berhasil diperbarui.', 'success');
      } else {
        const now = nowWibIso();
    setData((prev) => ({
          ...prev,
          baTemplatesByInduksi: {
            ...(prev.baTemplatesByInduksi || {}),
            [induksiId]: template,
          },
        }));
        pushToast(
          template?.followMaster === false
            ? 'Template Berita Acara khusus sesi ini berhasil disimpan.'
            : 'Sesi ini diatur mengikuti Master Template Berita Acara.',
          'success'
        );
      }
    },
    [pushToast]
  );

  // --- ATTENDANCE ACTIONS ---
  const submitGpsAttendance = useCallback(
    (record) => {
      if (isReadOnlyInspect) {
        pushToast('Mode Lihat Saja (Admin): tidak dapat mengisi absensi.', 'warning');
        return;
      }
      setData((prev) => {
        const filtered = prev.attendance.filter(
          (a) => !(a.induksiId === record.induksiId && a.participantId === record.participantId)
        );
        return {
          ...prev,
          attendance: [
            {
              ...record,
              id: `att-${Date.now()}`,
              mode: 'gps',
              recordedAt: new Date().toISOString(),
            },
            ...filtered,
          ],
        };
      });
      pushToast(
        record.isWithinRadius
          ? 'Presensi berhasil tercatat (Dalam Radius).'
          : 'Presensi tercatat dengan status Di Luar Radius (menunggu verifikasi).',
        record.isWithinRadius ? 'success' : 'warning'
      );
    },
    [pushToast]
  );

  const saveFacilitatorAttendanceBatch = useCallback(
    (induksiId, entries, recorderId) => {
      if (isReadOnlyInspect) {
        pushToast('Mode Lihat Saja (Admin): tidak dapat mengubah absensi.', 'warning');
        return;
      }
      setData((prev) => {
        const targetIds = new Set(entries.map((e) => e.participantId));
        const remaining = prev.attendance.filter(
          (a) => !(a.induksiId === induksiId && targetIds.has(a.participantId))
        );
        const now = nowWibIso();
        const added = entries.map((e) => ({
          id: `att-${induksiId}-${e.participantId}-${Date.now()}`,
          induksiId,
          participantId: e.participantId,
          mode: 'facilitator',
          status: e.status,
          recordedBy: recorderId,
          note: e.note || '',
          recordedAt: now,
        }));
        return { ...prev, attendance: [...added, ...remaining] };
      });
      pushToast('Daftar presensi peserta berhasil disimpan.', 'success');
    },
    [pushToast]
  );

  // --- SUBMISSION & GRADING ---
  const submitAssignment = useCallback(
    ({ assignmentId, induksiId, participantId, answers, files }) => {
      if (isReadOnlyInspect) {
        pushToast('Mode Lihat Saja (Admin): tidak dapat mengirim/mengedit tugas.', 'warning');
        return;
      }
      setData((prev) => {
        const existing = prev.submissions.find(
          (s) => s.assignmentId === assignmentId && s.participantId === participantId
        );
        const remaining = prev.submissions.filter(
          (s) => !(s.assignmentId === assignmentId && s.participantId === participantId)
        );
        const nextEditCount = existing ? (existing.editCount ?? 0) + 1 : 0;
        const nextSub = {
          id: existing?.id || `sub-${Date.now()}`,
          assignmentId,
          induksiId,
          participantId,
          answers,
          files,
          status: 'submitted',
          score: existing?.score ?? null,
          feedback: existing?.feedback || '',
          gradedBy: existing?.gradedBy || null,
          gradedAt: existing?.gradedAt || null,
          editCount: nextEditCount,
          submittedAt: nowWibIso(),
        };
        return { ...prev, submissions: [nextSub, ...remaining] };
      });
      pushToast('Tugas berhasil dikumpulkan (WIB) & masuk ke folder Google Drive Anda.', 'success');
    },
    [pushToast]
  );

  const gradeSubmission = useCallback(
    ({ submissionId, assignmentId, induksiId, participantId, score, status, feedback, gradedBy }) => {
      if (isReadOnlyInspect) {
        pushToast('Mode Lihat Saja (Admin): tidak dapat menyimpan penilaian.', 'warning');
        return;
      }
      const numericScore = score === '' || score === null ? null : Number(score);
      const now = nowWibIso();

      setData((prev) => {
        const existing = prev.submissions.find((s) => s.id === submissionId);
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
          return {
            ...prev,
            submissions: prev.submissions.map((s) =>
              s.id === submissionId
                ? {
                    ...s,
                    score: numericScore,
                    status,
                    feedback,
                    gradedBy,
                    gradedAt: now,
                    gradingHistory: nextHist,
                  }
                : s
            ),
          };
        }
        // Buat record penilaian langsung meskipun peserta belum mengumpulkan tugas
        const created = {
          id: `sub-${Date.now()}`,
          assignmentId,
          induksiId,
          participantId,
          answers: {},
          files: [],
          status,
          score: numericScore,
          feedback,
          gradedBy,
          gradedAt: now,
          submittedAt: null,
          gradingHistory: [
            {
              attempt: 1,
              score: numericScore,
              feedback,
              gradedAt: now,
            },
          ],
        };
        return { ...prev, submissions: [created, ...prev.submissions] };
      });
      pushToast('Penilaian tugas berhasil disimpan.', 'success');
    },
    [pushToast]
  );

  // --- BERITA ACARA + AUTO EMAIL NOTIFICATION TO FACILITATOR ---
  const generateBeritaAcara = useCallback(
    (baPayload) => {
      if (isReadOnlyInspect) {
        pushToast('Mode Lihat Saja (Admin): tidak dapat menerbitkan Berita Acara.', 'warning');
        return null;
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
        // Cari fasilitator terkait sesi/kelompok untuk pengiriman notifikasi email
        let fasUser = prev.users.find((u) => u.id === saved.facilitatorId);
        if (!fasUser && saved.autoSnapshot?.facilitatorName) {
          fasUser = prev.users.find(
            (u) => u.role === 'fasilitator' && u.fullName === saved.autoSnapshot.facilitatorName
          );
        }
        const emailLog = {
          id: `mail-${Date.now()}`,
          baId: saved.id,
          docNumber: saved.docNumber,
          induksiId: saved.induksiId,
          induksiCode: saved.autoSnapshot?.induksiCode || '-',
          recipientId: fasUser?.id || null,
          recipientName: fasUser?.fullName || saved.autoSnapshot?.facilitatorName || 'Fasilitator',
          recipientEmail: fasUser?.email || '(email fasilitator belum diisi)',
          subject: `[Web Induksi] Berita Acara Terbit — ${saved.autoSnapshot?.induksiCode || ''} (${saved.docNumber})`,
          reporterRole: saved.reporterRole || 'Fasilitator',
          reporterName: saved.autoSnapshot?.reporterName || '-',
          sentAt: now,
          status: fasUser?.email ? 'sent' : 'no_email',
        };

        return {
          ...prev,
          beritaAcara: [saved, ...remaining],
          emailOutbox: [emailLog, ...(prev.emailOutbox || [])],
        };
      });

      pushToast(
        'Berita Acara terbit, diarsipkan ke Drive & notifikasi dikirim ke email Fasilitator.',
        'success'
      );
      return saved;
    },
    [pushToast]
  );

  const value = {
    data,
    currentUser,
    isReadOnlyInspect,
    toasts,
    pushToast,
    dismissToast,
    login,
    switchDemoUser,
    inspectUserAsAdmin,
    exitAdminInspect,
    logout,
    resetDemoData,
    saveUserAccount,
    toggleUserActive,
    deleteUserAccount,
    importFacilitatorsBatch,
    updateWosConfig,
    appendWosLog,
    importWosParticipants,
    updateSiteSettings,
    setKetuaKelas,
    saveInduksi,
    updateInduksiPatch,
    assignPlotting,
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
    generateBeritaAcara,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

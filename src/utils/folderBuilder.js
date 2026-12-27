import { formatShortDate, slugify } from './geo.js';

/**
 * Membangun struktur folder Google Drive secara dinamis berdasarkan state aplikasi.
 * Setiap folder utama (01_Administrasi, 02_Absensi, 03_Tugas_Mahasiswa, 04_Berita_Acara, 05_Lampiran_&_Dokumentasi)
 * dikelompokkan lagi ke dalam subfolder <Kelas> berdasarkan kelas pada plotting peserta.
 */
export function buildDriveTree({
  role,
  currentUserId,
  induksiList,
  users,
  plotting,
  assignments,
  submissions,
  attendance,
  beritaAcara,
}) {
  const userMap = new Map(users.map((u) => [u.id, u]));
  const assignmentMap = new Map(assignments.map((a) => [a.id, a]));

  const sessionFolders = induksiList.map((induksi) => {
    const sessionPlots = plotting.filter((p) => p.induksiId === induksi.id);

    const visiblePlots = sessionPlots.filter((p) => {
      if (role === 'admin') return true;
      if (role === 'fasilitator') return p.facilitatorId === currentUserId;
      return p.participantId === currentUserId;
    });

    // Kumpulkan daftar kelas unik dari plotting
    const kelasMap = new Map();
    visiblePlots.forEach((plot) => {
      const peserta = userMap.get(plot.participantId);
      const kelasName = (peserta?.kelas || '').trim() || 'Umum';
      if (!kelasMap.has(kelasName)) kelasMap.set(kelasName, []);
      kelasMap.get(kelasName).push({ plot, peserta });
    });
    const classNames = Array.from(kelasMap.keys()).sort();

    // Helper untuk membuat subfolder kelas di 01_Administrasi, 02_Absensi, 04_Berita_Acara, 05_Lampiran
    const buildClassSubfolders = (prefix, builderFn) =>
      classNames.map((kelasName) => {
        const members = kelasMap.get(kelasName) || [];
        return {
          id: `${prefix}_${induksi.id}_${kelasName}`,
          type: 'folder',
          name: kelasName,
          subtitle: `${members.length} peserta`,
          children: builderFn(kelasName, members),
        };
      });

    // 03_Tugas_Mahasiswa -> <Kelas> -> <NomorAkun - Nama>
    const tugasClassFolders = buildClassSubfolders('tugas_kls', (_kelasName, members) =>
      members.map(({ plot, peserta }) => {
        const pSubs = submissions.filter(
          (s) => s.induksiId === induksi.id && s.participantId === plot.participantId
        );
        const uploadedFiles = [];
        pSubs.forEach((sub) => {
          const assignment = assignmentMap.get(sub.assignmentId);
          (sub.files || []).forEach((file, idx) => {
            uploadedFiles.push({
              id: `${sub.id}_file_${idx}`,
              type: 'file',
              name: file.name,
              ext: (file.name.split('.').pop() || 'file').toUpperCase(),
              size: file.size || 245760,
              updatedAt: sub.submittedAt,
              meta: `${assignment?.code || 'TGS'} • ${
                sub.status === 'graded'
                  ? `Dinilai (${sub.score})`
                  : sub.status === 'revision'
                  ? 'Perlu Revisi'
                  : 'Terkumpul'
              }`,
            });
          });
          uploadedFiles.push({
            id: `${sub.id}_summary`,
            type: 'file',
            name: `Jawaban_${assignment?.code || 'TGS'}_${slugify(
              peserta?.fullName || 'peserta'
            )}.pdf`,
            ext: 'PDF',
            size: 84200,
            updatedAt: sub.submittedAt,
            meta: `Ringkasan Form • ${assignment?.title || 'Penugasan'}`,
          });
        });

        return {
          id: `folder_p_${induksi.id}_${plot.participantId}`,
          type: 'folder',
          name: peserta ? `${peserta.accountNo} - ${peserta.fullName}` : plot.participantId,
          subtitle: peserta?.prodi || 'Peserta PPG',
          children: uploadedFiles,
        };
      })
    );

    const sessionBAs = beritaAcara
      .filter((ba) => ba.induksiId === induksi.id)
      .filter((ba) => (role === 'fasilitator' ? ba.facilitatorId === currentUserId : role === 'admin'));

    const subFolders = [
      ...(role === 'peserta'
        ? []
        : [
            {
              id: `admin_${induksi.id}`,
              type: 'folder',
              name: '01_Administrasi',
              subtitle: `${classNames.length} kelas • ${visiblePlots.length} peserta`,
              children: buildClassSubfolders('adm_kls', (kelasName, members) => [
                {
                  id: `plot_xlsx_${induksi.id}_${kelasName}`,
                  type: 'file',
                  name: `Plotting_${induksi.code}_${slugify(kelasName)}.xlsx`,
                  ext: 'XLSX',
                  size: 48200,
                  updatedAt: induksi.startAt,
                  meta: `${members.length} peserta terplotting`,
                },
              ]),
            },
            {
              id: `absensi_${induksi.id}`,
              type: 'folder',
              name: '02_Absensi',
              subtitle: `Mode: ${induksi.attendanceMode === 'gps' ? 'Mandiri GPS' : 'Oleh Fasilitator'}`,
              children: buildClassSubfolders('abs_kls', (kelasName, members) => {
                const memberIds = new Set(members.map((m) => m.plot.participantId));
                const count = attendance.filter(
                  (a) => a.induksiId === induksi.id && memberIds.has(a.participantId)
                ).length;
                return count > 0
                  ? [
                      {
                        id: `abs_csv_${induksi.id}_${kelasName}`,
                        type: 'file',
                        name: `Rekap_Presensi_${induksi.code}_${slugify(kelasName)}_${formatShortDate(
                          induksi.startAt
                        ).replace(/\s+/g, '_')}.csv`,
                        ext: 'CSV',
                        size: 28400,
                        updatedAt: induksi.startAt,
                        meta: `${count} log kehadiran tercatat`,
                      },
                    ]
                  : [];
              }),
            },
          ]),
      {
        id: `tugas_${induksi.id}`,
        type: 'folder',
        name: '03_Tugas_Mahasiswa',
        subtitle: `${classNames.length} kelas • ${visiblePlots.length} folder peserta`,
        children: tugasClassFolders,
      },
      ...(role === 'peserta'
        ? []
        : [
            {
              id: `ba_${induksi.id}`,
              type: 'folder',
              name: '04_Berita_Acara',
              subtitle: `${sessionBAs.length} dokumen arsip`,
              children: buildClassSubfolders('ba_kls', () =>
                sessionBAs.map((ba) => {
                  const fas = userMap.get(ba.facilitatorId);
                  return {
                    id: `ba_file_${ba.id}`,
                    type: 'file',
                    name: `BA_${induksi.code}_${slugify(fas?.fullName || 'fasilitator')}_${(
                      ba.signedAt || ''
                    ).slice(0, 10)}.pdf`,
                    ext: 'PDF',
                    size: 162400,
                    updatedAt: ba.signedAt,
                    meta: `No: ${ba.docNumber} • ${fas?.fullName || '-'}`,
                  };
                })
              ),
            },
            {
              id: `lampiran_${induksi.id}`,
              type: 'folder',
              name: '05_Lampiran_&_Dokumentasi',
              subtitle: 'Dokumentasi & rekaman per kelas',
              children: buildClassSubfolders('lamp_kls', (kelasName) => [
                {
                  id: `materi_${induksi.id}_${kelasName}`,
                  type: 'file',
                  name: `Materi_Dokumentasi_${induksi.code}_${slugify(kelasName)}.pdf`,
                  ext: 'PDF',
                  size: 1840000,
                  updatedAt: induksi.startAt,
                  meta: `Arsip kelas ${kelasName}`,
                },
              ]),
            },
          ]),
    ];

    return {
      id: `session_${induksi.id}`,
      type: 'folder',
      name: `${induksi.code} - ${induksi.title}`,
      subtitle: `Status: ${
        induksi.status === 'open' ? 'Dibuka' : induksi.status === 'closed' ? 'Ditutup' : 'Draft'
      }`,
      children: subFolders,
    };
  });

  return {
    id: 'root',
    type: 'folder',
    name: 'Web Induksi PPG FITK 2026',
    subtitle: 'Google Drive Root Folder',
    children: sessionFolders,
  };
}

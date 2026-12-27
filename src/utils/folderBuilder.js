import { formatShortDate, slugify } from './geo.js';

/**
 * Membangun struktur folder Google Drive secara dinamis berdasarkan state aplikasi.
 * Mendukung scoping per peran: admin (semua), fasilitator (peserta bimbingan), peserta (folder sendiri).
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

    const participantFolders = visiblePlots.map((plot) => {
      const peserta = userMap.get(plot.participantId);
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
              sub.status === 'graded' ? `Dinilai (${sub.score})` : sub.status === 'revision' ? 'Perlu Revisi' : 'Terkumpul'
            }`,
          });
        });

        // Representasi JSON jawaban form sebagai file ringkasan
        uploadedFiles.push({
          id: `${sub.id}_summary`,
          type: 'file',
          name: `Jawaban_${assignment?.code || 'TGS'}_${slugify(peserta?.fullName || 'peserta')}.pdf`,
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
    });

    const sessionBAs = beritaAcara
      .filter((ba) => ba.induksiId === induksi.id)
      .filter((ba) => (role === 'fasilitator' ? ba.facilitatorId === currentUserId : role === 'admin'));

    const baFiles = sessionBAs.map((ba) => {
      const fas = userMap.get(ba.facilitatorId);
      return {
        id: `ba_file_${ba.id}`,
        type: 'file',
        name: `BA_${induksi.code}_${slugify(fas?.fullName || 'fasilitator')}_${(ba.signedAt || '').slice(0, 10)}.pdf`,
        ext: 'PDF',
        size: 162400,
        updatedAt: ba.signedAt,
        meta: `No: ${ba.docNumber} • ${fas?.fullName || '-'}`,
      };
    });

    const sessionAttendanceCount = attendance.filter((a) => a.induksiId === induksi.id).length;

    const subFolders = [
      ...(role === 'peserta'
        ? []
        : [
            {
              id: `admin_${induksi.id}`,
              type: 'folder',
              name: '01_Administrasi_&_Plotting',
              subtitle: `${visiblePlots.length} peserta terplotting`,
              children: [
                {
                  id: `plot_csv_${induksi.id}`,
                  type: 'file',
                  name: `Plotting_${induksi.code}.xlsx`,
                  ext: 'XLSX',
                  size: 48200,
                  updatedAt: induksi.startAt,
                  meta: `${visiblePlots.length} baris relasi fasilitator-peserta`,
                },
                {
                  id: `panduan_${induksi.id}`,
                  type: 'file',
                  name: `Panduan_Pelaksanaan_${induksi.code}.pdf`,
                  ext: 'PDF',
                  size: 512000,
                  updatedAt: induksi.startAt,
                  meta: 'Dokumen acuan Admin',
                },
              ],
            },
            {
              id: `absensi_${induksi.id}`,
              type: 'folder',
              name: '02_Absensi',
              subtitle: `Mode: ${induksi.attendanceMode === 'gps' ? 'Mandiri GPS' : 'Oleh Fasilitator'}`,
              children:
                sessionAttendanceCount > 0
                  ? [
                      {
                        id: `abs_csv_${induksi.id}`,
                        type: 'file',
                        name: `Rekap_Absensi_${induksi.code}_${formatShortDate(induksi.startAt).replace(/\s+/g, '_')}.csv`,
                        ext: 'CSV',
                        size: 28400,
                        updatedAt: induksi.startAt,
                        meta: `${sessionAttendanceCount} log kehadiran tercatat`,
                      },
                    ]
                  : [],
            },
          ]),
      {
        id: `tugas_${induksi.id}`,
        type: 'folder',
        name: '03_Tugas_Mahasiswa',
        subtitle: `${participantFolders.length} folder peserta`,
        children: participantFolders,
      },
      ...(role === 'peserta'
        ? []
        : [
            {
              id: `ba_${induksi.id}`,
              type: 'folder',
              name: '04_Berita_Acara',
              subtitle: `${baFiles.length} dokumen arsip`,
              children: baFiles,
            },
            {
              id: `lampiran_${induksi.id}`,
              type: 'folder',
              name: '05_Lampiran_&_Dokumentasi',
              subtitle: 'Dokumentasi foto & materi',
              children: [
                {
                  id: `materi_${induksi.id}`,
                  type: 'file',
                  name: `Slide_Materi_${induksi.code}.pdf`,
                  ext: 'PDF',
                  size: 1840000,
                  updatedAt: induksi.startAt,
                  meta: 'Materi presentasi kegiatan',
                },
              ],
            },
          ]),
    ];

    return {
      id: `session_${induksi.id}`,
      type: 'folder',
      name: `${induksi.code} - ${induksi.title}`,
      subtitle: `Status: ${induksi.status === 'open' ? 'Dibuka' : induksi.status === 'closed' ? 'Ditutup' : 'Draft'}`,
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

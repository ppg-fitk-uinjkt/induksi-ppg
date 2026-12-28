import { formatDateTimeID } from './geo.js';

/**
 * Menghasilkan daftar notifikasi terbaru sesuai role (Admin, Monitoring, Dosen, Mahasiswa)
 * langsung dari state database aktif.
 */
export function buildUserNotifications(data, currentUser) {
  if (!data || !currentUser) return [];
  const role = currentUser.role;
  const userMap = new Map((data.users || []).map((u) => [u.id, u]));
  const induksiMap = new Map((data.induksiList || []).map((i) => [i.id, i]));
  const asgMap = new Map((data.assignments || []).map((a) => [a.id, a]));
  const items = [];

  if (role === 'admin' || role === 'monitoring') {
    const failedSubs = (data.submissions || []).filter((s) => s.status === 'upload_failed');
    if (failedSubs.length > 0) {
      const latest = failedSubs[0];
      const pes = userMap.get(latest.participantId);
      items.push({
        id: `adm-upload-failed-${failedSubs.length}-${latest.id}-${latest.submittedAt || ''}`,
        title: `${failedSubs.length} Pengumpulan Gagal Upload`,
        description: `Terbaru: ${pes?.fullName || latest.participantId} perlu kirim ulang.`,
        tone: 'danger',
        time: latest.submittedAt ? formatDateTimeID(latest.submittedAt) : '',
        targetTab: 'task-monitoring',
      });
    }

    const pendingSubs = (data.submissions || []).filter((s) => s.status === 'submitted');
    if (pendingSubs.length > 0) {
      const latest = pendingSubs[0];
      const pes = userMap.get(latest.participantId);
      items.push({
        id: `adm-sub-pending-${pendingSubs.length}-${latest.id}-${latest.submittedAt || ''}`,
        title: `${pendingSubs.length} Tugas Menunggu Penilaian Dosen`,
        description: `Terbaru dari ${pes?.fullName || 'Peserta'}.`,
        tone: 'info',
        time: latest.submittedAt ? formatDateTimeID(latest.submittedAt) : '',
        targetTab: 'task-monitoring',
      });
    }

    const recentBAs = [...(data.beritaAcara || [])]
      .sort((a, b) => String(b.signedAt || '').localeCompare(String(a.signedAt || '')))
      .slice(0, 3);
    recentBAs.forEach((ba) => {
      const ind = induksiMap.get(ba.induksiId);
      const fas = userMap.get(ba.facilitatorId);
      items.push({
        id: `adm-ba-${ba.id}-${ba.signedAt || ''}`,
        title: `Berita Acara Terbit: ${ba.docNumber || ba.id}`,
        description: `${ind?.code || ''} • ${fas?.fullName || ba.autoSnapshot?.facilitatorName || 'Dosen'}`,
        tone: 'brand',
        time: ba.signedAt ? formatDateTimeID(ba.signedAt) : '',
        targetTab: 'ba-monitoring',
      });
    });

    if (role === 'admin') {
      const openInduksiIds = new Set(
        (data.induksiList || []).filter((i) => i.status === 'open').map((i) => i.id)
      );
      const plottedPesertaIds = new Set(
        (data.plotting || [])
          .filter((p) => openInduksiIds.has(p.induksiId))
          .map((p) => p.participantId)
      );
      const unplottedCount = (data.users || []).filter(
        (u) => u.role === 'peserta' && u.isActive !== false && !plottedPesertaIds.has(u.id)
      ).length;
      if (openInduksiIds.size > 0 && unplottedCount > 0) {
        items.push({
          id: `adm-unplotted-${unplottedCount}-${openInduksiIds.size}`,
          title: `${unplottedCount} Peserta Belum Diplotting`,
          description: 'Segera plot peserta ke Dosen pada sesi Induksi yang aktif.',
          tone: 'warning',
          time: 'Perlu Tindakan',
          targetTab: 'plotting',
        });
      }
    }
  } else if (role === 'fasilitator') {
    const openSessions = (data.induksiList || []).filter((i) => i.status === 'open');
    const openIds = new Set(openSessions.map((i) => i.id));
    const myPlots = (data.plotting || []).filter(
      (p) => p.facilitatorId === currentUser.id && openIds.has(p.induksiId)
    );
    const myParticipantIds = new Set(myPlots.map((p) => p.participantId));

    const myFailedSubs = (data.submissions || []).filter(
      (s) =>
        openIds.has(s.induksiId) &&
        myParticipantIds.has(s.participantId) &&
        s.status === 'upload_failed'
    );
    if (myFailedSubs.length > 0) {
      const latest = myFailedSubs[0];
      const pes = userMap.get(latest.participantId);
      items.push({
        id: `fas-failed-${myFailedSubs.length}-${latest.id}-${latest.submittedAt || ''}`,
        title: `${myFailedSubs.length} Mahasiswa Gagal Upload Tugas`,
        description: `${pes?.fullName || 'Mahasiswa'} gagal mengunggah file ke Drive.`,
        tone: 'danger',
        time: latest.submittedAt ? formatDateTimeID(latest.submittedAt) : '',
        targetTab: `ind::${latest.induksiId}::grading`,
      });
    }

    const myPendingSubs = (data.submissions || []).filter(
      (s) =>
        openIds.has(s.induksiId) &&
        myParticipantIds.has(s.participantId) &&
        s.status === 'submitted'
    );
    if (myPendingSubs.length > 0) {
      const latest = myPendingSubs[0];
      const pes = userMap.get(latest.participantId);
      const asg = asgMap.get(latest.assignmentId);
      items.push({
        id: `fas-pending-${myPendingSubs.length}-${latest.id}-${latest.submittedAt || ''}`,
        title: `${myPendingSubs.length} Tugas Mahasiswa Perlu Dinilai`,
        description: `Terbaru: ${pes?.fullName || 'Mahasiswa'} (${asg?.code || 'Tugas'})`,
        tone: 'info',
        time: latest.submittedAt ? formatDateTimeID(latest.submittedAt) : '',
        targetTab: `ind::${latest.induksiId}::grading`,
      });
    }

    openSessions.forEach((ind) => {
      const hasMyPlots = myPlots.some((p) => p.induksiId === ind.id);
      if (!hasMyPlots) return;

      const hasSkAsg = (data.assignments || []).some(
        (a) =>
          a.induksiId === ind.id &&
          (a.status === 'published' || a.status === 'closed') &&
          (a.fields || []).some((f) => f.type === 'studi_kasus')
      );
      const hasSkSched = (data.studiKasusSchedules || []).some(
        (sc) => sc.induksiId === ind.id && sc.facilitatorId === currentUser.id
      );
      if (hasSkAsg && !hasSkSched) {
        items.push({
          id: `fas-sk-missing-${ind.id}`,
          title: `Atur Paket & Timer Studi Kasus (${ind.code})`,
          description: 'Mahasiswa belum bisa mengerjakan Studi Kasus sebelum Anda mengaturnya.',
          tone: 'warning',
          time: 'Perlu Tindakan',
          targetTab: `ind::${ind.id}::grading`,
        });
      }

      const fix = (data.fixations || {})[`${ind.id}::${currentUser.id}`];
      const hasBa = (data.beritaAcara || []).some(
        (b) => b.induksiId === ind.id && b.facilitatorId === currentUser.id
      );
      if (!hasBa && (!fix?.attendanceFixedAt || !fix?.gradingFixedAt)) {
        const parts = [];
        if (!fix?.attendanceFixedAt) parts.push('Presensi');
        if (!fix?.gradingFixedAt) parts.push('Tugas');
        items.push({
          id: `fas-fix-${ind.id}-${parts.join('-')}`,
          title: `Fixasi ${parts.join(' & ')} (${ind.code})`,
          description: 'Wajib difixasi sebelum melanjutkan ke Preview Berita Acara.',
          tone: 'neutral',
          time: ind.code,
          targetTab: !fix?.attendanceFixedAt
            ? `ind::${ind.id}::attendance`
            : `ind::${ind.id}::grading`,
        });
      }
    });
  } else {
    // Peserta / Mahasiswa
    const myPlots = (data.plotting || []).filter((p) => p.participantId === currentUser.id);
    const plottedIds = new Set(myPlots.map((p) => p.induksiId));
    const activeSessions = (data.induksiList || []).filter(
      (i) => i.status === 'open' && (plottedIds.size === 0 || plottedIds.has(i.id))
    );
    const activeIds = new Set(activeSessions.map((i) => i.id));

    const mySubs = (data.submissions || []).filter(
      (s) => s.participantId === currentUser.id && activeIds.has(s.induksiId)
    );

    mySubs.forEach((s) => {
      const asg = asgMap.get(s.assignmentId);
      if (s.status === 'upload_failed') {
        items.push({
          id: `pes-failed-${s.id}-${s.submittedAt || ''}`,
          title: `Upload Tugas Gagal: ${asg?.code || 'Tugas'}`,
          description: 'File belum masuk ke Drive. Harap kirim ulang tugas Anda.',
          tone: 'danger',
          time: s.submittedAt ? formatDateTimeID(s.submittedAt) : '',
          targetTab: `ind::${s.induksiId}::assignments`,
        });
      } else if (s.status === 'revision') {
        items.push({
          id: `pes-rev-${s.id}-${s.gradedAt || ''}`,
          title: `Tugas Perlu Revisi: ${asg?.code || 'Tugas'}`,
          description: s.feedback || 'Dosen meminta perbaikan pada tugas Anda.',
          tone: 'warning',
          time: s.gradedAt ? formatDateTimeID(s.gradedAt) : '',
          targetTab: `ind::${s.induksiId}::assignments`,
        });
      } else if (s.status === 'graded') {
        items.push({
          id: `pes-graded-${s.id}-${s.score}-${s.gradedAt || ''}`,
          title: `Nilai Keluar (${asg?.code || 'Tugas'}): ${s.score}/${asg?.maxScore || 100}`,
          description: s.feedback || 'Tugas Anda telah dinilai oleh Dosen.',
          tone: 'brand',
          time: s.gradedAt ? formatDateTimeID(s.gradedAt) : '',
          targetTab: `ind::${s.induksiId}::assignments`,
        });
      }
    });

    const submittedAsgIds = new Set(mySubs.map((s) => s.assignmentId));
    const pendingAsgs = (data.assignments || []).filter(
      (a) =>
        a.status === 'published' &&
        activeIds.has(a.induksiId) &&
        !submittedAsgIds.has(a.id)
    );
    pendingAsgs.forEach((a) => {
      const ind = induksiMap.get(a.induksiId);
      items.push({
        id: `pes-todo-${a.id}`,
        title: `Tugas Baru: ${a.code} — ${a.title}`,
        description: `${ind?.code || ''} • Segera kerjakan dan kumpulkan sebelum batas waktu.`,
        tone: 'info',
        time: a.dueAt ? `Batas: ${formatDateTimeID(a.dueAt)}` : '',
        targetTab: `ind::${a.induksiId}::assignments`,
      });
    });

    const myAtt = (data.attendance || []).filter(
      (a) => a.participantId === currentUser.id && activeIds.has(a.induksiId)
    );
    if (myAtt.length > 0) {
      const latestAtt = myAtt[0];
      const ind = induksiMap.get(latestAtt.induksiId);
      items.push({
        id: `pes-att-${latestAtt.id}-${latestAtt.status}-${latestAtt.recordedAt || ''}`,
        title: `Presensi ${ind?.code || ''}: ${String(latestAtt.status || '').toUpperCase()}`,
        description: latestAtt.note || 'Status kehadiran Anda telah dicatat.',
        tone: latestAtt.status === 'hadir' ? 'brand' : 'warning',
        time: latestAtt.recordedAt ? formatDateTimeID(latestAtt.recordedAt) : '',
        targetTab: `ind::${latestAtt.induksiId}::attendance`,
      });
    }
  }

  return items;
}

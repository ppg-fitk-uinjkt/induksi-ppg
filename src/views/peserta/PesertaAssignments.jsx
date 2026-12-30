import React, { useEffect, useMemo, useState } from 'react';
import {
  ClipboardCheck,
  FolderOpen,
  Send,
  CheckCircle2,
  AlertCircle,
  Clock,
  Lock,
  FileText,
  BookOpen,
  Play,
  Eye,
  ExternalLink,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { getGasUrl } from '../../utils/gasClient.js';
import { STUDI_KASUS_PROMPTS } from '../../data/seedData.js';
import { Card } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { DynamicFormRenderer } from '../../components/ui/DynamicFormRenderer.jsx';
import { formatDateTimeID, getCountdownWib, formatFileSize } from '../../utils/geo.js';
import { formatScoreDisplay } from '../../utils/gradingHelper.js';

function msToWibIso(ms) {
  return `${new Date(ms + 7 * 3600000).toISOString().slice(0, 19)}+07:00`;
}

export function PesertaAssignments({ induksiId }) {
  const { data, currentUser, submitAssignment, syncFromDatabase, pushToast } = useApp();
  const [activeAsg, setActiveAsg] = useState(null);
  const [values, setValues] = useState({});
  const [files, setFiles] = useState([]);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [, setTick] = useState(0);

  useEffect(() => {
    if (getGasUrl()) {
      syncFromDatabase(true);
    }
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  const published = useMemo(() => {
    const activeIds = new Set(
      data.induksiList.filter((i) => i.status === 'open').map((i) => i.id)
    );
    const plottedIds = new Set(
      data.plotting
        .filter((p) => p.participantId === currentUser?.id)
        .map((p) => p.induksiId)
    );
    return data.assignments.filter(
      (a) =>
        (a.status === 'published' || a.status === 'closed') &&
        activeIds.has(a.induksiId) &&
        (!induksiId || a.induksiId === induksiId) &&
        (plottedIds.size === 0 || plottedIds.has(a.induksiId))
    );
  }, [data.assignments, data.induksiList, data.plotting, currentUser, induksiId]);

  // Ambil jadwal Studi Kasus dari Fasilitator yang memplotting peserta pada sesi tersebut
  const getStudiKasusContext = (asg) => {
    if (!asg) return null;
    const hasSkField = (asg.fields || []).some((f) => f.type === 'studi_kasus');
    if (!hasSkField) return null;
    const plot = data.plotting.find(
      (p) => p.induksiId === asg.induksiId && p.participantId === currentUser?.id
    );
    const schedule = (data.studiKasusSchedules || []).find(
      (s) => s.induksiId === asg.induksiId && s.facilitatorId === plot?.facilitatorId
    );
    const paket = schedule
      ? (data.studiKasusBank || []).find((b) => b.id === schedule.paketId)
      : null;
    return { schedule, paket };
  };

  // Expand field bertipe 'studi_kasus' menjadi 4 kotak pemantik anti-Enter (tanpa batas min/maks karakter)
  const expandFields = (asg) => {
    const expanded = [];
    (asg?.fields || []).forEach((f) => {
      if (f.type === 'studi_kasus') {
        STUDI_KASUS_PROMPTS.forEach((p) => {
          expanded.push({
            ...p,
            type: 'paragraph',
            rows: 4,
            noEnter: true,
            required: true,
          });
        });
      } else {
        expanded.push(f);
      }
    });
    return expanded;
  };

  const getSkStartedAt = (asgId, paketId = '') => {
    if (!asgId || !currentUser?.id) return null;
    try {
      const key = paketId
        ? `sk_started_at_${asgId}_${paketId}_${currentUser.id}`
        : `sk_started_at_${asgId}_${currentUser.id}`;
      const raw = localStorage.getItem(key);
      const num = raw ? Number(raw) : NaN;
      return Number.isFinite(num) && num > 0 ? num : null;
    } catch {
      return null;
    }
  };

  const handleStartStudiKasus = (asgId) => {
    if (!asgId || !currentUser?.id) return;
    if (activeSkCtx && (!activeSkCtx.schedule || !activeSkCtx.paket)) {
      pushToast(
        'Dosen pendamping belum mengatur & menyetujui Paket Soal Studi Kasus untuk sesi ini.',
        'warning'
      );
      return;
    }
    const nowMs = Date.now();
    const pktId = activeSkCtx?.paket?.id || '';
    try {
      const key = pktId
        ? `sk_started_at_${asgId}_${pktId}_${currentUser.id}`
        : `sk_started_at_${asgId}_${currentUser.id}`;
      localStorage.setItem(key, String(nowMs));
    } catch {
      // ignore storage error
    }
    try {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    } catch {
      // ignore fullscreen error
    }
    setTick((t) => t + 1);
  };

  const closeActiveAsg = () => {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    } catch {
      // ignore
    }
    setActiveAsg(null);
    setConfirmOpen(false);
    setConfirmChecked(false);
  };

  const getEffectiveDueForAssignment = (asg, skCtx) => {
    if (!asg) return null;
    const induksi = data.induksiList.find((i) => i.id === asg.induksiId);
    const sub = data.submissions.find(
      (s) => s.assignmentId === asg.id && s.participantId === currentUser?.id
    );
    const rawRevDue =
      sub?.status === 'revision'
        ? sub.revisionDueAt || sub.answers?._revisionDueAt || ''
        : '';
    if (rawRevDue) {
      return rawRevDue.length === 16 ? `${rawRevDue}:00+07:00` : rawRevDue;
    }

    const myPlot = data.plotting.find(
      (p) => p.induksiId === asg.induksiId && p.participantId === currentUser?.id
    );
    const plotDueIso = myPlot?.execEndAt
      ? `${String(myPlot.execEndAt).slice(0, 16)}:00+07:00`
      : myPlot?.execDate
      ? `${myPlot.execDate}T${
          /^([01]\d|2[0-3]):[0-5]\d$/.test(myPlot.execEndTime || '')
            ? myPlot.execEndTime
            : '23:59'
        }:00+07:00`
      : null;

    if (!skCtx) return plotDueIso || asg.dueAt;
    const durationMin = skCtx.schedule?.durationMinutes ?? 30;
    const startedAt = getSkStartedAt(asg.id, skCtx.paket?.id || '');
    if (startedAt) {
      const skEndMs = startedAt + durationMin * 60000;
      if (plotDueIso) {
        const plotEndMs = new Date(plotDueIso).getTime();
        if (!Number.isNaN(plotEndMs)) return msToWibIso(Math.min(skEndMs, plotEndMs));
      }
      return msToWibIso(skEndMs);
    }
    return plotDueIso || induksi?.endAt || asg.dueAt;
  };

  const openAssignment = (asg) => {
    const existing = data.submissions.find(
      (s) => s.assignmentId === asg.id && s.participantId === currentUser?.id
    );
    const skCtx = getStudiKasusContext(asg);
    if (skCtx && (!skCtx.schedule || !skCtx.paket) && !existing?.submittedAt) {
      pushToast(
        'Dosen pendamping belum mengatur & menyetujui Paket Soal Studi Kasus untuk sesi ini.',
        'warning'
      );
      return;
    }
    const activePktId = skCtx?.paket?.id || '';
    const pktAnswers =
      activePktId && existing?.answers?._paketAnswers?.[activePktId]
        ? existing.answers._paketAnswers[activePktId]
        : null;
    const initialVals = existing?.answers ? JSON.parse(JSON.stringify(existing.answers)) : {};
    if (skCtx && activePktId) {
      ['sk_masalah', 'sk_upaya', 'sk_hasil', 'sk_refleksi'].forEach((k) => {
        initialVals[k] = pktAnswers ? pktAnswers[k] || '' : '';
      });
    }
    setValues(initialVals);
    setFiles(existing?.files ? JSON.parse(JSON.stringify(existing.files)) : []);
    setActiveAsg(asg);
  };

  const activeSub = activeAsg
    ? data.submissions.find(
        (s) => s.assignmentId === activeAsg.id && s.participantId === currentUser?.id
      )
    : null;
  const activeSkCtx = getStudiKasusContext(activeAsg);
  const activeIsSkReady = !activeSkCtx || Boolean(activeSkCtx.schedule && activeSkCtx.paket);
  const activeSkDuration = activeSkCtx?.schedule?.durationMinutes ?? 30;
  const activeSkStartedAt = activeSkCtx
    ? getSkStartedAt(activeAsg?.id, activeSkCtx.paket?.id || '')
    : null;
  const activeNeedsStart = Boolean(activeSkCtx && !activeSkStartedAt);
  const activeEffectiveDue = getEffectiveDueForAssignment(activeAsg, activeSkCtx);
  const activeCountdown = activeAsg ? getCountdownWib(activeEffectiveDue) : { expired: false };
  const activeIsClosed = Boolean(
    activeAsg && (activeAsg.status === 'closed' || activeCountdown.expired)
  );
  const activeHasSubmittedCurrentPaket = Boolean(
    activeSkCtx?.paket?.id &&
      activeSub?.answers?._paketAnswers?.[activeSkCtx.paket.id]
  );
  // Aturan: Peserta tidak bisa edit jika sudah dinilai ('graded'), kecuali dikembalikan ('revision') atau ada paket Studi Kasus baru yang belum dikerjakan
  const activeIsGradedLocked =
    activeSub?.status === 'graded' &&
    (!activeSkCtx?.paket?.id || activeHasSubmittedCurrentPaket);
  const activeMaxEdits = activeAsg?.maxEdits ?? 1;
  const activeEditCount = activeSub?.editCount ?? 0;
  const activeEditExhausted = Boolean(
    activeSub &&
      activeSub.submittedAt &&
      activeMaxEdits >= 0 &&
      activeEditCount >= activeMaxEdits &&
      activeSub.status !== 'revision' &&
      activeSub.status !== 'upload_failed' &&
      (!activeSkCtx?.paket?.id || activeHasSubmittedCurrentPaket)
  );
  const isReadOnlyModal =
    activeIsClosed || activeIsGradedLocked || activeEditExhausted || !activeIsSkReady;
  const isFullscreenWorkspace = Boolean(activeAsg && !isReadOnlyModal && !activeNeedsStart);
  const activeExpandedFields = expandFields(activeAsg);

  const handleSubmit = () => {
    if (!activeAsg || isReadOnlyModal || submitting) return;
    const missing = activeExpandedFields.find((f) => {
      if (!f.required) return false;
      if (f.type === 'file_upload') {
        return !files.some((file) => !file.fieldId || file.fieldId === f.id);
      }
      const val = values[f.id];
      if (Array.isArray(val)) return val.length === 0;
      return val === undefined || val === null || String(val).trim() === '';
    });

    if (missing) {
      pushToast(`Pertanyaan wajib belum diisi: "${missing.label}"`, 'warning');
      return;
    }

    const oversizedField = activeExpandedFields.find((f) => {
      if (f.type !== 'file_upload') return false;
      const maxMb = Number(f.maxSizeMb) > 0 ? Number(f.maxSizeMb) : 5;
      const maxBytes = maxMb * 1024 * 1024;
      return files.some(
        (file) => (!file.fieldId || file.fieldId === f.id) && Number(file.size || 0) > maxBytes
      );
    });
    if (oversizedField) {
      const maxMb = Number(oversizedField.maxSizeMb) > 0 ? Number(oversizedField.maxSizeMb) : 5;
      pushToast(
        `Ukuran file pada "${oversizedField.label}" melebihi batas maksimal ${maxMb} MB.`,
        'warning'
      );
      return;
    }

    const hasAnyAnswer = Object.entries(values || {}).some(([k, v]) => {
      if (k.startsWith('_')) return false;
      if (Array.isArray(v)) return v.length > 0;
      return v !== undefined && v !== null && String(v).trim() !== '';
    });
    if (!hasAnyAnswer && files.length === 0) {
      pushToast(
        'Tidak dapat mengirim tugas kosong. Harap isi jawaban atau unggah file terlebih dahulu.',
        'warning'
      );
      return;
    }

    setConfirmChecked(false);
    setConfirmOpen(true);
  };

  const handleConfirmedSubmit = async () => {
    if (!activeAsg || isReadOnlyModal || submitting || !confirmChecked) return;
    setSubmitting(true);
    try {
      const res = await submitAssignment({
        assignmentId: activeAsg.id,
        induksiId: activeAsg.induksiId,
        participantId: currentUser?.id,
        answers: values,
        files,
      });
      if (res?.ok !== false) {
        setConfirmOpen(false);
        setConfirmChecked(false);
        closeActiveAsg();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const formatAnswerSummary = (val) => {
    if (Array.isArray(val)) return val.length > 0 ? val.join(', ') : '-';
    if (val === undefined || val === null || String(val).trim() === '') return '-';
    return String(val);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-extrabold text-slate-900">Daftar Penugasan (WIB)</h2>
        <p className="text-sm text-slate-500">
          Form tutup otomatis sesuai timer WIB. Jika sudah dinilai Dosen, jawaban terkunci (kecuali dikembalikan untuk revisi).
        </p>
      </div>

      {published.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="Belum ada penugasan dipublikasikan"
          description="Tugas yang dibuat Admin melalui Form Builder akan tampil di sini."
        />
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {published.map((asg) => {
          const induksi = data.induksiList.find((i) => i.id === asg.induksiId);
          const sub = data.submissions.find(
            (s) => s.assignmentId === asg.id && s.participantId === currentUser?.id
          );
          const skCtx = getStudiKasusContext(asg);
          const isSkReady = !skCtx || Boolean(skCtx.schedule && skCtx.paket);
          const skDuration = skCtx?.schedule?.durationMinutes ?? 30;
          const skStartedAt = skCtx ? getSkStartedAt(asg.id, skCtx.paket?.id || '') : null;
          const effectiveDue = getEffectiveDueForAssignment(asg, skCtx);
          const countdown = getCountdownWib(effectiveDue);
          const isClosed = asg.status === 'closed' || countdown.expired;
          const hasSubmittedCurrentPaket = Boolean(
            skCtx?.paket?.id && sub?.answers?._paketAnswers?.[skCtx.paket.id]
          );
          const isGradedLocked =
            sub?.status === 'graded' && (!skCtx?.paket?.id || hasSubmittedCurrentPaket);
          const maxEdits = asg.maxEdits ?? 1;
          const editsUsed = sub?.editCount ?? 0;
          const editExhausted =
            Boolean(sub?.submittedAt) &&
            maxEdits >= 0 &&
            editsUsed >= maxEdits &&
            sub?.status !== 'revision' &&
            sub?.status !== 'upload_failed' &&
            (!skCtx?.paket?.id || hasSubmittedCurrentPaket);

          return (
            <Card key={asg.id} className="flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold px-2.5 py-1 rounded-xl bg-slate-900 text-white">
                      {asg.code}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">{induksi?.code}</span>
                    {skCtx ? <Badge tone="info">Studi Kasus</Badge> : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!isSkReady ? (
                      <Badge tone="warning" icon={Lock}>
                        Menunggu Paket Soal Dosen
                      </Badge>
                    ) : isClosed ? (
                      <Badge tone="danger" icon={Lock}>
                        Ditutup Otomatis
                      </Badge>
                    ) : skCtx && !skStartedAt ? (
                      <Badge tone="info" icon={Clock}>
                        Durasi {skDuration} Menit
                      </Badge>
                    ) : (
                      <Badge tone="brand" icon={Clock}>
                        {countdown.label}
                      </Badge>
                    )}
                    {sub ? (
                      <Badge
                        tone={
                          sub.status === 'graded'
                            ? 'brand'
                            : sub.status === 'upload_failed'
                            ? 'danger'
                            : sub.status === 'revision'
                            ? 'warning'
                            : 'info'
                        }
                        icon={
                          sub.status === 'revision' || sub.status === 'upload_failed'
                            ? AlertCircle
                            : CheckCircle2
                        }
                      >
                        {sub.status === 'graded'
                          ? `Nilai: ${formatScoreDisplay(sub.score, asg, 'peserta', false)}${
                              asg.gradingEvaluator !== 'system' ? `/${asg.maxScore}` : ''
                            }`
                          : sub.status === 'upload_failed'
                          ? 'Gagal Upload (Kirim Ulang)'
                          : sub.status === 'revision'
                          ? (sub.revisionDueAt || sub.answers?._revisionDueAt)
                            ? `Revisi s/d ${formatDateTimeID(
                                sub.revisionDueAt || sub.answers?._revisionDueAt
                              )}`
                            : 'Perlu Revisi'
                          : 'Terkumpul'}
                      </Badge>
                    ) : (
                      <Badge tone="neutral">Belum Dikerjakan</Badge>
                    )}
                  </div>
                </div>

                <div>
                  <h3 className="text-base font-bold text-slate-900">{asg.title}</h3>
                  <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                    {skCtx?.paket
                      ? `Paket dari Dosen: ${skCtx.paket.code} [${skCtx.paket.category}] — ${skCtx.paket.title}`
                      : asg.description}
                  </p>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 text-xs text-slate-600 space-y-1">
                  <p>
                    <span className="font-semibold text-slate-800">
                      {skCtx && !skStartedAt ? 'Durasi Pengerjaan:' : 'Tutup Otomatis:'}
                    </span>{' '}
                    {skCtx && !skStartedAt
                      ? `${skDuration} menit (berjalan saat klik Mulai)`
                      : formatDateTimeID(effectiveDue)}{' '}
                    • <span className="font-semibold text-slate-800">Batas Edit:</span>{' '}
                    {maxEdits < 0
                      ? 'Tanpa batas'
                      : sub?.submittedAt
                      ? `${Math.max(0, maxEdits - editsUsed)} dari ${maxEdits} tersisa`
                      : `${maxEdits}x setelah kirim`}
                  </p>
                </div>

                {sub?.feedback ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
                    <p className="font-bold uppercase text-[11px]">Catatan Dosen:</p>
                    <p className="mt-0.5 leading-relaxed">{sub.feedback}</p>
                  </div>
                ) : null}
              </div>

              <div className="pt-2 border-t border-slate-100 flex justify-end">
                <Button
                  icon={!isSkReady || isClosed || isGradedLocked || editExhausted ? Lock : ClipboardCheck}
                  variant={!isSkReady || isClosed || isGradedLocked || editExhausted ? 'secondary' : 'primary'}
                  disabled={!isSkReady && !sub?.submittedAt}
                  onClick={() => openAssignment(asg)}
                >
                  {!isSkReady && !sub?.submittedAt
                    ? 'Menunggu Pengaturan Dosen'
                    : isClosed || isGradedLocked
                    ? 'Lihat Rangkuman Jawaban'
                    : !sub?.submittedAt
                    ? skCtx && !skStartedAt
                      ? `Mulai Studi Kasus (${skDuration} Menit)`
                      : 'Kerjakan Tugas'
                    : sub.status === 'revision'
                    ? 'Kirim Ulang Revisi'
                    : editExhausted
                    ? 'Lihat Rangkuman (Batas Edit Habis)'
                    : 'Edit Jawaban'}
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Fullscreen Workspace saat mengerjakan tugas */}
      {isFullscreenWorkspace ? (
        <div className="fixed inset-0 z-50 bg-slate-100 flex flex-col overflow-hidden">
          <div className="bg-white border-b border-slate-200 px-4 sm:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4 shadow-sm shrink-0">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-extrabold px-2.5 py-1 rounded-xl bg-slate-900 text-white">
                  {activeAsg.code}
                </span>
                <h2 className="text-base sm:text-xl font-extrabold text-slate-950 truncate">
                  {activeAsg.title}
                </h2>
              </div>
              <p className="text-xs font-medium text-slate-600 mt-0.5">
                Tutup otomatis: {formatDateTimeID(activeEffectiveDue)} •{' '}
                {activeMaxEdits < 0
                  ? 'Edit tanpa batas'
                  : `Sisa edit: ${Math.max(0, activeMaxEdits - activeEditCount)}x`}
              </p>
            </div>

            <div className="flex items-center gap-3 ml-auto">
              <div className="flex items-center gap-2.5 px-4 sm:px-6 py-2.5 rounded-2xl bg-brand-700 text-white shadow-lg">
                <Clock className="w-6 h-6 shrink-0" />
                <div className="leading-none">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-white/80">
                    Sisa Waktu
                  </p>
                  <p className="text-xl sm:text-3xl font-black tabular-nums tracking-tight mt-0.5">
                    {activeCountdown.label}
                  </p>
                </div>
              </div>
              <Button variant="secondary" onClick={closeActiveAsg}>
                Keluar
              </Button>
              <Button icon={Send} disabled={submitting} onClick={handleSubmit}>
                {submitting
                  ? 'Mengunggah ke Drive...'
                  : activeSub?.submittedAt
                  ? 'Simpan Perubahan'
                  : 'Kumpulkan & Simpan'}
              </Button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
            <div className="max-w-4xl mx-auto space-y-5">
              {activeSkCtx?.paket ? (
                <div className="p-5 sm:p-6 rounded-2xl bg-sky-50 border-2 border-sky-200 space-y-2">
                  <div className="flex items-center gap-2 text-sky-950 font-extrabold text-sm sm:text-base">
                    <BookOpen className="w-5 h-5 text-sky-700" />
                    {activeSkCtx.paket.code} [{activeSkCtx.paket.category}] —{' '}
                    {activeSkCtx.paket.title}
                  </div>
                  <p className="text-sm sm:text-base font-medium text-slate-900 leading-relaxed">
                    {activeSkCtx.paket.caseText}
                  </p>
                </div>
              ) : null}

              <DynamicFormRenderer
                fields={activeExpandedFields}
                values={values}
                files={files}
                onChange={setValues}
                onFilesChange={setFiles}
              />
            </div>
          </div>
        </div>
      ) : null}

      <Modal
        open={Boolean(activeAsg && !isFullscreenWorkspace)}
        onClose={closeActiveAsg}
        title={activeAsg ? `${activeAsg.code} — ${activeAsg.title}` : ''}
        description={
          activeIsClosed
            ? `Waktu pengerjaan sudah berakhir (${formatDateTimeID(activeEffectiveDue)}). Berikut rangkuman jawaban Anda.`
            : activeIsGradedLocked
            ? 'Tugas sudah dinilai Dosen — hanya bisa dilihat kecuali dikembalikan untuk revisi.'
            : activeAsg?.description
        }
        size="xl"
        footer={
          isReadOnlyModal ? (
            <Button variant="secondary" onClick={closeActiveAsg}>
              Tutup Rangkuman
            </Button>
          ) : activeNeedsStart ? (
            <>
              <Button variant="secondary" onClick={closeActiveAsg}>
                Tutup
              </Button>
              <Button
                icon={Play}
                disabled={!activeIsSkReady}
                onClick={() => handleStartStudiKasus(activeAsg.id)}
              >
                {activeIsSkReady
                  ? `Mulai Mengerjakan (${activeSkDuration} Menit)`
                  : 'Menunggu Pengaturan Dosen'}
              </Button>
            </>
          ) : null
        }
      >
        {activeAsg ? (
          isReadOnlyModal ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl border border-rose-200 bg-rose-50/70 text-rose-900 flex items-start gap-3">
                <Lock className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div className="text-xs space-y-1">
                  <p className="font-extrabold text-sm">
                    {activeIsGradedLocked
                      ? 'Tugas Sudah Dinilai Dosen (Terkunci)'
                      : activeIsClosed
                      ? 'Waktu Habis — Form Ditutup Otomatis (WIB)'
                      : !activeIsSkReady
                      ? 'Dosen Pendamping Belum Mengatur Paket Soal Studi Kasus'
                      : 'Batas Kesempatan Edit Sudah Terpenuhi'}
                  </p>
                  <p>
                    {activeSub?.submittedAt
                      ? `Terakhir dikirim pada ${formatDateTimeID(activeSub.submittedAt)}.`
                      : 'Belum ada jawaban yang dikirimkan.'}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    Rangkuman Jawaban Anda
                  </span>
                  {activeSub?.score !== null && activeSub?.score !== undefined ? (
                    <Badge tone="brand">
                      Nilai: {activeSub.score}/{activeAsg.maxScore}
                    </Badge>
                  ) : null}
                </div>
                <div className="divide-y divide-slate-100">
                  {activeExpandedFields.map((field, idx) => (
                    <div key={field.id} className="p-4 space-y-1">
                      <p className="text-xs font-bold text-slate-600">
                        {idx + 1}. {field.label}
                      </p>
                      {field.type === 'file_upload' ? (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {(() => {
                            const matchedFiles = (activeSub?.files || []).filter(
                              (f) => f.fieldId === field.id
                            );
                            if (matchedFiles.length === 0) {
                              return (
                                <span className="text-xs text-slate-400 italic">Tidak ada file</span>
                              );
                            }
                            return matchedFiles.map((f, i) => (
                              <div
                                key={i}
                                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900"
                              >
                                <FileText className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                                <span className="font-semibold">{f.name}</span>
                                {f.url || f.dataUrl || f.previewUrl ? (
                                  <button
                                    type="button"
                                    onClick={() => setPreviewDoc(f)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-sky-200 text-[11px] font-bold text-brand-700 hover:bg-brand-50"
                                  >
                                    <Eye className="w-3 h-3" />
                                    Lihat Dokumen
                                  </button>
                                ) : null}
                              </div>
                            ));
                          })()}
                        </div>
                      ) : (
                        <p className="text-sm font-medium text-slate-900 whitespace-pre-line">
                          {formatAnswerSummary(activeSub?.answers?.[field.id])}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : activeNeedsStart ? (
            <div className="p-6 rounded-2xl border border-brand-200 bg-brand-50/60 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-brand-600 text-white flex items-center justify-center mx-auto shadow-card">
                <Clock className="w-6 h-6" />
              </div>
              <h3 className="text-base font-extrabold text-slate-900">
                Siap Memulai Studi Kasus?
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                Waktu pengerjaan adalah <strong>{activeSkDuration} menit</strong>. Hitung mundur
                akan langsung berjalan setelah Anda menekan tombol{' '}
                <strong>Mulai Mengerjakan</strong> di bawah ini dan tidak dapat diulang.
              </p>
              {activeSkCtx?.paket ? (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700">
                  <BookOpen className="w-3.5 h-3.5 text-brand-600" />
                  {activeSkCtx.paket.code} — {activeSkCtx.paket.title}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-brand-50/70 border border-brand-200/80 flex flex-wrap items-center justify-between gap-2 text-xs text-brand-900">
                <span className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-brand-700" />
                  Tutup otomatis: <strong>{formatDateTimeID(activeEffectiveDue)}</strong> (
                  {activeCountdown.label})
                </span>
                <Badge tone="brand">
                  {activeMaxEdits < 0
                    ? 'Edit tanpa batas'
                    : `Sisa edit: ${Math.max(0, activeMaxEdits - activeEditCount)}x`}
                </Badge>
              </div>

              {activeSkCtx ? (
                activeSkCtx.paket ? (
                  <div className="p-4 rounded-2xl bg-sky-50/80 border border-sky-200 space-y-1.5">
                    <div className="flex items-center gap-2 text-sky-900 font-bold text-xs">
                      <BookOpen className="w-4 h-4 text-sky-700" />
                      {activeSkCtx.paket.code} [{activeSkCtx.paket.category}] —{' '}
                      {activeSkCtx.paket.title}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">
                      {activeSkCtx.paket.caseText}
                    </p>
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    Dosen pendamping belum memilih Paket Soal Studi Kasus untuk sesi ini.
                  </div>
                )
              ) : null}

              <DynamicFormRenderer
                fields={activeExpandedFields}
                values={values}
                files={files}
                onChange={setValues}
                onFilesChange={setFiles}
              />
            </div>
          )
        ) : null}
      </Modal>

      {/* Modal Pratinjau & Konfirmasi Pengiriman Tugas */}
      <Modal
        open={Boolean(confirmOpen && activeAsg)}
        onClose={() => {
          if (!submitting) setConfirmOpen(false);
        }}
        title="Pratinjau & Konfirmasi Pengiriman Tugas"
        description={`${activeAsg?.code || ''} — ${activeAsg?.title || ''} • Pastikan seluruh data sudah benar sebelum dikirim ke server.`}
        size="xl"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={submitting}
              onClick={() => setConfirmOpen(false)}
            >
              Periksa Kembali
            </Button>
            <Button
              icon={Send}
              disabled={!confirmChecked || submitting}
              onClick={handleConfirmedSubmit}
            >
              {submitting ? 'Mengirim ke Server...' : 'Ya, Kirim Tugas Sekarang'}
            </Button>
          </>
        }
      >
        {activeAsg ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Pratinjau Jawaban &amp; Lampiran Anda
                </span>
                <Badge tone="info">{activeExpandedFields.length} Item</Badge>
              </div>
              <div className="divide-y divide-slate-100 max-h-[45vh] overflow-y-auto">
                {activeExpandedFields.map((f, idx) => {
                  const fieldFiles = files.filter((x) => !x.fieldId || x.fieldId === f.id);
                  return (
                    <div key={f.id || idx} className="p-3.5 text-xs space-y-1.5">
                      <p className="font-bold text-slate-800">
                        {idx + 1}. {f.label}
                      </p>
                      {f.type === 'file_upload' ? (
                        fieldFiles.length > 0 ? (
                          <div className="space-y-1.5 pl-3">
                            {fieldFiles.map((file, fIdx) => (
                              <div
                                key={`${file.name}-${fIdx}`}
                                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <FileText className="w-4 h-4 text-brand-700 shrink-0" />
                                  <span className="font-semibold text-slate-800 truncate">
                                    {file.name}
                                  </span>
                                  <span className="text-slate-500 shrink-0">
                                    ({formatFileSize(file.size)})
                                  </span>
                                </div>
                                {file.dataUrl || file.previewUrl || file.url ? (
                                  <button
                                    type="button"
                                    onClick={() => setPreviewDoc(file)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-brand-700 hover:bg-brand-50 shrink-0"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    Lihat
                                  </button>
                                ) : null}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-slate-400 italic pl-3">Tidak ada file dilampirkan</p>
                        )
                      ) : f.type === 'studi_kasus' ? (
                        <div className="space-y-1.5 pl-3">
                          {STUDI_KASUS_PROMPTS.map((pr) => {
                            const ans = String(values[pr.id] || '').trim();
                            return (
                              <div
                                key={pr.id}
                                className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80"
                              >
                                <div className="flex items-center justify-between gap-2 mb-0.5">
                                  <span className="font-bold text-slate-700">{pr.label}</span>
                                  <span className="text-[11px] text-slate-500 tabular-nums">
                                    {ans.length} karakter
                                  </span>
                                </div>
                                <p className="text-slate-700 whitespace-pre-wrap">
                                  {ans || '-'}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      ) : f.type === 'url' ? (
                        values[f.id] ? (
                          <a
                            href={String(values[f.id])}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 pl-3 font-semibold text-brand-700 hover:underline break-all"
                          >
                            {String(values[f.id])}
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ) : (
                          <p className="text-slate-400 pl-3">-</p>
                        )
                      ) : (
                        <p className="text-slate-700 whitespace-pre-wrap pl-3">
                          {formatAnswerSummary(values[f.id])}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <label className="flex items-start gap-3 p-3.5 rounded-2xl border border-amber-300 bg-amber-50/80 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={confirmChecked}
                onChange={(e) => setConfirmChecked(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-amber-400 text-brand-700 focus:ring-brand-500"
              />
              <span className="text-xs sm:text-sm font-semibold text-amber-950 leading-relaxed">
                Saya menyatakan telah memeriksa seluruh jawaban dan dokumen di atas, serta memahami bahwa{' '}
                <strong>data yang sudah dikumpulkan tidak dapat diubah</strong> setelah dikirim.
              </span>
            </label>
          </div>
        ) : null}
      </Modal>

      {/* Modal Preview Dokumen Peserta */}
      <Modal
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.name || 'Lihat Dokumen'}
        size="xl"
        footer={
          <div className="flex items-center gap-2">
            {previewDoc?.url || previewDoc?.dataUrl || previewDoc?.previewUrl ? (
              <a
                href={previewDoc.url || previewDoc.dataUrl || previewDoc.previewUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Buka di Tab Baru
              </a>
            ) : null}
            <Button variant="secondary" onClick={() => setPreviewDoc(null)}>
              Tutup
            </Button>
          </div>
        }
      >
        {previewDoc ? (
          (() => {
            const rawSrc = previewDoc.previewUrl || previewDoc.url || previewDoc.dataUrl || '';
            const embedSrc = rawSrc.includes('drive.google.com')
              ? rawSrc.replace(/\/view(\?.*)?$/, '/preview').replace(/\/edit(\?.*)?$/, '/preview')
              : rawSrc;
            const isImg =
              (previewDoc.type || '').startsWith('image/') ||
              /\.(png|jpg|jpeg|webp|gif)$/i.test(previewDoc.name || '');
            if (isImg) {
              return (
                <img
                  src={previewDoc.dataUrl || embedSrc}
                  alt={previewDoc.name}
                  className="max-h-[65vh] mx-auto rounded-xl border border-slate-200 object-contain"
                />
              );
            }
            return (
              <iframe
                src={embedSrc}
                title={previewDoc.name}
                className="w-full h-[65vh] rounded-xl border border-slate-200 bg-slate-50"
              />
            );
          })()
        ) : null}
      </Modal>
    </div>
  );
}

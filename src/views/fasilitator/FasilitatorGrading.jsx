import React, { useEffect, useMemo, useState } from 'react';
import {
  ClipboardCheck,
  Save,
  Search,
  Timer,
  Eye,
  ExternalLink,
  Download,
  UploadCloud,
  Lock,
  ShieldCheck,
  RotateCcw,
  CheckSquare,
  Square,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { exportGradingXlsx, parseGradingXlsx } from '../../utils/excelHelper.js';
import { formatScoreDisplay, getSystemScale } from '../../utils/gradingHelper.js';
import { Card } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { DynamicFormRenderer } from '../../components/ui/DynamicFormRenderer.jsx';
import { FasilitatorStudiKasusSetup } from './FasilitatorStudiKasusSetup.jsx';
import { formatDateTimeID } from '../../utils/geo.js';

const FALLBACK_RUBRIC = {
  levels: ['90', '80', '70'],
  rows: [
    {
      id: 'rub-1',
      indicator: 'Keterbukaan (Aksesibilitas Dokumen)',
      descriptions: {
        '90': 'Dokumen dapat dibuka dan seluruh isi dapat diakses dengan baik.',
        '80': 'Dokumen dapat dibuka, tetapi sebagian isi kosong atau tidak dapat diakses.',
        '70': 'Dokumen tidak dapat dibuka atau diakses.',
      },
    },
    {
      id: 'rub-2',
      indicator: 'Kelengkapan Dokumen',
      descriptions: {
        '90': 'Seluruh dokumen yang dipersyaratkan tersedia secara lengkap.',
        '80': 'Sebagian besar dokumen tersedia, tetapi masih ada beberapa yang belum terpenuhi.',
        '70': 'Sebagian besar dokumen yang dipersyaratkan belum tersedia.',
      },
    },
    {
      id: 'rub-3',
      indicator: 'Kualitas dan Kesesuaian Dokumen',
      descriptions: {
        '90': 'Dokumen berkualitas baik, sesuai ketentuan, tersusun sistematis, dan memiliki informasi yang jelas.',
        '80': 'Dokumen cukup baik dan sesuai, tetapi masih terdapat beberapa kekurangan.',
        '70': 'Dokumen kurang berkualitas, tidak sesuai ketentuan, dan memiliki banyak kekurangan.',
      },
    },
  ],
};

function extractSubmissionItems(row, { studiKasusSchedules = [], studiKasusBank = [], facilitatorId = '' } = {}) {
  const sub = row?.submission;
  const asg = row?.assignment;
  if (!asg) return [];
  const hasSkField = (asg.fields || []).some((f) => f.type === 'studi_kasus');
  if (hasSkField && studiKasusSchedules.length > 0) {
    const skSched = studiKasusSchedules.find(
      (sc) => sc.induksiId === asg.induksiId && sc.facilitatorId === facilitatorId
    );
    const activatedIds = Array.isArray(skSched?.activatedPaketIds) && skSched.activatedPaketIds.length > 0
      ? skSched.activatedPaketIds
      : skSched?.paketId
      ? [skSched.paketId]
      : [];
    if (activatedIds.length > 0) {
      return activatedIds.map((pktId) => {
        const pkt = studiKasusBank.find((b) => b.id === pktId);
        const pAns = sub?.answers?._paketAnswers?.[pktId];
        const fallbackAns =
          !pAns && sub?.submittedAt && skSched?.paketId === pktId
            ? {
                sk_masalah: sub.answers?.sk_masalah,
                sk_upaya: sub.answers?.sk_upaya,
                sk_hasil: sub.answers?.sk_hasil,
                sk_refleksi: sub.answers?.sk_refleksi,
              }
            : pAns;
        const hasText =
          fallbackAns &&
          Object.values(fallbackAns).some((v) => v !== undefined && v !== null && String(v).trim() !== '');
        const text = hasText
          ? [
              fallbackAns.sk_masalah ? `Permasalahan: ${fallbackAns.sk_masalah}` : '',
              fallbackAns.sk_upaya ? `Upaya: ${fallbackAns.sk_upaya}` : '',
              fallbackAns.sk_hasil ? `Hasil: ${fallbackAns.sk_hasil}` : '',
              fallbackAns.sk_refleksi ? `Refleksi: ${fallbackAns.sk_refleksi}` : '',
            ]
              .filter(Boolean)
              .join('\n')
          : 'Belum mengumpulkan paket ini.';
        return {
          key: `paket_${pktId}`,
          paketId: pktId,
          label: `${pkt?.code || pktId} — ${pkt?.title || 'Paket Studi Kasus'}`,
          kind: 'text',
          answerText: text,
          hasSubmittedPaket: Boolean(hasText),
        };
      });
    }
  }
  if (!sub) return [];
  const items = [];
  const fieldMap = new Map((asg.fields || []).map((f) => [f.id, f]));

  (sub.files || []).forEach((f, idx) => {
    const parentField = f.fieldId ? fieldMap.get(f.fieldId) : null;
    items.push({
      key: `file_${idx}_${f.name}`,
      label: parentField ? `${parentField.label} — ${f.name}` : (f.name || `File ${idx + 1}`),
      kind: 'file',
      url: f.url || '',
      dataUrl: f.dataUrl || '',
      previewUrl: f.previewUrl || '',
      type: f.type || '',
    });
  });

  (asg.fields || []).forEach((field) => {
    if (field.type === 'file_upload') return;
    const val = sub.answers?.[field.id];
    if (val === undefined || val === null || String(val).trim() === '') return;
    const str = Array.isArray(val) ? val.join(', ') : String(val).trim();
    if (/^https?:\/\//i.test(str) || field.type === 'url') {
      const accessInfo = sub.answers?._linkAccess?.[str] || null;
      items.push({
        key: `field_${field.id}`,
        label: field.label || 'Link Tugas',
        kind: 'link',
        url: str,
        accessInfo,
      });
    } else {
      items.push({
        key: `field_${field.id}`,
        label: field.label || 'Jawaban Tugas',
        kind: 'text',
        answerText: str,
      });
    }
  });

  return items;
}

export function FasilitatorGrading({ induksiId }) {
  const { data, currentUser, gradeSubmission, gradeSubmissionsBatch, fixateSessionData, unfixateSessionData, pushToast } = useApp();
  const [filterInduksi, setFilterInduksi] = useState(induksiId || 'all');
  const [filterAssignment, setFilterAssignment] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [query, setQuery] = useState('');
  const [skModalOpen, setSkModalOpen] = useState(false);
  const [fixConfirmOpen, setFixConfirmOpen] = useState(false);
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const [bulkRevisionModalOpen, setBulkRevisionModalOpen] = useState(false);
  const [bulkRevisionNote, setBulkRevisionNote] = useState('');
  const [bulkRevisionDueAt, setBulkRevisionDueAt] = useState('');

  // Modal Preview File/Link & Jawaban
  const [previewRow, setPreviewRow] = useState(null);
  const [previewAllRow, setPreviewAllRow] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);

  // Modal Penilaian Manual
  const [gradeRow, setGradeRow] = useState(null);
  const [score, setScore] = useState('');
  const [itemScores, setItemScores] = useState({});
  const [itemNotes, setItemNotes] = useState({});
  const [status, setStatus] = useState('graded');
  const [feedback, setFeedback] = useState('');
  const [revisionDueAt, setRevisionDueAt] = useState('');

  const isRowNormalDueExpired = (row) => {
    if (!row) return false;
    const plot = data.plotting.find(
      (p) => p.induksiId === row.induksi?.id && p.participantId === row.peserta?.id
    );
    const dueIso = plot?.execEndAt
      ? `${String(plot.execEndAt).slice(0, 16)}:00+07:00`
      : plot?.execDate
      ? `${plot.execDate}T${
          /^([01]\d|2[0-3]):[0-5]\d$/.test(plot.execEndTime || '')
            ? plot.execEndTime
            : '23:59'
        }:00+07:00`
      : row.assignment?.dueAt || row.induksi?.endAt || '';
    if (!dueIso) return false;
    const ms = new Date(dueIso).getTime();
    return !Number.isNaN(ms) && ms < Date.now();
  };

  useEffect(() => {
    setFilterInduksi(induksiId || 'all');
    setFilterAssignment('all');
  }, [induksiId]);

  const userMap = useMemo(() => new Map(data.users.map((u) => [u.id, u])), [data.users]);
  const induksiMap = useMemo(
    () => new Map(data.induksiList.map((i) => [i.id, i])),
    [data.induksiList]
  );

  const allRows = useMemo(() => {
    const myPlots = data.plotting.filter((p) => p.facilitatorId === currentUser?.id);
    const rows = [];

    myPlots.forEach((plot) => {
      const peserta = userMap.get(plot.participantId);
      const induksi = induksiMap.get(plot.induksiId);
      if (!peserta || !induksi || induksi.status !== 'open') return;

      const sessionAssignments = data.assignments.filter(
        (a) => a.induksiId === plot.induksiId && a.status === 'published'
      );

      sessionAssignments.forEach((asg) => {
        const sub = data.submissions.find(
          (s) => s.assignmentId === asg.id && s.participantId === plot.participantId
        );
        const rowStatus = sub ? sub.status : 'not_submitted';
        rows.push({
          rowKey: `${plot.induksiId}::${asg.id}::${plot.participantId}`,
          induksi,
          assignment: asg,
          peserta,
          submission: sub || null,
          status: rowStatus,
        });
      });
    });

    return rows;
  }, [data.plotting, data.assignments, data.submissions, currentUser, userMap, induksiMap]);

  const filteredRows = useMemo(() => {
    return allRows.filter((row) => {
      if (filterInduksi !== 'all' && row.induksi.id !== filterInduksi) return false;
      if (filterAssignment !== 'all' && row.assignment.id !== filterAssignment) return false;
      if (filterStatus !== 'all' && row.status !== filterStatus) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const match =
          row.peserta.fullName.toLowerCase().includes(q) ||
          row.peserta.accountNo.toLowerCase().includes(q) ||
          row.assignment.title.toLowerCase().includes(q) ||
          row.assignment.code.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [allRows, filterInduksi, filterAssignment, filterStatus, query]);

  const skExtractCtx = useMemo(
    () => ({
      studiKasusSchedules: data.studiKasusSchedules || [],
      studiKasusBank: data.studiKasusBank || [],
      facilitatorId: currentUser?.id || '',
    }),
    [data.studiKasusSchedules, data.studiKasusBank, currentUser?.id]
  );

  const openGradeModal = (row) => {
    const items = extractSubmissionItems(row, skExtractCtx);
    const savedItemScores = row.submission?.answers?._itemScores || {};
    const savedItemNotes = row.submission?.answers?._itemNotes || {};
    const savedPaketScores = row.submission?.answers?._paketScores || {};
    const initItems = {};
    const initNotes = {};
    items.forEach((it) => {
      let sc = savedItemScores[it.key] ?? '';
      if (it.paketId) {
        if (savedPaketScores[it.paketId] !== undefined) {
          sc = String(savedPaketScores[it.paketId]);
        } else if (
          sc === '' &&
          row.assignment?.gradingEvaluator === 'system' &&
          row.assignment?.autoSystemSubmitScore !== false
        ) {
          sc = it.hasSubmittedPaket ? String(row.assignment?.maxScore ?? 100) : '0';
        }
      }
      initItems[it.key] = sc;
      initNotes[it.key] = savedItemNotes[it.key] ?? '';
    });
    setItemScores(initItems);
    setItemNotes(initNotes);
    setScore(row.submission?.score ?? '');
    setStatus(row.submission?.status === 'revision' ? 'revision' : 'graded');
    setFeedback(row.submission?.feedback || '');
    const savedRevDue =
      row.submission?.revisionDueAt || row.submission?.answers?._revisionDueAt || '';
    setRevisionDueAt(savedRevDue ? String(savedRevDue).slice(0, 16) : '');
    setGradeRow(row);
  };

  const gradeRowItems = useMemo(
    () => extractSubmissionItems(gradeRow, skExtractCtx),
    [gradeRow, skExtractCtx]
  );
  const isPerItemConfig = (gradeRow?.assignment?.gradingMode || 'per_item') === 'per_item';
  const isPerItemMode = isPerItemConfig && gradeRowItems.length > 0;

  const handleItemScoreChange = (key, val) => {
    const next = { ...itemScores, [key]: val };
    setItemScores(next);
    const nums = gradeRowItems
      .map((it) => next[it.key])
      .filter((v) => v !== '' && v !== null && v !== undefined && !Number.isNaN(Number(v)))
      .map(Number);
    if (nums.length > 0) {
      const avg = Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10;
      setScore(String(avg));
      setStatus((prev) => (prev === 'revision' ? 'graded' : prev));
    } else {
      setScore('');
    }
  };

  const handleSaveGrade = (e) => {
    e.preventDefault();
    if (!gradeRow) return;
    const paketScores = {};
    gradeRowItems.forEach((it) => {
      if (it.paketId && itemScores[it.key] !== '' && itemScores[it.key] !== undefined) {
        paketScores[it.paketId] = Number(itemScores[it.key]);
      }
    });
    gradeSubmission({
      submissionId: gradeRow.submission?.id || null,
      assignmentId: gradeRow.assignment.id,
      induksiId: gradeRow.induksi.id,
      participantId: gradeRow.peserta.id,
      score,
      status,
      feedback,
      gradedBy: currentUser?.id,
      itemScores: isPerItemMode ? itemScores : undefined,
      itemNotes: isPerItemMode ? itemNotes : undefined,
      paketScores: Object.keys(paketScores).length > 0 ? paketScores : undefined,
      revisionDueAt:
        status === 'revision' && revisionDueAt ? `${revisionDueAt}:00+07:00` : '',
    });
    setGradeRow(null);
  };

  const handleExcelImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseGradingXlsx(file, { assignments: data.assignments });
      if (parsed.length === 0) {
        pushToast('Tidak ada baris nilai valid di file Excel.', 'warning');
      } else {
        const entries = [];
        parsed.forEach((p) => {
          const matched = allRows.find(
            (r) =>
              r.peserta.accountNo.toUpperCase() === p.accountNo &&
              (!p.assignmentCode || r.assignment.code.toLowerCase() === p.assignmentCode.toLowerCase()) &&
              (!p.induksiCode || r.induksi.code.toLowerCase() === p.induksiCode.toLowerCase())
          );
          if (matched) {
            let itemScores;
            let itemNotes;
            if (Array.isArray(p.perItemEntries) && p.perItemEntries.length > 0) {
              itemScores = {};
              itemNotes = {};
              const fields = matched.assignment?.fields || [];
              const subFiles = matched.submission?.files || [];
              p.perItemEntries.forEach((pe) => {
                const f = fields[pe.index - 1];
                let key = f ? `field_${f.id}` : `item_${pe.index}`;
                if (f) {
                  const fIdx = subFiles.findIndex((sf) => sf.fieldId === f.id);
                  if (fIdx >= 0) key = `file_${fIdx}_${subFiles[fIdx].name}`;
                }
                if (pe.score !== null && !Number.isNaN(pe.score)) itemScores[key] = String(pe.score);
                if (pe.note) itemNotes[key] = pe.note;
              });
            }
            entries.push({
              assignmentId: matched.assignment.id,
              induksiId: matched.induksi.id,
              participantId: matched.peserta.id,
              score: p.score,
              status: p.status,
              feedback: p.feedback,
              itemScores,
              itemNotes,
            });
          }
        });
        if (entries.length === 0) {
          pushToast('Tidak ada Nomor Akun / Kode Tugas yang cocok dengan peserta bimbingan Anda.', 'warning');
        } else {
          gradeSubmissionsBatch(entries, currentUser?.id);
        }
      }
    } catch (err) {
      pushToast(`Gagal membaca Excel nilai: ${err.message}`, 'warning');
    }
    e.target.value = '';
  };

  const myInduksiOptions = useMemo(() => {
    const ids = new Set(allRows.map((r) => r.induksi.id));
    return data.induksiList.filter((i) => ids.has(i.id));
  }, [allRows, data.induksiList]);

  const targetIndId =
    filterInduksi !== 'all' ? filterInduksi : induksiId || myInduksiOptions[0]?.id || '';
  const targetIndObj = data.induksiList.find((i) => i.id === targetIndId);
  const gradingFixEntry = (data.fixations || {})[`${targetIndId}::${currentUser?.id}`];
  const isGradingFixed = Boolean(gradingFixEntry?.gradingFixedAt);
  const isGradingLockedByBA = useMemo(
    () =>
      data.beritaAcara.some(
        (ba) =>
          ba.induksiId === targetIndId &&
          (ba.facilitatorId === currentUser?.id ||
            ba.autoSnapshot?.facilitatorName === currentUser?.fullName)
      ),
    [data.beritaAcara, targetIndId, currentUser]
  );

  const targetSessionRows = useMemo(
    () => allRows.filter((r) => r.induksi.id === targetIndId),
    [allRows, targetIndId]
  );
  const targetGradedCount = targetSessionRows.filter((r) => r.status === 'graded').length;
  const targetUngradedSubmittedRows = targetSessionRows.filter(
    (r) => r.status === 'submitted'
  );
  const targetUngradedSubmittedCount = targetUngradedSubmittedRows.length;
  const targetRevisionRows = targetSessionRows.filter(
    (r) => r.status === 'revision'
  );
  const targetRevisionCount = targetRevisionRows.length;
  const targetNotSubmittedCount = targetSessionRows.filter(
    (r) => r.status === 'not_submitted'
  ).length;
  const canFixateGrading =
    targetSessionRows.length > 0 &&
    targetGradedCount > 0 &&
    targetUngradedSubmittedCount === 0 &&
    targetRevisionCount === 0;
  const fixasiBlockReason =
    targetSessionRows.length === 0
      ? 'Belum ada data penugasan pada sesi ini.'
      : targetRevisionCount > 0
      ? `Fixasi Tugas belum aktif: masih ada ${targetRevisionCount} tugas berstatus Perlu Revisi (${targetRevisionRows
          .slice(0, 3)
          .map((r) => r.peserta.fullName)
          .join(', ')}${targetRevisionCount > 3 ? ', ...' : ''}).`
      : targetUngradedSubmittedCount > 0
      ? `Fixasi Tugas belum aktif: masih ada ${targetUngradedSubmittedCount} tugas terkumpul yang belum dinilai (${targetUngradedSubmittedRows
          .slice(0, 3)
          .map((r) => r.peserta.fullName)
          .join(', ')}${targetUngradedSubmittedCount > 3 ? ', ...' : ''}).`
      : targetGradedCount === 0
      ? 'Fixasi Tugas belum aktif: belum ada tugas yang terkumpul & dinilai.'
      : '';

  const handleRequestFixasiGrading = () => {
    if (!targetIndId || !canFixateGrading) {
      if (fixasiBlockReason) pushToast(fixasiBlockReason, 'warning');
      return;
    }
    setFixConfirmOpen(true);
  };

  const handleConfirmFixasiGrading = () => {
    if (!targetIndId) return;
    fixateSessionData(targetIndId, currentUser?.id, 'grading');
    setFixConfirmOpen(false);
  };

  const selectableRows = useMemo(
    () =>
      filteredRows.filter(
        (r) => !Boolean((data.fixations || {})[`${r.induksi.id}::${currentUser?.id}`]?.gradingFixedAt)
      ),
    [filteredRows, data.fixations, currentUser?.id]
  );

  const allSelectableChecked =
    selectableRows.length > 0 &&
    selectableRows.every((r) => selectedRowKeys.includes(r.rowKey));

  const toggleSelectAllRows = () => {
    if (allSelectableChecked) {
      setSelectedRowKeys([]);
    } else {
      setSelectedRowKeys(selectableRows.map((r) => r.rowKey));
    }
  };

  const toggleSelectRow = (rowKey) => {
    setSelectedRowKeys((prev) =>
      prev.includes(rowKey) ? prev.filter((k) => k !== rowKey) : [...prev, rowKey]
    );
  };

  const handleConfirmBulkRevision = (e) => {
    e.preventDefault();
    const targetRows = filteredRows.filter((r) => selectedRowKeys.includes(r.rowKey));
    if (targetRows.length === 0) return;
    const entries = targetRows.map((r) => ({
      assignmentId: r.assignment.id,
      induksiId: r.induksi.id,
      participantId: r.peserta.id,
      score: null,
      status: 'revision',
      feedback: bulkRevisionNote.trim(),
      revisionDueAt: bulkRevisionDueAt ? `${bulkRevisionDueAt}:00+07:00` : '',
    }));
    gradeSubmissionsBatch(entries, currentUser?.id);
    setSelectedRowKeys([]);
    setBulkRevisionNote('');
    setBulkRevisionDueAt('');
    setBulkRevisionModalOpen(false);
  };

  const myAssignmentOptions = useMemo(() => {
    const map = new Map();
    allRows.forEach((r) => {
      if (filterInduksi === 'all' || r.induksi.id === filterInduksi) {
        map.set(r.assignment.id, r.assignment);
      }
    });
    return Array.from(map.values());
  }, [allRows, filterInduksi]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Monitoring &amp; Penilaian Tugas Bimbingan
          </h2>
          <p className="text-sm text-slate-500">
            Tabel ringkas peserta terplotting — preview file/link dalam pop-up, nilai manual atau import Excel.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            icon={Download}
            disabled={filteredRows.length === 0}
            onClick={() => exportGradingXlsx(filteredRows, `Penilaian_${currentUser?.accountNo || 'Fasilitator'}`)}
          >
            Export / Template .xlsx
          </Button>
          {!isGradingFixed ? (
            <label className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 text-xs font-semibold rounded-xl border border-brand-200 bg-brand-50 text-brand-800 hover:bg-brand-100 cursor-pointer transition-colors">
              <UploadCloud className="w-4 h-4" />
              Import Nilai .xlsx
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleExcelImport}
                className="hidden"
              />
            </label>
          ) : null}
          <Button size="sm" variant="soft" icon={Timer} onClick={() => setSkModalOpen(true)}>
            Paket &amp; Timer Studi Kasus
          </Button>
          {targetIndId && !isGradingFixed && canFixateGrading ? (
            <Button
              size="sm"
              variant="danger"
              icon={Lock}
              title="Fixasi & kunci permanen penilaian tugas"
              onClick={handleRequestFixasiGrading}
            >
              Fixasi Tugas
            </Button>
          ) : isGradingFixed ? (
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="brand" icon={ShieldCheck}>
                Tugas Terfixasi
              </Badge>
              {!isGradingLockedByBA ? (
                <Button
                  size="sm"
                  variant="secondary"
                  icon={RotateCcw}
                  onClick={() => unfixateSessionData(targetIndId, currentUser?.id, 'grading')}
                >
                  Batalkan Fixasi
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {!isGradingFixed && fixasiBlockReason ? (
        <div className="px-4 py-2.5 rounded-2xl border border-amber-200 bg-amber-50/70 text-xs font-semibold text-amber-900 flex items-center gap-2">
          <Lock className="w-4 h-4 text-amber-700 shrink-0" />
          <span>{fixasiBlockReason}</span>
        </div>
      ) : null}

      {isGradingFixed ? (
        <div className="p-4 rounded-2xl border border-rose-200 bg-rose-50/80 text-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Lock className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="text-xs space-y-0.5">
              <p className="font-extrabold text-sm">
                Penilaian Tugas Terkunci — Sudah Difixasi ({formatDateTimeID(gradingFixEntry.gradingFixedAt)})
              </p>
              <p className="text-rose-800">
                {isGradingLockedByBA
                  ? 'Berita Acara sesi ini sudah diterbitkan sehingga penilaian terkunci permanen.'
                  : 'Penilaian sedang dikunci. Klik "Batalkan Fixasi" jika perlu memperbarui nilai atau status revisi sebelum menerbitkan Berita Acara.'}
              </p>
            </div>
          </div>
          {!isGradingLockedByBA ? (
            <Button
              size="sm"
              variant="secondary"
              icon={RotateCcw}
              className="shrink-0"
              onClick={() => unfixateSessionData(targetIndId, currentUser?.id, 'grading')}
            >
              Batalkan Fixasi
            </Button>
          ) : null}
        </div>
      ) : null}

      {/* Info Settingan Terakhir Studi Kasus Dosen */}
      {(() => {
        const targetIndId =
          filterInduksi !== 'all' ? filterInduksi : induksiId || myInduksiOptions[0]?.id;
        const mySk = (data.studiKasusSchedules || []).find(
          (s) => s.induksiId === targetIndId && s.facilitatorId === currentUser?.id
        );
        const myPaket = mySk
          ? (data.studiKasusBank || []).find((b) => b.id === mySk.paketId)
          : null;
        if (!targetIndId) return null;
        return (
          <Card padding="p-3.5 sm:p-4" className="bg-brand-50/50 border-brand-200/80">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-start sm:items-center gap-2.5 text-xs">
                <Timer className="w-4 h-4 text-brand-700 shrink-0 mt-0.5 sm:mt-0" />
                {mySk && myPaket ? (
                  <p className="text-slate-800">
                    <span className="font-bold text-brand-900">Settingan Studi Kasus Aktif:</span>{' '}
                    <span className="font-bold">{myPaket.code} [{myPaket.category}] — {myPaket.title}</span>{' '}
                    • Durasi Timer: <strong className="text-brand-800">{mySk.durationMinutes ?? 30} Menit</strong>
                  </p>
                ) : (
                  <p className="text-amber-800 font-semibold">
                    Paket &amp; Timer Studi Kasus belum diatur/disetujui untuk sesi ini. Peserta belum dapat mengerjakan Studi Kasus sebelum Anda menyimpannya.
                  </p>
                )}
              </div>
              <Button size="sm" variant="secondary" icon={Timer} onClick={() => setSkModalOpen(true)}>
                {mySk ? 'Ubah Pengaturan' : 'Atur Sekarang'}
              </Button>
            </div>
          </Card>
        );
      })()}

      {/* Filter Bar */}
      <Card padding="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari nama, akun, atau tugas..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full h-10 pl-9 pr-3 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-brand-600"
            />
          </div>

          <select
            value={filterInduksi}
            onChange={(e) => {
              setFilterInduksi(e.target.value);
              setFilterAssignment('all');
            }}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
          >
            <option value="all">Semua Sesi Induksi</option>
            {myInduksiOptions.map((ind) => (
              <option key={ind.id} value={ind.id}>
                {ind.code} — {ind.title}
              </option>
            ))}
          </select>

          <select
            value={filterAssignment}
            onChange={(e) => setFilterAssignment(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
          >
            <option value="all">Semua Penugasan</option>
            {myAssignmentOptions.map((asg) => (
              <option key={asg.id} value={asg.id}>
                {asg.code} — {asg.title}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
          >
            <option value="all">Semua Status ({allRows.length})</option>
            <option value="not_submitted">Belum Mengumpulkan</option>
            <option value="submitted">Menunggu Nilai</option>
            <option value="graded">Sudah Dinilai</option>
            <option value="revision">Perlu Revisi</option>
          </select>
        </div>
      </Card>

      {selectedRowKeys.length > 0 ? (
        <div className="px-4 py-3 rounded-2xl border border-amber-300 bg-amber-50 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm font-bold text-amber-950">
            {selectedRowKeys.length} peserta/tugas dipilih untuk dikembalikan (Perlu Revisi)
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setSelectedRowKeys([])}
            >
              Batal Pilih
            </Button>
            <Button
              size="sm"
              icon={RotateCcw}
              onClick={() => {
                setBulkRevisionNote('');
                setBulkRevisionDueAt('');
                setBulkRevisionModalOpen(true);
              }}
            >
              Kembalikan / Revisi Massal ({selectedRowKeys.length})
            </Button>
          </div>
        </div>
      ) : null}

      {filteredRows.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="Belum ada peserta / tugas sesuai filter"
          description="Pastikan Anda sudah diplotting peserta oleh Admin dan sudah ada penugasan yang dipublikasikan."
        />
      ) : (
        <Card padding="p-0" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-3 py-3 text-center w-10">
                    <button
                      type="button"
                      onClick={toggleSelectAllRows}
                      disabled={selectableRows.length === 0}
                      title="Pilih semua baris yang belum difixasi"
                      className="text-slate-500 hover:text-brand-700 disabled:opacity-40"
                    >
                      {allSelectableChecked ? (
                        <CheckSquare className="w-4 h-4 text-brand-700" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                  </th>
                  <th className="px-3.5 py-3 text-center w-10">No</th>
                  <th className="px-3.5 py-3 text-left">Nomor Akun</th>
                  <th className="px-3.5 py-3 text-left">Nama Peserta</th>
                  <th className="px-3.5 py-3 text-left">Tugas</th>
                  <th className="px-3.5 py-3 text-left">File / Link</th>
                  <th className="px-3.5 py-3 text-center">Status</th>
                  <th className="px-3.5 py-3 text-center">Nilai Akhir</th>
                  <th className="px-3.5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredRows.map((row, idx) => {
                  const sub = row.submission;
                  const items = extractSubmissionItems(row);
                  const rowFixed = Boolean(
                    (data.fixations || {})[`${row.induksi.id}::${currentUser?.id}`]?.gradingFixedAt
                  );
                  const isChecked = selectedRowKeys.includes(row.rowKey);
                  return (
                    <tr
                      key={row.rowKey}
                      className={isChecked ? 'bg-amber-50/50' : 'hover:bg-slate-50/70'}
                    >
                      <td className="px-3 py-3 text-center">
                        <button
                          type="button"
                          disabled={rowFixed}
                          onClick={() => toggleSelectRow(row.rowKey)}
                          className="text-slate-400 hover:text-brand-700 disabled:opacity-30"
                          aria-label={`Pilih ${row.peserta.fullName}`}
                        >
                          {isChecked ? (
                            <CheckSquare className="w-4 h-4 text-brand-700" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      </td>
                      <td className="px-3.5 py-3 text-center text-slate-400 font-bold tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="px-3.5 py-3 font-bold tabular-nums text-slate-800">
                        {row.peserta.accountNo}
                      </td>
                      <td className="px-3.5 py-3">
                        <p className="font-semibold text-slate-900">{row.peserta.fullName}</p>
                        <p className="text-[11px] text-slate-500">{row.peserta.prodi || '-'}</p>
                      </td>
                      <td className="px-3.5 py-3">
                        <p className="font-semibold text-slate-800">
                          {row.assignment.code} — {row.assignment.title}
                        </p>
                        <p className="text-[11px] text-slate-400">{row.induksi.code}</p>
                      </td>
                      <td className="px-3.5 py-3">
                        {sub?.submittedAt ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={Eye}
                            onClick={() => setPreviewRow(row)}
                          >
                            Preview ({items.length > 0 ? `${items.length} item` : 'Jawaban'})
                          </Button>
                        ) : (
                          <span className="text-xs text-slate-400 italic">Belum kumpul</span>
                        )}
                      </td>
                      <td className="px-3.5 py-3 text-center">
                        <Badge
                          tone={
                            row.status === 'graded'
                              ? 'brand'
                              : row.status === 'upload_failed'
                              ? 'danger'
                              : row.status === 'revision'
                              ? 'warning'
                              : row.status === 'submitted'
                              ? 'info'
                              : 'neutral'
                          }
                        >
                          {row.status === 'graded'
                            ? 'Sudah Dinilai'
                            : row.status === 'upload_failed'
                            ? 'Gagal Upload'
                            : row.status === 'revision'
                            ? 'Perlu Revisi'
                            : row.status === 'submitted'
                            ? 'Menunggu Nilai'
                            : 'Belum Kumpul'}
                        </Badge>
                      </td>
                      <td className="px-3.5 py-3 text-center font-extrabold tabular-nums text-slate-900">
                        {formatScoreDisplay(
                          sub?.score,
                          row.assignment,
                          'dosen',
                          row.status === 'not_submitted'
                        )}
                      </td>
                      <td className="px-3.5 py-3 text-right">
                        {Boolean((data.fixations || {})[`${row.induksi.id}::${currentUser?.id}`]?.gradingFixedAt) ? (
                          <Badge tone="neutral" icon={Lock}>
                            Terkunci
                          </Badge>
                        ) : (
                          <Button size="sm" icon={ClipboardCheck} onClick={() => openGradeModal(row)}>
                            Nilai
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Modal Preview File / Link / Jawaban Pop-Up */}
      <Modal
        open={Boolean(previewRow)}
        onClose={() => setPreviewRow(null)}
        title={
          previewRow
            ? `Preview Jawaban: ${previewRow.peserta.fullName} (${previewRow.assignment.code})`
            : ''
        }
        description={
          previewRow?.submission?.submittedAt
            ? `Dikumpulkan pada ${formatDateTimeID(previewRow.submission.submittedAt)}`
            : 'Belum mengumpulkan'
        }
        size="xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPreviewRow(null)}>
              Tutup
            </Button>
            {previewRow && extractSubmissionItems(previewRow).length > 0 ? (
              <Button
                variant="soft"
                icon={Eye}
                onClick={() => setPreviewAllRow(previewRow)}
              >
                Preview Semua Tugas (1 Scroll)
              </Button>
            ) : null}
            {previewRow ? (
              <Button
                icon={ClipboardCheck}
                onClick={() => {
                  const r = previewRow;
                  setPreviewRow(null);
                  openGradeModal(r);
                }}
              >
                Lanjut Nilai Peserta Ini
              </Button>
            ) : null}
          </>
        }
      >
        {previewRow ? (
          <div className="space-y-4">
            {extractSubmissionItems(previewRow).length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-extrabold uppercase text-slate-600">
                  File &amp; Link Dikumpulkan
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {extractSubmissionItems(previewRow).map((it) => (
                    <div
                      key={it.key}
                      className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                    >
                      <span className="font-semibold text-slate-800 truncate">{it.label}</span>
                      {it.url || it.dataUrl || it.previewUrl ? (
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(it)}
                          className="inline-flex items-center gap-1 text-brand-700 font-bold hover:underline shrink-0"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Lihat Dokumen
                        </button>
                      ) : (
                        <Badge tone="neutral">File Terlampir</Badge>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <DynamicFormRenderer
              fields={previewRow.assignment.fields || []}
              values={previewRow.submission?.answers || {}}
              files={previewRow.submission?.files || []}
              readOnly
            />
          </div>
        ) : null}
      </Modal>

      {/* Modal Penilaian Manual + Rubrik Acuan */}
      <Modal
        open={Boolean(gradeRow)}
        onClose={() => setGradeRow(null)}
        title={
          gradeRow
            ? `Penilaian: ${gradeRow.peserta.fullName} — ${gradeRow.assignment.code}`
            : ''
        }
        description={
          gradeRow
            ? `Nomor Akun: ${gradeRow.peserta.accountNo} • Sistem: ${
                isPerItemConfig ? 'Nilai per Item (Rata-rata)' : 'Nilai Keseluruhan'
              }`
            : ''
        }
        size="xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setGradeRow(null)}>
              Batal
            </Button>
            <Button type="submit" form="fas-grade-form" icon={Save}>
              Simpan Penilaian
            </Button>
          </>
        }
      >
        {gradeRow ? (
          <form id="fas-grade-form" onSubmit={handleSaveGrade} className="space-y-5">
            {/* Rubrik Penilaian Acuan (Hanya Tampil Jika Diaktifkan Admin) */}
            {gradeRow.assignment.rubricEnabled !== false &&
            gradeRow.assignment.rubricEnabled !== 'false' ? (() => {
              const activeRubric =
                gradeRow.assignment.rubric?.rows?.length > 0
                  ? gradeRow.assignment.rubric
                  : FALLBACK_RUBRIC;
              return (
                <div className="space-y-2">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                    Rubrik Penilaian (Acuan — Masukkan Nilai Secara Manual)
                  </p>
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-xs border-collapse">
                      <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                        <tr>
                          <th className="p-2.5 text-left border-r border-slate-200">
                            Indikator / Nilai
                          </th>
                          {(activeRubric.levels || []).map((lvl) => (
                            <th
                              key={lvl}
                              className="p-2.5 text-center font-extrabold border-r border-slate-200 last:border-r-0"
                            >
                              {lvl}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 bg-white">
                        {activeRubric.rows.map((r) => (
                          <tr key={r.id}>
                            <td className="p-2.5 font-bold text-slate-800 border-r border-slate-200 align-top">
                              {r.indicator}
                            </td>
                            {(activeRubric.levels || []).map((lvl) => (
                              <td
                                key={lvl}
                                className="p-2.5 text-slate-600 border-r border-slate-200 last:border-r-0 align-top"
                              >
                                {r.descriptions?.[lvl] || '-'}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })() : null}

            {/* Penilaian Per Item File/Link/Jawaban jika mode per_item */}
            {isPerItemConfig ? (
              gradeRowItems.length > 0 ? (
                <div className="space-y-2.5 p-4 rounded-2xl bg-slate-50 border border-slate-200">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-extrabold uppercase text-slate-700">
                      Nilai &amp; Catatan Per Tugas yang Dikumpulkan ({gradeRowItems.length} Item — Nilai Akhir Otomatis Rata-Rata)
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="soft"
                      icon={Eye}
                      onClick={() => setPreviewAllRow(gradeRow)}
                    >
                      Preview Semua Tugas
                    </Button>
                  </div>
                  <div className="space-y-2.5">
                    {gradeRowItems.map((it, idx) => {
                      const openUrl = it.url || it.previewUrl || it.dataUrl || '';
                      return (
                        <div
                          key={it.key}
                          className="p-3 rounded-xl bg-white border border-slate-200 space-y-2"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <span className="text-xs font-bold text-slate-400 tabular-nums">
                                {idx + 1}.
                              </span>
                              <span className="text-xs font-semibold text-slate-800 truncate">
                                {it.label}
                              </span>
                              {openUrl ? (
                                <div className="inline-flex flex-wrap items-center gap-1.5 shrink-0">
                                  {it.accessInfo ? (
                                    <Badge tone={it.accessInfo.accessible ? 'brand' : 'danger'}>
                                      {it.accessInfo.label}
                                    </Badge>
                                  ) : null}
                                  <button
                                    type="button"
                                    onClick={() => setPreviewDoc(it)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-brand-50 border border-brand-200 text-[11px] font-bold text-brand-700 hover:bg-brand-100"
                                  >
                                    <Eye className="w-3 h-3" />
                                    Preview Pop-Up
                                  </button>
                                  <a
                                    href={openUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                    Buka di Tab Baru
                                  </a>
                                </div>
                              ) : null}
                            </div>
                            {gradeRow.assignment?.gradingEvaluator === 'system' ? (
                              <select
                                required={status !== 'revision'}
                                value={itemScores[it.key] ?? ''}
                                onChange={(e) => handleItemScoreChange(it.key, e.target.value)}
                                className="w-44 h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-bold focus:border-brand-600 shrink-0"
                              >
                                <option value="">Pilih Nilai...</option>
                                {getSystemScale(gradeRow.assignment).map((sc) => (
                                  <option key={sc.id || sc.qualitative} value={String(sc.quantitative)}>
                                    {sc.qualitative} ({sc.quantitative})
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                type="number"
                                min={0}
                                max={gradeRow.assignment.maxScore || 100}
                                required={status !== 'revision'}
                                placeholder="Nilai"
                                value={itemScores[it.key] ?? ''}
                                onChange={(e) => handleItemScoreChange(it.key, e.target.value)}
                                className="w-28 h-9 px-3 rounded-lg border border-slate-200 text-sm font-bold tabular-nums focus:border-brand-600 shrink-0"
                              />
                            )}
                          </div>
                          {it.answerText ? (
                            <p className="text-xs text-slate-700 bg-slate-50 rounded-lg p-2.5 border border-slate-100 whitespace-pre-line">
                              {it.answerText}
                            </p>
                          ) : null}
                          <input
                            type="text"
                            placeholder={`Catatan khusus untuk "${it.label}" (opsional)...`}
                            value={itemNotes[it.key] ?? ''}
                            onChange={(e) =>
                              setItemNotes((prev) => ({ ...prev, [it.key]: e.target.value }))
                            }
                            className="w-full h-8 px-3 rounded-lg border border-slate-200 bg-slate-50/70 text-xs text-slate-700 focus:bg-white focus:border-brand-600"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  Peserta belum mengumpulkan berkas/jawaban untuk dinilai per item (rata-rata).
                </div>
              )
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600 uppercase flex items-center gap-1.5">
                  {isPerItemConfig ? (
                    <>
                      <Lock className="w-3.5 h-3.5 text-brand-600" />
                      Nilai Akhir Rata-Rata (Terkunci Sistem)
                    </>
                  ) : (
                    `Skor Nilai (Maks. ${gradeRow.assignment.maxScore || 100})`
                  )}
                </label>
                {!isPerItemConfig && gradeRow.assignment?.gradingEvaluator === 'system' ? (
                  <select
                    required={status !== 'revision'}
                    value={score}
                    onChange={(e) => {
                      setScore(e.target.value);
                      if (e.target.value !== '') {
                        setStatus((prev) => (prev === 'revision' ? 'graded' : prev));
                      }
                    }}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-sm font-bold focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  >
                    <option value="">Pilih Nilai Sistem...</option>
                    {getSystemScale(gradeRow.assignment).map((sc) => (
                      <option key={sc.id || sc.qualitative} value={String(sc.quantitative)}>
                        {sc.qualitative} ({sc.quantitative})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="number"
                    min={0}
                    max={gradeRow.assignment.maxScore || 100}
                    required={status !== 'revision'}
                    readOnly={isPerItemConfig}
                    disabled={isPerItemConfig}
                    value={score}
                    onChange={(e) => {
                      if (!isPerItemConfig) {
                        setScore(e.target.value);
                        if (e.target.value !== '') {
                          setStatus((prev) => (prev === 'revision' ? 'graded' : prev));
                        }
                      }
                    }}
                    className={`w-full h-11 px-4 rounded-xl border text-base font-extrabold tabular-nums ${
                      isPerItemConfig
                        ? 'border-brand-200 bg-brand-50/60 text-brand-900 cursor-not-allowed'
                        : 'border-slate-200 bg-white focus:border-brand-600 focus:ring-2 focus:ring-brand-100'
                    }`}
                  />
                )}
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600 uppercase">
                  Status Penilaian
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm font-semibold focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                >
                  <option value="graded">Selesai Dinilai (Disetujui)</option>
                  <option value="revision">Perlu Revisi Peserta</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-600 uppercase">
                Umpan Balik / Catatan Dosen {status === 'revision' ? '(Opsional)' : ''}
              </label>
              <textarea
                rows={3}
                required={status !== 'revision'}
                placeholder={
                  status === 'revision'
                    ? 'Catatan perbaikan untuk peserta (boleh dikosongkan)...'
                    : 'Tuliskan apresiasi atau catatan perbaikan untuk peserta...'
                }
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
              />
              {status === 'revision' ? (
                <div className="space-y-2 pt-2">
                  <p className="text-[11px] font-medium text-amber-800">
                    Mode Perlu Revisi Peserta: nilai dan catatan boleh dikosongkan. Tugas akan dikembalikan agar peserta dapat mengunggah ulang.
                  </p>
                  {isRowNormalDueExpired(gradeRow) || revisionDueAt ? (
                    <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-1.5">
                      <label className="block text-xs font-bold text-amber-950">
                        Deadline Revisi / Perpanjangan di Luar Jadwal (WIB)
                      </label>
                      <input
                        type="datetime-local"
                        value={revisionDueAt}
                        onChange={(e) => setRevisionDueAt(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-amber-300 bg-white text-xs sm:text-sm"
                      />
                      <p className="text-[11px] text-amber-800">
                        {isRowNormalDueExpired(gradeRow)
                          ? 'Waktu pengerjaan utama sudah habis — atur deadline ini agar mahasiswa dapat mengumpulkan/revisi.'
                          : 'Opsional: isi jika ingin memberi batas waktu khusus untuk revisi mahasiswa.'}
                      </p>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </form>
        ) : null}
      </Modal>

      <Modal
        open={skModalOpen}
        onClose={() => setSkModalOpen(false)}
        title="Pengaturan Paket & Timer Studi Kasus"
        size="2xl"
      >
        <FasilitatorStudiKasusSetup
          induksiId={filterInduksi !== 'all' ? filterInduksi : induksiId}
          onSaved={() => setSkModalOpen(false)}
        />
      </Modal>

      {/* Modal Pop-Up Preview Dokumen */}
      <Modal
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.label || 'Preview Dokumen'}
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
            const rawSrc = previewDoc.url || previewDoc.dataUrl || previewDoc.previewUrl || '';
            const embedSrc = rawSrc.includes('drive.google.com')
              ? rawSrc.replace(/\/view(\?.*)?$/, '/preview').replace(/\/edit(\?.*)?$/, '/preview')
              : rawSrc;
            const isImg =
              (previewDoc.type || '').startsWith('image/') ||
              /\.(png|jpg|jpeg|webp|gif)$/i.test(previewDoc.label || '');
            if (isImg) {
              return (
                <img
                  src={embedSrc}
                  alt={previewDoc.label}
                  className="max-h-[65vh] mx-auto rounded-xl border border-slate-200 object-contain"
                />
              );
            }
            return (
              <iframe
                src={embedSrc}
                title={previewDoc.label}
                className="w-full h-[65vh] rounded-xl border border-slate-200 bg-slate-50"
              />
            );
          })()
        ) : null}
      </Modal>

      <Modal
        open={fixConfirmOpen}
        onClose={() => setFixConfirmOpen(false)}
        title="Konfirmasi Fixasi Penilaian Tugas"
        description={`Sesi: ${targetIndObj?.code || ''} — ${targetIndObj?.title || ''}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFixConfirmOpen(false)}>
              Batal
            </Button>
            <Button variant="danger" icon={Lock} onClick={handleConfirmFixasiGrading}>
              Ya, Fixasi &amp; Kunci Permanen
            </Button>
          </>
        }
      >
        <div className="p-4 rounded-2xl border border-amber-300 bg-amber-50 text-xs sm:text-sm text-amber-950 space-y-2 leading-relaxed">
          <p className="font-bold">Perhatian sebelum melakukan fixasi:</p>
          <p>
            Setelah Anda menekan <strong>Ya, Fixasi &amp; Kunci Permanen</strong>, seluruh nilai
            dan catatan tugas peserta pada sesi ini akan dikunci dan{' '}
            <strong>tidak dapat diubah atau diedit kembali</strong>.
          </p>
          <p>Fixasi Tugas diperlukan sebelum Anda dapat melanjutkan ke Preview Berita Acara.</p>
          {targetNotSubmittedCount > 0 ? (
            <p className="text-xs font-semibold text-sky-900 bg-sky-50 border border-sky-200 rounded-xl px-3 py-2">
              Catatan: Terdapat {targetNotSubmittedCount} entri tugas yang belum dikumpulkan oleh mahasiswa — Fixasi tetap diperbolehkan karena seluruh tugas yang masuk ({targetGradedCount}) sudah dinilai.
            </p>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={bulkRevisionModalOpen}
        onClose={() => setBulkRevisionModalOpen(false)}
        title={`Kembalikan / Revisi Massal (${selectedRowKeys.length} Peserta)`}
        description="Seluruh peserta terpilih akan berstatus Perlu Revisi agar dapat mengunggah ulang tugasnya."
        footer={
          <>
            <Button variant="secondary" onClick={() => setBulkRevisionModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="bulk-revision-form" icon={RotateCcw}>
              Kembalikan ke Peserta
            </Button>
          </>
        }
      >
        <form id="bulk-revision-form" onSubmit={handleConfirmBulkRevision} className="space-y-3.5">
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
            Anda memilih <strong>{selectedRowKeys.length}</strong> pengumpulan tugas untuk
            dikembalikan (<strong>Perlu Revisi</strong>) tanpa perlu memasukkan nilai.
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">
              Catatan Umum untuk Semua Peserta Terpilih (Opsional)
            </label>
            <textarea
              rows={3}
              placeholder="Contoh: Format file salah atau dokumen kurang lengkap, silakan unggah ulang (boleh dikosongkan)..."
              value={bulkRevisionNote}
              onChange={(e) => setBulkRevisionNote(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
            />
          </div>
          {(() => {
            const selectedRowsList = filteredRows.filter((r) => selectedRowKeys.includes(r.rowKey));
            const hasExpired = selectedRowsList.some(isRowNormalDueExpired);
            if (!hasExpired && !bulkRevisionDueAt) return null;
            return (
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-1.5">
                <label className="block text-xs font-bold text-amber-950">
                  Deadline Revisi / Perpanjangan di Luar Jadwal (WIB)
                </label>
                <input
                  type="datetime-local"
                  value={bulkRevisionDueAt}
                  onChange={(e) => setBulkRevisionDueAt(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-amber-300 bg-white text-xs sm:text-sm"
                />
                <p className="text-[11px] text-amber-800">
                  Waktu pengerjaan utama sudah habis pada sebagian/seluruh peserta terpilih — tentukan batas waktu revisi agar mahasiswa tetap dapat mengumpulkan.
                </p>
              </div>
            );
          })()}
        </form>
      </Modal>
      <Modal
        open={Boolean(previewAllRow)}
        onClose={() => setPreviewAllRow(null)}
        title={
          previewAllRow
            ? `Preview Semua Tugas — ${previewAllRow.peserta.fullName} (${previewAllRow.assignment.code})`
            : 'Preview Semua Tugas'
        }
        description="Seluruh berkas, link, dan jawaban mahasiswa dihimpun dalam satu halaman gulir (scroll)."
        size="2xl"
        footer={
          <Button variant="secondary" onClick={() => setPreviewAllRow(null)}>
            Tutup Preview
          </Button>
        }
      >
        {previewAllRow ? (
          <div className="max-h-[72vh] overflow-y-auto space-y-5 pr-1">
            {extractSubmissionItems(previewAllRow).map((it, idx) => {
              const rawSrc = it.url || it.dataUrl || it.previewUrl || '';
              const embedSrc = rawSrc.includes('drive.google.com')
                ? rawSrc.replace(/\/view(\?.*)?$/, '/preview').replace(/\/edit(\?.*)?$/, '/preview')
                : rawSrc;
              const isImg =
                (it.type || '').startsWith('image/') ||
                /\.(png|jpg|jpeg|webp|gif)$/i.test(it.label || '');
              return (
                <div
                  key={it.key}
                  className="rounded-2xl border border-slate-200 bg-white overflow-hidden"
                >
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-800">
                      {idx + 1}. {it.label}
                    </span>
                    {rawSrc ? (
                      <a
                        href={rawSrc}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-brand-700 hover:bg-brand-50"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Buka di Tab Baru
                      </a>
                    ) : null}
                  </div>
                  <div className="p-3 bg-slate-50/40">
                    {it.kind === 'text' && it.answerText ? (
                      <p className="text-xs sm:text-sm text-slate-800 whitespace-pre-line p-2">
                        {it.answerText}
                      </p>
                    ) : isImg && embedSrc ? (
                      <img
                        src={embedSrc}
                        alt={it.label}
                        className="max-h-[460px] mx-auto rounded-xl border border-slate-200 object-contain"
                      />
                    ) : embedSrc ? (
                      <iframe
                        src={embedSrc}
                        title={it.label}
                        className="w-full h-[480px] rounded-xl border border-slate-200 bg-white"
                      />
                    ) : (
                      <p className="text-xs text-slate-400 italic p-2">
                        Tidak ada pratinjau tersedia.
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

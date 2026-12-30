import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  Sparkles,
  Printer,
  Save,
  Plus,
  Eye,
  ExternalLink,
  Video,
  Info,
  ArrowLeft,
  Mail,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { callGasApi, getGasUrl } from '../../utils/gasClient.js';
import { formatDateID, formatDateTimeID, nowWibIso } from '../../utils/geo.js';
import {
  formatNomorSurat,
  getEffectiveBAConfig,
  getInduksiScheduleParts,
  getManualFormFields,
  renderTemplateString,
} from '../../utils/templateParser.js';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { DynamicFormRenderer } from '../../components/ui/DynamicFormRenderer.jsx';
import { BeritaAcaraDocument } from '../../components/ui/BeritaAcaraDocument.jsx';
import { SignaturePad } from '../../components/ui/SignaturePad.jsx';

export function FasilitatorBeritaAcara({ induksiId }) {
  const { data, currentUser, generateBeritaAcara, syncFromDatabase, pushToast } = useApp();
  const isKetuaMode = currentUser?.role === 'peserta';

  const availableSessions = useMemo(() => {
    const openSessions = data.induksiList.filter((i) => i.status === 'open');
    if (isKetuaMode) {
      return openSessions.filter((i) => {
        const isKetua = data.ketuaKelasByInduksi?.[i.id] === currentUser?.id;
        const { reporterScheme } = getEffectiveBAConfig(data, i.id);
        return isKetua && (reporterScheme === 'ketua_kelas' || reporterScheme === 'both');
      });
    }
    return openSessions;
  }, [data, isKetuaMode, currentUser]);

  const [selectedInduksiId, setSelectedInduksiId] = useState(
    induksiId || availableSessions[0]?.id || ''
  );

  useEffect(() => {
    if (induksiId) setSelectedInduksiId(induksiId);
  }, [induksiId]);
  const effectiveInduksiId = availableSessions.some((s) => s.id === selectedInduksiId)
    ? selectedInduksiId
    : availableSessions[0]?.id || '';

  useEffect(() => {
    if (getGasUrl() && effectiveInduksiId) {
      syncFromDatabase(true);
    }
  }, [effectiveInduksiId]);

  const { template: effectiveTemplate, reporterScheme: baScheme } = useMemo(
    () => getEffectiveBAConfig(data, effectiveInduksiId),
    [data, effectiveInduksiId]
  );

  const orderedManualFields = useMemo(
    () => getManualFormFields(effectiveTemplate),
    [effectiveTemplate]
  );

  const canCreate =
    (currentUser?.role === 'fasilitator' && (baScheme === 'facilitator' || baScheme === 'both')) ||
    (currentUser?.role === 'peserta' && (baScheme === 'ketua_kelas' || baScheme === 'both'));

  const [baStep, setBaStep] = useState(1);
  const [execDate, setExecDate] = useState(() => nowWibIso().slice(0, 10));
  const [execTime, setExecTime] = useState('08:00 - 16:00 WIB');
  const [execDuration, setExecDuration] = useState('8 Jam');
  const [previewBA, setPreviewBA] = useState(null);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState('');
  const [pdfFileId, setPdfFileId] = useState('');
  const [pdfGenerating, setPdfGenerating] = useState(false);
  const lastPreviewFileIdRef = useRef('');
  const tempPreviewIdsRef = useRef([]);
  const [manualValues, setManualValues] = useState({});
  const [manualFiles, setManualFiles] = useState([]);
  const [signatureData, setSignatureData] = useState('');
  const [sigConfig, setSigConfig] = useState(() => ({
    widthPx: 160,
    heightPx: 72,
    boxWidthPx: 260,
    boxHeightPx: 124,
    behindText: true,
    opacity: 92,
    offsetY: 4,
    ...(effectiveTemplate.signatureConfig || {}),
  }));

  const userMap = useMemo(() => new Map(data.users.map((u) => [u.id, u])), [data.users]);

  const myBAs = useMemo(
    () =>
      data.beritaAcara.filter((b) =>
        isKetuaMode
          ? b.createdById === currentUser?.id
          : b.facilitatorId === currentUser?.id ||
            b.createdById === currentUser?.id ||
            b.autoSnapshot?.facilitatorName === currentUser?.fullName
      ),
    [data.beritaAcara, currentUser, isKetuaMode]
  );

  const myEmails = useMemo(
    () =>
      (data.emailOutbox || []).filter(
        (m) =>
          m.recipientId === currentUser?.id || m.recipientName === currentUser?.fullName
      ),
    [data.emailOutbox, currentUser]
  );

  const currentSnapshot = useMemo(() => {
    const induksi = data.induksiList.find((i) => i.id === effectiveInduksiId);
    const ketuaId = data.ketuaKelasByInduksi?.[effectiveInduksiId];
    const ketuaUser = ketuaId ? userMap.get(ketuaId) : null;
    const plots = isKetuaMode
      ? data.plotting.filter((p) => p.induksiId === effectiveInduksiId)
      : data.plotting.filter(
          (p) => p.induksiId === effectiveInduksiId && p.facilitatorId === currentUser?.id
        );
    const fasId = isKetuaMode ? plots[0]?.facilitatorId : currentUser?.id;
    const fasUser = fasId ? userMap.get(fasId) : currentUser;

    const rows = plots.map((p) => {
      const peserta = userMap.get(p.participantId);
      const att = data.attendance.find(
        (a) => a.induksiId === effectiveInduksiId && a.participantId === p.participantId
      );
      return {
        participantId: p.participantId,
        accountNo: peserta?.accountNo || '-',
        nim: peserta?.nim || peserta?.accountNo || '-',
        fullName: peserta?.fullName || '-',
        prodi: peserta?.prodi || '',
        rawStatus: att?.status || 'belum',
        status: att
          ? `${att.status.charAt(0).toUpperCase() + att.status.slice(1)}${
              att.mode === 'gps' ? ' (GPS)' : ''
            }`
          : 'Belum Presensi',
      };
    });

    const bidangStudiList = Array.from(
      new Set(rows.map((r) => r.prodi).filter((x) => x && x !== '-'))
    );
    const bidangStudi = bidangStudiList.join(', ') || '-';
    const plottedClasses = Array.from(
      new Set(
        plots
          .map((p) => (userMap.get(p.participantId)?.kelas || '').trim())
          .filter(Boolean)
      )
    );
    const primaryKelas = plottedClasses[0] || '';
    const cfMatch = primaryKelas
      ? (data.classFolders || []).find(
          (cf) =>
            cf.induksiId === effectiveInduksiId &&
            String(cf.kelas || '').trim().toLowerCase() === primaryKelas.toLowerCase()
        )
      : null;
    const directTaskFolderUrl =
      cfMatch?.taskFolderUrl ||
      (primaryKelas && induksi?.kelasTaskUrls?.[primaryKelas]) ||
      induksi?.taskFolderUrl ||
      '';
    const directRecordingFolderUrl =
      cfMatch?.recordingFolderUrl ||
      (primaryKelas && induksi?.kelasRecordingUrls?.[primaryKelas]) ||
      induksi?.recordingFolderUrl ||
      '';

    const pIds = new Set(plots.map((p) => p.participantId));
    const subs = data.submissions.filter(
      (s) => s.induksiId === effectiveInduksiId && pIds.has(s.participantId)
    );

    const sessionAssignments = data.assignments.filter(
      (a) => a.induksiId === effectiveInduksiId
    );

    const taskRows = plots.map((p) => {
      const peserta = userMap.get(p.participantId);
      const pSubs = subs.filter((s) => s.participantId === p.participantId);
      const gradedSubs = pSubs.filter((s) => s.score !== null && s.score !== undefined);
      const nilaiAkhir =
        gradedSubs.length > 0
          ? Math.round(
              (gradedSubs.reduce((acc, s) => acc + Number(s.score || 0), 0) / gradedSubs.length) *
                10
            ) / 10
          : '-';

      let statusLabel = 'Belum Mengumpulkan';
      if (pSubs.length > 0) {
        if (pSubs.some((s) => s.status === 'revision')) statusLabel = 'Perlu Revisi';
        else if (gradedSubs.length === pSubs.length) statusLabel = 'Sudah Dinilai';
        else statusLabel = 'Terkumpul';
      }

      const detailParts = [];
      const feedbackParts = [];
      pSubs.forEach((s) => {
        const asgObj = sessionAssignments.find((a) => a.id === s.assignmentId);
        const fieldMap = new Map(((asgObj?.fields) || []).map((f) => [f.id, f]));
        const itemScores = s.answers?._itemScores || {};
        const itemNotes = s.answers?._itemNotes || {};

        const fileItems = (s.files || []).map((f, fIdx) => {
          const pf = f.fieldId ? fieldMap.get(f.fieldId) : null;
          return {
            key: `file_${fIdx}_${f.name}`,
            label: pf?.label || f.name || `Item ${fIdx + 1}`,
          };
        });
        const fieldItems = ((asgObj?.fields) || [])
          .filter((f) => f.type !== 'file_upload' && s.answers?.[f.id] !== undefined && String(s.answers[f.id]).trim() !== '')
          .map((f) => ({ key: `field_${f.id}`, label: f.label || 'Tugas' }));
        const allItems = [...fileItems, ...fieldItems];

        if (allItems.length > 0 && Object.keys(itemScores).length > 0) {
          allItems.forEach((it, iIdx) => {
            const sc = itemScores[it.key];
            const nt = itemNotes[it.key];
            if (sc !== undefined && sc !== '') {
              detailParts.push(`${iIdx + 1}. ${it.label}: ${sc}${nt ? ` (${nt})` : ''}`);
            }
          });
        } else if (s.score !== null && s.score !== undefined) {
          detailParts.push(`${asgObj?.code || 'Tugas'}: ${s.score}`);
        }
        if (s.feedback && String(s.feedback).trim()) {
          feedbackParts.push(String(s.feedback).trim());
        }
      });

      return {
        accountNo: peserta?.accountNo || '-',
        nim: peserta?.nim || peserta?.accountNo || '-',
        fullName: peserta?.fullName || '-',
        bidangStudi: peserta?.prodi || '-',
        statusLabel,
        nilaiAkhir,
        finalScore: nilaiAkhir,
        detailNilai: detailParts.join(' | ') || '-',
        feedback: feedbackParts.join(' | ') || '-',
      };
    });

    const skSched = (data.studiKasusSchedules || []).find(
      (sc) => sc.induksiId === effectiveInduksiId && sc.facilitatorId === fasUser?.id
    );
    const activatedPakets =
      Array.isArray(skSched?.activatedPaketIds) && skSched.activatedPaketIds.length > 0
        ? skSched.activatedPaketIds
        : skSched?.paketId
        ? [skSched.paketId]
        : [];
    const skBank = data.studiKasusBank || [];

    const rekapAssignments = [];
    sessionAssignments.forEach((a) => {
      const hasSk = (a.fields || []).some((f) => f.type === 'studi_kasus');
      if (hasSk && activatedPakets.length > 0) {
        activatedPakets.forEach((pktId) => {
          const pkt = skBank.find((b) => b.id === pktId);
          rekapAssignments.push({
            id: `${a.id}__pkt__${pktId}`,
            baseAssignmentId: a.id,
            paketId: pktId,
            assignmentObj: a,
            title: `${a.code} (${pkt?.code || pktId})`,
          });
        });
      } else {
        rekapAssignments.push({
          id: a.id,
          baseAssignmentId: a.id,
          paketId: null,
          assignmentObj: a,
          title: a.title,
        });
      }
    });

    const rekapRows = plots.map((p) => {
      const peserta = userMap.get(p.participantId);
      const byAssignment = {};
      const scores = [];
      rekapAssignments.forEach((col) => {
        const asg = col.assignmentObj;
        const sub = subs.find(
          (s) => s.participantId === p.participantId && s.assignmentId === col.baseAssignmentId
        );
        const isSysAuto =
          asg?.gradingEvaluator === 'system' && asg?.autoSystemSubmitScore !== false;

        let cellScore = '-';
        if (col.paketId) {
          const pScores = sub?.answers?._paketScores || {};
          const pAns = sub?.answers?._paketAnswers?.[col.paketId];
          if (pScores[col.paketId] !== undefined) {
            cellScore = Number(pScores[col.paketId]);
            scores.push(cellScore);
          } else if (isSysAuto) {
            cellScore = pAns ? Number(asg?.maxScore ?? 100) : 0;
            scores.push(cellScore);
          } else if (activatedPakets.length === 1 && sub?.score !== null && sub?.score !== undefined) {
            cellScore = Number(sub.score);
            scores.push(cellScore);
          }
        } else if (sub && sub.score !== null && sub.score !== undefined) {
          cellScore = Number(sub.score);
          scores.push(cellScore);
        } else if (isSysAuto) {
          cellScore = 0;
          scores.push(0);
        }

        byAssignment[col.id] = {
          score: cellScore,
          feedback:
            sub?.feedback ||
            (sub?.submittedAt ? 'Terkumpul' : 'Belum Mengumpulkan'),
        };
      });
      const hasilAkhir =
        scores.length > 0
          ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10
          : '-';

      return {
        accountNo: peserta?.accountNo || '-',
        nim: peserta?.nim || peserta?.accountNo || '-',
        fullName: peserta?.fullName || '-',
        bidangStudi: peserta?.prodi || '-',
        byAssignment,
        hasilAkhir,
      };
    });

    return {
      induksiCode: induksi?.code || '-',
      induksiTitle: induksi?.title || '-',
      locationName: induksi?.locationName || '-',
      startAt: induksi?.startAt || '',
      endAt: induksi?.endAt || '',
      bidangStudi,
      facilitatorId: fasUser?.id || null,
      facilitatorEmail: fasUser?.email || '',
      facilitatorName: fasUser?.fullName || '-',
      ketuaKelasName: ketuaUser?.fullName || '-',
      reporterRole: isKetuaMode ? 'Ketua Kelas' : 'Dosen',
      reporterName: currentUser?.fullName || '-',
      baFolderId: induksi?.baFolderId || '',
      kelasName: primaryKelas || '-',
      taskFolderUrl: directTaskFolderUrl,
      recordingFolderUrl: directRecordingFolderUrl,
      totalPeserta: plots.length,
      hadir: rows.filter((r) => r.rawStatus === 'hadir').length,
      izin: rows.filter((r) => r.rawStatus === 'izin').length,
      sakit: rows.filter((r) => r.rawStatus === 'sakit').length,
      alpha: rows.filter((r) => r.rawStatus === 'alpha').length,
      belumAbsen: rows.filter((r) => r.rawStatus === 'belum').length,
      tugasTerkumpul: subs.length,
      tugasDinilai: subs.filter((s) => s.status === 'graded').length,
      attendanceMode: induksi?.attendanceMode === 'gps' ? 'Presensi Mandiri' : 'Oleh Fasilitator',
      pesertaRows: rows,
      taskRows,
      rekapAssignments,
      rekapRows,
    };
  }, [effectiveInduksiId, data, currentUser, isKetuaMode, userMap]);

  const draftDocNumber = formatNomorSurat(
    data.siteSettings?.baNumberFormat || '{{Nomor}}/BA/PPG-FITK/UINJKT/2026',
    data.beritaAcara.length + 1
  );

  const pickedDateField = orderedManualFields.find(
    (f) => f.type === 'date' && manualValues[f.id]
  );
  const effectiveSignedIso = pickedDateField
    ? `${manualValues[pickedDateField.id]}T08:00:00+07:00`
    : execDate
    ? `${execDate}T08:00:00+07:00`
    : nowWibIso();

  const handleManualValuesChange = (nextValues) => {
    const dateField = orderedManualFields.find((f) => f.type === 'date');
    if (dateField && nextValues[dateField.id] && nextValues[dateField.id] !== manualValues[dateField.id]) {
      const parts = getInduksiScheduleParts(`${nextValues[dateField.id]}T08:00:00+07:00`);
      const updated = { ...nextValues };
      orderedManualFields.forEach((f) => {
        if (f.id === dateField.id) return;
        const tk = (f.tagKey || f.label || '').trim().toLowerCase();
        if (tk === 'hari' || tk === 'hari pelaksanaan') updated[f.id] = parts.hari;
        else if (tk === 'tanggal' || tk === 'tanggal pelaksanaan') updated[f.id] = parts.tanggal;
        else if (tk === 'bulan' || tk === 'bulan pelaksanaan') updated[f.id] = parts.bulan;
        else if (tk === 'tahun' || tk === 'tahun pelaksanaan') updated[f.id] = parts.tahun;
        else if (tk === 'hari, tanggal' || tk === 'hari, tanggal pelaksanaan') updated[f.id] = parts.hariTanggal;
      });
      setManualValues(updated);
      return;
    }
    setManualValues(nextValues);
  };

  const liveMirrorBA = {
    docNumber: draftDocNumber,
    reporterRole: currentSnapshot.reporterRole,
    signedAt: effectiveSignedIso,
    autoSnapshot: {
      ...currentSnapshot,
      execTime,
      execDuration,
    },
    manualValues,
    facilitatorSignature: signatureData,
    signatureConfig: sigConfig,
  };

  const handleGeneratePdfPreview = async (signatureOnly = false) => {
    if (!effectiveTemplate?.sourceDocId || !getGasUrl()) return;
    setPdfGenerating(true);
    try {
      const sessionObj = data.induksiList.find((s) => s.id === effectiveInduksiId);
      const sched = getInduksiScheduleParts(effectiveSignedIso);
      const nipField = orderedManualFields.find(
        (f) => f.tagKey?.toLowerCase() === 'nip fasilitator' || f.tagKey?.toLowerCase() === 'nip dosen'
      );
      const nipVal = (nipField && manualValues[nipField.id]) || manualValues['ba-f-nip'] || '-';
      const previewValueMap = {
        'Nomor Surat': draftDocNumber,
        Hari: sched.hari,
        'Hari Pelaksanaan': sched.hari,
        Tanggal: sched.tanggal,
        'Tanggal Pelaksanaan': sched.tanggal,
        Bulan: sched.bulan,
        'Bulan Pelaksanaan': sched.bulan,
        Tahun: sched.tahun,
        'Tahun Pelaksanaan': sched.tahun,
        'Hari, Tanggal': sched.hariTanggal,
        'Hari, Tanggal Pelaksanaan': sched.hariTanggal,
        Waktu: execTime,
        Durasi: execDuration,
        'Bidang Studi': currentSnapshot.bidangStudi,
        Fasilitator: currentSnapshot.facilitatorName,
        Dosen: currentSnapshot.facilitatorName,
        'Nama Fasilitator': currentSnapshot.facilitatorName,
        'Nama Dosen': currentSnapshot.facilitatorName,
        'NIP Fasilitator': nipVal,
        'NIP Dosen': nipVal,
        'Link Folder Tugas': currentSnapshot.taskFolderUrl,
        'Link Rekaman': currentSnapshot.recordingFolderUrl,
      };
      orderedManualFields.forEach((f) => {
        if (f.tagKey && manualValues[f.id] !== undefined) {
          previewValueMap[f.tagKey] = manualValues[f.id];
        }
      });
      Object.entries(effectiveTemplate.placeholderMappings || {}).forEach(([tagKey, cfg]) => {
        if (cfg?.source === 'system' && cfg?.systemField && previewValueMap[cfg.systemField] !== undefined) {
          previewValueMap[tagKey] = previewValueMap[cfg.systemField];
        }
      });

      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const baseVerify = data.siteSettings?.verificationBaseUrl?.trim()
        ? `${data.siteSettings.verificationBaseUrl.replace(/\/$/, '')}${
            data.siteSettings.verificationBaseUrl.includes('?') ? '&' : '?verify='
          }`
        : `${origin}/?verify=`;

      const documentationImages = signatureOnly
        ? []
        : (manualFiles || [])
            .filter((file) => file?.dataUrl && String(file.dataUrl).startsWith('data:image/'))
            .map((file) => {
              const matchedField = orderedManualFields.find((f) => f.id === file.fieldId);
              return {
                tagKey: matchedField?.tagKey || 'Dokumentasi',
                name: file.name || 'dokumentasi.png',
                dataUrl: file.dataUrl,
              };
            });

      const res = await callGasApi('ba.generateFromTemplate', {
        template_doc_id: effectiveTemplate.sourceDocId,
        ba_folder_id: sessionObj?.baFolderId || '',
        output_name: `Preview_BA_${sessionObj?.code || 'Induksi'}_${Date.now()}`,
        prev_preview_file_id: lastPreviewFileIdRef.current || '',
        replacements: signatureOnly ? {} : previewValueMap,
        signature_base64: signatureData || '',
        sig_width_px: sigConfig.widthPx || 160,
        sig_height_px: sigConfig.heightPx || 72,
        behind_text: Boolean(sigConfig.behindText),
        signature_only: signatureOnly,
        sig_align: sigConfig.align || 'center',
        sig_offset_x: sigConfig.offsetX || 0,
        sig_offset_y: sigConfig.offsetY || 0,
        verification_url: `${baseVerify}${encodeURIComponent(liveMirrorBA.docNumber || '')}`,
        peserta_rows: signatureOnly ? null : liveMirrorBA.autoSnapshot?.pesertaRows || [],
        task_rows: signatureOnly ? null : liveMirrorBA.autoSnapshot?.taskRows || [],
        documentation_images: documentationImages,
      });
      if (res?.ok && res?.data?.preview_url) {
        setPdfPreviewUrl(res.data.preview_url);
        if (res.data.pdf_file_id) {
          lastPreviewFileIdRef.current = res.data.pdf_file_id;
          tempPreviewIdsRef.current.push(res.data.pdf_file_id);
        }
        if (!signatureOnly && res.data.pdf_file_id) {
          setPdfFileId(res.data.pdf_file_id);
        }
        if (!signatureOnly && Array.isArray(res.data.doc_images_missing) && res.data.doc_images_missing.length > 0) {
          pushToast(
            `Peringatan: Gambar dokumentasi (${res.data.doc_images_missing.join(', ')}) tidak masuk ke Docs. Pastikan placeholder {{Dokumentasi}} ada di template dan file berupa gambar (PNG/JPG).`,
            'warning'
          );
        }
      } else if (res && !res.ok) {
        pushToast(res.message || 'Gagal menyusun Preview PDF Asli dari Google Docs.', 'warning');
      }
    } catch (err) {
      pushToast(`Gagal menyusun Preview PDF Asli: ${err?.message || 'Cek koneksi GAS'}`, 'warning');
    } finally {
      setPdfGenerating(false);
    }
  };

  useEffect(() => {
    if (baStep === 1 && pdfPreviewUrl) {
      setPdfPreviewUrl('');
    }
    if (baStep === 3 && effectiveTemplate?.sourceDocId && getGasUrl()) {
      handleGeneratePdfPreview(false);
    }
  }, [baStep]);

  // Sinkronkan posisi & ukuran TTD langsung ke PDF Google Docs di Step 2 (debounce 750ms)
  useEffect(() => {
    if (baStep !== 2 || !effectiveTemplate?.sourceDocId || !getGasUrl()) return;
    const timer = window.setTimeout(() => {
      handleGeneratePdfPreview(true);
    }, 750);
    return () => window.clearTimeout(timer);
  }, [
    baStep,
    signatureData,
    sigConfig.widthPx,
    sigConfig.heightPx,
    sigConfig.offsetX,
    sigConfig.offsetY,
    sigConfig.align,
    sigConfig.behindText,
  ]);

  const validateStep1 = () => {
    for (const field of orderedManualFields) {
      if (field.required === false) continue;
      if (field.type === 'file_upload') {
        const uploaded = (manualFiles || []).filter((mf) => !mf.fieldId || mf.fieldId === field.id);
        if (uploaded.length === 0) {
          pushToast(`Isian wajib belum diunggah: "${field.label}"`, 'warning');
          return false;
        }
        const imgFile = uploaded[0];
        if (!imgFile.dataUrl && imgFile.size > 5 * 1024 * 1024) {
          pushToast(
            `Peringatan: Ukuran file "${imgFile.name}" terlalu besar (>5 MB) sehingga tidak dapat disisipkan ke Docs.`,
            'warning'
          );
          return false;
        }
      } else {
        const isNip = /nip/i.test(`${field.tagKey || ''} ${field.label || ''}`);
        if (isNip) continue;
        const val = manualValues[field.id];
        const empty = Array.isArray(val)
          ? val.length === 0
          : val === undefined || val === null || String(val).trim() === '';
        if (empty) {
          pushToast(`Isian wajib belum diisi: "${field.label}"`, 'warning');
          return false;
        }
      }
    }
    return true;
  };

  const fixationEntry = (data.fixations || {})[`${effectiveInduksiId}::${currentUser?.id}`];
  const isAttendanceFixed = Boolean(fixationEntry?.attendanceFixedAt);
  const isGradingFixed = Boolean(fixationEntry?.gradingFixedAt);

  const gradingAudit = useMemo(() => {
    const sessionAssignments = data.assignments.filter(
      (a) =>
        a.induksiId === effectiveInduksiId &&
        (a.status === 'published' || a.status === 'closed')
    );
    const activeAsgIds = new Set(sessionAssignments.map((a) => a.id));
    const myParticipantIds = new Set(
      data.plotting
        .filter((p) => p.induksiId === effectiveInduksiId && p.facilitatorId === currentUser?.id)
        .map((p) => p.participantId)
    );
    const rawMySubs = data.submissions.filter(
      (s) =>
        s.induksiId === effectiveInduksiId &&
        activeAsgIds.has(s.assignmentId) &&
        myParticipantIds.has(s.participantId)
    );
    const subByPair = new Map();
    rawMySubs.forEach((s) => {
      const k = `${s.assignmentId}::${s.participantId}`;
      const prev = subByPair.get(k);
      if (!prev) {
        subByPair.set(k, s);
        return;
      }
      const sTime = String(s.gradedAt || s.submittedAt || '');
      const pTime = String(prev.gradedAt || prev.submittedAt || '');
      if (
        (s.status === 'graded' && prev.status !== 'graded') ||
        (s.status === prev.status && sTime >= pTime)
      ) {
        subByPair.set(k, s);
      }
    });
    const mySubs = Array.from(subByPair.values());
    const gradedCount = mySubs.filter((s) => s.status === 'graded').length;
    const ungradedSubmittedSubs = mySubs.filter((s) => s.status === 'submitted');
    const ungradedSubmittedCount = ungradedSubmittedSubs.length;
    const revisionSubs = mySubs.filter((s) => s.status === 'revision');
    const revisionCount = revisionSubs.length;
    const hasAssignments = sessionAssignments.length > 0;
    const formatSubNames = (list) =>
      list
        .slice(0, 3)
        .map((s) => userMap.get(s.participantId)?.fullName || s.participantId)
        .join(', ') + (list.length > 3 ? ', ...' : '');
    let blockReason = '';
    if (hasAssignments && revisionCount > 0) {
      blockReason = `Masih ada ${revisionCount} tugas mahasiswa berstatus Perlu Revisi (${formatSubNames(revisionSubs)}). Mahasiswa harus memperbaiki dan Dosen wajib menilai ulang (atau Batalkan Fixasi Tugas untuk memperbarui) sebelum membuat Berita Acara.`;
    } else if (hasAssignments && ungradedSubmittedCount > 0) {
      blockReason = `Masih ada ${ungradedSubmittedCount} tugas yang sudah dikumpulkan mahasiswa tetapi belum dinilai (${formatSubNames(ungradedSubmittedSubs)}). Harap nilai seluruh tugas yang masuk sebelum generate Berita Acara.`;
    } else if (hasAssignments && gradedCount === 0) {
      blockReason =
        'Belum ada tugas yang dinilai sama sekali pada sesi ini. Nilai tugas mahasiswa terlebih dahulu sebelum membuat Berita Acara.';
    }
    return {
      hasAssignments,
      gradedCount,
      ungradedSubmittedCount,
      revisionCount,
      hasBlocker: Boolean(blockReason),
      blockReason,
    };
  }, [data.assignments, data.plotting, data.submissions, effectiveInduksiId, currentUser?.id]);

  const isReadyForPreview =
    isAttendanceFixed && isGradingFixed && !gradingAudit.hasBlocker;

  const validateStep2 = () => {
    if (!signatureData) {
      pushToast('Silakan buat atau unggah Tanda Tangan terlebih dahulu sebelum ke Preview Lengkap.', 'warning');
      return false;
    }
    if (gradingAudit.hasBlocker) {
      pushToast(gradingAudit.blockReason, 'warning');
      return false;
    }
    if (!isAttendanceFixed || !isGradingFixed) {
      const missingParts = [];
      if (!isAttendanceFixed) missingParts.push('Presensi');
      if (!isGradingFixed) missingParts.push('Tugas');
      pushToast(
        `Tidak dapat lanjut ke Preview: harap lakukan Fixasi ${missingParts.join(' dan ')} terlebih dahulu di menu ${missingParts.join(' / ')}.`,
        'warning'
      );
      return false;
    }
    return true;
  };

  const goToStep = (targetStep) => {
    if (targetStep <= baStep) {
      setBaStep(targetStep);
      return;
    }
    if (baStep === 1 && targetStep >= 2) {
      if (!validateStep1()) return;
      if (targetStep === 3 && !validateStep2()) {
        setBaStep(2);
        return;
      }
      setBaStep(targetStep);
      return;
    }
    if (baStep === 2 && targetStep === 3) {
      if (!validateStep2()) return;
      setBaStep(3);
    }
  };

  const handlePublish = () => {
    if (!validateStep1() || !validateStep2()) return;
    const submitTimeIso = effectiveSignedIso;
    const sched = getInduksiScheduleParts(submitTimeIso);
    const nipField = orderedManualFields.find(
      (f) => f.tagKey?.toLowerCase() === 'nip fasilitator' || f.tagKey?.toLowerCase() === 'nip dosen'
    );
    const nipVal = (nipField && manualValues[nipField.id]) || manualValues['ba-f-nip'] || '-';
    const valueMap = {
      'Nomor Surat': draftDocNumber,
      Hari: sched.hari,
      Tanggal: sched.tanggal,
      Bulan: sched.bulan,
      Tahun: sched.tahun,
      'Hari, Tanggal': sched.hariTanggal,
      Waktu: execTime,
      Durasi: execDuration,
      'Bidang Studi': currentSnapshot.bidangStudi,
      Fasilitator: currentSnapshot.facilitatorName,
      Dosen: currentSnapshot.facilitatorName,
      'Nama Fasilitator': currentSnapshot.facilitatorName,
      'Nama Dosen': currentSnapshot.facilitatorName,
      'NIP Fasilitator': nipVal,
      'NIP Dosen': nipVal,
      'Link Folder Tugas': currentSnapshot.taskFolderUrl || 'Belum ditautkan Admin',
      'Link Rekaman': currentSnapshot.recordingFolderUrl || 'Belum ditautkan Admin',
    };
    orderedManualFields.forEach((f) => {
      if (f.tagKey) valueMap[f.tagKey] = manualValues[f.id] || '';
    });
    Object.entries(effectiveTemplate.placeholderMappings || {}).forEach(([tagKey, cfg]) => {
      if (cfg?.source === 'system' && cfg?.systemField && valueMap[cfg.systemField] !== undefined) {
        valueMap[tagKey] = valueMap[cfg.systemField];
      }
    });

    const saved = generateBeritaAcara({
      templateId: effectiveTemplate.id,
      templateSnapshot: effectiveTemplate,
      induksiId: effectiveInduksiId,
      facilitatorId: isKetuaMode ? null : currentUser?.id,
      createdById: currentUser?.id,
      reporterRole: currentSnapshot.reporterRole,
      docNumber: draftDocNumber,
      autoSnapshot: {
        ...currentSnapshot,
        nipFasilitator: nipVal,
        hariTanggal: sched.hariTanggal,
        execTime,
        execDuration,
      },
      manualValues,
      manualFiles,
      documentationImages: (manualFiles || [])
        .filter((file) => file?.dataUrl && String(file.dataUrl).startsWith('data:image/'))
        .map((file) => {
          const matchedField = orderedManualFields.find((f) => f.id === file.fieldId);
          return {
            tagKey: matchedField?.tagKey || 'Dokumentasi',
            name: file.name || 'dokumentasi.png',
            dataUrl: file.dataUrl,
          };
        }),
      facilitatorSignature: signatureData,
      signatureConfig: sigConfig,
      driveFileId: pdfFileId || '',
      driveUrl: pdfFileId ? `https://drive.google.com/uc?export=download&id=${pdfFileId}` : '',
      tempPreviewIds: [...tempPreviewIdsRef.current],
      replacements: valueMap,
      renderedText: renderTemplateString(effectiveTemplate.rawContent || '', valueMap),
    });
    const issuedPreviewUrl =
      pdfPreviewUrl ||
      (pdfFileId ? `https://drive.google.com/file/d/${pdfFileId}/preview` : '');
    setBaStep(1);
    setManualValues({});
    setSignatureData('');
    setPdfPreviewUrl('');
    setPdfFileId('');
    lastPreviewFileIdRef.current = '';
    tempPreviewIdsRef.current = [];
    setPreviewBA(saved ? { ...saved, pdfPreviewUrl: issuedPreviewUrl } : null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Berita Acara ({isKetuaMode ? 'Ketua Kelas' : 'Dosen'})
          </h2>
          <p className="text-sm text-slate-500">
            Isi form pelaksanaan → Preview → Tanda Tangan → Preview Akhir → Kirim Berita Acara.
          </p>
        </div>
        {availableSessions.length > 0 ? (
          <select
            value={effectiveInduksiId}
            onChange={(e) => {
              setSelectedInduksiId(e.target.value);
              setBaStep(1);
            }}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800"
          >
            {availableSessions.map((ind) => (
              <option key={ind.id} value={ind.id}>
                {ind.code} — {ind.title}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {!canCreate ? (
        <div className="p-4 rounded-2xl border border-sky-200 bg-sky-50/80 text-sky-900 flex items-start gap-3">
          <Info className="w-5 h-5 text-sky-700 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold">
              Skema Berita Acara saat ini ditugaskan ke:{' '}
              {baScheme === 'ketua_kelas' ? 'Ketua Kelas' : 'Dosen'}
            </p>
            <p className="text-xs text-sky-800 mt-0.5">
              Admin mengatur penanggung jawab pembuatan Berita Acara melalui menu Pengaturan.
            </p>
          </div>
        </div>
      ) : effectiveInduksiId ? (
        (() => {
          const existingBAForSession = myBAs.find((b) => b.induksiId === effectiveInduksiId);
          if (existingBAForSession) {
            return (
              <Card className="space-y-4 border-emerald-200 bg-emerald-50/40">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <Badge tone="brand">Sudah Terbit &amp; Terkirim Email</Badge>
                    <h3 className="text-base font-extrabold text-slate-900">
                      Berita Acara Sesi Ini Sudah Diterbitkan ({existingBAForSession.docNumber})
                    </h3>
                    <p className="text-xs text-slate-600">
                      Diterbitkan pada {formatDateTimeID(existingBAForSession.signedAt)}. Berita Acara yang sudah dikirim ke email tidak dapat dibuat ulang oleh Dosen.
                    </p>
                  </div>
                  <Button
                    icon={Eye}
                    onClick={() => setPreviewBA(existingBAForSession)}
                  >
                    Lihat &amp; Cetak PDF
                  </Button>
                </div>
              </Card>
            );
          }
          return (
        <div className="space-y-4">
          {/* 4-Step Progress Bar */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 1, label: '1. Isi Form Pelaksanaan' },
              { id: 2, label: '2. Tanda Tangan & Posisi' },
              { id: 3, label: '3. Preview Lengkap & Kirim' },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => goToStep(st.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                  baStep === st.id
                    ? 'bg-brand-600 text-white shadow-card'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          {baStep === 1 ? (
            <div className="space-y-4">
              {/* Link Folder Kelas langsung */}
              <div className="p-4 rounded-2xl bg-brand-50/70 border border-brand-200/80 space-y-2.5">
                <div className="flex items-center gap-2 text-brand-800">
                  <Sparkles className="w-4 h-4" />
                  <p className="text-xs font-extrabold uppercase tracking-wide">
                    Link Folder Drive Kelas {currentSnapshot.kelasName !== '-' ? `(${currentSnapshot.kelasName})` : ''} &amp; Data Auto-Fill
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {currentSnapshot.taskFolderUrl ? (
                    <a
                      href={currentSnapshot.taskFolderUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-brand-200 text-xs font-bold text-brand-700 hover:bg-brand-50"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Folder Tugas Kelas
                    </a>
                  ) : (
                    <span className="text-[11px] text-slate-500 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                      Link Folder Tugas belum diatur
                    </span>
                  )}
                  {currentSnapshot.recordingFolderUrl ? (
                    <a
                      href={currentSnapshot.recordingFolderUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-sky-200 text-xs font-bold text-sky-700 hover:bg-sky-50"
                    >
                      <Video className="w-3.5 h-3.5" />
                      Folder Rekaman Kelas
                    </a>
                  ) : (
                    <span className="text-[11px] text-slate-500 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                      Link Folder Rekaman belum diatur
                    </span>
                  )}
                </div>
              </div>

              <DynamicFormRenderer
                fields={orderedManualFields}
                values={manualValues}
                files={manualFiles}
                onChange={handleManualValuesChange}
                onFilesChange={setManualFiles}
              />

              <div className="flex justify-end">
                <Button icon={Eye} onClick={() => goToStep(2)}>
                  Lanjut ke Tanda Tangan →
                </Button>
              </div>
            </div>
          ) : null}

          {baStep === 2 ? (
            <div className="space-y-4">
              {!isReadyForPreview ? (
                <div className="p-4 rounded-2xl border border-amber-300 bg-amber-50/90 text-amber-950 space-y-2">
                  <p className="text-xs sm:text-sm font-extrabold">
                    Syarat Sebelum Lanjut ke Tahap 3 (Preview Lengkap):
                  </p>
                  <p className="text-xs leading-relaxed">
                    Presensi dan Penilaian Tugas pada sesi ini wajib dinilai &amp;{' '}
                    <strong>difixasi</strong> terlebih dahulu sebelum Berita Acara dapat dipreview &amp; diterbitkan. Data yang sudah difixasi tidak dapat diedit kembali.
                  </p>
                  {gradingAudit.hasBlocker ? (
                    <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                      {gradingAudit.blockReason}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Badge tone={isAttendanceFixed ? 'brand' : 'danger'}>
                      Presensi: {isAttendanceFixed ? 'Sudah Difixasi' : 'Belum Difixasi'}
                    </Badge>
                    <Badge tone={isGradingFixed ? 'brand' : 'danger'}>
                      Tugas: {isGradingFixed ? 'Sudah Difixasi' : 'Belum Difixasi'}
                    </Badge>
                    {gradingAudit.hasAssignments ? (
                      <Badge tone={gradingAudit.hasBlocker ? 'danger' : 'brand'}>
                        Penilaian Masuk:{' '}
                        {gradingAudit.revisionCount > 0
                          ? `${gradingAudit.revisionCount} Perlu Revisi`
                          : gradingAudit.ungradedSubmittedCount > 0
                          ? `${gradingAudit.ungradedSubmittedCount} Menunggu Nilai`
                          : gradingAudit.gradedCount === 0
                          ? 'Belum Dinilai Sama Sekali'
                          : `${gradingAudit.gradedCount} Sudah Dinilai`}
                      </Badge>
                    ) : null}
                  </div>
                </div>
              ) : null}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button variant="secondary" icon={ArrowLeft} onClick={() => setBaStep(1)}>
                  Kembali Edit Form
                </Button>
                <div className="flex items-center gap-2">
                  {effectiveTemplate?.sourceDocId && getGasUrl() ? (
                    <Button
                      variant="secondary"
                      icon={Eye}
                      disabled={pdfGenerating}
                      onClick={() => handleGeneratePdfPreview(true)}
                    >
                      {pdfGenerating ? 'Memasang TTD...' : 'Terapkan Posisi TTD'}
                    </Button>
                  ) : null}
                  <Button icon={Eye} onClick={() => goToStep(3)}>
                    Lanjut ke Preview Lengkap &amp; Kirim →
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                <div className="xl:col-span-6 space-y-4">
                  <SignaturePad
                    value={signatureData}
                    onChange={setSignatureData}
                    label="Tanda Tangan Dosen (Behind Text)"
                  />
                  <Card padding="p-4" className="space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-extrabold text-slate-800">
                        Penyesuaian Ukuran TTD di Kotak
                      </p>
                      <label className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(sigConfig.behindText)}
                          onChange={(e) =>
                            setSigConfig((prev) => ({ ...prev, behindText: e.target.checked }))
                          }
                          className="accent-brand-600 w-4 h-4 rounded"
                        />
                        Behind Text
                      </label>
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-600">
                          Lebar: <strong className="tabular-nums">{sigConfig.widthPx}px</strong>
                        </span>
                        <input
                          type="range"
                          min={80}
                          max={280}
                          value={sigConfig.widthPx}
                          onChange={(e) =>
                            setSigConfig((prev) => ({ ...prev, widthPx: Number(e.target.value) }))
                          }
                          className="w-full accent-brand-600"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-600">
                          Tinggi: <strong className="tabular-nums">{sigConfig.heightPx}px</strong>
                        </span>
                        <input
                          type="range"
                          min={36}
                          max={140}
                          value={sigConfig.heightPx}
                          onChange={(e) =>
                            setSigConfig((prev) => ({ ...prev, heightPx: Number(e.target.value) }))
                          }
                          className="w-full accent-brand-600"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-600">
                          Geser Atas/Bawah: <strong className="tabular-nums">{sigConfig.offsetY}px</strong>
                        </span>
                        <input
                          type="range"
                          min={-40}
                          max={60}
                          value={sigConfig.offsetY}
                          onChange={(e) =>
                            setSigConfig((prev) => ({ ...prev, offsetY: Number(e.target.value) }))
                          }
                          className="w-full accent-brand-600"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-600">
                          Geser Kiri/Kanan: <strong className="tabular-nums">{sigConfig.offsetX || 0}px</strong>
                        </span>
                        <input
                          type="range"
                          min={-80}
                          max={120}
                          value={sigConfig.offsetX || 0}
                          onChange={(e) =>
                            setSigConfig((prev) => ({ ...prev, offsetX: Number(e.target.value) }))
                          }
                          className="w-full accent-brand-600"
                        />
                      </label>
                      <div className="col-span-2 flex items-center justify-between gap-2 pt-1">
                        <span className="font-semibold text-slate-600">Posisi di Kolom:</span>
                        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                          {[
                            ['left', 'Kiri'],
                            ['center', 'Tengah'],
                            ['right', 'Kanan'],
                          ].map(([al, lbl]) => (
                            <button
                              key={al}
                              type="button"
                              onClick={() => setSigConfig((prev) => ({ ...prev, align: al }))}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                                (sigConfig.align || 'center') === al
                                  ? 'bg-brand-600 text-white'
                                  : 'text-slate-600'
                              }`}
                            >
                              {lbl}
                            </button>
                          ))}
                        </div>
                      </div>
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-600">
                          Opasitas: <strong className="tabular-nums">{sigConfig.opacity}%</strong>
                        </span>
                        <input
                          type="range"
                          min={40}
                          max={100}
                          value={sigConfig.opacity}
                          onChange={(e) =>
                            setSigConfig((prev) => ({ ...prev, opacity: Number(e.target.value) }))
                          }
                          className="w-full accent-brand-600"
                        />
                      </label>
                    </div>
                  </Card>
                </div>
                <div className="xl:col-span-6 xl:sticky xl:top-4 space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-brand-700">
                      Preview Langsung di Google Docs
                    </span>
                    {pdfGenerating ? (
                      <span className="text-[11px] font-semibold text-amber-600">
                        Menyinkronkan posisi TTD ke Docs...
                      </span>
                    ) : null}
                  </div>
                  <div className="max-h-[78vh] overflow-y-auto rounded-2xl">
                    <BeritaAcaraDocument
                      template={effectiveTemplate}
                      beritaAcara={liveMirrorBA}
                      pdfPreviewUrl={pdfPreviewUrl}
                      verificationBaseUrl={data.siteSettings?.verificationBaseUrl}
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {baStep === 3 ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button variant="secondary" icon={ArrowLeft} onClick={() => setBaStep(2)}>
                  Ubah Tanda Tangan
                </Button>
                <div className="flex flex-wrap items-center gap-2">
                  {effectiveTemplate?.sourceDocId && getGasUrl() ? (
                    <Button
                      variant="secondary"
                      icon={Eye}
                      disabled={pdfGenerating}
                      onClick={() => handleGeneratePdfPreview(false)}
                    >
                      {pdfGenerating ? 'Menyusun PDF Lengkap...' : 'Refresh Preview PDF Lengkap'}
                    </Button>
                  ) : null}
                  <Button variant="secondary" icon={Printer} onClick={() => window.print()}>
                    Cetak PDF
                  </Button>
                  <Button icon={Save} onClick={handlePublish}>
                    Kirim &amp; Terbitkan Berita Acara
                  </Button>
                </div>
              </div>
              {pdfPreviewUrl ? (
                <iframe
                  src={pdfPreviewUrl}
                  title="Preview PDF Resmi Berita Acara"
                  className="w-full h-[78vh] rounded-2xl border border-slate-300 bg-white shadow-sm"
                />
              ) : (
                <BeritaAcaraDocument
                  template={effectiveTemplate}
                  beritaAcara={liveMirrorBA}
                  verificationBaseUrl={data.siteSettings?.verificationBaseUrl}
                />
              )}
            </div>
          ) : null}
        </div>
          );
        })()
      ) : null}

      <Card className="space-y-4">
        <CardHeader
          title="Arsip Berita Acara"
          description="Tersimpan rapi dengan tanda tangan Behind Text dan tautan folder Drive."
        />

        {myBAs.length === 0 ? (
          <div className="p-10 text-center border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
            <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-bold text-slate-700">Belum ada Berita Acara diterbitkan</p>
            <p className="text-xs text-slate-500 mt-1">
              {canCreate
                ? 'Klik "Buat Berita Acara" untuk mengisi form sambil melihat mirror preview langsung.'
                : 'Menunggu penerbitan Berita Acara oleh penanggung jawab.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {myBAs.map((ba) => (
              <div
                key={ba.id}
                className="p-4 rounded-2xl border border-slate-200 bg-slate-50/60 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge tone="brand">{ba.autoSnapshot?.induksiCode}</Badge>
                      <Badge tone="neutral">{ba.reporterRole || 'Fasilitator'}</Badge>
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 mt-2">
                      {ba.autoSnapshot?.induksiTitle}
                    </h4>
                    <p className="text-xs text-slate-500 tabular-nums mt-0.5">{ba.docNumber}</p>
                  </div>
                  <Badge tone="info">Terbit</Badge>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-600 pt-2 border-t border-slate-200/70">
                  <span>
                    Hadir {ba.autoSnapshot?.hadir}/{ba.autoSnapshot?.totalPeserta} •{' '}
                    {formatDateTimeID(ba.signedAt)}
                  </span>
                  <Button size="sm" variant="secondary" icon={Eye} onClick={() => setPreviewBA(ba)}>
                    Lihat / Cetak
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {!isKetuaMode && myEmails.length > 0 ? (
        <Card className="space-y-3">
          <CardHeader
            title={`Notifikasi Masuk ke Email (${currentUser?.email || 'Fasilitator'})`}
            description="Setiap Berita Acara yang selesai dibuat (baik oleh Anda maupun Ketua Kelas) otomatis dikirim ke email Anda."
          />
          <div className="space-y-2">
            {myEmails.map((mail) => (
              <div
                key={mail.id}
                className="p-3.5 rounded-2xl border border-brand-100 bg-brand-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <Mail className="w-4 h-4 text-brand-700 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">{mail.subject}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Dikirim ke <span className="font-semibold">{mail.recipientEmail}</span> • Oleh{' '}
                      {mail.reporterName} ({mail.reporterRole})
                    </p>
                  </div>
                </div>
                <Badge tone="brand">{formatDateTimeID(mail.sentAt)}</Badge>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <Modal
        open={Boolean(previewBA)}
        onClose={() => setPreviewBA(null)}
        title="Pratinjau Dokumen Berita Acara"
        description="Dokumen resmi lengkap dengan data, tabel, dan tanda tangan."
        size="2xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPreviewBA(null)}>
              Tutup
            </Button>
            {(() => {
              const liveBa =
                (previewBA && data.beritaAcara.find((b) => b.id === previewBA.id)) || previewBA;
              const dlUrl = liveBa?.driveFileId
                ? `https://drive.google.com/uc?export=download&id=${liveBa.driveFileId}`
                : liveBa?.driveUrl || '';
              return dlUrl ? (
                <a
                  href={dlUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold hover:bg-brand-700"
                >
                  <Printer className="w-4 h-4" />
                  Unduh PDF Asli
                </a>
              ) : (
                <Button icon={Printer} onClick={() => window.print()}>
                  Cetak / Simpan PDF
                </Button>
              );
            })()}
          </>
        }
      >
        {(() => {
          const liveBa =
            (previewBA && data.beritaAcara.find((b) => b.id === previewBA.id)) || previewBA;
          const modalPdfUrl =
            previewBA?.pdfPreviewUrl ||
            (liveBa?.driveFileId
              ? `https://drive.google.com/file/d/${liveBa.driveFileId}/preview`
              : '');
          return (
            <BeritaAcaraDocument
              template={
                liveBa?.templateSnapshot ||
                getEffectiveBAConfig(data, liveBa?.induksiId).template
              }
              beritaAcara={liveBa}
              pdfPreviewUrl={modalPdfUrl}
              verificationBaseUrl={data.siteSettings?.verificationBaseUrl}
              onOpenVerification={(docNum) => {
                setPreviewBA(null);
                window.open(`/?verify=${encodeURIComponent(docNum)}`, '_blank');
              }}
            />
          );
        })()}
      </Modal>
    </div>
  );
}

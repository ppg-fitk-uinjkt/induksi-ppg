import React, { useMemo, useState } from 'react';
import {
  Save,
  Plus,
  Trash2,
  UploadCloud,
  Link2,
  ScanText,
  FileText,
  Eye,
  PenTool,
  ArrowUp,
  ArrowDown,
  Copy,
  Database,
  Edit3,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { FIELD_TYPES } from '../../data/seedData.js';
import {
  extractDocxContent,
  extractGoogleDocId,
  extractPlaceholders,
  keyToLabel,
} from '../../utils/templateParser.js';
import { callGasApi, getGasUrl } from '../../utils/gasClient.js';
import { nowWibIso } from '../../utils/geo.js';
import { Card } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { BeritaAcaraDocument } from '../../components/ui/BeritaAcaraDocument.jsx';

const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-100';

const DEFAULT_SIG = {
  widthPx: 160,
  heightPx: 72,
  boxWidthPx: 260,
  boxHeightPx: 124,
  behindText: true,
  opacity: 92,
  offsetY: 4,
};

const SYSTEM_HEADER_OPTIONS = [
  { key: 'Nomor Surat', label: 'Nomor Surat (Otomatis Urutan)' },
  { key: 'Hari', label: 'Hari (Pelaksanaan WIB)' },
  { key: 'Tanggal', label: 'Tanggal (Pelaksanaan WIB)' },
  { key: 'Bulan', label: 'Bulan (Pelaksanaan WIB)' },
  { key: 'Tahun', label: 'Tahun (Pelaksanaan WIB)' },
  { key: 'Hari, Tanggal', label: 'Hari, Tanggal Lengkap' },
  { key: 'Waktu', label: 'Waktu Pelaksanaan' },
  { key: 'Durasi', label: 'Durasi Pelaksanaan' },
  { key: 'Bidang Studi', label: 'Bidang Studi (dari Plotting)' },
  { key: 'Dosen', label: 'Nama Dosen (dari Plotting)' },
  { key: 'Nama Dosen', label: 'Nama Lengkap Dosen' },
  { key: 'Link Folder Tugas', label: 'Link Folder Tugas Kelas (Drive)' },
  { key: 'Link Rekaman', label: 'Link Folder Rekaman Kelas (Drive)' },
  { key: 'Data Presensi', label: 'Tabel Data Presensi Peserta' },
  { key: 'Data Tugas', label: 'Tabel Data Tugas & Nilai' },
  { key: 'Rekapitulasi Nilai', label: 'Tabel Rekapitulasi Nilai Rata-Rata' },
  { key: 'QR Code', label: 'QR Code Verifikasi Keabsahan' },
  { key: 'Tanda Tangan', label: 'Tanda Tangan Digital (Dari Step Tanda Tangan)' },
];

const SYSTEM_KEYS_LOWER = new Map(
  SYSTEM_HEADER_OPTIONS.map((o) => [o.key.toLowerCase(), o.key])
);
// Backward compatibility alias for {{Fasilitator}} / {{Nama Fasilitator}}
SYSTEM_KEYS_LOWER.set('fasilitator', 'Dosen');
SYSTEM_KEYS_LOWER.set('nama fasilitator', 'Nama Dosen');

function deriveUiCategory(field, isSystem) {
  if (isSystem) return 'SISTEM';
  if (!field) return 'TEKS';
  if (field.type === 'file_upload') return 'UPLOAD';
  if (field.inputFormat === 'EMAIL') return 'EMAIL';
  if (field.inputFormat === 'TIME') return 'WAKTU';
  if (field.type === 'number') return 'ANGKA';
  if (field.type === 'date') return 'TANGGAL';
  if (['select', 'radio', 'checkbox'].includes(field.type)) return 'PILIHAN';
  return 'TEKS';
}

function describeFieldRule(field) {
  if (!field) return '-';
  const cat = deriveUiCategory(field, false);
  if (cat === 'UPLOAD') {
    return `Upload (${field.accept || '.pdf,.jpg,.png'}, maks ${field.maxSizeMb || 5} MB)`;
  }
  if (cat === 'ANGKA') {
    return `Angka (${field.inputFormat === 'DECIMAL' ? 'Bisa Koma/Desimal' : 'Bilangan Bulat'} • ${
      field.min_digit || 0
    }–${field.max_digit || '∞'} digit)`;
  }
  if (cat === 'TANGGAL') return 'Tanggal (Format: DD MMMM YYYY)';
  if (cat === 'WAKTU') return 'Waktu (Format: HH:MM)';
  if (cat === 'EMAIL') return 'Email Valid (lowercase)';
  if (cat === 'PILIHAN') {
    return `${field.type.toUpperCase()} • ${(field.options || []).length} opsi${
      field.required ? ' • Wajib' : ''
    }`;
  }
  return `${field.type === 'paragraph' ? 'LONG_TEXT' : 'SHORT_TEXT'} • Huruf:${
    field.text_case || 'NONE'
  }${field.required ? ' • Wajib' : ''}`;
}

function createEmptyBAField(type = 'paragraph', tagKey = '') {
  const needsOptions = ['radio', 'checkbox', 'select'].includes(type);
  return {
    id: `ba-f-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    tagKey: tagKey || `field_${Math.random().toString(36).slice(2, 6)}`,
    type,
    label: tagKey ? keyToLabel(tagKey) : 'Isian Berita Acara Baru',
    description: '',
    placeholder: tagKey ? `Isi nilai untuk {{${tagKey}}}...` : '',
    required: true,
    options: needsOptions ? ['Opsi 1', 'Opsi 2'] : undefined,
  };
}

export function BATemplateManager() {
  const { data, saveBATemplate, updateSiteSettings, updateInduksiPatch, pushToast } = useApp();
  const [subTab, setSubTab] = useState('template');
  const [selectedKey, setSelectedKey] = useState('master');

  const templateItems = useMemo(() => {
    const masterItem = {
      ...data.baTemplate,
      scopeKey: 'master',
      induksiId: 'master',
      displayCode: 'MASTER',
      displayTitle: 'Template Default Global',
    };
    const sessionItems = data.induksiList.map((ind) => {
      const tplObj = data.baTemplatesByInduksi?.[ind.id];
      const isCustom = Boolean(tplObj && tplObj.followMaster !== true);
      return {
        ...data.baTemplate,
        ...(tplObj || {}),
        scopeKey: ind.id,
        induksiId: ind.id,
        followMaster: !isCustom,
        displayCode: ind.code,
        displayTitle: isCustom
          ? `${tplObj.title || ind.title} (Kustom)`
          : `${ind.title} (Ikut Master)`,
      };
    });
    return [masterItem, ...sessionItems];
  }, [data.baTemplate, data.baTemplatesByInduksi, data.induksiList]);

  const [draft, setDraft] = useState(() => ({
    ...JSON.parse(JSON.stringify(data.baTemplate)),
    scopeKey: 'master',
    induksiId: 'master',
    baReporterScheme: data.siteSettings?.baReporterScheme || 'facilitator',
    signatureConfig: { ...DEFAULT_SIG, ...(data.baTemplate.signatureConfig || {}) },
    placeholderMappings: data.baTemplate.placeholderMappings || {},
  }));

  const [pendingFile, setPendingFile] = useState(null);
  const [generatingTemplate, setGeneratingTemplate] = useState(false);
  const [templateGenerated, setTemplateGenerated] = useState(() =>
    Boolean(data.baTemplate?.rawContent?.trim())
  );
  const [mirrorSigPreview, setMirrorSigPreview] = useState('');
  const [fieldModal, setFieldModal] = useState({ open: false, idx: -1, field: null });
  const [dupModal, setDupModal] = useState({ open: false, targetInduksiId: '' });

  const loadTemplateItem = (item) => {
    const ind = data.induksiList.find((i) => i.id === item.induksiId);
    setSelectedKey(item.scopeKey);
    setPendingFile(null);
    setTemplateGenerated(Boolean(item.rawContent?.trim()));
    setDraft({
      ...JSON.parse(JSON.stringify(item)),
      baReporterScheme:
        item.scopeKey === 'master'
          ? data.siteSettings?.baReporterScheme || 'facilitator'
          : ind?.baReporterScheme || 'inherit',
      signatureConfig: { ...DEFAULT_SIG, ...(item.signatureConfig || {}) },
      placeholderMappings: item.placeholderMappings || {},
    });
  };

  const detected = useMemo(() => {
    const rawList = extractPlaceholders(draft.rawContent || '');
    const savedOrder = Array.isArray(draft.detectedTags) ? draft.detectedTags : [];
    if (savedOrder.length === 0) return rawList;
    const orderIdx = new Map(savedOrder.map((k, i) => [String(k).trim().toLowerCase(), i]));
    return [...rawList].sort((a, b) => {
      const ia = orderIdx.has(a.key.toLowerCase()) ? orderIdx.get(a.key.toLowerCase()) : 9999;
      const ib = orderIdx.has(b.key.toLowerCase()) ? orderIdx.get(b.key.toLowerCase()) : 9999;
      return ia - ib;
    });
  }, [draft.rawContent, draft.detectedTags]);
  const sig = draft.signatureConfig || DEFAULT_SIG;

  const getTagMapping = (tagObj) => {
    const saved = draft.placeholderMappings?.[tagObj.key];
    if (saved) return saved;
    const matchedSystem = SYSTEM_KEYS_LOWER.get(tagObj.key.toLowerCase());
    if (matchedSystem) return { source: 'system', systemField: matchedSystem };
    return { source: 'manual', systemField: '' };
  };

  const setTagMapping = (tagKey, nextMapping) => {
    setDraft((prev) => {
      const nextMappings = {
        ...(prev.placeholderMappings || {}),
        [tagKey]: nextMapping,
      };
      let nextFields = [...(prev.extraFields || [])];
      if (nextMapping.source === 'manual') {
        const exists = nextFields.some(
          (f) => f.tagKey?.toLowerCase() === tagKey.toLowerCase()
        );
        if (!exists) {
          nextFields.push(createEmptyBAField('paragraph', tagKey));
        }
      } else {
        nextFields = nextFields.filter(
          (f) => f.tagKey?.toLowerCase() !== tagKey.toLowerCase()
        );
      }
      return {
        ...prev,
        placeholderMappings: nextMappings,
        extraFields: nextFields,
      };
    });
  };

  // Gabungkan seluruh item untuk Tabel Step 2 (persis pola Custom Form AdminCustomFormTab)
  const unifiedRows = useMemo(() => {
    const rows = [];
    const seenTags = new Set();

    detected.forEach((tagObj) => {
      const map = getTagMapping(tagObj);
      const linkedField = (draft.extraFields || []).find(
        (f) => f.tagKey?.toLowerCase() === tagObj.key.toLowerCase()
      );
      seenTags.add(tagObj.key.toLowerCase());
      rows.push({
        kind: map.source,
        tagKey: tagObj.key,
        systemField: map.systemField,
        field: linkedField || null,
        fieldIndex: linkedField
          ? (draft.extraFields || []).findIndex((f) => f.id === linkedField.id)
          : -1,
      });
    });

    (draft.extraFields || []).forEach((f, idx) => {
      const tk = (f.tagKey || f.id).toLowerCase();
      if (!seenTags.has(tk)) {
        rows.push({
          kind: 'manual',
          tagKey: f.tagKey || f.id,
          systemField: '',
          field: f,
          fieldIndex: idx,
        });
      }
    });

    return rows;
  }, [detected, draft.placeholderMappings, draft.extraFields]);

  const handleFileUpload = (file) => {
    if (!file) return;
    setPendingFile(file);
    setTemplateGenerated(false);
    setDraft((prev) => ({
      ...prev,
      sourceMode: 'upload',
      sourceFileName: file.name,
    }));
    pushToast(`File "${file.name}" dipilih. Klik Generate Template untuk membaca {{}}.`, 'info');
  };

  const handleGenerateTemplate = async (overrideUrl = null) => {
    setGeneratingTemplate(true);
    try {
      let extractedText = '';
      let extractedHtml = '';
      const targetUrl = typeof overrideUrl === 'string' ? overrideUrl : draft.sourceUrl;
      if (!overrideUrl && draft.sourceMode === 'upload' && pendingFile) {
        const ext = (pendingFile.name.split('.').pop() || '').toLowerCase();
        if (ext === 'docx') {
          const docxOut = await extractDocxContent(pendingFile);
          extractedText = docxOut.text;
          extractedHtml = docxOut.html;
        } else if (['txt', 'md', 'html', 'htm', 'xml'].includes(ext)) {
          extractedText = await pendingFile.text();
          if (ext === 'html' || ext === 'htm') extractedHtml = extractedText;
        }
        if (!extractedText) {
          pushToast('Tidak ditemukan teks pada file tersebut. Pastikan file valid.', 'warning');
        }
      } else if (targetUrl) {
        const docId = extractGoogleDocId(targetUrl);
        if (!docId) {
          pushToast('Link Google Docs tidak valid (ID dokumen tidak ditemukan).', 'warning');
          setGeneratingTemplate(false);
          return;
        }
        if (getGasUrl()) {
          const res = await callGasApi('ba.readTemplateDoc', { doc_id: docId });
          if (res?.ok && (res?.data?.text || res?.data?.html)) {
            extractedText = res.data.text || '';
            extractedHtml = res.data.html || '';
          } else {
            pushToast(res?.message || 'Gagal membaca Google Docs dari Apps Script.', 'warning');
          }
        } else {
          extractedText = draft.rawContent || '';
          extractedHtml = draft.rawHtml || '';
          setTemplateGenerated(true);
          pushToast(
            'Mode lokal (tanpa Apps Script): menampilkan preview langsung dari Google Docs.',
            'info'
          );
        }
      } else {
        pushToast('Pilih file template atau tempel link Google Docs terlebih dahulu.', 'warning');
        setGeneratingTemplate(false);
        return;
      }

      if (extractedText || extractedHtml) {
        const tags = extractPlaceholders(extractedText);
        setDraft((prev) => ({
          ...prev,
          rawContent: extractedText,
          rawHtml: extractedHtml,
          detectedTags: tags.map((t) => t.key),
        }));
        setTemplateGenerated(true);
        pushToast(`Template berhasil digenerate — ${tags.length} placeholder terdeteksi.`, 'success');
      }
    } catch (err) {
      pushToast(`Gagal generate template: ${err.message}`, 'warning');
    } finally {
      setGeneratingTemplate(false);
    }
  };

  const handleSaveAll = () => {
    const isMaster = !draft.induksiId || draft.induksiId === 'master';
    const materializedExtraFields = unifiedRows
      .filter((row) => row.kind === 'manual')
      .map((row, idx) => {
        if (row.field) return row.field;
        const slug = String(row.tagKey || idx)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
        return {
          id: `ba-auto-${slug || idx}`,
          tagKey: row.tagKey,
          label: keyToLabel(row.tagKey),
          type: 'short_text',
          placeholder: `Masukkan ${keyToLabel(row.tagKey)}...`,
          required: true,
        };
      });
    const payload = {
      ...draft,
      extraFields: materializedExtraFields,
      followMaster: false,
      detectedTags: detected.map((d) => d.key),
    };
    saveBATemplate(payload, isMaster ? null : draft.induksiId);

    if (isMaster) {
      updateSiteSettings(
        { baReporterScheme: draft.baReporterScheme || 'facilitator' },
        null
      );
    } else {
      updateInduksiPatch(
        draft.induksiId,
        { baReporterScheme: draft.baReporterScheme || 'inherit' },
        null
      );
    }
    setSelectedKey(isMaster ? 'master' : draft.induksiId);
  };

  const handleDuplicateToInduksi = (e) => {
    e.preventDefault();
    if (!dupModal.targetInduksiId) return;
    const ind = data.induksiList.find((i) => i.id === dupModal.targetInduksiId);
    const cloned = {
      ...JSON.parse(JSON.stringify(draft)),
      id: `tpl-${dupModal.targetInduksiId}`,
      scopeKey: dupModal.targetInduksiId,
      induksiId: dupModal.targetInduksiId,
      followMaster: false,
      title: `${draft.title} — ${ind?.code || ''}`,
    };
    saveBATemplate(cloned, dupModal.targetInduksiId);
    setDraft(cloned);
    setSelectedKey(dupModal.targetInduksiId);
    setDupModal({ open: false, targetInduksiId: '' });
  };

  const moveField = (idx, dir) => {
    if (idx < 0) return;
    setDraft((prev) => {
      const next = [...(prev.extraFields || [])];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, extraFields: next };
    });
  };

  const duplicateField = (idx) => {
    if (idx < 0) return;
    setDraft((prev) => {
      const clone = {
        ...JSON.parse(JSON.stringify(prev.extraFields[idx])),
        id: `ba-f-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        tagKey: `${prev.extraFields[idx].tagKey || 'field'}_copy`,
      };
      const next = [...(prev.extraFields || [])];
      next.splice(idx + 1, 0, clone);
      return { ...prev, extraFields: next };
    });
  };

  const deleteField = (idx) => {
    if (idx < 0) return;
    setDraft((prev) => ({
      ...prev,
      extraFields: (prev.extraFields || []).filter((_, i) => i !== idx),
    }));
  };

  const openFieldEditor = (idx = -1, presetTagKey = '') => {
    if (idx >= 0 && draft.extraFields?.[idx]) {
      setFieldModal({
        open: true,
        idx,
        field: JSON.parse(JSON.stringify(draft.extraFields[idx])),
      });
    } else {
      setFieldModal({
        open: true,
        idx: -1,
        field: createEmptyBAField('paragraph', presetTagKey),
      });
    }
  };

  const moveUnifiedRow = (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= unifiedRows.length) return;
    const reordered = [...unifiedRows];
    [reordered[idx], reordered[target]] = [reordered[target], reordered[idx]];
    const nextDetectedTags = reordered
      .map((r) => r.tagKey)
      .filter((k) => detected.some((d) => d.key.toLowerCase() === String(k).toLowerCase()));
    const nextExtraFields = reordered
      .filter((r) => r.field)
      .map((r) => r.field);
    setDraft((prev) => ({
      ...prev,
      detectedTags: nextDetectedTags,
      extraFields: nextExtraFields,
    }));
  };

  const openOrCreateFieldEditor = (row) => {
    if (row.fieldIndex >= 0 && draft.extraFields?.[row.fieldIndex]) {
      openFieldEditor(row.fieldIndex);
      return;
    }
    const norm = String(row.tagKey || '').toLowerCase();
    let defaultType = 'short_text';
    let defaultInputFormat = 'PLAIN';
    if (norm.includes('tanggal') && !norm.includes('hari')) {
      defaultType = 'date';
      defaultInputFormat = 'DATE';
    } else if (norm.includes('waktu')) {
      defaultType = 'short_text';
      defaultInputFormat = 'TIME';
    } else if (norm.includes('dokumentasi') || norm.includes('foto') || norm.includes('upload')) {
      defaultType = 'file_upload';
    } else if (norm.includes('catatan') || norm.includes('rekomendasi') || norm.includes('kendala')) {
      defaultType = 'paragraph';
    }
    const created = {
      ...createEmptyBAField(defaultType, row.tagKey),
      label: keyToLabel(row.tagKey),
      inputFormat: defaultInputFormat,
    };
    setFieldModal({
      open: true,
      idx: -1,
      field: created,
    });
  };

  const saveFieldModal = (e) => {
    e.preventDefault();
    if (!fieldModal.field) return;
    setDraft((prev) => {
      const next = [...(prev.extraFields || [])];
      if (fieldModal.idx >= 0) {
        next[fieldModal.idx] = fieldModal.field;
      } else {
        next.push(fieldModal.field);
      }
      return { ...prev, extraFields: next };
    });
    setFieldModal({ open: false, idx: -1, field: null });
  };

  const updateSig = (patch) => {
    setDraft((prev) => ({
      ...prev,
      signatureConfig: { ...(prev.signatureConfig || DEFAULT_SIG), ...patch },
    }));
  };

  const targetInduksi =
    data.induksiList.find((i) => i.id === draft.induksiId) || data.induksiList[0] || null;
  const targetPlots = useMemo(() => {
    if (!targetInduksi) return [];
    return data.plotting.filter((p) => p.induksiId === targetInduksi.id);
  }, [data.plotting, targetInduksi]);
  const userMap = useMemo(() => new Map(data.users.map((u) => [u.id, u])), [data.users]);
  const firstFas = targetPlots[0] ? userMap.get(targetPlots[0].facilitatorId) : null;
  const realPesertaRows = targetPlots.map((p) => {
    const u = userMap.get(p.participantId);
    const att = data.attendance.find(
      (a) => a.induksiId === targetInduksi?.id && a.participantId === p.participantId
    );
    return {
      accountNo: u?.accountNo || '-',
      nim: u?.nim || u?.accountNo || '-',
      fullName: u?.fullName || '-',
      prodi: u?.prodi || '-',
      status: att ? att.status : 'Belum Presensi',
    };
  });
  const realBidangStudi =
    Array.from(new Set(realPesertaRows.map((r) => r.prodi).filter((x) => x && x !== '-'))).join(
      ', '
    ) || '-';
  const realTaskRows = targetPlots.map((p) => {
    const u = userMap.get(p.participantId);
    const subs = data.submissions.filter(
      (s) => s.induksiId === targetInduksi?.id && s.participantId === p.participantId
    );
    const graded = subs.filter((s) => s.score !== null && s.score !== undefined);
    const avg =
      graded.length > 0
        ? Math.round((graded.reduce((a, b) => a + Number(b.score || 0), 0) / graded.length) * 10) /
          10
        : '-';
    return {
      accountNo: u?.accountNo || '-',
      nim: u?.nim || u?.accountNo || '-',
      fullName: u?.fullName || '-',
      bidangStudi: u?.prodi || '-',
      statusLabel: graded.length > 0 ? 'Sudah Dinilai' : subs.length > 0 ? 'Terkumpul' : 'Belum',
      nilaiAkhir: avg,
    };
  });

  const mirrorBAData = {
    docNumber: `${draft.docPrefix}/${(targetInduksi?.code || 'IND1').replace(/\s+/g, '').toUpperCase()}/001`,
    reporterRole:
      draft.baReporterScheme === 'ketua_kelas' ? 'Ketua Kelas' : 'Dosen',
    signedAt: nowWibIso(),
    facilitatorSignature: mirrorSigPreview,
    signatureConfig: sig,
    autoSnapshot: {
      induksiCode: targetInduksi?.code || '-',
      induksiTitle: targetInduksi?.title || '-',
      startAt: targetInduksi?.startAt || nowWibIso(),
      endAt: targetInduksi?.endAt || nowWibIso(),
      locationName: targetInduksi?.locationName || '-',
      bidangStudi: realBidangStudi,
      facilitatorName: firstFas?.fullName || '-',
      nipFasilitator: '-',
      ketuaKelasName: '-',
      reporterName: draft.baReporterScheme === 'ketua_kelas' ? 'Ketua Kelas' : firstFas?.fullName || '-',
      taskFolderUrl: targetInduksi?.taskFolderUrl || '-',
      recordingFolderUrl: targetInduksi?.recordingFolderUrl || '-',
      totalPeserta: realPesertaRows.length,
      hadir: realPesertaRows.filter((r) => String(r.status).toLowerCase() === 'hadir').length,
      pesertaRows: realPesertaRows,
      taskRows: realTaskRows,
    },
    manualValues: {},
  };

  return (
    <div className="space-y-4">
      {/* Selector Pills (Master & Per-Sesi) */}
      <div className="flex flex-wrap items-center gap-2">
        {templateItems.map((item) => {
          const active = selectedKey === item.scopeKey;
          return (
            <button
              key={item.scopeKey}
              type="button"
              onClick={() => loadTemplateItem(item)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold transition-all ${
                active
                  ? 'bg-brand-600 text-white border-brand-600 shadow-card'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-brand-300'
              }`}
            >
              <span>{item.displayCode}</span>
              <span className={active ? 'text-white/80 font-medium' : 'text-slate-400 font-medium'}>
                {item.displayTitle}
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Builder Card (Exact AdminCustomFormTab Style) */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-slate-100">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
              Builder: {draft.title || 'Berita Acara Induksi'} (
              {draft.induksiId === 'master' ? 'MASTER' : targetInduksi?.code || 'SESI'})
            </h3>
            <p className="text-xs text-slate-500">
              Unggah template &amp; deteksi {'{{}}'}, petakan sumber sistem/manual, lalu atur pelapor, email notifikasi, &amp; TTD.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={Copy}
              disabled={data.induksiList.length === 0}
              onClick={() =>
                setDupModal({
                  open: true,
                  targetInduksiId: data.induksiList[0]?.id || '',
                })
              }
            >
              Duplikat ke Sesi
            </Button>
            <Button icon={Save} onClick={handleSaveAll}>
              Simpan Semua Konfigurasi
            </Button>
          </div>
        </div>

        {/* 3 Step Pill Tabs (Template FIRST!) */}
        <div className="flex flex-wrap gap-2 mb-5">
          {[
            ['template', `1. Template Berita Acara & Deteksi {{}} (${detected.length})`],
            ['fields', `2. Custom Form & Pemetaan {{}} (${unifiedRows.length} Item)`],
            ['settings', '3. Pelapor, Email Notifikasi, TTD & Preview'],
          ].map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setSubTab(k)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                subTab === k
                  ? 'bg-brand-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-brand-50 hover:text-brand-700'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {/* TAB 1: TEMPLATE & DETEKSI {{}} */}
        {subTab === 'template' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Upload Template (.docx) — Deteksi Placeholder Otomatis
                </label>
                <div className="flex items-center gap-2">
                  <label className="flex-1 flex items-center gap-2.5 px-3.5 py-2.5 bg-slate-50 border border-dashed border-brand-300 rounded-xl cursor-pointer hover:bg-brand-50/40 text-xs font-semibold text-slate-700 min-w-0">
                    <UploadCloud className="w-4 h-4 text-brand-600 shrink-0" />
                    <span className="truncate">
                      {draft.sourceFileName
                        ? `Aktif: ${draft.sourceFileName}`
                        : 'Pilih file .docx...'}
                    </span>
                    <input
                      type="file"
                      accept=".docx,.txt,.md,.html"
                      className="sr-only"
                      onChange={(e) => {
                        handleFileUpload(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {draft.sourceFileName && (
                    <button
                      type="button"
                      onClick={() => {
                        setPendingFile(null);
                        setTemplateGenerated(false);
                        setDraft((p) => ({ ...p, sourceFileName: '' }));
                        pushToast('Upload template dibatalkan.', 'info');
                      }}
                      className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 hover:bg-rose-100 shrink-0"
                      title="Batalkan upload template"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Atau Tempel Link Google Docs / Drive Template
                </label>
                <div className="relative">
                  <Link2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="url"
                    placeholder="https://docs.google.com/document/d/..."
                    value={draft.sourceUrl || ''}
                    onChange={(e) => {
                      const url = e.target.value;
                      const docId = extractGoogleDocId(url);
                      setDraft((p) => ({
                        ...p,
                        sourceMode: 'link',
                        sourceUrl: url,
                        sourceDocId: docId,
                      }));
                      if (docId) handleGenerateTemplate(url);
                    }}
                    className={`${inputCls} pl-9 font-mono text-xs`}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <span className="text-xs text-slate-500">
                Klik <strong>Generate Template</strong> setelah memilih file atau menempel link untuk memunculkan preview &amp; daftar <code>{'{{}}'}</code>.
              </span>
              <Button
                size="sm"
                icon={Sparkles}
                disabled={generatingTemplate}
                onClick={() => handleGenerateTemplate()}
              >
                {generatingTemplate ? 'Membaca Template...' : 'Generate Template'}
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 uppercase">
                  Plot ke Sesi Induksi
                </label>
                <select
                  value={draft.induksiId || 'master'}
                  onChange={(e) => setDraft((p) => ({ ...p, induksiId: e.target.value }))}
                  className={inputCls}
                >
                  <option value="master">Master Template (Global)</option>
                  {data.induksiList.map((ind) => (
                    <option key={ind.id} value={ind.id}>
                      {ind.code} — {ind.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="text-[11px] font-bold text-slate-500 uppercase">
                  Judul Dokumen Berita Acara
                </label>
                <input
                  type="text"
                  value={draft.title}
                  onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
                  className={inputCls}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 uppercase">Prefix Surat</label>
                <input
                  type="text"
                  value={draft.docPrefix}
                  onChange={(e) => setDraft((p) => ({ ...p, docPrefix: e.target.value }))}
                  className={inputCls}
                />
              </div>
            </div>

            {templateGenerated ? (
              <div className="space-y-3 pt-3 border-t border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                    <ScanText className="w-4 h-4 text-brand-600" />
                    Preview Template Asli &amp; Placeholder Terdeteksi ({detected.length} Tag)
                  </span>
                  <Button size="sm" variant="soft" onClick={() => setSubTab('fields')}>
                    Lanjut ke Custom Form &amp; Pemetaan →
                  </Button>
                </div>
                {draft.sourceDocId ? (
                  <iframe
                    src={`https://docs.google.com/document/d/${draft.sourceDocId}/preview`}
                    title="Preview Google Docs Template"
                    className="w-full h-[65vh] rounded-xl border border-slate-200 bg-white"
                  />
                ) : draft.rawHtml ? (
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-100 max-h-[65vh] overflow-y-auto">
                    <div
                      className="w-full max-w-[210mm] mx-auto bg-white border border-slate-300 shadow-sm px-6 py-8 sm:px-[18mm] sm:py-[15mm] text-slate-900 overflow-x-auto"
                      dangerouslySetInnerHTML={{ __html: draft.rawHtml }}
                    />
                  </div>
                ) : (
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 max-h-60 overflow-y-auto whitespace-pre-wrap font-mono text-xs text-slate-800 leading-relaxed">
                    {draft.rawContent || 'Isi template kosong.'}
                  </div>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {detected.map((t) => {
                    const map = getTagMapping(t);
                    return (
                      <Badge
                        key={t.key}
                        tone={map.source === 'system' ? 'brand' : 'warning'}
                        className="font-mono text-[10px]"
                      >
                        {t.tag} ({map.source === 'system' ? 'Sistem' : 'Manual'})
                      </Badge>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* TAB 2: CUSTOM FORM & PEMETAAN {{}} (PERSIS SCREENSHOT 2) */}
        {subTab === 'fields' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-slate-500">
                Susunan di bawah menentukan pemetaan placeholder <code>{'{{}}'}</code> (ambil dari sistem vs isi manual) dan form input Dosen/Ketua Kelas.
              </span>
              <Button size="sm" icon={Plus} onClick={() => openFieldEditor(-1)}>
                Tambah Isian Form
              </Button>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="md:hidden space-y-2.5">
              {unifiedRows.map((row, idx) => {
                const isSys = row.kind === 'system';
                const catLabel = deriveUiCategory(row.field, isSys);
                return (
                  <div key={`${row.tagKey}-${idx}`} className="p-3 bg-white border border-slate-200 rounded-xl space-y-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-extrabold text-slate-500">#{idx + 1}</span>
                      <Badge tone={isSys ? 'brand' : 'info'}>{catLabel}</Badge>
                    </div>
                    <div className="font-bold text-sm text-slate-900">
                      {row.field?.label || keyToLabel(row.tagKey)}
                    </div>
                    <code className="text-[11px] text-brand-700 block">{`{{${row.tagKey}}}`}</code>
                    <select
                      value={row.kind}
                      onChange={(e) => {
                        const nextSrc = e.target.value;
                        const defaultSys =
                          SYSTEM_KEYS_LOWER.get(row.tagKey.toLowerCase()) ||
                          SYSTEM_HEADER_OPTIONS[0].key;
                        setTagMapping(row.tagKey, {
                          source: nextSrc,
                          systemField: nextSrc === 'system' ? defaultSys : '',
                        });
                      }}
                      className={inputCls}
                    >
                      <option value="system">Ambil dari Sistem</option>
                      <option value="manual">Isi Manual (Form)</option>
                    </select>
                  </div>
                );
              })}
            </div>

            {/* Desktop Full-Width Wrapping Table */}
            <div className="hidden md:block border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-xs text-left table-auto">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2.5 w-10">#</th>
                    <th className="px-3 py-2.5">Label &amp; Placeholder</th>
                    <th className="px-3 py-2.5 w-28">Kategori</th>
                    <th className="px-3 py-2.5 w-44">Sumber Data</th>
                    <th className="px-3 py-2.5">Header Sistem Terhubung / Aturan</th>
                    <th className="px-3 py-2.5 text-right w-44">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {unifiedRows.map((row, idx) => {
                    const isSys = row.kind === 'system';
                    const catLabel = deriveUiCategory(row.field, isSys);
                    return (
                      <tr key={`${row.tagKey}-${idx}`} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5 font-bold align-top">{idx + 1}</td>
                        <td className="px-3 py-2.5 align-top break-words">
                          <div className="font-bold text-slate-900">
                            {row.field?.label || keyToLabel(row.tagKey)}
                          </div>
                          <code className="text-[11px] text-brand-700 break-all">
                            {`{{${row.tagKey}}}`}
                          </code>
                        </td>
                        <td className="px-3 py-2.5 align-top">
                          <Badge tone={isSys ? 'brand' : 'info'}>{catLabel}</Badge>
                        </td>
                        <td className="px-3 py-2.5 align-top">
                          <select
                            value={row.kind}
                            onChange={(e) => {
                              const nextSrc = e.target.value;
                              const defaultSys =
                                SYSTEM_KEYS_LOWER.get(row.tagKey.toLowerCase()) ||
                                SYSTEM_HEADER_OPTIONS[0].key;
                              setTagMapping(row.tagKey, {
                                source: nextSrc,
                                systemField: nextSrc === 'system' ? defaultSys : '',
                              });
                            }}
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
                          >
                            <option value="system">Ambil dari Sistem</option>
                            <option value="manual">Isi Manual (Form)</option>
                          </select>
                        </td>
                        <td className="px-3 py-2.5 align-top">
                          {isSys ? (
                            <div className="flex items-center gap-1.5">
                              <Database className="w-3.5 h-3.5 text-brand-600 shrink-0" />
                              <select
                                value={row.systemField || ''}
                                onChange={(e) =>
                                  setTagMapping(row.tagKey, {
                                    source: 'system',
                                    systemField: e.target.value,
                                  })
                                }
                                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium"
                              >
                                {SYSTEM_HEADER_OPTIONS.map((opt) => (
                                  <option key={opt.key} value={opt.key}>
                                    {opt.key} — {opt.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          ) : (
                            <span className="text-slate-600">{describeFieldRule(row.field)}</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 align-top">
                          <div className="flex items-center justify-end gap-1 flex-nowrap">
                            <button
                              type="button"
                              onClick={() => moveUnifiedRow(idx, -1)}
                              disabled={idx === 0}
                              className="p-1.5 border border-slate-200 rounded-lg hover:bg-slate-100 disabled:opacity-35"
                              title="Geser ke atas"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveUnifiedRow(idx, 1)}
                              disabled={idx === unifiedRows.length - 1}
                              className="p-1.5 border border-slate-200 rounded-lg hover:bg-slate-100 disabled:opacity-35"
                              title="Geser ke bawah"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            {row.kind === 'manual' ? (
                              <button
                                type="button"
                                onClick={() => openOrCreateFieldEditor(row)}
                                className="p-1.5 border border-brand-200 text-brand-700 bg-brand-50 rounded-lg hover:bg-brand-100"
                                title="Edit Jenis & Aturan Input"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            ) : null}
                            {row.fieldIndex >= 0 ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => duplicateField(row.fieldIndex)}
                                  className="p-1.5 border border-slate-200 text-slate-600 bg-white rounded-lg hover:bg-brand-50 hover:text-brand-700"
                                  title="Duplikat Baris Form"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteField(row.fieldIndex)}
                                  className="p-1.5 border border-rose-200 text-rose-600 bg-rose-50 rounded-lg hover:bg-rose-100"
                                  title="Hapus"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: PENGATURAN PELAPOR, EMAIL NOTIFIKASI, TTD & PREVIEW */}
        {subTab === 'settings' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <div className="xl:col-span-6 space-y-4">
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
                <div className="text-xs font-extrabold text-slate-900">
                  Pengaturan Pelapor &amp; Kop Surat
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-500 uppercase">
                    Penanggung Jawab Pembuat BA
                  </label>
                  <select
                    value={draft.baReporterScheme || 'inherit'}
                    onChange={(e) => setDraft((p) => ({ ...p, baReporterScheme: e.target.value }))}
                    className={inputCls}
                  >
                    {draft.induksiId && draft.induksiId !== 'master' ? (
                      <option value="inherit">Ikuti Pengaturan Global</option>
                    ) : null}
                    <option value="facilitator">Oleh Dosen</option>
                    <option value="ketua_kelas">Oleh Ketua Kelas</option>
                    <option value="both">Keduanya (Dosen &amp; Ketua Kelas)</option>
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-500 uppercase">
                      Nama Institusi
                    </label>
                    <input
                      type="text"
                      value={draft.headerInstansi}
                      onChange={(e) => setDraft((p) => ({ ...p, headerInstansi: e.target.value }))}
                      className={inputCls}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-500 uppercase">
                      Fakultas / Program
                    </label>
                    <input
                      type="text"
                      value={draft.headerFakultas}
                      onChange={(e) => setDraft((p) => ({ ...p, headerFakultas: e.target.value }))}
                      className={inputCls}
                    />
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
                <div className="text-xs font-extrabold text-slate-900">
                  Pengaturan Template Email Notifikasi
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-500 uppercase">
                    Subjek Email
                  </label>
                  <input
                    type="text"
                    value={
                      draft.emailSubject ||
                      '[Web Induksi PPG] Berita Acara Terbit — {{Nomor Surat}}'
                    }
                    onChange={(e) => setDraft((p) => ({ ...p, emailSubject: e.target.value }))}
                    className={inputCls}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-500 uppercase">
                    Isi Email
                  </label>
                  <textarea
                    rows={4}
                    value={
                      draft.emailBody ||
                      'Yth. {{Nama Dosen}},\n\nBerita Acara pelaksanaan Induksi telah terbit dengan Nomor {{Nomor Surat}}.\nLink PDF & folder kelas terlampir pada email ini.'
                    }
                    onChange={(e) => setDraft((p) => ({ ...p, emailBody: e.target.value }))}
                    className={inputCls}
                  />
                  <p className="text-[11px] text-slate-400">
                    Placeholder: {'{{Nama Dosen}}'}, {'{{Nomor Surat}}'}, {'{{Hari, Tanggal}}'},{' '}
                    {'{{Bidang Studi}}'}, {'{{Link Folder Tugas}}'}, {'{{Link Rekaman}}'}
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-2xl border border-brand-200/80 bg-white space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-900">
                    Kolom Tanda Tangan Dosen (Behind Text)
                  </span>
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-brand-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(sig.behindText)}
                      onChange={(e) => updateSig({ behindText: e.target.checked })}
                      className="accent-brand-600 w-4 h-4 rounded"
                    />
                    Behind Text
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Lebar TTD: {sig.widthPx}px</span>
                    <input
                      type="range"
                      min={80}
                      max={280}
                      value={sig.widthPx}
                      onChange={(e) => updateSig({ widthPx: Number(e.target.value) })}
                      className="w-full accent-brand-600"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Tinggi TTD: {sig.heightPx}px</span>
                    <input
                      type="range"
                      min={36}
                      max={140}
                      value={sig.heightPx}
                      onChange={(e) => updateSig({ heightPx: Number(e.target.value) })}
                      className="w-full accent-brand-600"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Lebar Kotak: {sig.boxWidthPx}px</span>
                    <input
                      type="range"
                      min={200}
                      max={380}
                      value={sig.boxWidthPx}
                      onChange={(e) => updateSig({ boxWidthPx: Number(e.target.value) })}
                      className="w-full accent-brand-600"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Tinggi Kotak: {sig.boxHeightPx}px</span>
                    <input
                      type="range"
                      min={96}
                      max={180}
                      value={sig.boxHeightPx}
                      onChange={(e) => updateSig({ boxHeightPx: Number(e.target.value) })}
                      className="w-full accent-brand-600"
                    />
                  </label>
                </div>
                <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer">
                  <PenTool className="w-3.5 h-3.5" />
                  Uji Gambar TTD
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const reader = new FileReader();
                      reader.onload = () => setMirrorSigPreview(String(reader.result || ''));
                      reader.readAsDataURL(f);
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="xl:col-span-6 space-y-2 xl:sticky xl:top-4">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-extrabold uppercase tracking-wider text-brand-700 flex items-center gap-1.5">
                  <Eye className="w-4 h-4" />
                  Mirror Preview Berita Acara
                </span>
                <Badge tone="brand">Live Template</Badge>
              </div>
              <div className="max-h-[82vh] overflow-y-auto rounded-2xl">
                <BeritaAcaraDocument
                  template={draft}
                  beritaAcara={mirrorBAData}
                  verificationBaseUrl={data.siteSettings?.verificationBaseUrl}
                />
              </div>
            </div>
          </div>
        )}
      </Card>

      {/* Modal Edit / Tambah Isian Form */}
      <Modal
        open={fieldModal.open}
        onClose={() => setFieldModal({ open: false, idx: -1, field: null })}
        title={fieldModal.idx >= 0 ? 'Edit Isian Form Manual' : 'Tambah Isian Form Manual'}
        size="md"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setFieldModal({ open: false, idx: -1, field: null })}
            >
              Batal
            </Button>
            <Button type="submit" form="ba-field-modal-form">
              Simpan Isian
            </Button>
          </>
        }
      >
        {fieldModal.field ? (
          <form id="ba-field-modal-form" onSubmit={saveFieldModal} className="space-y-3.5">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600">Label Pertanyaan *</label>
              <input
                type="text"
                required
                value={fieldModal.field.label}
                onChange={(e) =>
                  setFieldModal((p) => ({
                    ...p,
                    field: { ...p.field, label: e.target.value },
                  }))
                }
                className={inputCls}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-600">
                  Placeholder Key (<code className="font-mono">{'{{...}}'}</code>) *
                </label>
                <input
                  type="text"
                  required
                  value={fieldModal.field.tagKey || ''}
                  onChange={(e) =>
                    setFieldModal((p) => ({
                      ...p,
                      field: { ...p.field, tagKey: e.target.value },
                    }))
                  }
                  className={`${inputCls} font-mono`}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-600">Jenis Isian Utama</label>
                <select
                  value={deriveUiCategory(fieldModal.field, false)}
                  onChange={(e) => {
                    const kind = e.target.value;
                    setFieldModal((p) => {
                      const f = { ...p.field };
                      if (kind === 'TEKS') {
                        f.type = 'short_text';
                        f.inputFormat = 'PLAIN';
                      } else if (kind === 'PILIHAN') {
                        f.type = 'select';
                        f.inputFormat = 'PLAIN';
                        f.options = f.options || ['Opsi 1', 'Opsi 2'];
                      } else if (kind === 'ANGKA') {
                        f.type = 'number';
                        f.inputFormat = 'PLAIN';
                      } else if (kind === 'TANGGAL') {
                        f.type = 'date';
                        f.inputFormat = 'DATE';
                      } else if (kind === 'WAKTU') {
                        f.type = 'short_text';
                        f.inputFormat = 'TIME';
                      } else if (kind === 'EMAIL') {
                        f.type = 'short_text';
                        f.inputFormat = 'EMAIL';
                        f.text_case = 'LOWER';
                      } else if (kind === 'UPLOAD') {
                        f.type = 'file_upload';
                        f.inputFormat = 'PLAIN';
                        f.accept = f.accept || '.pdf,.png,.jpg';
                        f.maxSizeMb = f.maxSizeMb || 5;
                      }
                      return { ...p, field: f };
                    });
                  }}
                  className={inputCls}
                >
                  <option value="TEKS">TEKS (Singkat / Paragraf)</option>
                  <option value="PILIHAN">PILIHAN (Dropdown / Radio / Checkbox)</option>
                  <option value="ANGKA">ANGKA (Digit / Desimal)</option>
                  <option value="TANGGAL">TANGGAL (DD MMMM YYYY)</option>
                  <option value="WAKTU">WAKTU (HH:MM)</option>
                  <option value="EMAIL">EMAIL (Valid + lowercase)</option>
                  <option value="UPLOAD">UPLOAD (Unggah Berkas / Lampiran)</option>
                </select>
              </div>
            </div>

            {deriveUiCategory(fieldModal.field, false) === 'UPLOAD' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600">Ekstensi Diizinkan</label>
                  <input
                    type="text"
                    value={fieldModal.field.accept || '.pdf,.png,.jpg'}
                    onChange={(e) =>
                      setFieldModal((p) => ({
                        ...p,
                        field: { ...p.field, accept: e.target.value },
                      }))
                    }
                    placeholder=".pdf,.png,.jpg"
                    className={inputCls}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600">Maksimal Ukuran (MB)</label>
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    value={fieldModal.field.maxSizeMb ?? 5}
                    onChange={(e) =>
                      setFieldModal((p) => ({
                        ...p,
                        field: { ...p.field, maxSizeMb: Number(e.target.value) || 5 },
                      }))
                    }
                    className={inputCls}
                  />
                </div>
              </div>
            ) : null}

            {deriveUiCategory(fieldModal.field, false) === 'TEKS' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600">Sub-Tipe Teks</label>
                  <select
                    value={fieldModal.field.type === 'paragraph' ? 'paragraph' : 'short_text'}
                    onChange={(e) =>
                      setFieldModal((p) => ({
                        ...p,
                        field: { ...p.field, type: e.target.value },
                      }))
                    }
                    className={inputCls}
                  >
                    <option value="short_text">Singkat (1 Baris)</option>
                    <option value="paragraph">Paragraf (Multi-Baris)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600">Ketentuan Huruf</label>
                  <select
                    value={fieldModal.field.text_case || 'NONE'}
                    onChange={(e) =>
                      setFieldModal((p) => ({
                        ...p,
                        field: { ...p.field, text_case: e.target.value },
                      }))
                    }
                    className={inputCls}
                  >
                    <option value="NONE">Normal (Apa Adanya)</option>
                    <option value="UPPER">UPPERCASE (KAPITAL SEMUA)</option>
                    <option value="TITLE">Title Case (Besar Awal Kata)</option>
                    <option value="LOWER">lowercase (huruf kecil)</option>
                  </select>
                </div>
              </div>
            ) : null}

            {deriveUiCategory(fieldModal.field, false) === 'PILIHAN' ? (
              <div className="space-y-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600">Model Pilihan</label>
                  <select
                    value={fieldModal.field.type}
                    onChange={(e) =>
                      setFieldModal((p) => ({
                        ...p,
                        field: { ...p.field, type: e.target.value },
                      }))
                    }
                    className={inputCls}
                  >
                    <option value="select">Dropdown</option>
                    <option value="radio">Single Choice (Radio)</option>
                    <option value="checkbox">Multiple Choice (Checkbox)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600">
                    Daftar Opsi (pisahkan dengan koma)
                  </label>
                  <input
                    type="text"
                    value={(fieldModal.field.options || []).join(', ')}
                    onChange={(e) =>
                      setFieldModal((p) => ({
                        ...p,
                        field: {
                          ...p.field,
                          options: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        },
                      }))
                    }
                    placeholder="Opsi 1, Opsi 2, Opsi 3"
                    className={inputCls}
                  />
                </div>
              </div>
            ) : null}

            {deriveUiCategory(fieldModal.field, false) === 'ANGKA' ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600">Min Digit</label>
                  <input
                    type="number"
                    min={0}
                    value={fieldModal.field.min_digit ?? ''}
                    onChange={(e) =>
                      setFieldModal((p) => ({
                        ...p,
                        field: {
                          ...p.field,
                          min_digit: e.target.value ? Number(e.target.value) : undefined,
                        },
                      }))
                    }
                    className={inputCls}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600">Max Digit</label>
                  <input
                    type="number"
                    min={0}
                    value={fieldModal.field.max_digit ?? ''}
                    onChange={(e) =>
                      setFieldModal((p) => ({
                        ...p,
                        field: {
                          ...p.field,
                          max_digit: e.target.value ? Number(e.target.value) : undefined,
                        },
                      }))
                    }
                    className={inputCls}
                  />
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer self-end pb-2">
                  <input
                    type="checkbox"
                    checked={fieldModal.field.inputFormat === 'DECIMAL'}
                    onChange={(e) =>
                      setFieldModal((p) => ({
                        ...p,
                        field: {
                          ...p.field,
                          inputFormat: e.target.checked ? 'DECIMAL' : 'PLAIN',
                        },
                      }))
                    }
                    className="accent-brand-600 w-4 h-4 rounded"
                  />
                  Pakai Koma / Desimal
                </label>
              </div>
            ) : null}

            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(fieldModal.field.required)}
                onChange={(e) =>
                  setFieldModal((p) => ({
                    ...p,
                    field: { ...p.field, required: e.target.checked },
                  }))
                }
                className="accent-brand-600 w-4 h-4 rounded"
              />
              Wajib diisi oleh Dosen / Ketua Kelas
            </label>
          </form>
        ) : null}
      </Modal>

      {/* Modal Duplikat ke Sesi */}
      <Modal
        open={dupModal.open}
        onClose={() => setDupModal({ open: false, targetInduksiId: '' })}
        title="Duplikat Template ke Sesi Induksi"
        size="md"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setDupModal({ open: false, targetInduksiId: '' })}
            >
              Batal
            </Button>
            <Button type="submit" form="ba-dup-form">
              Duplikat Sekarang
            </Button>
          </>
        }
      >
        <form id="ba-dup-form" onSubmit={handleDuplicateToInduksi} className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-600">Pilih Sesi Induksi Tujuan</label>
            <select
              required
              value={dupModal.targetInduksiId}
              onChange={(e) => setDupModal((p) => ({ ...p, targetInduksiId: e.target.value }))}
              className={inputCls}
            >
              {data.induksiList.map((ind) => (
                <option key={ind.id} value={ind.id}>
                  {ind.code} — {ind.title}
                </option>
              ))}
            </select>
          </div>
        </form>
      </Modal>
    </div>
  );
}

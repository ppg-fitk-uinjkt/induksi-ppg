import React, { useMemo, useState } from 'react';
import {
  Save,
  Eye,
  Printer,
  ArrowLeft,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { nowWibIso } from '../../utils/geo.js';
import {
  extractPlaceholders,
  getEffectiveBAConfig,
  keyToLabel,
  renderTemplateString,
} from '../../utils/templateParser.js';
import { Card } from '../../components/ui/Card.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { DynamicFormRenderer } from '../../components/ui/DynamicFormRenderer.jsx';
import { BeritaAcaraDocument } from '../../components/ui/BeritaAcaraDocument.jsx';
import { SignaturePad } from '../../components/ui/SignaturePad.jsx';

const BLOCK_TAGS = new Set([
  'data presensi',
  'data tugas',
  'rekapitulasi nilai',
  'qr code',
]);

export function AdminBACreate() {
  const { data, currentUser, generateBeritaAcara } = useApp();
  const facilitators = useMemo(
    () => data.users.filter((u) => u.role === 'fasilitator'),
    [data.users]
  );

  const [selectedInduksiId, setSelectedInduksiId] = useState(data.induksiList[0]?.id || 'master');
  const [selectedFasId, setSelectedFasId] = useState(facilitators[0]?.id || '');
  const [baStep, setBaStep] = useState(1);
  const [manualValues, setManualValues] = useState({});
  const [manualFiles, setManualFiles] = useState([]);
  const [signatureData, setSignatureData] = useState('');

  const { template: effectiveTemplate } = useMemo(
    () => getEffectiveBAConfig(data, selectedInduksiId === 'master' ? '' : selectedInduksiId),
    [data, selectedInduksiId]
  );

  const [sigConfig] = useState(() => ({
    widthPx: 160,
    heightPx: 72,
    boxWidthPx: 260,
    boxHeightPx: 124,
    behindText: true,
    opacity: 92,
    offsetY: 4,
    ...(effectiveTemplate.signatureConfig || {}),
  }));

  // Bangun seluruh field secara MANUAL berdasarkan semua {{...}} yang ada di template + extraFields
  const adminManualFields = useMemo(() => {
    const fields = [];
    const seen = new Set();

    const extraByTag = new Map(
      (effectiveTemplate.extraFields || []).map((f) => [
        String(f.tagKey || f.id).trim().toLowerCase(),
        f,
      ])
    );

    const detected = extractPlaceholders(effectiveTemplate.rawContent || '');
    detected.forEach((tagObj) => {
      const lower = tagObj.key.toLowerCase();
      if (BLOCK_TAGS.has(lower) || seen.has(lower)) return;
      seen.add(lower);
      const existing = extraByTag.get(lower);
      if (existing) {
        fields.push(existing);
      } else {
        const isLong =
          lower.includes('catatan') ||
          lower.includes('rekomendasi') ||
          lower.includes('keterangan');
        fields.push({
          id: `adm-ba-${tagObj.key}`,
          tagKey: tagObj.key,
          type: isLong ? 'paragraph' : 'short_text',
          label: keyToLabel(tagObj.key),
          placeholder: `Isi manual untuk {{${tagObj.key}}}`,
          required: false,
        });
      }
    });

    (effectiveTemplate.extraFields || []).forEach((f) => {
      const lower = String(f.tagKey || f.id).trim().toLowerCase();
      if (!BLOCK_TAGS.has(lower) && !seen.has(lower)) {
        seen.add(lower);
        fields.push(f);
      }
    });

    return fields;
  }, [effectiveTemplate]);

  // Kumpulkan nilai manual berdasarkan tagKey untuk dirender ke template
  const manualTagMap = useMemo(() => {
    const map = {};
    adminManualFields.forEach((f) => {
      const val = manualValues[f.id];
      if (f.tagKey && val !== undefined) {
        map[f.tagKey] = val;
      }
    });
    return map;
  }, [adminManualFields, manualValues]);

  const getTagVal = (...keys) => {
    for (const k of keys) {
      const found = Object.entries(manualTagMap).find(
        ([tk]) => tk.toLowerCase() === k.toLowerCase()
      );
      if (found && String(found[1] || '').trim() !== '') return String(found[1]);
    }
    return '';
  };

  const selectedFas = facilitators.find((f) => f.id === selectedFasId) || null;
  const selectedInd = data.induksiList.find((i) => i.id === selectedInduksiId) || null;
  const docNumberManual = getTagVal('Nomor Surat') || `MANUAL/BA/PPG-FITK/2026`;

  const liveMirrorBA = {
    docNumber: docNumberManual,
    reporterRole: 'Admin',
    signedAt: nowWibIso(),
    autoSnapshot: {
      induksiCode: selectedInd?.code || 'Manual',
      induksiTitle: selectedInd?.title || effectiveTemplate.title || 'Berita Acara Manual',
      bidangStudi: getTagVal('Bidang Studi') || '-',
      facilitatorId: selectedFas?.id || null,
      facilitatorEmail: selectedFas?.email || '',
      facilitatorName: getTagVal('Nama Dosen', 'Dosen', 'Nama Fasilitator', 'Fasilitator') || '-',
      nipFasilitator: getTagVal('NIP Dosen', 'NIP Fasilitator') || '-',
      taskFolderUrl: getTagVal('Link Folder Tugas') || '-',
      recordingFolderUrl: getTagVal('Link Rekaman') || '-',
      execTime: getTagVal('Waktu') || '-',
      execDuration: getTagVal('Durasi') || '-',
      hariTanggal: getTagVal('Hari, Tanggal') || '-',
      pesertaRows: [],
      taskRows: [],
    },
    // Override tag tanggal & isi manual langsung di BeritaAcaraDocument
    manualValues: {
      ...manualValues,
      ...Object.fromEntries(
        adminManualFields.map((f) => [f.id, manualValues[f.id] ?? ''])
      ),
    },
    facilitatorSignature: signatureData,
    signatureConfig: sigConfig,
  };

  const handlePublish = () => {
    generateBeritaAcara({
      templateId: effectiveTemplate.id,
      templateSnapshot: effectiveTemplate,
      induksiId: selectedInd?.id || 'manual',
      facilitatorId: selectedFas?.id || null,
      createdById: currentUser?.id,
      reporterRole: 'Admin',
      docNumber: docNumberManual,
      autoSnapshot: liveMirrorBA.autoSnapshot,
      manualValues,
      manualFiles,
      facilitatorSignature: signatureData,
      signatureConfig: sigConfig,
      renderedText: renderTemplateString(effectiveTemplate.rawContent || '', manualTagMap),
    });
    setBaStep(1);
    setManualValues({});
    setManualFiles([]);
    setSignatureData('');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Buat Berita Acara Manual (Admin)
          </h2>
          <p className="text-sm text-slate-500">
            Seluruh isian sesuai kebutuhan template Berita Acara diisi secara manual oleh Admin (tanpa auto-fill sistem).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedInduksiId}
            onChange={(e) => {
              setSelectedInduksiId(e.target.value);
              setManualValues({});
              setBaStep(1);
            }}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-800"
          >
            <option value="master">Template Master Global</option>
            {data.induksiList.map((ind) => (
              <option key={ind.id} value={ind.id}>
                Template: {ind.code} — {ind.title}
              </option>
            ))}
          </select>
          <select
            value={selectedFasId}
            onChange={(e) => setSelectedFasId(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-800"
          >
            <option value="">-- Kirim Email ke Dosen (Opsional) --</option>
            {facilitators.map((f) => (
              <option key={f.id} value={f.id}>
                {f.fullName} {f.email ? `(${f.email})` : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 4-Step Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 1, label: `1. Isi Manual Template (${adminManualFields.length} Field)` },
          { id: 2, label: '2. Preview Dokumen' },
          { id: 3, label: '3. Tanda Tangan' },
          { id: 4, label: '4. Preview Akhir & Kirim' },
        ].map((st) => (
          <button
            key={st.id}
            type="button"
            onClick={() => setBaStep(st.id)}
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
          {adminManualFields.length === 0 ? (
            <Card className="text-xs text-slate-500">
              Belum ada field atau tag <code>{'{{...}}'}</code> pada template Berita Acara yang dipilih.
            </Card>
          ) : (
            <DynamicFormRenderer
              fields={adminManualFields}
              values={manualValues}
              files={manualFiles}
              onChange={setManualValues}
              onFilesChange={setManualFiles}
            />
          )}

          <div className="flex justify-end">
            <Button icon={Eye} onClick={() => setBaStep(2)}>
              Lanjut ke Preview →
            </Button>
          </div>
        </div>
      ) : null}

      {baStep === 2 ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="secondary" icon={ArrowLeft} onClick={() => setBaStep(1)}>
              Kembali Edit Isian
            </Button>
            <Button onClick={() => setBaStep(3)}>Lanjut ke Tanda Tangan →</Button>
          </div>
          <BeritaAcaraDocument
            template={{ ...effectiveTemplate, extraFields: adminManualFields }}
            beritaAcara={liveMirrorBA}
            verificationBaseUrl={data.siteSettings?.verificationBaseUrl}
          />
        </div>
      ) : null}

      {baStep === 3 ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="secondary" icon={ArrowLeft} onClick={() => setBaStep(2)}>
              Kembali ke Preview
            </Button>
            <Button icon={Eye} onClick={() => setBaStep(4)}>
              Preview Akhir (Dengan TTD) →
            </Button>
          </div>
          <SignaturePad
            value={signatureData}
            onChange={setSignatureData}
            label="Tanda Tangan Berita Acara (Behind Text)"
          />
        </div>
      ) : null}

      {baStep === 4 ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="secondary" icon={ArrowLeft} onClick={() => setBaStep(3)}>
              Ubah Tanda Tangan
            </Button>
            <div className="flex items-center gap-2">
              <Button variant="secondary" icon={Printer} onClick={() => window.print()}>
                Cetak PDF
              </Button>
              <Button icon={Save} onClick={handlePublish}>
                Kirim &amp; Terbitkan Berita Acara
              </Button>
            </div>
          </div>
          <BeritaAcaraDocument
            template={{ ...effectiveTemplate, extraFields: adminManualFields }}
            beritaAcara={liveMirrorBA}
            verificationBaseUrl={data.siteSettings?.verificationBaseUrl}
          />
        </div>
      ) : null}
    </div>
  );
}

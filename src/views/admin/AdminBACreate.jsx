import React, { useMemo, useState } from 'react';
import {
  Save,
  Eye,
  Printer,
  ArrowLeft,
  UploadCloud,
  Link2,
  Sparkles,
  ScanText,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { nowWibIso } from '../../utils/geo.js';
import {
  extractDocxContent,
  extractGoogleDocId,
  extractPlaceholders,
  getEffectiveBAConfig,
  keyToLabel,
  renderTemplateString,
} from '../../utils/templateParser.js';
import { callGasApi, getGasUrl } from '../../utils/gasClient.js';
import { Card } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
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

const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-100';

export function AdminBACreate() {
  const { data, currentUser, generateBeritaAcara, pushToast } = useApp();
  const facilitators = useMemo(
    () => data.users.filter((u) => u.role === 'fasilitator'),
    [data.users]
  );

  const [selectedInduksiId, setSelectedInduksiId] = useState(data.induksiList[0]?.id || 'master');
  const [selectedFasId, setSelectedFasId] = useState(facilitators[0]?.id || '');
  const [baStep, setBaStep] = useState(1);

  const { template: baseTemplate } = useMemo(
    () => getEffectiveBAConfig(data, selectedInduksiId === 'master' ? '' : selectedInduksiId),
    [data, selectedInduksiId]
  );

  // Tahap 1 state: upload/link template sendiri (sama seperti Template Berita Acara)
  const [customTpl, setCustomTpl] = useState(null);
  const [pendingFile, setPendingFile] = useState(null);
  const [generating, setGenerating] = useState(false);

  const activeTemplate = customTpl || baseTemplate;

  const [manualValues, setManualValues] = useState({});
  const [manualFiles, setManualFiles] = useState([]);
  const [signatureData, setSignatureData] = useState('');
  const [sigConfig, setSigConfig] = useState({
    widthPx: 160,
    heightPx: 72,
    align: 'center',
    offsetX: 0,
    offsetY: 0,
  });
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState('');
  const [pdfGenerating, setPdfGenerating] = useState(false);

  const handleGeneratePdfPreview = async () => {
    if (!activeTemplate?.sourceDocId || !getGasUrl()) return;
    setPdfGenerating(true);
    try {
      const res = await callGasApi('ba.generateFromTemplate', {
        template_doc_id: activeTemplate.sourceDocId,
        ba_folder_id: selectedInduksi?.baFolderId || '',
        output_name: `Preview_BA_Manual_${selectedInduksi?.code || 'Induksi'}_${Date.now()}`,
        replacements: manualTagMap,
        signature_base64: signatureData || '',
        sig_width_px: sigConfig.widthPx || 160,
        sig_height_px: sigConfig.heightPx || 72,
        sig_align: sigConfig.align || 'center',
        sig_offset_x: sigConfig.offsetX || 0,
        sig_offset_y: sigConfig.offsetY || 0,
      });
      if (res?.ok && res?.data?.preview_url) {
        setPdfPreviewUrl(res.data.preview_url);
      }
    } catch {
      // fallback ke preview dokumen di layar
    } finally {
      setPdfGenerating(false);
    }
  };

  const [sigConfig] = useState(() => ({
    widthPx: 160,
    heightPx: 72,
    boxWidthPx: 260,
    boxHeightPx: 124,
    behindText: true,
    opacity: 92,
    offsetY: 4,
    ...(baseTemplate.signatureConfig || {}),
  }));

  const handleFileUpload = (file) => {
    if (!file) return;
    setPendingFile(file);
    setCustomTpl({
      ...activeTemplate,
      sourceMode: 'upload',
      sourceFileName: file.name,
    });
    pushToast(`File "${file.name}" dipilih. Klik Generate Template untuk membaca {{}}.`, 'info');
  };

  const handleGenerateTemplate = async (overrideUrl = null) => {
    setGenerating(true);
    try {
      let extractedText = '';
      let extractedHtml = '';
      const targetUrl = typeof overrideUrl === 'string' ? overrideUrl : activeTemplate.sourceUrl;
      if (!overrideUrl && activeTemplate.sourceMode === 'upload' && pendingFile) {
        const ext = (pendingFile.name.split('.').pop() || '').toLowerCase();
        if (ext === 'docx') {
          const out = await extractDocxContent(pendingFile);
          extractedText = out.text;
          extractedHtml = out.html;
        } else if (['txt', 'md', 'html', 'htm', 'xml'].includes(ext)) {
          extractedText = await pendingFile.text();
          if (ext === 'html' || ext === 'htm') extractedHtml = extractedText;
        }
      } else if (targetUrl) {
        const docId = extractGoogleDocId(targetUrl);
        if (!docId) {
          pushToast('Link Google Docs tidak valid.', 'warning');
          setGenerating(false);
          return;
        }
        if (getGasUrl()) {
          const res = await callGasApi('ba.readTemplateDoc', { doc_id: docId });
          if (res?.ok) {
            extractedText = res.data?.text || '';
            extractedHtml = res.data?.html || '';
          }
        } else {
          extractedText = activeTemplate.rawContent || '';
          extractedHtml = activeTemplate.rawHtml || '';
        }
      }

      if (extractedText || extractedHtml) {
        const tags = extractPlaceholders(extractedText);
        setCustomTpl({
          ...activeTemplate,
          rawContent: extractedText,
          rawHtml: extractedHtml,
          detectedTags: tags.map((t) => t.key),
        });
        pushToast(`Template siap — ${tags.length} placeholder terdeteksi untuk diisi manual.`, 'success');
      }
    } catch (err) {
      pushToast(`Gagal membaca template: ${err.message}`, 'warning');
    } finally {
      setGenerating(false);
    }
  };

  // Tahap 2: SEMUA {{...}} dari template menjadi isian manual semua (tanpa auto-fill sistem)
  const adminManualFields = useMemo(() => {
    const fields = [];
    const seen = new Set();

    const extraByTag = new Map(
      (activeTemplate.extraFields || []).map((f) => [
        String(f.tagKey || f.id).trim().toLowerCase(),
        f,
      ])
    );

    const detected = extractPlaceholders(activeTemplate.rawContent || '');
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

    (activeTemplate.extraFields || []).forEach((f) => {
      const lower = String(f.tagKey || f.id).trim().toLowerCase();
      if (!BLOCK_TAGS.has(lower) && !seen.has(lower)) {
        seen.add(lower);
        fields.push(f);
      }
    });

    return fields;
  }, [activeTemplate]);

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
      induksiTitle: selectedInd?.title || activeTemplate.title || 'Berita Acara Manual',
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
    manualValues,
    facilitatorSignature: signatureData,
    signatureConfig: sigConfig,
  };

  const handlePublish = () => {
    generateBeritaAcara({
      templateId: activeTemplate.id,
      templateSnapshot: activeTemplate,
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
      replacements: manualTagMap,
      renderedText: renderTemplateString(activeTemplate.rawContent || '', manualTagMap),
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
            Tahap 1: unggah/tempel template → Tahap 2: isi manual seluruh {'{{}}'} → Tahap 3: Preview → Tahap 4: TTD &amp; Kirim.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedInduksiId}
            onChange={(e) => {
              setSelectedInduksiId(e.target.value);
              setCustomTpl(null);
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
          { id: 1, label: '1. Template Berita Acara & Deteksi {{}}' },
          { id: 2, label: `2. Isian Manual Semua {{}} (${adminManualFields.length} Field)` },
          { id: 3, label: '3. Preview Dokumen' },
          { id: 4, label: '4. Tanda Tangan & Kirim' },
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

      {/* TAHAP 1: TEMPLATE & DETEKSI {{}} */}
      {baStep === 1 ? (
        <Card className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                Upload Template (.docx) — Deteksi Placeholder Otomatis
              </label>
              <div className="flex items-center gap-2">
                <label className="flex-1 flex items-center gap-2.5 px-3.5 py-2.5 bg-slate-50 border border-dashed border-brand-300 rounded-xl cursor-pointer hover:bg-brand-50/40 text-xs font-semibold text-slate-700 min-w-0">
                  <UploadCloud className="w-4 h-4 text-brand-600 shrink-0" />
                  <span className="truncate">
                    {activeTemplate.sourceFileName
                      ? `Aktif: ${activeTemplate.sourceFileName}`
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
                {activeTemplate.sourceFileName ? (
                  <button
                    type="button"
                    onClick={() => {
                      setPendingFile(null);
                      setCustomTpl({ ...activeTemplate, sourceFileName: '' });
                    }}
                    className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 hover:bg-rose-100 shrink-0"
                    title="Batalkan upload"
                  >
                    <X className="w-4 h-4" />
                  </button>
                ) : null}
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
                  value={activeTemplate.sourceUrl || ''}
                  onChange={(e) => {
                    const url = e.target.value;
                    const docId = extractGoogleDocId(url);
                    setCustomTpl({
                      ...activeTemplate,
                      sourceMode: 'link',
                      sourceUrl: url,
                      sourceDocId: docId,
                    });
                    if (docId) handleGenerateTemplate(url);
                  }}
                  className={`${inputCls} pl-9 font-mono text-xs`}
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <span className="text-xs text-slate-500 flex items-center gap-1.5">
              <ScanText className="w-4 h-4 text-brand-600" />
              Terdeteksi <strong>{adminManualFields.length} placeholder</strong> untuk diisi manual di Tahap 2.
            </span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                icon={Sparkles}
                disabled={generating}
                onClick={() => handleGenerateTemplate()}
              >
                {generating ? 'Membaca Template...' : 'Generate Template'}
              </Button>
              <Button size="sm" onClick={() => setBaStep(2)}>
                Lanjut Isi Manual →
              </Button>
            </div>
          </div>

          {activeTemplate.rawHtml ? (
            <div
              className="p-5 rounded-xl border border-slate-200 bg-white max-h-64 overflow-y-auto text-xs sm:text-sm"
              dangerouslySetInnerHTML={{ __html: activeTemplate.rawHtml }}
            />
          ) : activeTemplate.sourceDocId ? (
            <iframe
              src={`https://docs.google.com/document/d/${activeTemplate.sourceDocId}/preview`}
              title="Preview Google Docs"
              className="w-full h-64 rounded-xl border border-slate-200 bg-white"
            />
          ) : null}
        </Card>
      ) : null}

      {/* TAHAP 2: SEMUA {{}} MENJADI ISIAN MANUAL */}
      {baStep === 2 ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="secondary" icon={ArrowLeft} onClick={() => setBaStep(1)}>
              Kembali ke Template
            </Button>
            <Button icon={Eye} onClick={() => setBaStep(3)}>
              Lanjut ke Preview →
            </Button>
          </div>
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
        </div>
      ) : null}

      {/* TAHAP 3: PREVIEW DOKUMEN */}
      {baStep === 3 ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="secondary" icon={ArrowLeft} onClick={() => setBaStep(2)}>
              Kembali Edit Isian
            </Button>
            <Button onClick={() => setBaStep(4)}>Lanjut ke Tanda Tangan &amp; Kirim →</Button>
          </div>
          <BeritaAcaraDocument
            template={{ ...activeTemplate, extraFields: adminManualFields }}
            beritaAcara={liveMirrorBA}
            verificationBaseUrl={data.siteSettings?.verificationBaseUrl}
          />
        </div>
      ) : null}

      {/* TAHAP 4: TANDA TANGAN + PREVIEW AKHIR & KIRIM */}
      {baStep === 4 ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="secondary" icon={ArrowLeft} onClick={() => setBaStep(3)}>
              Kembali ke Preview
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              {activeTemplate?.sourceDocId && getGasUrl() ? (
                <Button
                  variant="secondary"
                  icon={Eye}
                  disabled={pdfGenerating}
                  onClick={handleGeneratePdfPreview}
                >
                  {pdfGenerating ? 'Menyusun PDF Asli...' : 'Generate Preview PDF Asli'}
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
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <div className="xl:col-span-6 space-y-4">
              <SignaturePad
                value={signatureData}
                onChange={setSignatureData}
                label="Tanda Tangan Berita Acara (Behind Text)"
              />
              <Card padding="p-4" className="space-y-3">
                <p className="text-xs font-extrabold text-slate-800">
                  Penyesuaian Ukuran &amp; Posisi TTD (Kanan/Kiri &amp; Atas/Bawah)
                </p>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-600">
                      Lebar: <strong className="tabular-nums">{sigConfig.widthPx}px</strong>
                    </span>
                    <input
                      type="range"
                      min={60}
                      max={280}
                      value={sigConfig.widthPx}
                      onChange={(e) =>
                        setSigConfig((p) => ({ ...p, widthPx: Number(e.target.value) }))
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
                      max={160}
                      value={sigConfig.heightPx}
                      onChange={(e) =>
                        setSigConfig((p) => ({ ...p, heightPx: Number(e.target.value) }))
                      }
                      className="w-full accent-brand-600"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-600">
                      Geser Kiri/Kanan: <strong className="tabular-nums">{sigConfig.offsetX}px</strong>
                    </span>
                    <input
                      type="range"
                      min={-80}
                      max={120}
                      value={sigConfig.offsetX}
                      onChange={(e) =>
                        setSigConfig((p) => ({ ...p, offsetX: Number(e.target.value) }))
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
                        setSigConfig((p) => ({ ...p, offsetY: Number(e.target.value) }))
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
                          onClick={() => setSigConfig((p) => ({ ...p, align: al }))}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                            sigConfig.align === al
                              ? 'bg-brand-600 text-white'
                              : 'text-slate-600'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </Card>
            </div>
            <div className="xl:col-span-6 xl:sticky xl:top-4 max-h-[80vh] overflow-y-auto rounded-2xl">
              {pdfPreviewUrl ? (
                <iframe
                  src={pdfPreviewUrl}
                  title="Preview PDF Resmi Berita Acara"
                  className="w-full h-[78vh] rounded-2xl border border-slate-300 bg-white shadow-sm"
                />
              ) : (
                <BeritaAcaraDocument
                  template={{ ...activeTemplate, extraFields: adminManualFields }}
                  beritaAcara={liveMirrorBA}
                  verificationBaseUrl={data.siteSettings?.verificationBaseUrl}
                />
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

import React, { useMemo, useState } from 'react';
import {
  Save,
  Eye,
  Printer,
  ArrowLeft,
  ExternalLink,
  Video,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { nowWibIso } from '../../utils/geo.js';
import {
  formatNomorSurat,
  getEffectiveBAConfig,
  getInduksiScheduleParts,
  renderTemplateString,
} from '../../utils/templateParser.js';
import { Card } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { DynamicFormRenderer } from '../../components/ui/DynamicFormRenderer.jsx';
import { BeritaAcaraDocument } from '../../components/ui/BeritaAcaraDocument.jsx';
import { SignaturePad } from '../../components/ui/SignaturePad.jsx';

export function AdminBACreate() {
  const { data, currentUser, generateBeritaAcara } = useApp();
  const facilitators = useMemo(
    () => data.users.filter((u) => u.role === 'fasilitator'),
    [data.users]
  );

  const [selectedInduksiId, setSelectedInduksiId] = useState(data.induksiList[0]?.id || '');
  const [selectedFasId, setSelectedFasId] = useState(facilitators[0]?.id || '');
  const [baStep, setBaStep] = useState(1);
  const [execDate, setExecDate] = useState(() => nowWibIso().slice(0, 10));
  const [execTime, setExecTime] = useState('08:00 - 16:00 WIB');
  const [execDuration, setExecDuration] = useState('8 Jam');
  const [manualValues, setManualValues] = useState({});
  const [manualFiles, setManualFiles] = useState([]);
  const [signatureData, setSignatureData] = useState('');

  const effectiveInduksiId = data.induksiList.some((i) => i.id === selectedInduksiId)
    ? selectedInduksiId
    : data.induksiList[0]?.id || '';
  const effectiveFasId = facilitators.some((f) => f.id === selectedFasId)
    ? selectedFasId
    : facilitators[0]?.id || '';

  const { template: effectiveTemplate } = useMemo(
    () => getEffectiveBAConfig(data, effectiveInduksiId),
    [data, effectiveInduksiId]
  );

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

  const currentSnapshot = useMemo(() => {
    const induksi = data.induksiList.find((i) => i.id === effectiveInduksiId);
    const fasUser = userMap.get(effectiveFasId) || null;
    const plots = data.plotting.filter(
      (p) =>
        p.induksiId === effectiveInduksiId &&
        (!effectiveFasId || p.facilitatorId === effectiveFasId)
    );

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
        status: att ? att.status.charAt(0).toUpperCase() + att.status.slice(1) : 'Belum Presensi',
      };
    });

    const bidangStudi =
      Array.from(new Set(rows.map((r) => r.prodi).filter((x) => x && x !== '-'))).join(', ') ||
      '-';
    const primaryKelas =
      plots.map((p) => (userMap.get(p.participantId)?.kelas || '').trim()).find(Boolean) || '';
    const directTaskFolderUrl =
      (primaryKelas && induksi?.kelasTaskUrls?.[primaryKelas]) || induksi?.taskFolderUrl || '';
    const directRecordingFolderUrl =
      (primaryKelas && induksi?.kelasRecordingUrls?.[primaryKelas]) ||
      induksi?.recordingFolderUrl ||
      '';

    const pIds = new Set(plots.map((p) => p.participantId));
    const subs = data.submissions.filter(
      (s) => s.induksiId === effectiveInduksiId && pIds.has(s.participantId)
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
      return {
        accountNo: peserta?.accountNo || '-',
        nim: peserta?.nim || peserta?.accountNo || '-',
        fullName: peserta?.fullName || '-',
        bidangStudi: peserta?.prodi || '-',
        statusLabel: gradedSubs.length > 0 ? 'Sudah Dinilai' : pSubs.length > 0 ? 'Terkumpul' : 'Belum',
        nilaiAkhir,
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
      facilitatorName: fasUser?.fullName || currentUser?.fullName || 'Admin',
      reporterRole: 'Admin',
      reporterName: currentUser?.fullName || 'Admin',
      baFolderId: induksi?.baFolderId || '',
      kelasName: primaryKelas || '-',
      taskFolderUrl: directTaskFolderUrl,
      recordingFolderUrl: directRecordingFolderUrl,
      totalPeserta: plots.length,
      hadir: rows.filter((r) => r.rawStatus === 'hadir').length,
      pesertaRows: rows,
      taskRows,
    };
  }, [effectiveInduksiId, effectiveFasId, data, currentUser, userMap]);

  if (data.induksiList.length === 0) {
    return (
      <EmptyState
        icon={Sparkles}
        title="Belum ada sesi Induksi"
        description="Buat minimal 1 sesi Induksi terlebih dahulu sebelum membuat Berita Acara."
      />
    );
  }

  const draftDocNumber = formatNomorSurat(
    data.siteSettings?.baNumberFormat || '{{Nomor}}/BA/PPG-FITK/UINJKT/2026',
    data.beritaAcara.length + 1
  );
  const effectiveSignedIso = execDate ? `${execDate}T08:00:00+07:00` : nowWibIso();

  const liveMirrorBA = {
    docNumber: draftDocNumber,
    reporterRole: 'Admin',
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

  const handlePublish = () => {
    const sched = getInduksiScheduleParts(effectiveSignedIso);
    const nipField = (effectiveTemplate.extraFields || []).find(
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
      'Link Folder Tugas': currentSnapshot.taskFolderUrl || '-',
      'Link Rekaman': currentSnapshot.recordingFolderUrl || '-',
    };
    (effectiveTemplate.extraFields || []).forEach((f) => {
      if (f.tagKey) valueMap[f.tagKey] = manualValues[f.id] || '';
    });

    generateBeritaAcara({
      templateId: effectiveTemplate.id,
      templateSnapshot: effectiveTemplate,
      induksiId: effectiveInduksiId,
      facilitatorId: effectiveFasId || null,
      createdById: currentUser?.id,
      reporterRole: 'Admin',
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
      facilitatorSignature: signatureData,
      signatureConfig: sigConfig,
      renderedText: renderTemplateString(effectiveTemplate.rawContent || '', valueMap),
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
            Buat Berita Acara Langsung (Admin)
          </h2>
          <p className="text-sm text-slate-500">
            Pilih sesi Induksi &amp; Dosen, isi form pelaksanaan → Preview → Tanda Tangan → Preview Akhir → Kirim.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={effectiveInduksiId}
            onChange={(e) => {
              setSelectedInduksiId(e.target.value);
              setBaStep(1);
            }}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-800"
          >
            {data.induksiList.map((ind) => (
              <option key={ind.id} value={ind.id}>
                {ind.code} — {ind.title}
              </option>
            ))}
          </select>
          <select
            value={effectiveFasId}
            onChange={(e) => {
              setSelectedFasId(e.target.value);
              setBaStep(1);
            }}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-800"
          >
            {facilitators.length === 0 ? (
              <option value="">Belum ada akun Dosen</option>
            ) : (
              facilitators.map((f) => (
                <option key={f.id} value={f.id}>
                  Dosen: {f.fullName}
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {/* 4-Step Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 1, label: '1. Isi Form Pelaksanaan' },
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
          <div className="p-4 rounded-2xl bg-brand-50/70 border border-brand-200/80 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-brand-900">
              <p className="font-extrabold">
                Kelas: {currentSnapshot.kelasName} • Peserta: {currentSnapshot.totalPeserta} • Hadir:{' '}
                {currentSnapshot.hadir}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {currentSnapshot.taskFolderUrl ? (
                <a
                  href={currentSnapshot.taskFolderUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-brand-200 text-xs font-bold text-brand-700"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Folder Tugas Kelas
                </a>
              ) : null}
              {currentSnapshot.recordingFolderUrl ? (
                <a
                  href={currentSnapshot.recordingFolderUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-sky-200 text-xs font-bold text-sky-700"
                >
                  <Video className="w-3.5 h-3.5" />
                  Folder Rekaman Kelas
                </a>
              ) : null}
            </div>
          </div>

          <Card className="space-y-3" padding="p-4 sm:p-5">
            <p className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Waktu &amp; Tanggal Pelaksanaan
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-600">Tanggal Pelaksanaan Lengkap</label>
                <input
                  type="date"
                  value={execDate}
                  onChange={(e) => setExecDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-600">Waktu Pelaksanaan</label>
                <input
                  type="text"
                  value={execTime}
                  onChange={(e) => setExecTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-600">Durasi</label>
                <input
                  type="text"
                  value={execDuration}
                  onChange={(e) => setExecDuration(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>
            {(() => {
              const split = getInduksiScheduleParts(effectiveSignedIso);
              return (
                <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-600">
                  <span className="font-bold text-brand-700">Auto-Split Sistem:</span>
                  <Badge tone="neutral">Hari: {split.hari}</Badge>
                  <Badge tone="neutral">Tanggal: {split.tanggal}</Badge>
                  <Badge tone="neutral">Bulan: {split.bulan}</Badge>
                  <Badge tone="neutral">Tahun: {split.tahun}</Badge>
                </div>
              );
            })()}
          </Card>

          <DynamicFormRenderer
            fields={effectiveTemplate.extraFields}
            values={manualValues}
            files={manualFiles}
            onChange={setManualValues}
            onFilesChange={setManualFiles}
          />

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
              Kembali Edit Form
            </Button>
            <Button onClick={() => setBaStep(3)}>Lanjut ke Tanda Tangan →</Button>
          </div>
          <BeritaAcaraDocument
            template={effectiveTemplate}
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
            template={effectiveTemplate}
            beritaAcara={liveMirrorBA}
            verificationBaseUrl={data.siteSettings?.verificationBaseUrl}
          />
        </div>
      ) : null}
    </div>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { getInduksiScheduleParts, renderTemplateString } from '../../utils/templateParser.js';

function ScaledA4Sheet({ children }) {
  const outerRef = useRef(null);
  const innerRef = useRef(null);
  const [scale, setScale] = useState(1);
  const [scaledHeight, setScaledHeight] = useState(null);

  useEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;

    const recalc = () => {
      const availW = outer.clientWidth;
      if (!availW) return;
      const nextScale = Math.min(1, availW / 794);
      setScale(nextScale);
      setScaledHeight(Math.ceil(inner.scrollHeight * nextScale));
    };

    recalc();
    const ro = new ResizeObserver(recalc);
    ro.observe(outer);
    ro.observe(inner);
    return () => ro.disconnect();
  }, [children]);

  return (
    <div ref={outerRef} className="w-full overflow-hidden">
      <div
        className="mx-auto"
        style={{
          width: `${Math.round(794 * scale)}px`,
          height: scaledHeight ? `${scaledHeight}px` : 'auto',
        }}
      >
        <div
          ref={innerRef}
          className="print-only-area w-[794px] bg-white border border-slate-300 shadow-sm px-[56px] py-[44px] text-slate-900 [overflow-wrap:anywhere]"
          style={{
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

/**
 * Tampilan resmi Berita Acara Pelaksanaan Kegiatan Induksi (LPTK UIN Syarif Hidayatullah Jakarta)
 * Mendukung seluruh tag {{...}} resmi, tabel {{Data Presensi}}, tabel {{Data Tugas}} 1/2 tahap,
 * tanda tangan Behind Text custom size, serta {{QR Code}} keabsahan dokumen.
 */
export function BeritaAcaraDocument({
  template,
  beritaAcara,
  verificationBaseUrl = '',
  onOpenVerification,
  pdfPreviewUrl = '',
}) {
  if (!template || !beritaAcara) return null;
  const snap = beritaAcara.autoSnapshot || {};
  const manual = beritaAcara.manualValues || {};
  const sched = getInduksiScheduleParts(beritaAcara.signedAt || snap.startAt);

  // Cari nilai manual berdasarkan tagKey atau fallback id
  const findManualByTag = (tagKey, fallbackId) => {
    const field = (template.extraFields || []).find(
      (f) => f.tagKey?.toLowerCase() === tagKey.toLowerCase()
    );
    if (field && manual[field.id] !== undefined) return manual[field.id];
    if (fallbackId && manual[fallbackId] !== undefined) return manual[fallbackId];
    return '-';
  };

  const catatanKhusus =
    findManualByTag('Catatan Khusus', 'ba-f-catatan') || '-';
  const rekomendasi =
    findManualByTag('Rekomendasi Tindak Lanjut', 'ba-f-rekomendasi') || '-';
  const nipFasilitator =
    snap.nipFasilitator || findManualByTag('NIP Fasilitator', 'ba-f-nip') || '-';

  const sigCfg = {
    widthPx: 160,
    heightPx: 72,
    boxWidthPx: 260,
    boxHeightPx: 124,
    behindText: true,
    opacity: 92,
    offsetY: 4,
    ...(template.signatureConfig || {}),
    ...(beritaAcara.signatureConfig || {}),
  };
  const sigImg = beritaAcara.facilitatorSignature || '';

  const taskRows = snap.taskRows || [];
  const rekapAssignments = snap.rekapAssignments || [];
  const rekapRows = snap.rekapRows || [];

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const baseVerify = verificationBaseUrl?.trim()
    ? `${verificationBaseUrl.replace(/\/$/, '')}${
        verificationBaseUrl.includes('?') ? '&' : '?verify='
      }`
    : `${origin}/?verify=`;
  const qrTargetUrl = `${baseVerify}${encodeURIComponent(beritaAcara.docNumber || '')}`;

  // Peta nilai gabungan (Header Sistem + Isian Manual + Mapping Kustom Admin)
  const systemValueMap = {
    'Nomor Surat': beritaAcara.docNumber || '-',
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
    'Bidang Studi': snap.bidangStudi || '-',
    Fasilitator: snap.facilitatorName || '-',
    Dosen: snap.facilitatorName || '-',
    'Nama Fasilitator': snap.facilitatorName || '-',
    'Nama Dosen': snap.facilitatorName || '-',
    'Link Folder Tugas': snap.taskFolderUrl || '-',
    'Link Rekaman': snap.recordingFolderUrl || '-',
    'Catatan Khusus': catatanKhusus,
    'Rekomendasi Tindak Lanjut': rekomendasi,
    'NIP Fasilitator': nipFasilitator,
    'NIP Dosen': nipFasilitator,
    Waktu: snap.execTime || '-',
    Durasi: snap.execDuration || '-',
  };

  const fullValueMap = { ...systemValueMap };
  (template.extraFields || []).forEach((f) => {
    if (f.tagKey && manual[f.id] !== undefined) {
      fullValueMap[f.tagKey] = manual[f.id];
    }
  });
  Object.entries(template.placeholderMappings || {}).forEach(([tagKey, cfg]) => {
    if (cfg?.source === 'system' && cfg?.systemField) {
      fullValueMap[tagKey] = systemValueMap[cfg.systemField] ?? '-';
    }
  });

  const renderPresensiTable = () => (
    <div className="space-y-1.5 my-3">
      <p className="text-xs font-bold uppercase tracking-wider text-slate-700">Data Presensi</p>
      <div className="rounded-xl border border-slate-300 overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-100 text-slate-800 border-b border-slate-300">
            <tr>
              <th className="px-2.5 py-2 text-center font-bold border-r border-slate-200 w-10">No</th>
              <th className="px-3 py-2 text-left font-bold border-r border-slate-200">Nomor Akun</th>
              <th className="px-3 py-2 text-left font-bold border-r border-slate-200">NIM</th>
              <th className="px-3 py-2 text-left font-bold border-r border-slate-200">Nama Lengkap</th>
              <th className="px-3 py-2 text-left font-bold">Keterangan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {(snap.pesertaRows || []).length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-3 text-center text-slate-400 italic">
                  Belum ada peserta diplotting pada sesi ini.
                </td>
              </tr>
            ) : (
              snap.pesertaRows.map((row, idx) => (
                <tr key={`${row.accountNo}-${idx}`}>
                  <td className="px-2.5 py-1.5 text-center tabular-nums border-r border-slate-200">{idx + 1}</td>
                  <td className="px-3 py-1.5 tabular-nums font-medium border-r border-slate-200">{row.accountNo}</td>
                  <td className="px-3 py-1.5 tabular-nums border-r border-slate-200">{row.nim || row.accountNo}</td>
                  <td className="px-3 py-1.5 font-medium text-slate-900 border-r border-slate-200">{row.fullName}</td>
                  <td className="px-3 py-1.5 text-slate-800">{row.status}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  const renderTaskTable = () => (
    <div className="space-y-1.5 my-3">
      <p className="text-xs font-bold uppercase tracking-wider text-slate-700">Data Tugas</p>
      <div className="rounded-xl border border-slate-300 overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-100 text-slate-800 border-b border-slate-300">
            <tr>
              <th className="px-2.5 py-2 text-center font-bold border-r border-slate-200 w-10">No</th>
              <th className="px-3 py-2 text-left font-bold border-r border-slate-200">Nomor Akun</th>
              <th className="px-3 py-2 text-left font-bold border-r border-slate-200">NIM</th>
              <th className="px-3 py-2 text-left font-bold border-r border-slate-200">Nama Lengkap</th>
              <th className="px-3 py-2 text-left font-bold border-r border-slate-200">Bidang Studi</th>
              <th className="px-3 py-2 text-center font-bold border-r border-slate-200">Status</th>
              <th className="px-3 py-2 text-center font-bold">Nilai Akhir</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {taskRows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-3 text-center text-slate-400 italic">
                  Belum ada data tugas pada sesi ini.
                </td>
              </tr>
            ) : (
              taskRows.map((row, idx) => (
                <tr key={`${row.accountNo}-task-${idx}`}>
                  <td className="px-2.5 py-1.5 text-center tabular-nums border-r border-slate-200">{idx + 1}</td>
                  <td className="px-3 py-1.5 tabular-nums font-medium border-r border-slate-200">{row.accountNo}</td>
                  <td className="px-3 py-1.5 tabular-nums border-r border-slate-200">{row.nim || row.accountNo}</td>
                  <td className="px-3 py-1.5 font-medium text-slate-900 border-r border-slate-200">{row.fullName}</td>
                  <td className="px-3 py-1.5 text-slate-700 border-r border-slate-200">{row.bidangStudi || '-'}</td>
                  <td className="px-3 py-1.5 text-center border-r border-slate-200">{row.statusLabel || '-'}</td>
                  <td className="px-3 py-1.5 text-center font-bold tabular-nums">{row.nilaiAkhir ?? '-'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  const renderQrBlock = () => (
    <div className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-200 bg-slate-50/60 w-fit">
      <div className="bg-white p-1.5 rounded-lg border border-slate-200">
        <QRCodeSVG value={qrTargetUrl} size={74} level="M" />
      </div>
      <div className="space-y-1 max-w-[180px]">
        <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-700">
          Verifikasi Keabsahan
        </p>
        <p className="text-[10px] text-slate-500 leading-snug">
          Pindai QR Code untuk memeriksa keaslian Berita Acara ini.
        </p>
        {onOpenVerification ? (
          <button
            type="button"
            onClick={() => onOpenVerification(beritaAcara.docNumber)}
            className="text-[10px] font-bold text-brand-700 hover:underline no-print"
          >
            Buka Laman Keabsahan ↗
          </button>
        ) : null}
      </div>
    </div>
  );

  const renderSignatureBox = () => (
    <div
      className="rounded-xl border border-slate-300 bg-white overflow-hidden self-end"
      style={{ width: `min(100%, ${sigCfg.boxWidthPx}px)` }}
    >
      <div className="bg-slate-50 border-b border-slate-200 px-3 py-1 text-center">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600">Dosen</p>
      </div>
      <div
        className="relative px-4 py-3 flex flex-col items-center justify-between text-center overflow-hidden"
        style={{ minHeight: `${sigCfg.boxHeightPx}px` }}
      >
        {sigImg ? (
          <img
            src={sigImg}
            alt="Tanda Tangan Fasilitator"
            className={
              sigCfg.behindText
                ? 'absolute left-1/2 -translate-x-1/2 z-0 pointer-events-none select-none object-contain mix-blend-multiply'
                : 'relative z-10 object-contain my-1 mix-blend-multiply'
            }
            style={{
              width: `${sigCfg.widthPx}px`,
              height: `${sigCfg.heightPx}px`,
              opacity: (sigCfg.opacity ?? 92) / 100,
              ...(sigCfg.behindText ? { top: `${sigCfg.offsetY ?? 4}px` } : {}),
            }}
          />
        ) : (
          <div
            className={
              sigCfg.behindText
                ? 'absolute inset-x-4 top-3 z-0 flex items-center justify-center border border-dashed border-slate-200 rounded-lg pointer-events-none'
                : 'relative z-10 flex items-center justify-center border border-dashed border-slate-200 rounded-lg my-1'
            }
            style={{ height: `${Math.min(sigCfg.heightPx, 90)}px` }}
          >
            <span className="text-[10px] font-mono text-slate-300">TTD Dosen</span>
          </div>
        )}

        <p className="relative z-10 text-[10px] text-slate-500">
          Jakarta, {sched.tanggal} {sched.bulan} {sched.tahun}
        </p>
        <div className="relative z-10 pt-10">
          <p className="text-xs font-bold text-slate-900 underline underline-offset-4">
            {snap.facilitatorName || snap.reporterName || 'Nama Dosen'}
          </p>
          <p className="text-[10px] font-semibold text-slate-600 mt-0.5 tabular-nums">
            NIP. {nipFasilitator}
          </p>
        </div>
      </div>
    </div>
  );

  // Prioritas 1: Jika sudah ada PDF hasil generate asli dari Google Docs, tampilkan PDF asli tersebut
  if (pdfPreviewUrl) {
    return (
      <div className="print-only-area bg-white border border-slate-300 rounded-2xl overflow-hidden shadow-sm">
        <iframe
          src={pdfPreviewUrl}
          title="Preview PDF Resmi Berita Acara"
          className="w-full h-[78vh] bg-white"
        />
      </div>
    );
  }

  // Prioritas 2: Jika menggunakan Google Docs ID, tampilkan dokumen asli Google Docs (/preview) agar tata letak 100% sesuai file
  if (template.sourceDocId) {
    return (
      <div className="print-only-area bg-white border border-slate-300 rounded-2xl overflow-hidden shadow-sm">
        <iframe
          src={`https://docs.google.com/document/d/${template.sourceDocId}/preview`}
          title="Preview Dokumen Asli Berita Acara"
          className="w-full h-[78vh] bg-white"
        />
      </div>
    );
  }

  // Prioritas 3 (khusus upload .docx lokal tanpa Google Docs ID): ganti {{}} langsung di HTML asli
  if (template.rawHtml && template.rawHtml.trim()) {
    const cleanRawHtml = template.rawHtml.replace(
      /\{\{(?:(?!\}\})[\s\S])*?\}\}/g,
      (m) => m.replace(/<[^>]+>/g, '').replace(/&nbsp;/gi, ' ')
    );
    const hasQrInTemplate = /\{\{\s*QR Code\s*\}\}/i.test(cleanRawHtml);
    const hasTtdInTemplate = /\{\{\s*(?:TTD|Tanda Tangan|Tanda Tangan Dosen|Tanda Tangan Fasilitator|TTD Dosen|TTD Fasilitator)\s*\}\}/i.test(cleanRawHtml);

    const escapeCell = (s) =>
      String(s ?? '-')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

    const presensiRowsHtml = (snap.pesertaRows || []).length
      ? (snap.pesertaRows || [])
          .map(
            (row, idx) =>
              `<tr><td style="border:1px solid #334155;padding:4px 6px;text-align:center;">${idx + 1}</td><td style="border:1px solid #334155;padding:4px 6px;">${escapeCell(row.accountNo)}</td><td style="border:1px solid #334155;padding:4px 6px;">${escapeCell(row.nim || row.accountNo)}</td><td style="border:1px solid #334155;padding:4px 6px;">${escapeCell(row.fullName)}</td><td style="border:1px solid #334155;padding:4px 6px;">${escapeCell(row.status)}</td></tr>`
          )
          .join('')
      : `<tr><td colspan="5" style="border:1px solid #334155;padding:6px;text-align:center;color:#64748b;">Belum ada peserta diplotting pada sesi ini.</td></tr>`;

    const presensiTableHtml = `<table style="width:100%;border-collapse:collapse;font-size:10pt;margin:8px 0;"><thead><tr style="background:#f1f5f9;"><th style="border:1px solid #334155;padding:5px 6px;text-align:center;width:36px;">No</th><th style="border:1px solid #334155;padding:5px 6px;text-align:left;">Nomor Akun</th><th style="border:1px solid #334155;padding:5px 6px;text-align:left;">NIM</th><th style="border:1px solid #334155;padding:5px 6px;text-align:left;">Nama Lengkap</th><th style="border:1px solid #334155;padding:5px 6px;text-align:left;">Keterangan</th></tr></thead><tbody>${presensiRowsHtml}</tbody></table>`;

    const taskRowsHtml = taskRows.length
      ? taskRows
          .map(
            (row, idx) =>
              `<tr><td style="border:1px solid #334155;padding:4px 6px;text-align:center;">${idx + 1}</td><td style="border:1px solid #334155;padding:4px 6px;">${escapeCell(row.accountNo)}</td><td style="border:1px solid #334155;padding:4px 6px;">${escapeCell(row.nim || row.accountNo)}</td><td style="border:1px solid #334155;padding:4px 6px;">${escapeCell(row.fullName)}</td><td style="border:1px solid #334155;padding:4px 6px;">${escapeCell(row.bidangStudi || '-')}</td><td style="border:1px solid #334155;padding:4px 6px;">${escapeCell(row.statusLabel)}</td><td style="border:1px solid #334155;padding:4px 6px;text-align:center;font-weight:bold;">${row.finalScore !== null && row.finalScore !== undefined ? row.finalScore : '-'}</td></tr>`
          )
          .join('')
      : `<tr><td colspan="7" style="border:1px solid #334155;padding:6px;text-align:center;color:#64748b;">Belum ada data pengumpulan tugas.</td></tr>`;

    const taskTableHtml = `<table style="width:100%;border-collapse:collapse;font-size:10pt;margin:8px 0;"><thead><tr style="background:#f1f5f9;"><th style="border:1px solid #334155;padding:5px 6px;text-align:center;width:36px;">No</th><th style="border:1px solid #334155;padding:5px 6px;text-align:left;">Nomor Akun</th><th style="border:1px solid #334155;padding:5px 6px;text-align:left;">NIM</th><th style="border:1px solid #334155;padding:5px 6px;text-align:left;">Nama Lengkap</th><th style="border:1px solid #334155;padding:5px 6px;text-align:left;">Bidang Studi</th><th style="border:1px solid #334155;padding:5px 6px;text-align:left;">Status</th><th style="border:1px solid #334155;padding:5px 6px;text-align:center;">Nilai Akhir</th></tr></thead><tbody>${taskRowsHtml}</tbody></table>`;

    const ttdHtml = sigImg
      ? `<img src="${sigImg}" alt="Tanda Tangan Dosen" style="display:inline-block;width:${sigCfg.widthPx}px;height:${sigCfg.heightPx}px;object-fit:contain;opacity:${(sigCfg.opacity ?? 92) / 100};mix-blend-mode:multiply;" />`
      : `<span style="display:inline-flex;align-items:center;justify-content:center;width:${sigCfg.widthPx}px;height:${Math.min(sigCfg.heightPx, 72)}px;border:1px dashed #cbd5e1;color:#94a3b8;font-size:10px;">TTD Dosen</span>`;

    const qrImgUrl = `https://quickchart.io/qr?size=96&text=${encodeURIComponent(qrTargetUrl)}`;
    const qrHtml = `<img src="${qrImgUrl}" alt="QR Keabsahan" style="display:inline-block;width:88px;height:88px;" />`;

    let finalHtml = cleanRawHtml
      .replace(/\{\{\s*Data Presensi\s*\}\}/gi, presensiTableHtml)
      .replace(/\{\{\s*(?:Data Tugas|Rekapitulasi Nilai)\s*\}\}/gi, taskTableHtml)
      .replace(/\{\{\s*(?:TTD|Tanda Tangan|Tanda Tangan Dosen|Tanda Tangan Fasilitator|TTD Dosen|TTD Fasilitator)\s*\}\}/gi, ttdHtml)
      .replace(/\{\{\s*QR Code\s*\}\}/gi, qrHtml);

    finalHtml = renderTemplateString(finalHtml, fullValueMap);

    return (
      <ScaledA4Sheet>
        <div dangerouslySetInnerHTML={{ __html: finalHtml }} />
        {(!hasQrInTemplate || !hasTtdInTemplate) && (
          <div className="pt-4 flex flex-col sm:flex-row items-start sm:items-end justify-between gap-6">
            {!hasQrInTemplate ? renderQrBlock() : <div />}
            {!hasTtdInTemplate ? renderSignatureBox() : <div />}
          </div>
        )}
      </ScaledA4Sheet>
    );
  }

  // Fallback jika hanya ada Google Docs ID tanpa rawHtml/rawContent (mode lokal offline)
  if (template.sourceDocId && !(template.rawContent && template.rawContent.trim())) {
    return (
      <div className="print-only-area bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
        <iframe
          src={`https://docs.google.com/document/d/${template.sourceDocId}/preview`}
          title="Preview Google Docs Berita Acara"
          className="w-full h-[65vh] rounded-xl border border-slate-200"
        />
        <div className="pt-2 flex flex-col sm:flex-row items-start sm:items-end justify-between gap-6">
          {renderQrBlock()}
          {renderSignatureBox()}
        </div>
      </div>
    );
  }

  // Jika Admin hanya menyediakan rawContent teks biasa, render dokumen tersebut!
  if (template.rawContent && template.rawContent.trim()) {
    const segments = template.rawContent.split(
      /(\{\{\s*(?:Data Presensi|Data Tugas|Rekapitulasi Nilai|QR Code)\s*\}\})/gi
    );
    const hasQrInTemplate = /\{\{\s*QR Code\s*\}\}/i.test(template.rawContent);

    return (
      <div className="print-only-area bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 text-slate-900 space-y-4">
        {segments.map((seg, i) => {
          const lower = seg.trim().toLowerCase();
          if (/^\{\{\s*data presensi\s*\}\}$/.test(lower)) {
            return <React.Fragment key={i}>{renderPresensiTable()}</React.Fragment>;
          }
          if (/^\{\{\s*data tugas\s*\}\}$/.test(lower)) {
            return <React.Fragment key={i}>{renderTaskTable()}</React.Fragment>;
          }
          if (/^\{\{\s*rekapitulasi nilai\s*\}\}$/.test(lower)) {
            return <React.Fragment key={i}>{renderTaskTable()}</React.Fragment>;
          }
          if (/^\{\{\s*qr code\s*\}\}$/.test(lower)) {
            return <React.Fragment key={i}>{renderQrBlock()}</React.Fragment>;
          }
          const renderedText = renderTemplateString(seg, fullValueMap);
          if (!renderedText.trim()) return null;
          return (
            <div
              key={i}
              className="text-xs sm:text-sm leading-relaxed text-slate-800 whitespace-pre-wrap"
            >
              {renderedText}
            </div>
          );
        })}

        <div className="pt-3 flex flex-col sm:flex-row items-start sm:items-end justify-between gap-6">
          {!hasQrInTemplate ? renderQrBlock() : <div />}
          {renderSignatureBox()}
        </div>
      </div>
    );
  }

  return (
    <div className="print-only-area bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 text-slate-900 space-y-5">
      {/* Kop Surat */}
      <div className="text-center border-b-2 border-slate-900 pb-4 space-y-0.5">
        <p className="text-xs sm:text-sm font-bold tracking-wider uppercase text-slate-800">
          {template.headerInstansi}
        </p>
        <p className="text-xs font-bold tracking-wide uppercase text-slate-700">
          {template.headerFakultas}
        </p>
        <h2 className="text-sm sm:text-base font-extrabold tracking-tight pt-3 uppercase">
          {template.title}
        </h2>
        <p className="text-xs font-semibold text-slate-700 tabular-nums pt-1">
          Nomor : {beritaAcara.docNumber}
        </p>
      </div>

      {/* Paragraf Pembuka dengan {{Hari}}, {{Tanggal}}, {{Bulan}}, {{Tahun}}, {{Bidang Studi}} dari jadwal Admin */}
      <p className="text-xs sm:text-sm leading-relaxed text-slate-800">
        Pada hari <strong>{sched.hari}</strong> tanggal <strong>{sched.tanggal}</strong> Bulan{' '}
        <strong>{sched.bulan}</strong> Tahun <strong>{sched.tahun}</strong> telah diselenggarakan
        Induksi UKMPPG pada mahasiswa Pendidikan Profesi Guru Batch 1 Tahun 2026{' '}
        <strong>{snap.bidangStudi || '-'}</strong> dengan rincian kehadiran, capaian penugasan, dan
        dokumentasi terlampir di bawah ini:
      </p>

      {/* Tabel Detail Kegiatan */}
      <div className="rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-xs sm:text-sm">
          <tbody className="divide-y divide-slate-200">
            <tr>
              <td className="bg-slate-50 px-3.5 py-2 font-semibold w-48 text-slate-700">Kegiatan</td>
              <td className="px-3.5 py-2 font-semibold text-slate-900">
                {snap.induksiCode} — {snap.induksiTitle}
              </td>
            </tr>
            <tr>
              <td className="bg-slate-50 px-3.5 py-2 font-semibold text-slate-700">
                Hari, Tanggal
              </td>
              <td className="px-3.5 py-2 text-slate-900">{sched.hariTanggal}</td>
            </tr>
            <tr>
              <td className="bg-slate-50 px-3.5 py-2 font-semibold text-slate-700">Fasilitator</td>
              <td className="px-3.5 py-2 text-slate-900 font-medium">{snap.facilitatorName}</td>
            </tr>
            <tr>
              <td className="bg-slate-50 px-3.5 py-2 font-semibold text-slate-700">
                Link Folder Tugas
              </td>
              <td className="px-3.5 py-2 text-brand-700 break-all text-xs">
                {snap.taskFolderUrl ? (
                  <a href={snap.taskFolderUrl} target="_blank" rel="noreferrer" className="underline">
                    {snap.taskFolderUrl}
                  </a>
                ) : (
                  '-'
                )}
              </td>
            </tr>
            <tr>
              <td className="bg-slate-50 px-3.5 py-2 font-semibold text-slate-700">Link Rekaman</td>
              <td className="px-3.5 py-2 text-sky-700 break-all text-xs">
                {snap.recordingFolderUrl ? (
                  <a
                    href={snap.recordingFolderUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                  >
                    {snap.recordingFolderUrl}
                  </a>
                ) : (
                  '-'
                )}
              </td>
            </tr>
            <tr>
              <td className="bg-slate-50 px-3.5 py-2 font-semibold text-slate-700">
                Kendala / Catatan Khusus
              </td>
              <td className="px-3.5 py-2 text-slate-900 whitespace-pre-line">{catatanKhusus}</td>
            </tr>
            <tr>
              <td className="bg-slate-50 px-3.5 py-2 font-semibold text-slate-700">
                Rekomendasi Tindak Lanjut
              </td>
              <td className="px-3.5 py-2 text-slate-900 whitespace-pre-line">{rekomendasi}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* {{Data Presensi}}: No | Nomor Akun | NIM | Nama Lengkap | Keterangan */}
      <div className="space-y-1.5">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-700">Data Presensi</p>
        <div className="rounded-xl border border-slate-300 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-100 text-slate-800 border-b border-slate-300">
              <tr>
                <th className="px-2.5 py-2 text-center font-bold border-r border-slate-200 w-10">
                  No
                </th>
                <th className="px-3 py-2 text-left font-bold border-r border-slate-200">
                  Nomor Akun
                </th>
                <th className="px-3 py-2 text-left font-bold border-r border-slate-200">NIM</th>
                <th className="px-3 py-2 text-left font-bold border-r border-slate-200">
                  Nama Lengkap
                </th>
                <th className="px-3 py-2 text-left font-bold">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {(snap.pesertaRows || []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-3 text-center text-slate-400 italic">
                    Belum ada peserta diplotting pada sesi ini.
                  </td>
                </tr>
              ) : (
                snap.pesertaRows.map((row, idx) => (
                  <tr key={`${row.accountNo}-${idx}`}>
                    <td className="px-2.5 py-1.5 text-center tabular-nums border-r border-slate-200">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-1.5 tabular-nums font-medium border-r border-slate-200">
                      {row.accountNo}
                    </td>
                    <td className="px-3 py-1.5 tabular-nums border-r border-slate-200">
                      {row.nim || row.accountNo}
                    </td>
                    <td className="px-3 py-1.5 font-medium text-slate-900 border-r border-slate-200">
                      {row.fullName}
                    </td>
                    <td className="px-3 py-1.5 text-slate-800">{row.status}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* {{Data Tugas}}: No | Nomor Akun | NIM | Nama Lengkap | Bidang Studi | Status | Nilai Akhir */}
      <div className="space-y-1.5">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-700">Data Tugas</p>
        <div className="rounded-xl border border-slate-300 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-100 text-slate-800 border-b border-slate-300">
              <tr>
                <th className="px-2.5 py-2 text-center font-bold border-r border-slate-200 w-10">
                  No
                </th>
                <th className="px-3 py-2 text-left font-bold border-r border-slate-200">
                  Nomor Akun
                </th>
                <th className="px-3 py-2 text-left font-bold border-r border-slate-200">NIM</th>
                <th className="px-3 py-2 text-left font-bold border-r border-slate-200">
                  Nama Lengkap
                </th>
                <th className="px-3 py-2 text-left font-bold border-r border-slate-200">
                  Bidang Studi
                </th>
                <th className="px-3 py-2 text-left font-bold border-r border-slate-200">Status</th>
                <th className="px-3 py-2 text-center font-bold">Nilai Akhir</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {taskRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-3 text-center text-slate-400 italic">
                    Belum ada data tugas.
                  </td>
                </tr>
              ) : (
                taskRows.map((row, idx) => (
                  <tr key={`${row.accountNo}-${idx}`}>
                    <td className="px-2.5 py-1.5 text-center tabular-nums border-r border-slate-200">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-1.5 tabular-nums font-medium border-r border-slate-200">
                      {row.accountNo}
                    </td>
                    <td className="px-3 py-1.5 tabular-nums border-r border-slate-200">
                      {row.nim || row.accountNo}
                    </td>
                    <td className="px-3 py-1.5 font-medium text-slate-900 border-r border-slate-200">
                      {row.fullName}
                    </td>
                    <td className="px-3 py-1.5 text-slate-700 border-r border-slate-200">
                      {row.bidangStudi || '-'}
                    </td>
                    <td className="px-3 py-1.5 text-slate-700 border-r border-slate-200">
                      {row.statusLabel || '-'}
                    </td>
                    <td className="px-3 py-1.5 text-center font-extrabold tabular-nums text-slate-900">
                      {row.nilaiAkhir ?? '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* {{Rekapitulasi Nilai}}: No | Nomor Akun | NIM | Nama Lengkap | Bidang Studi | Nilai Tugas & Keterangan | Hasil Akhir */}
      {rekapAssignments.length > 0 ? (
        <div className="space-y-1.5 pt-2 border-t border-dashed border-slate-300">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Lembar Rekapitulasi Nilai
          </p>
          <div className="rounded-xl border border-slate-300 overflow-x-auto">
            <table className="w-full text-[11px]">
              <thead className="bg-slate-100 text-slate-800 border-b border-slate-300">
                <tr>
                  <th rowSpan={2} className="px-2 py-2 text-center font-bold border-r border-slate-200 w-9">
                    No
                  </th>
                  <th rowSpan={2} className="px-2.5 py-2 text-left font-bold border-r border-slate-200">
                    Nomor Akun
                  </th>
                  <th rowSpan={2} className="px-2.5 py-2 text-left font-bold border-r border-slate-200">
                    NIM
                  </th>
                  <th rowSpan={2} className="px-2.5 py-2 text-left font-bold border-r border-slate-200">
                    Nama Lengkap
                  </th>
                  <th rowSpan={2} className="px-2.5 py-2 text-left font-bold border-r border-slate-200">
                    Bidang Studi
                  </th>
                  {rekapAssignments.map((asg) => (
                    <th
                      key={asg.id}
                      colSpan={2}
                      className="px-2.5 py-1.5 text-center font-bold border-b border-r border-slate-200"
                    >
                      {asg.title}
                    </th>
                  ))}
                  <th rowSpan={2} className="px-2.5 py-2 text-center font-bold">
                    Hasil Akhir
                  </th>
                </tr>
                <tr>
                  {rekapAssignments.map((asg) => (
                    <React.Fragment key={`${asg.id}-sub`}>
                      <th className="px-2 py-1 text-center font-bold border-r border-slate-200 w-14">
                        Nilai
                      </th>
                      <th className="px-2.5 py-1 text-left font-bold border-r border-slate-200">
                        Keterangan
                      </th>
                    </React.Fragment>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {rekapRows.map((row, idx) => (
                  <tr key={`${row.accountNo}-rekap-${idx}`}>
                    <td className="px-2 py-1.5 text-center tabular-nums border-r border-slate-200">
                      {idx + 1}
                    </td>
                    <td className="px-2.5 py-1.5 tabular-nums font-medium border-r border-slate-200">
                      {row.accountNo}
                    </td>
                    <td className="px-2.5 py-1.5 tabular-nums border-r border-slate-200">
                      {row.nim || row.accountNo}
                    </td>
                    <td className="px-2.5 py-1.5 font-medium text-slate-900 border-r border-slate-200">
                      {row.fullName}
                    </td>
                    <td className="px-2.5 py-1.5 text-slate-700 border-r border-slate-200">
                      {row.bidangStudi || '-'}
                    </td>
                    {rekapAssignments.map((asg) => {
                      const cell = row.byAssignment?.[asg.id] || {};
                      return (
                        <React.Fragment key={`${row.accountNo}-${asg.id}`}>
                          <td className="px-2 py-1.5 text-center font-bold tabular-nums border-r border-slate-200">
                            {cell.score ?? '-'}
                          </td>
                          <td className="px-2.5 py-1.5 text-slate-700 border-r border-slate-200">
                            {cell.feedback || '-'}
                          </td>
                        </React.Fragment>
                      );
                    })}
                    <td className="px-2.5 py-1.5 text-center font-extrabold tabular-nums text-brand-700">
                      {row.hasilAkhir ?? '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* Penutup */}
      <p className="text-xs sm:text-sm leading-relaxed text-slate-800">{template.closingText}</p>

      {/* Footer: QR Code Keabsahan Dokumen + Kotak TTD Fasilitator (Behind Text) */}
      <div className="pt-3 flex flex-col sm:flex-row items-start sm:items-end justify-between gap-6">
        {/* {{QR Code}} */}
        <div className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-200 bg-slate-50/60">
          <div className="bg-white p-1.5 rounded-lg border border-slate-200">
            <QRCodeSVG value={qrTargetUrl} size={74} level="M" />
          </div>
          <div className="space-y-1 max-w-[180px]">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-700">
              Verifikasi Keabsahan
            </p>
            <p className="text-[10px] text-slate-500 leading-snug">
              Pindai QR Code untuk memeriksa keaslian Berita Acara ini.
            </p>
            {onOpenVerification ? (
              <button
                type="button"
                onClick={() => onOpenVerification(beritaAcara.docNumber)}
                className="text-[10px] font-bold text-brand-700 hover:underline no-print"
              >
                Buka Laman Keabsahan ↗
              </button>
            ) : null}
          </div>
        </div>

        {/* Blok Tanda Tangan Fasilitator dengan Custom Size & Behind Text */}
        <div
          className="rounded-xl border border-slate-300 bg-white overflow-hidden self-end"
          style={{ width: `min(100%, ${sigCfg.boxWidthPx}px)` }}
        >
          <div className="bg-slate-50 border-b border-slate-200 px-3 py-1 text-center">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
              Fasilitator
            </p>
          </div>
          <div
            className="relative px-4 py-3 flex flex-col items-center justify-between text-center overflow-hidden"
            style={{ minHeight: `${sigCfg.boxHeightPx}px` }}
          >
            {sigImg ? (
              <img
                src={sigImg}
                alt="Tanda Tangan Fasilitator"
                className={
                  sigCfg.behindText
                    ? 'absolute left-1/2 -translate-x-1/2 z-0 pointer-events-none select-none object-contain mix-blend-multiply'
                    : 'relative z-10 object-contain my-1 mix-blend-multiply'
                }
                style={{
                  width: `${sigCfg.widthPx}px`,
                  height: `${sigCfg.heightPx}px`,
                  opacity: (sigCfg.opacity ?? 92) / 100,
                  ...(sigCfg.behindText ? { top: `${sigCfg.offsetY ?? 4}px` } : {}),
                }}
              />
            ) : (
              <div
                className={
                  sigCfg.behindText
                    ? 'absolute inset-x-4 top-3 z-0 flex items-center justify-center border border-dashed border-slate-200 rounded-lg pointer-events-none'
                    : 'relative z-10 flex items-center justify-center border border-dashed border-slate-200 rounded-lg my-1'
                }
                style={{ height: `${Math.min(sigCfg.heightPx, 90)}px` }}
              >
                <span className="text-[10px] font-mono text-slate-300">TTD Dosen</span>
              </div>
            )}

            <p className="relative z-10 text-[10px] text-slate-500">
              Jakarta, {sched.tanggal} {sched.bulan} {sched.tahun}
            </p>
            <div className="relative z-10 pt-10">
              <p className="text-xs font-bold text-slate-900 underline underline-offset-4">
                {snap.facilitatorName || snap.reporterName || 'Nama Fasilitator'}
              </p>
              <p className="text-[10px] font-semibold text-slate-600 mt-0.5 tabular-nums">
                NIP. {nipFasilitator}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

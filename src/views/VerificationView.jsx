import React, { useEffect, useState } from 'react';
import { ShieldCheck, CheckCircle2, CalendarDays, UserCheck, ArrowLeft, FileText } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { callGasApi, getGasUrl } from '../utils/gasClient.js';
import { formatDateTimeID } from '../utils/geo.js';
import { getInduksiScheduleParts } from '../utils/templateParser.js';
import { Card } from '../components/ui/Card.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';

/**
 * Laman Keabsahan Dokumen Berita Acara (tujuan saat QR Code dipindai).
 */
export function VerificationView({ docNumber, onBack }) {
  const { data } = useApp();
  const decoded = decodeURIComponent(docNumber || '');
  const localBa = data.beritaAcara.find(
    (b) => b.docNumber?.toLowerCase() === decoded.toLowerCase()
  );
  const [remoteBa, setRemoteBa] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(!localBa && decoded && getGasUrl()));

  useEffect(() => {
    if (localBa || !decoded || !getGasUrl()) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    callGasApi('ba.verifyPublic', { docNumber: decoded })
      .then((res) => {
        if (!active) return;
        if (res?.ok && res?.data?.beritaAcara) {
          setRemoteBa(res.data.beritaAcara);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [localBa, decoded]);

  const ba = localBa || remoteBa;
  const sched = getInduksiScheduleParts(ba?.autoSnapshot?.startAt);

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl space-y-4">
        <Card className="space-y-6 p-6 sm:p-8 shadow-elevated">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-brand-600 text-white flex items-center justify-center shadow-card shrink-0">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-brand-700">
                  Laman Keabsahan Dokumen Resmi
                </p>
                <h1 className="text-lg sm:text-xl font-extrabold text-slate-900">
                  {data.siteSettings?.appName || 'Web Induksi PPG'}
                </h1>
              </div>
            </div>
            {loading ? (
              <Badge tone="info">MEMERIKSA KEABSAHAN...</Badge>
            ) : ba ? (
              <Badge tone="brand" icon={CheckCircle2}>
                DOKUMEN SAH &amp; TERVERIFIKASI
              </Badge>
            ) : (
              <Badge tone="danger">NOMOR SURAT TIDAK DITEMUKAN</Badge>
            )}
          </div>

          {loading ? (
            <div className="p-6 rounded-2xl border border-slate-200 bg-slate-50 text-center text-sm font-medium text-slate-600">
              Sedang memverifikasi keabsahan nomor surat ke server...
            </div>
          ) : ba ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-brand-50/70 border border-brand-200/80 space-y-1">
                <p className="text-[11px] font-bold uppercase text-brand-700">Nomor Surat Resmi</p>
                <p className="text-base sm:text-lg font-extrabold font-mono text-slate-900">
                  {ba.docNumber}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/60 space-y-1">
                  <p className="text-[11px] font-bold uppercase text-slate-500 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-brand-600" />
                    Kegiatan Induksi
                  </p>
                  <p className="font-bold text-slate-900">
                    {ba.autoSnapshot?.induksiCode} — {ba.autoSnapshot?.induksiTitle}
                  </p>
                  <p className="text-xs text-slate-500">
                    Bidang Studi: {ba.autoSnapshot?.bidangStudi || '-'}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/60 space-y-1">
                  <p className="text-[11px] font-bold uppercase text-slate-500 flex items-center gap-1.5">
                    <CalendarDays className="w-3.5 h-3.5 text-brand-600" />
                    Jadwal Pelaksanaan
                  </p>
                  <p className="font-bold text-slate-900">{sched.hariTanggal}</p>
                  <p className="text-xs text-slate-500">
                    Diterbitkan: {formatDateTimeID(ba.signedAt)}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/60 space-y-1 sm:col-span-2">
                  <p className="text-[11px] font-bold uppercase text-slate-500 flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-brand-600" />
                    Penanggung Jawab &amp; Fasilitator
                  </p>
                  <p className="font-bold text-slate-900">
                    {ba.autoSnapshot?.facilitatorName || '-'}
                  </p>
                  <p className="text-xs text-slate-500">
                    NIP: {ba.autoSnapshot?.nipFasilitator || '-'} • Kehadiran:{' '}
                    {ba.autoSnapshot?.hadir ?? 0}/{ba.autoSnapshot?.totalPeserta ?? 0} peserta
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-5 rounded-2xl border border-rose-200 bg-rose-50 text-xs text-rose-800 leading-relaxed">
              Dokumen dengan nomor <strong>{decoded || '-'}</strong> tidak tercatat pada sistem
              ini atau belum diterbitkan.
            </div>
          )}

          {onBack ? (
            <div className="pt-2 flex justify-end">
              <Button variant="secondary" icon={ArrowLeft} onClick={onBack}>
                Kembali ke Portal
              </Button>
            </div>
          ) : null}
        </Card>
      </div>
    </div>
  );
}

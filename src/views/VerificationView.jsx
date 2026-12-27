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
          <div className="text-center space-y-2 border-b border-slate-100 pb-5">
            {loading ? (
              <Badge tone="info">MEMERIKSA KEABSAHAN...</Badge>
            ) : ba ? (
              <Badge tone="brand" icon={CheckCircle2}>
                TERVERIFIKASI
              </Badge>
            ) : (
              <Badge tone="danger">NOMOR SURAT TIDAK DITEMUKAN</Badge>
            )}
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 uppercase tracking-tight">
              BERITA ACARA PELAKSANAAN INDUKSI
            </h1>
            {ba ? (
              <p className="text-xs text-slate-600">
                Nomor Surat Resmi:{' '}
                <span className="font-bold font-mono text-slate-900">{ba.docNumber}</span>
                {ba.signedAt ? ` • ${formatDateTimeID(ba.signedAt)}` : ''}
              </p>
            ) : null}
          </div>

          {loading ? (
            <div className="p-6 rounded-2xl border border-slate-200 bg-slate-50 text-center text-sm font-medium text-slate-600">
              Sedang memverifikasi keabsahan nomor surat ke server...
            </div>
          ) : ba ? (
            <div className="space-y-4">
              <div className="divide-y divide-slate-100 text-xs sm:text-sm">
                {[
                  ['Kegiatan Induksi', `${ba.autoSnapshot?.induksiCode || '-'} — ${ba.autoSnapshot?.induksiTitle || '-'}`],
                  ['Bidang Studi', ba.autoSnapshot?.bidangStudi || '-'],
                  ['Dosen Pengampu', ba.autoSnapshot?.facilitatorName || '-'],
                  ['Pelaksana / Pelapor', ba.autoSnapshot?.reporterName || ba.autoSnapshot?.facilitatorName || '-'],
                  ['Hari, Tanggal', ba.autoSnapshot?.hariTanggal || sched.hariTanggal || '-'],
                  ['Waktu Pelaksanaan', ba.autoSnapshot?.execTime || '-'],
                  ['Lokasi', ba.autoSnapshot?.locationName || '-'],
                ].map(([lbl, val]) => (
                  <div key={lbl} className="py-2.5 flex items-start justify-between gap-4">
                    <span className="text-slate-500 shrink-0">{lbl}</span>
                    <span className="font-bold text-slate-900 text-right">{val}</span>
                  </div>
                ))}
              </div>

              <div className="p-4 rounded-2xl border border-sky-200 bg-sky-50/70 text-xs sm:text-sm text-slate-800 leading-relaxed">
                Berita Acara kegiatan{' '}
                <strong>
                  {ba.autoSnapshot?.induksiCode} — {ba.autoSnapshot?.induksiTitle}
                </strong>{' '}
                oleh <strong>{ba.autoSnapshot?.facilitatorName || 'Dosen'}</strong> telah{' '}
                <strong className="text-emerald-700">DIVERIFIKASI</strong> dan tercatat resmi dalam
                sistem {data.siteSettings?.appName || 'Web Induksi PPG FITK UIN Jakarta'}.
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

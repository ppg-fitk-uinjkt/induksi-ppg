import React, { useRef, useState } from 'react';
import { PenTool, UploadCloud, Eraser, Trash2 } from 'lucide-react';
import { Button } from './Button.jsx';

/**
 * Komponen input tanda tangan reusable:
 * - Gambar langsung di canvas (mouse & sentuh)
 * - Atau upload file gambar tanda tangan (PNG/JPG/WEBP, disarankan latar transparan)
 */
export function SignaturePad({ value = '', onChange, label = 'Tanda Tangan Fasilitator' }) {
  const [mode, setMode] = useState('draw'); // 'draw' | 'upload'
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);

  const getPoint = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startDraw = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawingRef.current = true;
    const ctx = canvas.getContext('2d');
    const pt = getPoint(e);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  };

  const moveDraw = (e) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const endDraw = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (canvas) {
      onChange?.(canvas.toDataURL('image/png'));
    }
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    onChange?.('');
  };

  const handleUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      onChange?.(String(reader.result || ''));
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-extrabold text-slate-800 uppercase tracking-wide">{label}</p>
        <div className="inline-flex p-0.5 rounded-xl bg-slate-100 border border-slate-200">
          <button
            type="button"
            onClick={() => setMode('draw')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold ${
              mode === 'draw' ? 'bg-white text-brand-700 shadow-card' : 'text-slate-500'
            }`}
          >
            <PenTool className="w-3 h-3" />
            Gores TTD
          </button>
          <button
            type="button"
            onClick={() => setMode('upload')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold ${
              mode === 'upload' ? 'bg-white text-brand-700 shadow-card' : 'text-slate-500'
            }`}
          >
            <UploadCloud className="w-3 h-3" />
            Upload PNG
          </button>
        </div>
      </div>

      {mode === 'draw' ? (
        <div className="space-y-2">
          <canvas
            ref={canvasRef}
            width={420}
            height={140}
            onMouseDown={startDraw}
            onMouseMove={moveDraw}
            onMouseUp={endDraw}
            onMouseLeave={endDraw}
            onTouchStart={(e) => {
              e.preventDefault();
              startDraw(e);
            }}
            onTouchMove={(e) => {
              e.preventDefault();
              moveDraw(e);
            }}
            onTouchEnd={endDraw}
            className="w-full h-32 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 cursor-crosshair touch-none"
          />
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>Goreskan tanda tangan di kotak di atas</span>
            <Button size="sm" variant="ghost" icon={Eraser} onClick={clearCanvas}>
              Bersihkan
            </Button>
          </div>
        </div>
      ) : (
        <label className="flex flex-col items-center justify-center gap-1.5 p-5 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/70 hover:border-brand-400 hover:bg-brand-50/40 cursor-pointer text-center">
          <UploadCloud className="w-5 h-5 text-brand-600" />
          <p className="text-xs font-bold text-slate-800">Upload file tanda tangan (.PNG disarankan)</p>
          <p className="text-[11px] text-slate-500">
            Gunakan PNG transparan agar rapi saat mode Behind Text
          </p>
          <input type="file" accept="image/*" onChange={handleUpload} className="hidden" />
        </label>
      )}

      {value ? (
        <div className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-brand-50/50 border border-brand-100">
          <img
            src={value}
            alt="Preview tanda tangan"
            className="h-10 max-w-[160px] object-contain mix-blend-multiply"
          />
          <button
            type="button"
            onClick={() => onChange?.('')}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Hapus TTD
          </button>
        </div>
      ) : null}
    </div>
  );
}

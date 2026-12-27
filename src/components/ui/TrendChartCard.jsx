import React from 'react';
import { Card } from './Card.jsx';

/**
 * Grafik gelombang halus (SVG spline) dengan label nilai — mengacu pada bagian "Your statistics".
 */
export function TrendChartCard({
  title = 'Statistik Aktivitas',
  subtitle = 'Ringkasan Mingguan',
  filterLabel = 'Batch 1',
  points = [],
}) {
  const safePoints =
    points.length > 0
      ? points
      : [
          { label: 'Sen', value: 0 },
          { label: 'Sel', value: 0 },
          { label: 'Rab', value: 0 },
          { label: 'Kam', value: 0 },
          { label: 'Jum', value: 0 },
          { label: 'Sab', value: 0 },
          { label: 'Min', value: 0 },
        ];

  const maxVal = Math.max(...safePoints.map((p) => p.value), 5);
  const w = 320;
  const h = 130;
  const padX = 20;
  const padTop = 26;
  const padBottom = 18;
  const innerW = w - padX * 2;
  const innerH = h - padTop - padBottom;

  const coords = safePoints.map((p, i) => {
    const x =
      safePoints.length > 1 ? padX + (i / (safePoints.length - 1)) * innerW : w / 2;
    const y = padTop + innerH - (p.value / maxVal) * innerH;
    return { ...p, x, y };
  });

  // Cubic smooth path builder
  const buildSmoothPath = (pts) => {
    if (pts.length === 0) return '';
    if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const midX = (p0.x + p1.x) / 2;
      d += ` C ${midX} ${p0.y}, ${midX} ${p1.y}, ${p1.x} ${p1.y}`;
    }
    return d;
  };

  const linePath = buildSmoothPath(coords);
  const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${h - padBottom} L ${coords[0].x} ${
    h - padBottom
  } Z`;

  return (
    <Card className="space-y-4" padding="p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-extrabold text-slate-900 tracking-tight">{title}</h3>
          <p className="text-xs font-medium text-slate-500 mt-0.5">{subtitle}</p>
        </div>
        <span className="px-2.5 py-1 rounded-xl bg-brand-600 text-white text-[11px] font-bold shadow-card">
          {filterLabel}
        </span>
      </div>

      <div className="w-full overflow-hidden">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-36 overflow-visible">
          <defs>
            <linearGradient id="brandAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" className="[stop-color:rgb(var(--brand-500))]" stopOpacity="0.22" />
              <stop offset="100%" className="[stop-color:rgb(var(--brand-500))]" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Baseline guide lines */}
          {[0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = padTop + innerH - ratio * innerH;
            return (
              <line
                key={ratio}
                x1={padX}
                y1={y}
                x2={w - padX}
                y2={y}
                stroke="#E2E8F0"
                strokeWidth="1"
                strokeDasharray="3 4"
              />
            );
          })}

          <path d={areaPath} fill="url(#brandAreaGrad)" />
          <path
            d={linePath}
            fill="none"
            className="stroke-brand-600"
            strokeWidth="2.5"
            strokeLinecap="round"
          />

          {coords.map((pt) => (
            <g key={pt.label}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r="4"
                className="fill-brand-600 stroke-white"
                strokeWidth="2"
              />
              <rect
                x={pt.x - 13}
                y={pt.y - 22}
                width="26"
                height="16"
                rx="6"
                fill="#FFFFFF"
                stroke="#E2E8F0"
                strokeWidth="1"
              />
              <text
                x={pt.x}
                y={pt.y - 11}
                textAnchor="middle"
                fontSize="9"
                fontWeight="700"
                fill="#0F172A"
              >
                {pt.value}
              </text>
              <text
                x={pt.x}
                y={h - 2}
                textAnchor="middle"
                fontSize="9.5"
                fontWeight="600"
                fill="#64748B"
              >
                {pt.label}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </Card>
  );
}

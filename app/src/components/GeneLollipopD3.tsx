import React, { useMemo } from 'react';
import * as d3 from 'd3';
import type { VariantRecord } from '../types';
import { formatAf } from '../utils/genomics';

interface GeneLollipopD3Props {
  gene: string;
  variants: VariantRecord[];
  highlightedVariant: VariantRecord | null;
  onSelectVariant: (v: VariantRecord) => void;
}

export const GeneLollipopD3: React.FC<GeneLollipopD3Props> = ({
  gene,
  variants,
  highlightedVariant,
  onSelectVariant,
}) => {
  const W = 500;
  const H = 148;
  const M = { top: 18, right: 20, bottom: 28, left: 46 };
  const innerW = W - M.left - M.right;
  const innerH = H - M.top - M.bottom;

  const { xScale, yScale, spanKb } = useMemo(() => {
    const ext = d3.extent(variants, (v) => v.p) as [number, number];
    const minP = ext[0] ?? 0;
    const maxP = ext[1] ?? minP + 1000;
    const pad = Math.max(250, Math.round((maxP - minP) * 0.08));
    const xSc = d3.scaleLinear().domain([minP - pad, maxP + pad]).range([0, innerW]);

    const maxAf = Math.max(0.0005, d3.max(variants, (v) => v.af) ?? 0.001);
    const ySc = d3.scaleLog().domain([0.00004, maxAf * 1.6]).range([innerH, 0]).clamp(true);
    return { xScale: xSc, yScale: ySc, spanKb: Math.max(0.1, (maxP - minP) / 1000) };
  }, [variants, innerW, innerH]);

  if (variants.length === 0) return null;

  return (
    <div className="lollipop-card">
      <div className="lollipop-head">
        <span style={{ fontWeight: 700, fontSize: 12.5 }}>
          D3 Lollipop Track — {gene} GRCh38 span ({spanKb.toFixed(1)} kb)
        </span>
        <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
          ◆ LoF · ● Missense · ■ Other
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Lollipop mutation plot for ${gene}`}>
        <g transform={`translate(${M.left},${M.top})`}>
          {/* Baseline gene backbone */}
          <rect x={0} y={innerH - 3} width={innerW} height={6} rx={3} fill="#CBD5E1" />

          {/* Y-axis ticks */}
          {[0.00005, 0.0005, 0.005].map((t) => {
            const y = yScale(t);
            if (y < 0 || y > innerH) return null;
            return (
              <g key={t} transform={`translate(0,${y})`}>
                <line x1={0} x2={innerW} stroke="#E2E8F0" strokeDasharray="2,2" />
                <text x={-6} dy="0.35em" textAnchor="end" fontSize={9.5} fontFamily="var(--font-mono)" fill="#64748B">
                  {t >= 0.001 ? `${(t * 100).toFixed(1)}%` : '0.005%'}
                </text>
              </g>
            );
          })}

          {/* Stems + Heads */}
          {variants.map((v) => {
            const cx = xScale(v.p);
            const cy = yScale(v.af);
            const isLof = v.mc.startsWith('LoF');
            const isMissense = v.mc === 'Missense';
            const isHl =
              highlightedVariant &&
              highlightedVariant.p === v.p &&
              highlightedVariant.a === v.a;
            const fill = isLof ? '#D55E00' : isMissense ? '#0072B2' : '#009E73';
            return (
              <g
                key={`${v.p}-${v.r}-${v.a}`}
                style={{ cursor: 'pointer' }}
                onClick={() => onSelectVariant(v)}
              >
                <line
                  x1={cx}
                  x2={cx}
                  y1={innerH}
                  y2={cy}
                  stroke={isHl ? '#0E1C2F' : '#94A3B8'}
                  strokeWidth={isHl ? 2 : 1.1}
                />
                {isLof ? (
                  <polygon
                    points={`${cx},${cy - 5.5} ${cx + 5.5},${cy} ${cx},${cy + 5.5} ${cx - 5.5},${cy}`}
                    fill={fill}
                    stroke={isHl ? '#0E1C2F' : '#FFFFFF'}
                    strokeWidth={isHl ? 1.8 : 1}
                  />
                ) : isMissense ? (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isHl ? 5.5 : 4.3}
                    fill={fill}
                    stroke={isHl ? '#0E1C2F' : '#FFFFFF'}
                    strokeWidth={isHl ? 1.8 : 1}
                  />
                ) : (
                  <rect
                    x={cx - 4}
                    y={cy - 4}
                    width={8}
                    height={8}
                    rx={1.5}
                    fill={fill}
                    stroke={isHl ? '#0E1C2F' : '#FFFFFF'}
                    strokeWidth={isHl ? 1.8 : 1}
                  />
                )}
                <title>{`${v.c}:${v.p.toLocaleString()} ${v.r}→${v.a} (${v.mc}) AF=${formatAf(v.af)}`}</title>
              </g>
            );
          })}

          {/* Coordinate axis */}
          <text x={0} y={innerH + 18} fontSize={9.5} fontFamily="var(--font-mono)" fill="#64748B">
            {`${variants[0].c}:${Math.round(xScale.domain()[0]).toLocaleString()}`}
          </text>
          <text x={innerW} y={innerH + 18} textAnchor="end" fontSize={9.5} fontFamily="var(--font-mono)" fill="#64748B">
            {Math.round(xScale.domain()[1]).toLocaleString()} bp
          </text>
        </g>
      </svg>
    </div>
  );
};

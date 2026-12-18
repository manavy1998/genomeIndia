import React, { useMemo, useState } from 'react';
import * as d3 from 'd3';
import type { DisplayUnit, GeneRollup } from '../types';
import type { ReadingMode } from '../utils/plainEnglish';
import { formatAf, formatCarrierMetric, formatMillions } from '../utils/genomics';
import { ReadingGuide } from './ReadingGuide';

interface HeterogeneityScatterD3Props {
  geneRollups: GeneRollup[];
  unit: DisplayUnit;
  mode: ReadingMode;
  onInspectGene: (gene: string) => void;
}

const LANDMARK_GENES = new Set([
  'FLG', 'ABCA4', 'HBB', 'GJB2', 'CFTR', 'AGPAT2', 'SBDS', 'SLC26A4',
  'PAH', 'ATP7B', 'BTD', 'GAA', 'LDLR', 'TTN', 'BRCA1', 'BRCA2', 'RYR1', 'USH2A', 'PKLR',
]);

const COLOR_DIRECT = '#D55E00';
const COLOR_ACMG_AR = '#0072B2';
const COLOR_OTHER = '#009E73';

export const HeterogeneityScatterD3: React.FC<HeterogeneityScatterD3Props> = ({
  geneRollups,
  unit,
  mode,
  onInspectGene,
}) => {
  const [hovered, setHovered] = useState<GeneRollup | null>(null);

  const W = 880;
  const H = 445;
  const M = { top: 48, right: 38, bottom: 52, left: 96 };
  const innerW = W - M.left - M.right;
  const innerH = H - M.top - M.bottom;

  // Option B locked in: Top-Allele Share (%) on X-axis vs Indian Prevalence (log) on Y-axis
  // Filter to genes with >=2 variants OR high prevalence so the single-allele vs multi-allele split is crystal clear
  const [multiOnly, setMultiOnly] = useState(false);

  const points = useMemo(() => {
    return geneRollups
      .filter((g) => g.carrierFreq > 0 && g.variantCount > 0 && (!multiOnly || g.variantCount >= 2))
      .map((g) => {
        const maxSingleAf = g.variants[0]?.af ?? 0;
        const topShare = g.sumAf > 0 ? (maxSingleAf / g.sumAf) * 100 : 100;
        return { rollup: g, maxSingleAf, topShare };
      });
  }, [geneRollups, multiOnly]);

  const { xScale, yScale, rScale, xTicks, yTicks } = useMemo(() => {
    const xSc = d3.scaleLinear().domain([0, 105]).range([0, innerW]);
    const minCf = Math.max(0.00008, d3.min(points, (d) => d.rollup.carrierFreq) ?? 0.0001);
    const maxCf = Math.min(0.12, (d3.max(points, (d) => d.rollup.carrierFreq) ?? 0.06) * 1.45);
    const ySc = d3.scaleLog().domain([minCf, maxCf]).range([innerH, 0]);
    const rSc = d3.scaleSqrt().domain([0.00005, 0.012]).range([3.4, 13]).clamp(true);
    const xt = [0, 20, 40, 60, 80, 100];
    const yt = [0.0001, 0.0005, 0.001, 0.005, 0.01, 0.05].filter(
      (t) => t >= minCf * 0.9 && t <= maxCf
    );
    return { xScale: xSc, yScale: ySc, rScale: rSc, xTicks: xt, yTicks: yt };
  }, [points, innerW, innerH]);

  const midX = xScale(50);
  const midY = yScale(0.002);

  const sortedPoints = useMemo(() => {
    return [...points].sort((a, b) => {
      const pa = (a.rollup.isAcmg ? 2 : 0) + (LANDMARK_GENES.has(a.rollup.gene) ? 1 : 0);
      const pb = (b.rollup.isAcmg ? 2 : 0) + (LANDMARK_GENES.has(b.rollup.gene) ? 1 : 0);
      return pa - pb;
    });
  }, [points]);

  // Greedy 2D collision-free label placement
  const placedLabels = useMemo(() => {
    const candidates = points
      .filter(
        (pt) =>
          LANDMARK_GENES.has(pt.rollup.gene) &&
          (pt.rollup.carrierFreq >= 0.0018 || (pt.rollup.isAcmg && pt.rollup.carrierFreq >= 0.001))
      )
      .sort((a, b) => b.rollup.carrierFreq - a.rollup.carrierFreq);

    const boxes: { x0: number; x1: number; y0: number; y1: number }[] = [];
    const allowed = new Set<string>();

    for (const pt of candidates) {
      const g = pt.rollup;
      const cx = xScale(pt.topShare);
      const cy = yScale(g.carrierFreq);
      const r = rScale(pt.maxSingleAf);
      const w = g.gene.length * 6.8 + 6;
      const h = 13;
      const flipLeft = cx > innerW - 78;
      const x0 = flipLeft ? cx - r - 5 - w : cx + r + 5;
      const x1 = x0 + w;
      const y0 = cy - h / 2;
      const y1 = cy + h / 2;

      const collides = boxes.some(
        (b) => !(x1 + 3 < b.x0 || x0 - 3 > b.x1 || y1 + 2 < b.y0 || y0 - 2 > b.y1)
      );
      if (!collides) {
        boxes.push({ x0, x1, y0, y1 });
        allowed.add(g.gene);
      }
    }
    return allowed;
  }, [points, xScale, yScale, rScale, innerW]);

  const renderShape = (cx: number, cy: number, r: number, g: GeneRollup, isHov: boolean) => {
    const stroke = isHov ? '#0E1C2F' : '#FFFFFF';
    const sw = isHov ? 2 : 1;
    if (g.isDirectRisk) {
      const s = r * 1.28;
      return (
        <polygon
          points={`${cx},${cy - s} ${cx + s},${cy} ${cx},${cy + s} ${cx - s},${cy}`}
          fill={COLOR_DIRECT}
          fillOpacity={isHov ? 1 : 0.88}
          stroke={stroke}
          strokeWidth={sw}
        />
      );
    }
    if (g.isAcmg) {
      const s = r * 1.05;
      return (
        <rect
          x={cx - s}
          y={cy - s}
          width={s * 2}
          height={s * 2}
          rx={2}
          fill={COLOR_ACMG_AR}
          fillOpacity={isHov ? 1 : 0.88}
          stroke={stroke}
          strokeWidth={sw}
        />
      );
    }
    return (
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill={COLOR_OTHER}
        fillOpacity={isHov ? 0.95 : 0.55}
        stroke={stroke}
        strokeWidth={isHov ? 2 : 0.7}
      />
    );
  };

  return (
    <section id="ch-screening" className="panel" aria-label="Screening strategy top-allele concentration scatter">
      <div className="panel-head">
        <div>
          <span className="viz-tag">
            Chapter 4 · Why a cheap single-spot DNA test works for some diseases, but fails for others
          </span>
          <h2 className="panel-title">
            One dominant mutation explains AGPAT2, SBDS &amp; GJB2 — but LDLR, BRCA2 &amp; ATP7B
            are splintered across dozens of rare typos
          </h2>
        </div>

        <button
          type="button"
          className={`toggle-chip ${multiOnly ? 'active' : ''}`}
          onClick={() => setMultiOnly((v) => !v)}
        >
          {multiOnly ? 'Multi-variant genes (≥2)' : 'All genes (incl. 1-variant)'}
        </button>
      </div>

      <ReadingGuide
        mode={mode}
        plain={
          <>
            <strong>Left side (0–50%):</strong> Dozens of different typos cause the same disease —
            a cheap quick test checking 1–2 spots will miss most people, so labs must read the
            entire gene. <strong>Right side (50–100%):</strong> One single famous typo accounts for
            most cases, making inexpensive targeted screening possible. Higher up = more common in
            India.
          </>
        }
        clinical={
          <>
            X-axis encodes top-allele concentration (<span className="mono">max(AF) / ΣAF</span>
            ); Y-axis encodes aggregate carrier frequency (log scale); marker area scales with
            single-variant max AF. Left-upper quadrant identifies high-burden, poly-allelic genes
            requiring NGS panel/exome capture; right-upper quadrant identifies founder-dominated loci
            amenable to targeted PCR/SNP assays.
          </>
        }
      />

      <div className="d3-legend-bar">
        <span className="d3-legend-item">
          <svg width="12" height="12"><polygon points="6,1 11,6 6,11 1,6" fill={COLOR_DIRECT} /></svg>
          {mode === 'plain' ? '1 copy raises risk (Preventable)' : 'ACMG Dominant / Semidominant'}
        </span>
        <span className="d3-legend-item">
          <svg width="12" height="12"><rect x="1.5" y="1.5" width="9" height="9" rx="1.5" fill={COLOR_ACMG_AR} /></svg>
          {mode === 'plain' ? '2 copies for disease (Treatable)' : 'ACMG Recessive (Actionable)'}
        </span>
        <span className="d3-legend-item">
          <svg width="12" height="12"><circle cx="6" cy="6" r="4.5" fill={COLOR_OTHER} fillOpacity="0.7" /></svg>
          {mode === 'plain' ? 'Other genetic conditions' : 'Other Disease Genes'}
        </span>
        <span className="d3-legend-note">
          {mode === 'plain' ? 'Bigger bubble = more common top typo' : 'Size = top single-variant AF'}
        </span>
      </div>

      <div className="d3-stage">
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Top allele share versus Indian prevalence scatter plot">
          <g transform={`translate(${M.left},${M.top})`}>
            <rect x={0} y={0} width={Math.max(0, midX)} height={Math.max(0, midY)} fill="#F0F9FB" opacity={0.65} />
            <rect
              x={midX}
              y={0}
              width={Math.max(0, innerW - midX)}
              height={Math.max(0, midY)}
              fill="#FFF6F0"
              opacity={0.75}
            />

            {xTicks.map((t) => (
              <g key={`xg-${t}`} transform={`translate(${xScale(t)},0)`}>
                <line y1={0} y2={innerH} stroke="#E2E8F0" strokeDasharray="2,3" />
                <text y={innerH + 18} textAnchor="middle" fontSize={11} fontFamily="var(--font-mono)" fill="#64748B">
                  {`${t}%`}
                </text>
              </g>
            ))}

            {yTicks.map((t) => (
              <g key={`yg-${t}`} transform={`translate(0,${yScale(t)})`}>
                <line x1={0} x2={innerW} stroke="#E2E8F0" strokeDasharray="2,3" />
                <text x={-10} dy="0.35em" textAnchor="end" fontSize={11} fontFamily="var(--font-mono)" fill="#64748B">
                  {`1 in ${Math.round(1 / t).toLocaleString()}`}
                </text>
              </g>
            ))}

            <line x1={midX} x2={midX} y1={0} y2={innerH} stroke="#94A3B8" strokeDasharray="4,4" />
            <line x1={0} x2={innerW} y1={midY} y2={midY} stroke="#94A3B8" strokeDasharray="4,4" />

            <text x={4} y={-24} fontSize={10.5} fontWeight={700} fill="#0E7490">
              {mode === 'plain'
                ? 'SCATTERED ACROSS MANY TYPOS'
                : 'POLY-ALLELIC (HIGH HETEROGENEITY)'}
            </text>
            <text x={4} y={-10} fontSize={10} fill="#475569">
              {mode === 'plain'
                ? 'Must sequence the whole gene — quick tests miss people'
                : 'Requires full-gene exon sequencing'}
            </text>

            <text x={innerW - 4} y={-24} textAnchor="end" fontSize={10.5} fontWeight={700} fill="#B45309">
              {mode === 'plain'
                ? 'DOMINATED BY 1 FAMOUS TYPO'
                : 'SINGLE-ALLELE DOMINATED (FOUNDER EFFECT)'}
            </text>
            <text x={innerW - 4} y={-10} textAnchor="end" fontSize={10} fill="#475569">
              {mode === 'plain'
                ? 'A simple targeted test catches >50% of carriers'
                : 'One dominant mutation drives >50% of burden'}
            </text>

            {sortedPoints.map((pt) => {
              const g = pt.rollup;
              const cx = xScale(pt.topShare);
              const cy = yScale(g.carrierFreq);
              const r = rScale(pt.maxSingleAf);
              const isHov = hovered?.gene === g.gene;
              const showLabel = isHov || placedLabels.has(g.gene);

              return (
                <g
                  key={g.gene}
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHovered(g)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => onInspectGene(g.gene)}
                >
                  {renderShape(cx, cy, r, g, isHov)}
                  {showLabel && (
                    <text
                      x={cx + (cx > innerW - 78 ? -r - 5 : r + 5)}
                      y={cy + 3.5}
                      textAnchor={cx > innerW - 78 ? 'end' : 'start'}
                      fontSize={isHov ? 12 : 10.5}
                      fontWeight={isHov || g.isAcmg ? 700 : 600}
                      fontFamily="var(--font-mono)"
                      fill={isHov ? '#0E1C2F' : g.isDirectRisk ? '#9A3412' : '#1E293B'}
                      paintOrder="stroke"
                      stroke="#FFFFFF"
                      strokeWidth={3}
                    >
                      {g.gene}
                    </text>
                  )}
                </g>
              );
            })}

            <text x={innerW / 2} y={innerH + 40} textAnchor="middle" fontSize={12} fontWeight={600} fill="#334155">
              {mode === 'plain'
                ? 'How much of this gene’s cases come from its single #1 most common typo (%)'
                : 'Share of Gene Burden from Single Top Variant (max AF / ΣAF, %)'}
            </text>
            <text transform={`translate(-78, ${innerH / 2}) rotate(-90)`} textAnchor="middle" fontSize={12} fontWeight={600} fill="#334155">
              {mode === 'plain' ? 'How Common in India (log scale)' : 'Indian Prevalence (log scale)'}
            </text>
          </g>
        </svg>

        <div className="d3-status-bar">
          {hovered ? (
            <>
              <span>
                <strong className="mono">{hovered.gene}</strong> ({hovered.shortDisease}) ·{' '}
                <strong>{hovered.variantCount}</strong> distinct typos · top one accounts for{' '}
                <strong className="mono">
                  {hovered.sumAf > 0
                    ? `${(((hovered.variants[0]?.af ?? 0) / hovered.sumAf) * 100).toFixed(0)}%`
                    : '100%'}
                </strong>{' '}
                (AF {formatAf(hovered.variants[0]?.af ?? 0)})
              </span>
              <span className="mono">
                {formatCarrierMetric(hovered.carrierFreq, unit)} (~
                {formatMillions(hovered.estCarriersIndia)} Indians)
              </span>
            </>
          ) : (
            <>
              <span>Hover any bubble to see whether one typo or dozens drive that gene; click to inspect.</span>
              <span className="mono">N = {points.length.toLocaleString()} genes</span>
            </>
          )}
        </div>
      </div>
    </section>
  );
};

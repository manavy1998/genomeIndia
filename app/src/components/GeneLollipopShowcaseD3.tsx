import React, { useMemo, useState } from 'react';
import * as d3 from 'd3';
import { ArrowUpRight } from 'lucide-react';
import type { DisplayUnit, GeneNote, GeneRollup, VariantRecord } from '../types';
import { labelMechanism, type ReadingMode } from '../utils/plainEnglish';
import { formatAf, formatCarrierMetric, formatMillions, truncateAllele } from '../utils/genomics';
import { ReadingGuide } from './ReadingGuide';

interface GeneLollipopShowcaseD3Props {
  geneRollups: GeneRollup[];
  geneNotes: Record<string, GeneNote>;
  unit: DisplayUnit;
  mode: ReadingMode;
  onInspectGene: (gene: string, variant?: VariantRecord) => void;
}

const SHOWCASE_GENES = ['LDLR', 'BRCA2', 'BRCA1', 'HBB', 'ABCA4', 'ATP7B', 'CFTR', 'GJB2', 'TTN'];

export const GeneLollipopShowcaseD3: React.FC<GeneLollipopShowcaseD3Props> = ({
  geneRollups,
  geneNotes,
  unit,
  mode,
  onInspectGene,
}) => {
  const [selectedGene, setSelectedGene] = useState<string>('LDLR');
  const [hoveredVar, setHoveredVar] = useState<VariantRecord | null>(null);

  const rollupMap = useMemo(() => {
    const m = new Map<string, GeneRollup>();
    for (const r of geneRollups) m.set(r.gene, r);
    return m;
  }, [geneRollups]);

  const availablePills = useMemo(
    () => SHOWCASE_GENES.filter((g) => rollupMap.has(g)),
    [rollupMap]
  );

  const activeRollup =
    rollupMap.get(selectedGene) ??
    (availablePills.length > 0 ? rollupMap.get(availablePills[0]) : geneRollups[0]) ??
    null;

  const W = 880;
  const H = 225;
  const M = { top: 28, right: 32, bottom: 40, left: 66 };
  const innerW = W - M.left - M.right;
  const innerH = H - M.top - M.bottom;

  const chart = useMemo(() => {
    if (!activeRollup || activeRollup.variants.length === 0) return null;
    const vars = activeRollup.variants;
    const ext = d3.extent(vars, (v) => v.p) as [number, number];
    const minP = ext[0] ?? 0;
    const maxP = ext[1] ?? minP + 1000;
    const pad = Math.max(300, Math.round((maxP - minP) * 0.07));
    const xScale = d3.scaleLinear().domain([minP - pad, maxP + pad]).range([0, innerW]);

    const maxAf = Math.max(0.0008, d3.max(vars, (v) => v.af) ?? 0.001);
    const yScale = d3.scaleLog().domain([0.00004, maxAf * 1.7]).range([innerH, 0]).clamp(true);
    const spanKb = Math.max(0.1, (maxP - minP) / 1000);
    return { vars, xScale, yScale, spanKb };
  }, [activeRollup, innerW, innerH]);

  if (!activeRollup || !chart) return null;

  const note = geneNotes[activeRollup.gene];
  const yTicks = [0.00005, 0.0002, 0.001, 0.005, 0.01].filter(
    (t) => t <= chart.yScale.domain()[1] && t >= chart.yScale.domain()[0]
  );

  return (
    <section id="ch-lollipop" className="panel" aria-label="Gene Lollipop Mutation Map">
      <div className="panel-head">
        <div>
          <span className="viz-tag">Chapter 7 · Inside a Single Gene (D3 Lollipop Map)</span>
          <h2 className="panel-title">
            Zoom inside {activeRollup.gene} ({activeRollup.shortDisease}): where each broken letter
            sits along the gene
          </h2>
        </div>

        <button
          type="button"
          className="inspect-link-btn"
          onClick={() => onInspectGene(activeRollup.gene, hoveredVar ?? undefined)}
        >
          Open full {activeRollup.gene} report
          <ArrowUpRight size={14} />
        </button>
      </div>

      <ReadingGuide
        mode={mode}
        plain={
          <>
            Think of the grey bar as a highway stretching from the start to the end of one gene (
            <strong>{chart.spanKb.toFixed(1)} thousand DNA letters</strong> long for{' '}
            <strong>{activeRollup.gene}</strong>). Each vertical pin marks an exact mutation found in
            GenomeIndia — <strong>taller pin = more Indians carry that exact typo</strong>.{' '}
            <strong style={{ color: '#D55E00' }}>Orange diamonds</strong> = cut-short/scrambled gene;{' '}
            <strong style={{ color: '#0072B2' }}>blue circles</strong> = swapped single letter.
          </>
        }
        clinical={
          <>
            Exact GRCh38 genomic coordinate lollipop track (<span className="mono">d3.scaleLinear</span>{' '}
            × <span className="mono">d3.scaleLog</span> AF) for {activeRollup.gene} (
            {activeRollup.chrom}, {activeRollup.variantCount} P/LP sites). Shape encodes consequence
            class (◆ LoF · ● Missense · ■ Other); click any pin to inspect variant details &amp;
            ClinVar/gnomAD links.
          </>
        }
      />

      <div className="gene-pills" style={{ marginBottom: 12 }} role="tablist" aria-label="Select gene for lollipop map">
        {availablePills.map((g) => {
          const r = rollupMap.get(g)!;
          const active = g === activeRollup.gene;
          const cls = active
            ? r.isDirectRisk
              ? 'gene-pill selected-risk'
              : 'gene-pill selected-carrier'
            : 'gene-pill';
          return (
            <button
              key={g}
              type="button"
              role="tab"
              aria-selected={active}
              className={cls}
              onClick={() => {
                setSelectedGene(g);
                setHoveredVar(null);
              }}
            >
              <span
                className="pill-dot"
                style={{
                  background: active
                    ? '#FFFFFF'
                    : r.isDirectRisk
                      ? 'var(--actionable)'
                      : 'var(--carrier)',
                }}
              />
              {g} ({r.variantCount})
            </button>
          );
        })}
      </div>

      <div className="d3-stage">
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Lollipop plot for ${activeRollup.gene}`}>
          <g transform={`translate(${M.left},${M.top})`}>
            {/* Horizontal grid */}
            {yTicks.map((t) => {
              const y = chart.yScale(t);
              return (
                <g key={t} transform={`translate(0,${y})`}>
                  <line x1={0} x2={innerW} stroke="#E2E8F0" strokeDasharray="2,3" />
                  <text
                    x={-10}
                    dy="0.35em"
                    textAnchor="end"
                    fontSize={10.5}
                    fontFamily="var(--font-mono)"
                    fill="#64748B"
                  >
                    {t === 0.00005 ? '0.005%' : `${(t * 100).toFixed(t < 0.001 ? 2 : 1)}%`}
                  </text>
                </g>
              );
            })}

            {/* Gene backbone */}
            <rect x={0} y={innerH - 4} width={innerW} height={8} rx={4} fill="#CBD5E1" />

            {/* Stems + Heads */}
            {chart.vars.map((v, idx) => {
              const cx = chart.xScale(v.p);
              const cy = chart.yScale(v.af);
              const isLof = v.mc.startsWith('LoF');
              const isMissense = v.mc === 'Missense';
              const isHov = hoveredVar === v;
              const fill = isLof ? '#D55E00' : isMissense ? '#0072B2' : '#009E73';
              const showPeakLabel = isHov || (idx === 0 && v.af >= 0.0003);
              return (
                <g
                  key={`${v.p}-${v.r}-${v.a}`}
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHoveredVar(v)}
                  onMouseLeave={() => setHoveredVar(null)}
                  onClick={() => onInspectGene(activeRollup.gene, v)}
                >
                  <line
                    x1={cx}
                    x2={cx}
                    y1={innerH}
                    y2={cy}
                    stroke={isHov ? '#0E1C2F' : '#94A3B8'}
                    strokeWidth={isHov ? 2.2 : 1.3}
                  />
                  {isLof ? (
                    <polygon
                      points={`${cx},${cy - 6.5} ${cx + 6.5},${cy} ${cx},${cy + 6.5} ${cx - 6.5},${cy}`}
                      fill={fill}
                      stroke={isHov ? '#0E1C2F' : '#FFFFFF'}
                      strokeWidth={isHov ? 2 : 1.1}
                    />
                  ) : isMissense ? (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isHov ? 6.5 : 5}
                      fill={fill}
                      stroke={isHov ? '#0E1C2F' : '#FFFFFF'}
                      strokeWidth={isHov ? 2 : 1.1}
                    />
                  ) : (
                    <rect
                      x={cx - 4.8}
                      y={cy - 4.8}
                      width={9.6}
                      height={9.6}
                      rx={2}
                      fill={fill}
                      stroke={isHov ? '#0E1C2F' : '#FFFFFF'}
                      strokeWidth={isHov ? 2 : 1.1}
                    />
                  )}
                  {showPeakLabel && (
                    <text
                      x={cx}
                      y={cy - 10}
                      textAnchor="middle"
                      fontSize={10}
                      fontWeight={700}
                      fontFamily="var(--font-mono)"
                      fill="#0E1C2F"
                      paintOrder="stroke"
                      stroke="#FFFFFF"
                      strokeWidth={3}
                    >
                      {v.rs || `${truncateAllele(v.r, 4)}→${truncateAllele(v.a, 4)}`} ({formatAf(v.af)})
                    </text>
                  )}
                </g>
              );
            })}

            {/* Axis labels */}
            <text x={0} y={innerH + 22} fontSize={10} fontFamily="var(--font-mono)" fill="#64748B">
              {`${activeRollup.chrom}:${Math.round(chart.xScale.domain()[0]).toLocaleString()}`}
            </text>
            <text
              x={innerW / 2}
              y={innerH + 24}
              textAnchor="middle"
              fontSize={11}
              fontWeight={600}
              fill="#475569"
            >
              Position along {activeRollup.gene} ({chart.spanKb.toFixed(1)} kb span) · ◆ LoF · ●
              Missense · ■ Other
            </text>
            <text
              x={innerW}
              y={innerH + 22}
              textAnchor="end"
              fontSize={10}
              fontFamily="var(--font-mono)"
              fill="#64748B"
            >
              {`${Math.round(chart.xScale.domain()[1]).toLocaleString()} bp`}
            </text>
            <text
              transform={`translate(-48, ${innerH / 2}) rotate(-90)`}
              textAnchor="middle"
              fontSize={11}
              fontWeight={600}
              fill="#475569"
            >
              AF (log)
            </text>
          </g>
        </svg>

        <div className="d3-status-bar">
          {hoveredVar ? (
            <>
              <span>
                <strong className="mono">
                  {hoveredVar.c}:{hoveredVar.p.toLocaleString()}
                </strong>{' '}
                ({truncateAllele(hoveredVar.r, 8)} → {truncateAllele(hoveredVar.a, 8)}) ·{' '}
                <strong>{labelMechanism(hoveredVar.mc, mode)}</strong> · {hoveredVar.rs || 'no rsID'}
              </span>
              <span className="mono">
                AF {formatAf(hoveredVar.af)} ·{' '}
                {formatCarrierMetric(hoveredVar.cf, unit)} — click pin to inspect
              </span>
            </>
          ) : (
            <>
              <span>
                <strong className="mono">{activeRollup.gene}</strong>:{' '}
                {formatCarrierMetric(activeRollup.carrierFreq, unit)} (~
                {formatMillions(activeRollup.estCarriersIndia)} Indians across{' '}
                {activeRollup.variantCount} matched variants)
                {note ? ` — ${note.tag}` : ''}
              </span>
              <span>Hover or click any pin above to inspect exact DNA change.</span>
            </>
          )}
        </div>
      </div>
    </section>
  );
};

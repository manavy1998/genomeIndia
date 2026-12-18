import React, { useMemo, useState } from 'react';
import * as d3 from 'd3';
import { ExternalLink } from 'lucide-react';
import type { SelectionVusData } from '../types';
import { labelMechanism, type ReadingMode } from '../utils/plainEnglish';
import { clinvarUrl } from '../utils/genomics';
import { ReadingGuide } from './ReadingGuide';

interface AfDistributionD3Props {
  selectionData: SelectionVusData | null;
  mode: ReadingMode;
}

const CLASS_META: {
  key: string;
  color: string;
  plainLabel: string;
  clinicalLabel: string;
}[] = [
  {
    key: 'Pathogenic / LP',
    color: '#D55E00',
    plainLabel: 'Known Dangerous',
    clinicalLabel: 'Pathogenic / Likely Pathogenic',
  },
  {
    key: 'Uncertain (VUS)',
    color: '#E69F00',
    plainLabel: 'Unclassified "Mystery" (VUS)',
    clinicalLabel: 'Uncertain Significance (VUS)',
  },
  {
    key: 'Conflicting',
    color: '#CC79A7',
    plainLabel: 'Labs Disagree',
    clinicalLabel: 'Conflicting Interpretations',
  },
  {
    key: 'Benign / LB',
    color: '#0072B2',
    plainLabel: 'Known Harmless',
    clinicalLabel: 'Benign / Likely Benign',
  },
];

export const AfDistributionD3: React.FC<AfDistributionD3Props> = ({
  selectionData,
  mode,
}) => {
  const [vusTab, setVusTab] = useState<'acmg' | 'ba1'>('acmg');

  const W = 900;
  const H = 395;

  const ridgeChart = useMemo(() => {
    if (!selectionData) return null;
    const M = { top: 34, right: 28, bottom: 48, left: 235 };
    const innerW = W - M.left - M.right;
    const innerH = H - M.top - M.bottom;

    const xScale = d3
      .scaleLinear()
      .domain([selectionData.log_min, selectionData.log_max])
      .range([0, innerW]);

    const rowH = innerH / CLASS_META.length;
    const overlapH = rowH * 1.12;

    const paths = CLASS_META.map((cm, idx) => {
      const cls = selectionData.classes[cm.key];
      if (!cls) return null;
      const maxD = Math.max(0.01, d3.max(cls.density) ?? 0.2);
      const ySc = d3.scaleLinear().domain([0, maxD]).range([0, -overlapH * 0.78]);
      const baseY = (idx + 1) * rowH - 10;

      const pts: [number, number][] = selectionData.bin_centers.map((x, i) => [
        x,
        cls.density[i] ?? 0,
      ]);

      const area = d3
        .area<[number, number]>()
        .x((d) => xScale(d[0]))
        .y0(0)
        .y1((d) => ySc(d[1]))
        .curve(d3.curveMonotoneX);

      const line = d3
        .line<[number, number]>()
        .x((d) => xScale(d[0]))
        .y((d) => ySc(d[1]))
        .curve(d3.curveMonotoneX);

      return {
        ...cm,
        label: mode === 'plain' ? cm.plainLabel : cm.clinicalLabel,
        cls,
        baseY,
        areaPath: area(pts) ?? '',
        linePath: line(pts) ?? '',
      };
    }).filter(Boolean);

    return { M, innerW, innerH, xScale, paths };
  }, [selectionData, mode]);

  if (!selectionData || !ridgeChart) return null;

  return (
    <section id="ch-vus" className="panel" aria-label="Evolution and clearing false-alarm variants">
      <div className="panel-head">
        <div>
          <span className="viz-tag">
            Chapter 5 · Why Western DNA databases mislabel normal Indian variation as "mystery risk"
          </span>
          <h2 className="panel-title">
            Natural selection keeps dangerous mutations rare — exposing 297 global "mystery"
            variants common enough in healthy Indians to clear as harmless
          </h2>
        </div>
      </div>

      <ReadingGuide
        mode={mode}
        plain={
          <>
            <strong>Left = ultra-rare (1 in 10,000); Right = very common.</strong> Evolution weeds
            out harmful typos, so the orange mountain stays pinned to the far left while harmless
            blue DNA spreads right. Now look at the yellow <strong>"Mystery"</strong> mountain
            (189,263 typos where Western databases tell Indian patients <em>"we don't know"</em>):{' '}
            <strong>297 of them are common (≥1%) in healthy Indians</strong>, and{' '}
            <strong>99 exceed 5%</strong> — strong proof they are harmless Indian variation, not
            disease!
          </>
        }
        clinical={
          <>
            Smoothed <span className="mono">log₁₀(AF)</span> density ridgelines across all 514,579
            classified ClinVar matches in GenomeIndia. Shaded right zones mark ACMG/AMP benign
            frequency evidence thresholds: <strong>BS1 (AF ≥ 1%)</strong> and stand-alone{' '}
            <strong>BA1 (AF ≥ 5%)</strong>.
          </>
        }
      />

      <div className="d3-stage">
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Ridgeline KDE of ClinVar classes by allele frequency">
          <g transform={`translate(${ridgeChart.M.left},${ridgeChart.M.top})`}>
            <rect
              x={ridgeChart.xScale(-2)}
              y={0}
              width={ridgeChart.xScale(-1.301) - ridgeChart.xScale(-2)}
              height={ridgeChart.innerH}
              fill="#FEF3C7"
              opacity={0.55}
            />
            <rect
              x={ridgeChart.xScale(-1.301)}
              y={0}
              width={ridgeChart.innerW - ridgeChart.xScale(-1.301)}
              height={ridgeChart.innerH}
              fill="#DCFCE7"
              opacity={0.55}
            />

            <line
              x1={ridgeChart.xScale(-2)}
              x2={ridgeChart.xScale(-2)}
              y1={0}
              y2={ridgeChart.innerH}
              stroke="#B45309"
              strokeDasharray="4,3"
            />
            <text
              x={ridgeChart.xScale(-2) + 4}
              y={11}
              fontSize={9.5}
              fontWeight={700}
              fill="#B45309"
              fontFamily="var(--font-mono)"
            >
              {mode === 'plain' ? '≥1% Likely' : 'BS1 ≥1%'}
            </text>

            <line
              x1={ridgeChart.xScale(-1.301)}
              x2={ridgeChart.xScale(-1.301)}
              y1={0}
              y2={ridgeChart.innerH}
              stroke="#15803D"
              strokeDasharray="4,3"
            />
            <text
              x={ridgeChart.xScale(-1.301) + 5}
              y={23}
              fontSize={9.5}
              fontWeight={700}
              fill="#15803D"
              fontFamily="var(--font-mono)"
            >
              {mode === 'plain' ? '≥5% Proven Harmless' : 'BA1 ≥5% (Stand-alone Benign)'}
            </text>

            {[-4.3, -3.5, -3, -2, -1, 0].map((lv) => {
              const pct = Math.pow(10, lv) * 100;
              const lbl =
                lv === -4.3
                  ? mode === 'plain'
                    ? '1 person (0.005%)'
                    : 'AC=1 (0.005%)'
                  : lv === -3.5
                    ? '0.03%'
                    : pct >= 1
                      ? `${pct.toFixed(0)}%`
                      : `${pct}%`;
              return (
                <g key={lv} transform={`translate(${ridgeChart.xScale(lv)},0)`}>
                  <line y1={0} y2={ridgeChart.innerH} stroke="#E2E8F0" strokeDasharray="2,3" />
                  <text
                    y={ridgeChart.innerH + 18}
                    textAnchor="middle"
                    fontSize={10.5}
                    fontFamily="var(--font-mono)"
                    fill="#64748B"
                  >
                    {lbl}
                  </text>
                </g>
              );
            })}

            {ridgeChart.paths.map((p) => {
              if (!p) return null;
              return (
                <g key={p.key} transform={`translate(0,${p.baseY})`}>
                  <line x1={0} x2={ridgeChart.innerW} y1={0} y2={0} stroke="#CBD5E1" />
                  <path d={p.areaPath} fill={p.color} fillOpacity={0.28} />
                  <path d={p.linePath} fill="none" stroke={p.color} strokeWidth={2.2} />
                  <text
                    x={-12}
                    y={-18}
                    textAnchor="end"
                    fontSize={12}
                    fontWeight={700}
                    fill="#0E1C2F"
                  >
                    {p.label}
                  </text>
                  <text
                    x={-12}
                    y={-3}
                    textAnchor="end"
                    fontSize={10.5}
                    fontFamily="var(--font-mono)"
                    fill="#64748B"
                  >
                    {p.cls.total.toLocaleString()} · {p.cls.pct_gt_1pct}% ≥1%
                  </text>
                </g>
              );
            })}

            <text
              x={ridgeChart.innerW / 2}
              y={ridgeChart.innerH + 38}
              textAnchor="middle"
              fontSize={12}
              fontWeight={600}
              fill="#334155"
            >
              {mode === 'plain'
                ? 'How common the DNA change is in healthy Indians (Rare ← → Common, log scale)'
                : 'GenomeIndia Alternate Allele Frequency (log₁₀ scale)'}
            </text>
          </g>
        </svg>
      </div>

      <div className="vus-panel">
        <div className="vus-head">
          <div>
            <strong style={{ fontSize: 13.5 }}>
              {mode === 'plain'
                ? 'False-Alarm "Mystery" Variants GenomeIndia Can Clear Immediately'
                : 'Indian VUS Reclassification Candidates (from 189,263 ClinVar VUS)'}
            </strong>
            <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 2 }}>
              <strong className="mono" style={{ color: '#B45309' }}>
                {selectionData.vus_reclassification.bs1_gt_1pct_count}
              </strong>{' '}
              mystery variants appear in ≥1% of Indian chromosomes,{' '}
              <strong className="mono" style={{ color: '#15803D' }}>
                {selectionData.vus_reclassification.ba1_gt_5pct_count}
              </strong>{' '}
              exceed ≥5% (stand-alone proof of being benign), and{' '}
              <strong className="mono" style={{ color: 'var(--actionable)' }}>
                {selectionData.vus_reclassification.acmg_vus_gt_1pct_count}
              </strong>{' '}
              sit inside life-saving ACMG actionable genes.
            </div>
          </div>
          <div className="seg-group">
            <button
              type="button"
              className={`seg-btn ${vusTab === 'acmg' ? 'active' : ''}`}
              onClick={() => setVusTab('acmg')}
            >
              Actionable Gene VUS ({selectionData.vus_reclassification.top_acmg_vus_examples.length})
            </button>
            <button
              type="button"
              className={`seg-btn ${vusTab === 'ba1' ? 'active' : ''}`}
              onClick={() => setVusTab('ba1')}
            >
              Top ≥5% Common VUS (10)
            </button>
          </div>
        </div>

        <div className="vus-chip-grid">
          {(vusTab === 'acmg'
            ? selectionData.vus_reclassification.top_acmg_vus_examples
            : selectionData.vus_reclassification.top_ba1_examples.slice(0, 10)
          ).map((v) => (
            <a
              key={`${v.c}-${v.p}-${v.a}`}
              href={clinvarUrl(v.cv)}
              target="_blank"
              rel="noreferrer"
              className="vus-chip"
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <strong className="mono" style={{ color: 'var(--ink)' }}>
                  {v.g || v.c}
                </strong>
                <span className="mono" style={{ color: '#15803D', fontWeight: 700 }}>
                  {(v.af * 100).toFixed(2)}% AF
                </span>
              </div>
              <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>
                {v.c}:{v.p.toLocaleString()} · {labelMechanism(v.mc, mode)}
              </div>
              <div
                style={{
                  fontSize: 11,
                  color: 'var(--ink-secondary)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {v.dis}
                </span>
                <ExternalLink size={10} style={{ flexShrink: 0 }} />
              </div>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
};

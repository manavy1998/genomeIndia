import React, { useMemo, useState } from 'react';
import * as d3 from 'd3';
import type { VariantRecord } from '../types';
import { labelMechanism, type ReadingMode } from '../utils/plainEnglish';
import { ReadingGuide } from './ReadingGuide';

interface MechanismHeatmapD3Props {
  variants: VariantRecord[];
  activeDomain: string | null;
  activeCodingClass: string | null;
  mode: ReadingMode;
  onSelectCell: (domain: string | null, codingClass: string | null) => void;
}

const MECH_COLS = [
  'Missense',
  'LoF (nonsense)',
  'LoF (frameshift)',
  'LoF (splice)',
  'Intronic',
  'LoF (start_lost)',
  'Inframe indel',
];

export const MechanismHeatmapD3: React.FC<MechanismHeatmapD3Props> = ({
  variants,
  activeDomain,
  activeCodingClass,
  mode,
  onSelectCell,
}) => {
  const [normMode, setNormMode] = useState<'row_pct' | 'count'>('row_pct');
  const [hovered, setHovered] = useState<{
    dom: string;
    mc: string;
    count: number;
    pct: number;
  } | null>(null);

  const { domains, matrix, maxVal } = useMemo(() => {
    const domTotals = new Map<string, number>();
    const cellCounts = new Map<string, number>();

    for (const v of variants) {
      domTotals.set(v.dom, (domTotals.get(v.dom) ?? 0) + 1);
      const k = `${v.dom}__${v.mc}`;
      cellCounts.set(k, (cellCounts.get(k) ?? 0) + 1);
    }

    const doms = Array.from(domTotals.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([d]) => d);

    const mat: { dom: string; mc: string; count: number; pct: number; val: number }[] = [];
    let mx = 0;

    for (const dom of doms) {
      const tot = Math.max(1, domTotals.get(dom) ?? 1);
      for (const mc of MECH_COLS) {
        const count = cellCounts.get(`${dom}__${mc}`) ?? 0;
        const pct = (count / tot) * 100;
        const val = normMode === 'row_pct' ? pct : count;
        if (val > mx) mx = val;
        mat.push({ dom, mc, count, pct, val });
      }
    }

    return { domains: doms, matrix: mat, maxVal: Math.max(1, mx) };
  }, [variants, normMode]);

  const W = 880;
  const rowH = 30;
  const M = { top: 46, right: 24, bottom: 18, left: 192 };
  const innerW = W - M.left - M.right;
  const innerH = Math.max(120, domains.length * rowH);
  const H = innerH + M.top + M.bottom;

  const xScale = d3.scaleBand().domain(MECH_COLS).range([0, innerW]).padding(0.06);
  const yScale = d3.scaleBand().domain(domains).range([0, innerH]).padding(0.08);
  const colorScale = d3.scaleSequential(d3.interpolateYlGnBu).domain([0, maxVal]);

  return (
    <section id="ch-matrix" className="panel" aria-label="Body system by DNA break mechanism matrix">
      <div className="panel-head">
        <div>
          <span className="viz-tag">Molecular Deep Dive · Body System × Type of DNA Break</span>
          <h2 className="panel-title">
            Cancer &amp; Skin genes break mainly from cut-short proteins, while Metabolic &amp;
            Heart genes break from swapped single letters
          </h2>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          {(activeDomain || activeCodingClass) && (
            <button
              type="button"
              className="filter-pill-clear"
              onClick={() => onSelectCell(null, null)}
            >
              Clear cell filter ×
            </button>
          )}
          <div className="seg-group" role="tablist" aria-label="Heatmap normalization">
            <button
              type="button"
              role="tab"
              aria-selected={normMode === 'row_pct'}
              className={`seg-btn ${normMode === 'row_pct' ? 'active' : ''}`}
              onClick={() => setNormMode('row_pct')}
            >
              Row Share (%)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={normMode === 'count'}
              className={`seg-btn ${normMode === 'count' ? 'active' : ''}`}
              onClick={() => setNormMode('count')}
            >
              Raw Variant Count
            </button>
          </div>
        </div>
      </div>

      <ReadingGuide
        mode={mode}
        plain={
          <>
            Each row is a body system; each column is a <strong>type of DNA typo</strong> (from a
            single swapped letter on the left to cut-short/scrambled genes in the middle). Darker
            teal squares mean that type of break dominates that organ system. Click any square to
            jump straight to those variants in the table below.
          </>
        }
        clinical={
          <>
            2D contingency heatmap (<span className="mono">d3.scaleBand</span> ×{' '}
            <span className="mono">d3.interpolateYlGnBu</span>) comparing Sequence Ontology coding
            consequences across 11 organ systems. Toggle row-normalized share (%) vs. raw count;
            click any cell to cross-filter <span className="mono">(domain, mc)</span>.
          </>
        }
      />

      <div className="d3-stage">
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Heatmap of organ systems versus coding mechanisms">
          <g transform={`translate(${M.left},${M.top})`}>
            {MECH_COLS.map((mc) => {
              const x = (xScale(mc) ?? 0) + xScale.bandwidth() / 2;
              const rawLbl = labelMechanism(mc, mode);
              const short =
                mode === 'plain'
                  ? rawLbl.replace(' DNA letter', '').replace(' gene text', '').replace(' switch', '')
                  : rawLbl.replace('LoF (', 'LoF: ').replace(')', '');
              return (
                <text
                  key={mc}
                  x={x}
                  y={-12}
                  textAnchor="middle"
                  fontSize={10.5}
                  fontWeight={700}
                  fill="#334155"
                >
                  {short}
                </text>
              );
            })}

            {domains.map((dom) => {
              const y = (yScale(dom) ?? 0) + yScale.bandwidth() / 2;
              return (
                <text
                  key={dom}
                  x={-10}
                  y={y}
                  dy="0.35em"
                  textAnchor="end"
                  fontSize={11.5}
                  fontWeight={600}
                  fill="#0E1C2F"
                >
                  {dom}
                </text>
              );
            })}

            {matrix.map((cell) => {
              const x = xScale(cell.mc) ?? 0;
              const y = yScale(cell.dom) ?? 0;
              const w = xScale.bandwidth();
              const h = yScale.bandwidth();
              const fill = cell.count === 0 ? '#F8FAFC' : colorScale(cell.val);
              const isDark = cell.val / maxVal > 0.55;
              const isSelected = activeDomain === cell.dom && activeCodingClass === cell.mc;
              return (
                <g
                  key={`${cell.dom}-${cell.mc}`}
                  style={{ cursor: cell.count > 0 ? 'pointer' : 'default' }}
                  onMouseEnter={() => setHovered(cell)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => {
                    if (cell.count === 0) return;
                    if (isSelected) onSelectCell(null, null);
                    else onSelectCell(cell.dom, cell.mc);
                  }}
                >
                  <rect
                    x={x}
                    y={y}
                    width={w}
                    height={h}
                    rx={4}
                    fill={fill}
                    stroke={isSelected ? '#0E1C2F' : '#E2E8F0'}
                    strokeWidth={isSelected ? 2 : 0.7}
                  />
                  {cell.count > 0 && (
                    <text
                      x={x + w / 2}
                      y={y + h / 2}
                      dy="0.35em"
                      textAnchor="middle"
                      fontSize={10.5}
                      fontWeight={600}
                      fontFamily="var(--font-mono)"
                      fill={isDark ? '#FFFFFF' : '#0E1C2F'}
                    >
                      {normMode === 'row_pct' ? `${cell.pct.toFixed(0)}%` : cell.count}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>

        <div className="d3-status-bar">
          {hovered ? (
            <span>
              <strong>{hovered.dom}</strong> ×{' '}
              <strong>{labelMechanism(hovered.mc, mode)}</strong>:{' '}
              <span className="mono">
                {hovered.count.toLocaleString()} variants ({hovered.pct.toFixed(1)}% of system)
              </span>{' '}
              — click square to filter table below
            </span>
          ) : (
            <span>
              Hover any square for exact counts &amp; row share; click a square to filter the
              explorer table below.
            </span>
          )}
        </div>
      </div>
    </section>
  );
};

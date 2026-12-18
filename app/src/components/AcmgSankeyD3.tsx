import React, { useMemo, useState } from 'react';
import { sankey, sankeyLinkHorizontal, sankeyLeft } from 'd3-sankey';
import type { DisplayUnit, VariantRecord } from '../types';
import { labelMechanism, type ReadingMode } from '../utils/plainEnglish';
import { formatMillions, INDIA_POP } from '../utils/genomics';
import { ReadingGuide } from './ReadingGuide';

interface AcmgSankeyD3Props {
  variants: VariantRecord[];
  unit: DisplayUnit;
  mode: ReadingMode;
  onInspectGene: (gene: string) => void;
}

interface SNode {
  id: string;
  label: string;
  layer: number;
  color: string;
  gene?: string;
}

interface SLink {
  source: string;
  target: string;
  value: number;
  color: string;
}

const MECH_COLOR: Record<string, string> = {
  'Missense': '#0072B2',
  'LoF (nonsense)': '#D55E00',
  'LoF (frameshift)': '#CC79A7',
  'LoF (splice)': '#E69F00',
  'Other Coding / Intronic': '#64748B',
};

const SYS_COLOR: Record<string, string> = {
  'Cardiovascular': '#D55E00',
  'Cancer Predisposition': '#9F2A38',
  'Metabolic & Storage': '#0072B2',
  'Neurological & Muscular': '#009E73',
  'Vision & Retinal': '#56B4E9',
  'Other / Multisystem': '#64748B',
};

export const AcmgSankeyD3: React.FC<AcmgSankeyD3Props> = ({
  variants,
  mode,
  onInspectGene,
}) => {
  const [weightMode, setWeightMode] = useState<'carriers' | 'variants'>('carriers');
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const acmgVariants = useMemo(
    () => variants.filter((v) => v.acmg === 1 && v.g),
    [variants]
  );

  const W = 920;
  const H = 435;
  const M = { top: 28, right: 126, bottom: 14, left: 192 };

  const graph = useMemo(() => {
    if (acmgVariants.length === 0) return null;

    const geneTotals = new Map<string, number>();
    for (const v of acmgVariants) {
      const w = weightMode === 'carriers' ? v.cf * INDIA_POP : 1;
      geneTotals.set(v.g, (geneTotals.get(v.g) ?? 0) + w);
    }
    const topGenes = new Set(
      Array.from(geneTotals.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
        .map(([g]) => g)
    );

    const nodeMap = new Map<string, SNode>();
    const linkAcc = new Map<string, { source: string; target: string; value: number; color: string }>();

    const addNode = (id: string, label: string, layer: number, color: string, gene?: string) => {
      if (!nodeMap.has(id)) nodeMap.set(id, { id, label, layer, color, gene });
    };

    const addLink = (source: string, target: string, value: number, color: string) => {
      const k = `${source}__${target}`;
      const existing = linkAcc.get(k);
      if (existing) existing.value += value;
      else linkAcc.set(k, { source, target, value, color });
    };

    for (const v of acmgVariants) {
      const w = weightMode === 'carriers' ? Math.max(1, Math.round(v.cf * INDIA_POP)) : 1;
      const mechKey = v.mc in MECH_COLOR ? v.mc : 'Other Coding / Intronic';
      const mechLabel = labelMechanism(mechKey, mode);
      const mechId = `M:${mechKey}`;
      const sysId = `S:${v.dom}`;
      const isDirect = v.inh === 'AD' || v.inh === 'SD';
      const riskLabel =
        mode === 'plain'
          ? isDirect
            ? '1 copy = risk'
            : '2 copies = disease'
          : isDirect
            ? 'Direct Risk (AD/SD)'
            : 'Recessive (AR)';
      const riskId = `R:${isDirect ? 'AD' : 'AR'}`;
      const geneLabel = topGenes.has(v.g)
        ? v.g
        : mode === 'plain'
          ? 'Other actionable genes'
          : 'Other ACMG genes';
      const geneId = `G:${topGenes.has(v.g) ? v.g : 'OTHER'}`;

      const mcColor = MECH_COLOR[mechKey] ?? '#64748B';
      const syColor = SYS_COLOR[v.dom] ?? '#475569';
      const rkColor = isDirect ? '#D55E00' : '#0072B2';

      addNode(mechId, mechLabel, 0, mcColor);
      addNode(sysId, v.dom, 1, syColor);
      addNode(riskId, riskLabel, 2, rkColor);
      addNode(geneId, geneLabel, 3, rkColor, topGenes.has(v.g) ? v.g : undefined);

      addLink(mechId, sysId, w, mcColor);
      addLink(sysId, riskId, w, syColor);
      addLink(riskId, geneId, w, rkColor);
    }

    const nodes = Array.from(nodeMap.values()).map((n) => ({ ...n }));
    const links: SLink[] = Array.from(linkAcc.values()).map((l) => ({ ...l }));

    const layout = sankey<SNode, SLink>()
      .nodeId((d) => d.id)
      .nodeAlign(sankeyLeft)
      .nodeWidth(14)
      .nodePadding(11)
      .extent([
        [M.left, M.top],
        [W - M.right, H - M.bottom],
      ]);

    return layout({ nodes, links });
  }, [acmgVariants, weightMode, mode]);

  const pathGen = useMemo(() => sankeyLinkHorizontal(), []);

  const fmtVal = (val: number) =>
    weightMode === 'carriers' ? `~${formatMillions(val)} Indians` : `${Math.round(val)} variants`;

  return (
    <section id="ch-actionable" className="panel" aria-label="Preventable ACMG actionability flow">
      <div className="panel-head">
        <div>
          <span className="viz-tag">Chapter 3 · Which preventable diseases can screening catch?</span>
          <h2 className="panel-title">
            How DNA breaks flow into preventable heart, cancer &amp; metabolic risk across India
          </h2>
        </div>

        <div className="seg-group" role="tablist" aria-label="Sankey flow weighting">
          <button
            type="button"
            role="tab"
            aria-selected={weightMode === 'carriers'}
            className={`seg-btn ${weightMode === 'carriers' ? 'active' : ''}`}
            onClick={() => setWeightMode('carriers')}
          >
            {mode === 'plain' ? 'By # of Indians' : 'Weight by Est. Indians'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={weightMode === 'variants'}
            className={`seg-btn ${weightMode === 'variants' ? 'active' : ''}`}
            onClick={() => setWeightMode('variants')}
          >
            {mode === 'plain' ? 'By # of Distinct Typos' : 'Weight by Variant Count'}
          </button>
        </div>
      </div>

      <ReadingGuide
        mode={mode}
        plain={
          <>
            Out of ~20,000 human genes, doctors prioritize <strong>81 "actionable" genes</strong>{' '}
            where knowing early changes treatment (like statins for <strong>LDLR</strong>, MRI
            screening for <strong>BRCA1/2</strong>, or daily vitamin B7 for <strong>BTD</strong>).
            Follow any ribbon left → right: how the DNA broke → which body system → whether 1 or 2
            copies are needed → the exact gene.
          </>
        }
        clinical={
          <>
            Interactive <span className="mono">d3-sankey</span> upgrade of GenomeIndia Fig. 4b
            across {acmgVariants.length} matched ACMG SF v3.2 P/LP variants. Ribbon width encodes
            estimated carrier burden (<span className="mono">cf × 1.45B</span>) or variant count
            across mechanism, clinical system, inheritance mode, and gene.
          </>
        }
      />

      {!graph ? (
        <div style={{ padding: 24, color: 'var(--ink-muted)', fontSize: 13.5 }}>
          No ACMG actionable variants match current filters.
        </div>
      ) : (
        <div className="d3-stage">
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="ACMG SF v3.2 Sankey diagram">
            <text x={M.left} y={14} fontSize={10.5} fontWeight={700} fill="#64748B" fontFamily="var(--font-mono)">
              {mode === 'plain' ? '1. HOW DNA BROKE' : '1. MECHANISM'}
            </text>
            <text x={M.left + (W - M.left - M.right) * 0.33} y={14} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#64748B" fontFamily="var(--font-mono)">
              {mode === 'plain' ? '2. BODY SYSTEM' : '2. CLINICAL SYSTEM'}
            </text>
            <text x={M.left + (W - M.left - M.right) * 0.67} y={14} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#64748B" fontFamily="var(--font-mono)">
              {mode === 'plain' ? '3. COPIES NEEDED' : '3. INHERITANCE'}
            </text>
            <text x={W - M.right + 14} y={14} textAnchor="end" fontSize={10.5} fontWeight={700} fill="#64748B" fontFamily="var(--font-mono)">
              4. ACTIONABLE GENE
            </text>

            <g fill="none">
              {graph.links.map((link, idx) => {
                const src = link.source as unknown as SNode;
                const tgt = link.target as unknown as SNode;
                const key = `${src.id}->${tgt.id}`;
                const active =
                  !hoveredKey ||
                  hoveredKey === key ||
                  hoveredKey === src.id ||
                  hoveredKey === tgt.id;
                return (
                  <path
                    key={idx}
                    d={pathGen(link as never) ?? ''}
                    stroke={link.color}
                    strokeWidth={Math.max(1.5, link.width ?? 1)}
                    strokeOpacity={active ? (hoveredKey ? 0.58 : 0.32) : 0.07}
                    onMouseEnter={() => setHoveredKey(key)}
                    onMouseLeave={() => setHoveredKey(null)}
                    style={{ transition: 'stroke-opacity 140ms ease', cursor: 'pointer' }}
                  >
                    <title>{`${src.label} → ${tgt.label}: ${fmtVal(link.value)}`}</title>
                  </path>
                );
              })}
            </g>

            <g>
              {graph.nodes.map((node) => {
                const x0 = node.x0 ?? 0;
                const x1 = node.x1 ?? 0;
                const y0 = node.y0 ?? 0;
                const y1 = node.y1 ?? 0;
                const h = Math.max(3, y1 - y0);
                const isLeft = node.layer === 0 || node.layer === 2;
                const isRight = node.layer === 3;
                const labelX = isLeft ? x0 - 8 : x1 + 8;
                const anchor = isLeft ? 'end' : 'start';
                const val = node.value ?? 0;

                return (
                  <g
                    key={node.id}
                    style={{ cursor: node.gene ? 'pointer' : 'default' }}
                    onMouseEnter={() => setHoveredKey(node.id)}
                    onMouseLeave={() => setHoveredKey(null)}
                    onClick={() => {
                      if (node.gene) onInspectGene(node.gene);
                    }}
                  >
                    <rect
                      x={x0}
                      y={y0}
                      width={x1 - x0}
                      height={h}
                      rx={2}
                      fill={node.color}
                      stroke="#FFFFFF"
                      strokeWidth={1}
                    />
                    <text
                      x={labelX}
                      y={(y0 + y1) / 2}
                      dy="0.35em"
                      textAnchor={anchor}
                      fontSize={isRight ? 11.5 : 11}
                      fontWeight={isRight ? 700 : 600}
                      fontFamily={isRight ? 'var(--font-mono)' : 'var(--font-body)'}
                      fill="#0E1C2F"
                      paintOrder="stroke"
                      stroke="#FFFFFF"
                      strokeWidth={3}
                    >
                      {node.label}
                      {h >= 16 && (
                        <tspan fill="#64748B" fontWeight={500} fontSize={10}>
                          {' '}
                          ({weightMode === 'carriers' ? formatMillions(val) : Math.round(val)})
                        </tspan>
                      )}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>

          <div className="d3-status-bar">
            <span>
              {hoveredKey
                ? `Tracing connected paths for ${hoveredKey.replace(/^[MSRG]:/, '').replace('->', ' → ').replace(/[MSRG]:/g, '')}`
                : 'Hover any block or ribbon to trace a path; click any gene on the right to inspect its variants.'}
            </span>
            <span className="mono">{acmgVariants.length} ACMG variants</span>
          </div>
        </div>
      )}
    </section>
  );
};

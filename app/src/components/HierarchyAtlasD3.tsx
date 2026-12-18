import React, { useMemo, useState } from 'react';
import * as d3 from 'd3';
import type { DisplayUnit, GeneRollup } from '../types';
import type { ReadingMode } from '../utils/plainEnglish';
import { formatCarrierMetric, formatMillions } from '../utils/genomics';
import { ReadingGuide } from './ReadingGuide';

interface HierarchyAtlasD3Props {
  geneRollups: GeneRollup[];
  unit: DisplayUnit;
  mode: ReadingMode;
  onInspectGene: (gene: string) => void;
}

interface TreeLeaf {
  name: string;
  value?: number;
  rollup?: GeneRollup;
  domain?: string;
  children?: TreeLeaf[];
}

const DOMAIN_COLORS: Record<string, string> = {
  'Blood & Hematologic': '#D55E00',
  'Vision & Retinal': '#0072B2',
  'Skin & Connective Tissue': '#CC79A7',
  'Hearing & Auditory': '#009E73',
  'Metabolic & Storage': '#E69F00',
  'Cardiovascular': '#B91C1C',
  'Cancer Predisposition': '#7C3AED',
  'Pulmonary & Ciliopathies': '#0284C7',
  'Neurological & Muscular': '#475569',
  'Endocrine, Renal & Immune': '#0F766E',
  'Other / Multisystem': '#64748B',
};

export const HierarchyAtlasD3: React.FC<HierarchyAtlasD3Props> = ({
  geneRollups,
  unit,
  mode,
  onInspectGene,
}) => {
  const [sizeMetric, setSizeMetric] = useState<'carriers' | 'variants'>('carriers');
  const [zoomDomain, setZoomDomain] = useState<string | null>(null);
  const [hovered, setHovered] = useState<GeneRollup | null>(null);

  const W = 880;
  const H = 440;

  const rootData = useMemo<TreeLeaf>(() => {
    const byDom = new Map<string, GeneRollup[]>();
    for (const g of geneRollups) {
      if (zoomDomain && g.domain !== zoomDomain) continue;
      const arr = byDom.get(g.domain);
      if (arr) arr.push(g);
      else byDom.set(g.domain, [g]);
    }
    const children: TreeLeaf[] = Array.from(byDom.entries()).map(([dom, list]) => ({
      name: dom,
      domain: dom,
      children: list.slice(0, zoomDomain ? 80 : 18).map((g) => ({
        name: g.gene,
        domain: dom,
        rollup: g,
        value: sizeMetric === 'carriers' ? Math.max(10_000, g.estCarriersIndia) : g.variantCount,
      })),
    }));
    return { name: zoomDomain ?? 'All Organ Systems', children };
  }, [geneRollups, sizeMetric, zoomDomain]);

  const treemapRoot = useMemo(() => {
    const h = d3
      .hierarchy<TreeLeaf>(rootData)
      .sum((d) => d.value ?? 0)
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
    return d3
      .treemap<TreeLeaf>()
      .size([W, H])
      .paddingOuter(4)
      .paddingTop(zoomDomain ? 6 : 22)
      .paddingInner(2.5)
      .round(true)(h);
  }, [rootData, zoomDomain]);

  return (
    <section id="ch-systems" className="panel" aria-label="Body systems disease treemap">
      <div className="panel-head">
        <div>
          <span className="viz-tag">Chapter 2 · Which body systems carry the biggest load?</span>
          <h2 className="panel-title">
            Blood &amp; Skin burdens concentrate in single genes (HBB, FLG), while Brain &amp;
            Metabolic diseases scatter across hundreds
          </h2>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          {zoomDomain && (
            <button
              type="button"
              className="filter-pill-clear"
              onClick={() => setZoomDomain(null)}
            >
              ← All Body Systems ({zoomDomain})
            </button>
          )}
          <div className="seg-group" role="tablist" aria-label="Tile sizing metric">
            <button
              type="button"
              role="tab"
              aria-selected={sizeMetric === 'carriers'}
              className={`seg-btn ${sizeMetric === 'carriers' ? 'active' : ''}`}
              onClick={() => setSizeMetric('carriers')}
            >
              {mode === 'plain' ? 'Size by # of Indians' : 'By Est. Carriers'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sizeMetric === 'variants'}
              className={`seg-btn ${sizeMetric === 'variants' ? 'active' : ''}`}
              onClick={() => setSizeMetric('variants')}
            >
              {mode === 'plain' ? 'Size by # of Typos' : 'By Variant Count'}
            </button>
          </div>
        </div>
      </div>

      <ReadingGuide
        mode={mode}
        plain={
          <>
            <strong>Bigger rectangle = more Indians carrying a mutation in that gene.</strong>{' '}
            Tiles are grouped by body system. Click any system header (like <em>Blood</em> or{' '}
            <em>Cardiovascular</em>) to zoom in; click any gene tile to see its diseases. Crimson
            tiles mark life-saving preventable genes where 1 copy already raises risk.
          </>
        }
        clinical={
          <>
            Squarified D3 treemap (<span className="mono">d3.treemap</span>) partitioning matched
            ClinVar P/LP genes by organ system. Tile area encodes aggregate HWE carrier count (
            <span className="mono">1 − Π(1 − cf)</span> × 1.45B) or distinct P/LP variant count;
            crimson encodes ACMG SF v3.2 AD/SD direct-risk loci.
          </>
        }
      />

      <div className="d3-stage">
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Squarified treemap of organ systems and genes">
          {!zoomDomain &&
            (treemapRoot.children ?? []).map((domNode) => {
              const domName = domNode.data.name;
              const col = DOMAIN_COLORS[domName] ?? '#475569';
              const w = domNode.x1 - domNode.x0;
              const h = domNode.y1 - domNode.y0;
              return (
                <g
                  key={domName}
                  style={{ cursor: 'pointer' }}
                  onClick={() => setZoomDomain(domName)}
                >
                  <rect
                    x={domNode.x0}
                    y={domNode.y0}
                    width={w}
                    height={h}
                    rx={5}
                    fill="#F8FAFC"
                    stroke={col}
                    strokeWidth={1.2}
                    strokeOpacity={0.55}
                  />
                  {w > 85 && (
                    <text
                      x={domNode.x0 + 6}
                      y={domNode.y0 + 14}
                      fontSize={10.5}
                      fontWeight={700}
                      fill={col}
                    >
                      {domName.length * 6.2 > w - 12
                        ? domName.slice(0, Math.floor((w - 20) / 6.2)) + '…'
                        : domName}
                    </text>
                  )}
                </g>
              );
            })}

          {treemapRoot.leaves().map((leaf) => {
            const g = leaf.data.rollup;
            if (!g) return null;
            const col = DOMAIN_COLORS[g.domain] ?? '#475569';
            const w = Math.max(0, leaf.x1 - leaf.x0);
            const h = Math.max(0, leaf.y1 - leaf.y0);
            const isHov = hovered?.gene === g.gene;
            return (
              <g
                key={`${g.domain}-${g.gene}`}
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHovered(g)}
                onMouseLeave={() => setHovered(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  onInspectGene(g.gene);
                }}
              >
                <rect
                  x={leaf.x0}
                  y={leaf.y0}
                  width={w}
                  height={h}
                  rx={3}
                  fill={g.isDirectRisk ? '#C83E4D' : col}
                  fillOpacity={isHov ? 0.96 : g.isDirectRisk ? 0.86 : 0.74}
                  stroke={isHov ? '#0E1C2F' : '#FFFFFF'}
                  strokeWidth={isHov ? 1.8 : 0.8}
                />
                {w > g.gene.length * 7.2 + 10 && h > 19 && (
                  <text
                    x={leaf.x0 + 5}
                    y={leaf.y0 + 14}
                    fontSize={w > 76 ? 11.5 : 9.5}
                    fontWeight={700}
                    fontFamily="var(--font-mono)"
                    fill="#FFFFFF"
                  >
                    {g.gene}
                  </text>
                )}
                {w > 64 && h > 34 && (
                  <text
                    x={leaf.x0 + 5}
                    y={leaf.y0 + 28}
                    fontSize={9.5}
                    fontFamily="var(--font-mono)"
                    fill="#FFFFFF"
                    fillOpacity={0.92}
                  >
                    {sizeMetric === 'carriers'
                      ? formatMillions(g.estCarriersIndia)
                      : `${g.variantCount} vars`}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        <div className="d3-status-bar">
          {hovered ? (
            <>
              <span>
                <strong className="mono">{hovered.gene}</strong> · {hovered.domain} ·{' '}
                {hovered.shortDisease}
              </span>
              <span className="mono">
                {formatCarrierMetric(hovered.carrierFreq, unit)} (~
                {formatMillions(hovered.estCarriersIndia)} Indians · {hovered.variantCount} vars)
              </span>
            </>
          ) : (
            <span>
              {zoomDomain
                ? `Zoomed into ${zoomDomain} — click any gene tile to inspect, or click ← All Body Systems.`
                : 'Click any body-system header to zoom in; click any gene tile to open its details & lollipop map.'}
            </span>
          )}
        </div>
      </div>
    </section>
  );
};

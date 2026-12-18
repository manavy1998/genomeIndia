import React, { useMemo, useState } from 'react';
import type { AtlasMeta, VariantRecord } from '../types';
import type { ReadingMode } from '../utils/plainEnglish';
import { CHROM_ORDER } from '../utils/genomics';
import { ReadingGuide } from './ReadingGuide';

interface GenomeTrackD3Props {
  meta: AtlasMeta;
  variants: VariantRecord[];
  activeChrom: string | null;
  mode: ReadingMode;
  onSelectChrom: (c: string | null) => void;
}

export const GenomeTrackD3: React.FC<GenomeTrackD3Props> = ({
  meta,
  variants,
  activeChrom,
  mode,
  onSelectChrom,
}) => {
  const [hoveredChrom, setHoveredChrom] = useState<string | null>(null);

  const chromStats = useMemo(() => {
    const map = new Map<string, { total: number; acmg: number; genes: Set<string> }>();
    for (const c of CHROM_ORDER) map.set(c, { total: 0, acmg: 0, genes: new Set() });
    for (const v of variants) {
      const e = map.get(v.c);
      if (e) {
        e.total += 1;
        if (v.acmg === 1) e.acmg += 1;
        if (v.g) e.genes.add(v.g);
      }
    }
    return CHROM_ORDER.map((c) => {
      const e = map.get(c)!;
      return {
        chrom: c,
        short: c.replace('chr', ''),
        total: e.total,
        acmg: e.acmg,
        geneCount: e.genes.size,
        giTotal: meta.gi_chrom_totals[c] ?? 0,
      };
    });
  }, [variants, meta.gi_chrom_totals]);

  const maxChromTotal = Math.max(1, ...chromStats.map((x) => x.total));
  const inspectedChrom = chromStats.find((x) => x.chrom === (hoveredChrom ?? activeChrom));

  return (
    <section id="ch-genome" className="panel" aria-label="22-chromosome autosomal karyogram">
      <div className="panel-head">
        <div>
          <span className="viz-tag">Chapter 6 · Where across our 22 chromosomes do these live?</span>
          <h2 className="panel-title">
            Chromosomes 1, 2, 11 &amp; 17 pack the densest disease &amp; actionable gene clusters
          </h2>
        </div>

        {activeChrom && (
          <button
            type="button"
            className="filter-pill-clear"
            onClick={() => onSelectChrom(null)}
          >
            Showing {activeChrom} only ×
          </button>
        )}
      </div>

      <ReadingGuide
        mode={mode}
        plain={
          <>
            Your DNA is organized into <strong>22 numbered volumes (chromosomes 1–22)</strong> plus
            sex chromosomes (X/Y, not in this public release). Taller bars hold more known disease
            mutations; <strong>crimson tips</strong> mark preventable ACMG genes (like{' '}
            <strong>BRCA1</strong> on chr17 and <strong>LDLR</strong> on chr19). Click any bar to
            filter the page to that chromosome.
          </>
        }
        clinical={
          <>
            Autosomal pathogenic ClinVar distribution across <span className="mono">chr1–chr22</span>{' '}
            (GRCh38). Bar height scales linearly with matched P/LP count; crimson upper cap encodes
            ACMG SF v3.2 actionable fraction. Click any chromosome to cross-filter.
          </>
        }
      />

      <div className="karyogram-wrap" role="group" aria-label="Autosomes chr1 to chr22">
        {chromStats.map((cs) => {
          const heightPct = Math.max(6, (cs.total / maxChromTotal) * 100);
          const acmgPct = cs.total > 0 ? (cs.acmg / cs.total) * 100 : 0;
          const isActive = activeChrom === cs.chrom;
          return (
            <button
              key={cs.chrom}
              type="button"
              className={`chrom-col ${isActive ? 'active' : ''}`}
              onClick={() => onSelectChrom(isActive ? null : cs.chrom)}
              onMouseEnter={() => setHoveredChrom(cs.chrom)}
              onMouseLeave={() => setHoveredChrom(null)}
            >
              <div className="chrom-bar-shell">
                <div className="chrom-bar" style={{ height: `${heightPct}%` }}>
                  {cs.acmg > 0 && (
                    <div
                      className="chrom-acmg-cap"
                      style={{ height: `${Math.max(10, acmgPct)}%` }}
                    />
                  )}
                </div>
              </div>
              <span className="chrom-label">{cs.short}</span>
            </button>
          );
        })}
      </div>

      <div className="karyogram-meta">
        {inspectedChrom ? (
          <>
            <span>
              <strong className="mono">{inspectedChrom.chrom}</strong>:{' '}
              <strong>{inspectedChrom.total.toLocaleString()}</strong> disease variants across{' '}
              <strong>{inspectedChrom.geneCount}</strong> genes (
              <strong style={{ color: 'var(--actionable)' }}>
                {inspectedChrom.acmg} preventable ACMG
              </strong>
              )
            </span>
            <span className="mono" style={{ color: 'var(--ink-muted)' }}>
              {(inspectedChrom.giTotal / 1_000_000).toFixed(2)}M total GenomeIndia sites
            </span>
          </>
        ) : (
          <>
            <span>Hover or click any chromosome bar (1–22) to filter the atlas below.</span>
            <span className="mono" style={{ color: 'var(--ink-muted)' }}>
              chr1–chr22 autosomes · GRCh38
            </span>
          </>
        )}
      </div>
    </section>
  );
};

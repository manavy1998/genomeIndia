import React, { useMemo, useState } from 'react';
import type { AtlasMeta, VariantRecord } from '../types';
import { CHROM_ORDER, CONSEQUENCE_DESCRIPTIONS } from '../utils/genomics';

interface CodingGenomeArchitectureProps {
  meta: AtlasMeta;
  filteredVariants: VariantRecord[];
  activeChrom: string | null;
  activeCodingClass: string | null;
  onSelectChrom: (c: string | null) => void;
  onSelectCodingClass: (mc: string | null) => void;
}

export const CodingGenomeArchitecture: React.FC<CodingGenomeArchitectureProps> = ({
  meta,
  filteredVariants,
  activeChrom,
  activeCodingClass,
  onSelectChrom,
  onSelectCodingClass,
}) => {
  const [hoveredChrom, setHoveredChrom] = useState<string | null>(null);

  const consequenceStats = useMemo(() => {
    const counts = new Map<string, number>();
    for (const v of filteredVariants) {
      counts.set(v.mc, (counts.get(v.mc) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([mc, count]) => ({
        mc,
        count,
        pct: filteredVariants.length > 0 ? (count / filteredVariants.length) * 100 : 0,
        isLof: mc.startsWith('LoF'),
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [filteredVariants]);

  const maxMc = consequenceStats.length > 0 ? consequenceStats[0].count : 1;

  const chromStats = useMemo(() => {
    const counts = new Map<string, { total: number; acmg: number; genes: Set<string> }>();
    for (const c of CHROM_ORDER) {
      counts.set(c, { total: 0, acmg: 0, genes: new Set() });
    }
    for (const v of filteredVariants) {
      const entry = counts.get(v.c);
      if (entry) {
        entry.total += 1;
        if (v.acmg === 1) entry.acmg += 1;
        if (v.g) entry.genes.add(v.g);
      }
    }
    return CHROM_ORDER.map((c) => {
      const e = counts.get(c)!;
      return {
        chrom: c,
        short: c.replace('chr', ''),
        total: e.total,
        acmg: e.acmg,
        geneCount: e.genes.size,
        giTotal: meta.gi_chrom_totals[c] ?? 0,
      };
    });
  }, [filteredVariants, meta.gi_chrom_totals]);

  const maxChromTotal = Math.max(1, ...chromStats.map((x) => x.total));
  const inspectedChrom = chromStats.find((x) => x.chrom === (hoveredChrom ?? activeChrom));

  return (
    <section className="split-grid-b" aria-label="Coding mutation architecture and chromosome distribution">
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Coding Mutation Mechanisms</h2>
            <p className="panel-desc">
              How these variants break proteins. Click a mechanism to filter.
            </p>
          </div>
          {activeCodingClass && (
            <button
              type="button"
              className="filter-pill-clear"
              onClick={() => onSelectCodingClass(null)}
            >
              {activeCodingClass} ×
            </button>
          )}
        </div>

        <div className="bar-list">
          {consequenceStats.map((item) => {
            const active = activeCodingClass === item.mc;
            const widthPct = Math.max(2, (item.count / maxMc) * 100);
            return (
              <button
                key={item.mc}
                type="button"
                className={`mc-row ${active ? 'active' : ''}`}
                onClick={() => onSelectCodingClass(active ? null : item.mc)}
              >
                <div className="mc-header">
                  <span style={{ fontWeight: 600 }}>{item.mc}</span>
                  <span className="mono" style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                    {item.count.toLocaleString()} ({item.pct.toFixed(1)}%)
                  </span>
                </div>
                <div className="bar-track">
                  <div
                    className={`bar-fill ${item.isLof ? 'risk' : 'carrier'}`}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
                {CONSEQUENCE_DESCRIPTIONS[item.mc] && (
                  <div className="mc-desc">{CONSEQUENCE_DESCRIPTIONS[item.mc]}</div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Autosomal Pathogenic Map (chr1–chr22)</h2>
            <p className="panel-desc">
              Pathogenic ClinVar variants per chromosome. Crimson tips mark ACMG actionable sites.
              Click any chromosome to filter.
            </p>
          </div>
          {activeChrom && (
            <button
              type="button"
              className="filter-pill-clear"
              onClick={() => onSelectChrom(null)}
            >
              {activeChrom} ×
            </button>
          )}
        </div>

        <div className="karyogram-wrap" role="group" aria-label="Autosomes chr1 to chr22">
          {chromStats.map((cs) => {
            const heightPct = Math.max(5, (cs.total / maxChromTotal) * 100);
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
                title={`${cs.chrom}: ${cs.total} pathogenic variants (${cs.acmg} ACMG) across ${cs.geneCount} genes`}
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
                <strong>{inspectedChrom.total.toLocaleString()}</strong> P/LP variants across{' '}
                <strong>{inspectedChrom.geneCount}</strong> genes
                {inspectedChrom.acmg > 0 && (
                  <>
                    {' '}
                    (<strong style={{ color: 'var(--actionable)' }}>{inspectedChrom.acmg} ACMG</strong>)
                  </>
                )}
              </span>
              <span className="mono" style={{ color: 'var(--ink-muted)' }}>
                {(inspectedChrom.giTotal / 1_000_000).toFixed(2)}M total GI variants
              </span>
            </>
          ) : (
            <>
              <span>Hover or click any chromosome to inspect its pathogenic variant density.</span>
              <span className="mono" style={{ color: 'var(--ink-muted)' }}>
                Autosomes only (chrX/Y not in public summary stats)
              </span>
            </>
          )}
        </div>
      </div>
    </section>
  );
};

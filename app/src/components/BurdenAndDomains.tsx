import React, { useMemo, useState } from 'react';
import type { DisplayUnit, GeneNote, GeneRollup, VariantRecord } from '../types';
import { formatCarrierMetric, formatMillions } from '../utils/genomics';

interface BurdenAndDomainsProps {
  geneRollups: GeneRollup[];
  filteredVariants: VariantRecord[];
  geneNotes: Record<string, GeneNote>;
  unit: DisplayUnit;
  activeDomain: string | null;
  onSelectDomain: (dom: string | null) => void;
  onInspectGene: (gene: string) => void;
}

export const BurdenAndDomains: React.FC<BurdenAndDomainsProps> = ({
  geneRollups,
  filteredVariants,
  geneNotes,
  unit,
  activeDomain,
  onSelectDomain,
  onInspectGene,
}) => {
  const [tab, setTab] = useState<'acmg' | 'recessive'>('acmg');

  const acmgGenes = useMemo(
    () => geneRollups.filter((g) => g.isAcmg).slice(0, 20),
    [geneRollups]
  );

  const topGenes = useMemo(() => geneRollups.slice(0, 20), [geneRollups]);

  const list = tab === 'acmg' ? acmgGenes : topGenes;
  const maxFreq = list.length > 0 ? list[0].carrierFreq : 0.01;

  const domainBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { variants: number; genes: Set<string>; acmgVariants: number; topGene: string; topCf: number }
    >();
    const geneCfMap = new Map<string, number>();
    for (const gr of geneRollups) geneCfMap.set(gr.gene, gr.carrierFreq);

    for (const v of filteredVariants) {
      let entry = map.get(v.dom);
      if (!entry) {
        entry = { variants: 0, genes: new Set(), acmgVariants: 0, topGene: v.g, topCf: 0 };
        map.set(v.dom, entry);
      }
      entry.variants += 1;
      if (v.g) {
        entry.genes.add(v.g);
        const cf = geneCfMap.get(v.g) ?? v.cf;
        if (cf > entry.topCf) {
          entry.topCf = cf;
          entry.topGene = v.g;
        }
      }
      if (v.acmg === 1) entry.acmgVariants += 1;
    }

    return Array.from(map.entries())
      .map(([domain, d]) => ({
        domain,
        variants: d.variants,
        geneCount: d.genes.size,
        acmgVariants: d.acmgVariants,
        topGene: d.topGene,
      }))
      .sort((a, b) => b.variants - a.variants);
  }, [filteredVariants, geneRollups]);

  const maxDomVars = domainBreakdown.length > 0 ? domainBreakdown[0].variants : 1;

  return (
    <section className="split-grid-a" aria-label="Gene burden and organ-system landscape">
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">
              {tab === 'acmg'
                ? 'ACMG SF v3.2 Medically Actionable Genes'
                : 'Highest-Prevalence Disease Genes Across India'}
            </h2>
            <p className="panel-desc">
              {tab === 'acmg'
                ? 'Crimson = Dominant/Semidominant (1 copy elevates clinical risk). Teal = Recessive (2 copies cause disease, 1 copy = carrier).'
                : 'Aggregate carrier rate across all matched ClinVar P/LP variants per gene. Click any gene to inspect every variant.'}
            </p>
          </div>
          <div className="seg-group" role="tablist" aria-label="Gene ranking view">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'acmg'}
              className={`seg-btn ${tab === 'acmg' ? 'active' : ''}`}
              onClick={() => setTab('acmg')}
            >
              ACMG Actionable ({acmgGenes.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'recessive'}
              className={`seg-btn ${tab === 'recessive' ? 'active' : ''}`}
              onClick={() => setTab('recessive')}
            >
              Top 20 Overall
            </button>
          </div>
        </div>

        {list.length === 0 ? (
          <div style={{ padding: '24px 12px', color: 'var(--ink-muted)', fontSize: 13.5 }}>
            No genes match the current filters. Clear a domain, chromosome, or search filter to
            restore results.
          </div>
        ) : (
          <div className="bar-list">
            {list.map((g) => {
              const pct = Math.max(2, (g.carrierFreq / maxFreq) * 100);
              const note = geneNotes[g.gene];
              return (
                <button
                  key={g.gene}
                  type="button"
                  className="bar-row"
                  onClick={() => onInspectGene(g.gene)}
                >
                  <div className="bar-gene-col">
                    <span className="bar-gene-name">
                      {g.gene}
                      {g.isDirectRisk && <span className="badge badge-risk">{g.inheritance}</span>}
                      {g.isAcmg && !g.isDirectRisk && (
                        <span className="badge badge-carrier">AR</span>
                      )}
                    </span>
                    <span className="bar-gene-sub">
                      {g.variantCount} var{g.variantCount === 1 ? '' : 's'} · {g.chrom}
                    </span>
                  </div>

                  <div className="bar-track-wrap">
                    <div className="bar-disease-caption">
                      {g.shortDisease}
                      {note?.tag && (
                        <span
                          className="badge badge-caution"
                          style={{ marginLeft: 7, verticalAlign: 'middle' }}
                        >
                          {note.tag}
                        </span>
                      )}
                    </div>
                    <div className="bar-track">
                      <div
                        className={`bar-fill ${g.isDirectRisk ? 'risk' : 'carrier'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="bar-stat-col">
                    <span className="bar-stat-primary">
                      {formatCarrierMetric(g.carrierFreq, unit)}
                    </span>
                    <span className="bar-stat-secondary">
                      ~{formatMillions(g.estCarriersIndia)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Disease Organ-System Landscape</h2>
            <p className="panel-desc">
              Click any clinical system to filter the entire atlas and explorer table.
            </p>
          </div>
          {activeDomain && (
            <button
              type="button"
              className="filter-pill-clear"
              onClick={() => onSelectDomain(null)}
            >
              Clear: {activeDomain} ×
            </button>
          )}
        </div>

        <div className="bar-list">
          {domainBreakdown.map((d) => {
            const pct = Math.max(3, (d.variants / maxDomVars) * 100);
            const isActive = activeDomain === d.domain;
            return (
              <button
                key={d.domain}
                type="button"
                className={`domain-row ${isActive ? 'active' : ''}`}
                onClick={() => onSelectDomain(isActive ? null : d.domain)}
              >
                <div>
                  <div className="domain-top-line">
                    <span className="domain-name">{d.domain}</span>
                    <span className="domain-genes-count">
                      {d.geneCount} genes · top: {d.topGene}
                    </span>
                  </div>
                  <div className="bar-track">
                    <div
                      className={`bar-fill ${d.acmgVariants > 15 ? 'risk' : 'carrier'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
                <div className="bar-stat-col">
                  <span className="bar-stat-primary">{d.variants.toLocaleString()}</span>
                  <span className="bar-stat-secondary">
                    {d.acmgVariants > 0 ? `${d.acmgVariants} ACMG` : 'variants'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};

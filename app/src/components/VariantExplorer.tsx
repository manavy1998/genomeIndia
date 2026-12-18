import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { DisplayUnit, FilterState, GeneRollup, VariantRecord } from '../types';
import { labelInheritance, labelMechanism, type ReadingMode } from '../utils/plainEnglish';
import {
  formatAf,
  formatCarrierMetric,
  formatMillions,
  truncateAllele,
} from '../utils/genomics';

interface VariantExplorerProps {
  variants: VariantRecord[];
  geneRollups: GeneRollup[];
  filters: FilterState;
  unit: DisplayUnit;
  mode: ReadingMode;
  onSearchChange: (q: string) => void;
  onClearAllFilters: () => void;
  onInspectGene: (gene: string, variant?: VariantRecord) => void;
}

const PAGE_SIZE = 25;

export const VariantExplorer: React.FC<VariantExplorerProps> = ({
  variants,
  geneRollups,
  filters,
  unit,
  mode,
  onSearchChange,
  onClearAllFilters,
  onInspectGene,
}) => {
  const [viewMode, setViewMode] = useState<'genes' | 'variants'>('genes');
  const [page, setPage] = useState(0);

  const hasSubFilters = Boolean(
    filters.domain || filters.chrom || filters.codingClass || filters.search || filters.acmgOnly
  );

  const totalItems = viewMode === 'genes' ? geneRollups.length : variants.length;
  const maxPage = Math.max(0, Math.ceil(totalItems / PAGE_SIZE) - 1);
  const safePage = Math.min(page, maxPage);

  const pageGenes = useMemo(
    () => geneRollups.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE),
    [geneRollups, safePage]
  );

  const pageVariants = useMemo(
    () => variants.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE),
    [variants, safePage]
  );

  return (
    <section id="ch-explorer" className="panel" aria-label="Searchable disease and variant explorer">
      <div className="panel-head">
        <div>
          <h2 className="panel-title">Disease &amp; Variant Explorer</h2>
          <p className="panel-desc">
            Search any gene, disease, rsID, or coordinate. Click any row to open the clinical
            inspector drawer.
          </p>
        </div>

        <div className="seg-group" role="tablist" aria-label="Table grouping mode">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'genes'}
            className={`seg-btn ${viewMode === 'genes' ? 'active' : ''}`}
            onClick={() => {
              setViewMode('genes');
              setPage(0);
            }}
          >
            By Gene ({geneRollups.length.toLocaleString()})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'variants'}
            className={`seg-btn ${viewMode === 'variants' ? 'active' : ''}`}
            onClick={() => {
              setViewMode('variants');
              setPage(0);
            }}
          >
            By Variant ({variants.length.toLocaleString()})
          </button>
        </div>
      </div>

      <div className="explorer-toolbar">
        <div className="search-box">
          <Search size={15} className="search-icon" />
          <input
            type="search"
            className="search-input"
            placeholder="Search gene (BRCA1, HBB), disease (deafness, thalassemia), rsID..."
            value={filters.search}
            onChange={(e) => {
              onSearchChange(e.target.value);
              setPage(0);
            }}
            aria-label="Search genes, diseases, or rsIDs"
          />
        </div>

        {hasSubFilters && (
          <button type="button" className="inspect-link-btn" onClick={onClearAllFilters}>
            Reset active filters
          </button>
        )}
      </div>

      <div className="table-scroll">
        {viewMode === 'genes' ? (
          <table className="data-table">
            <thead>
              <tr>
                <th>Gene</th>
                <th>Primary Condition</th>
                <th>System</th>
                <th className="num">Variants</th>
                <th className="num">Combined AF</th>
                <th className="num">Est. Prevalence</th>
                <th className="num">Est. Indians</th>
              </tr>
            </thead>
            <tbody>
              {pageGenes.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 28, color: 'var(--ink-muted)' }}>
                    No matching genes found. Try clearing filters or searching another term.
                  </td>
                </tr>
              ) : (
                pageGenes.map((g) => (
                  <tr key={g.gene} onClick={() => onInspectGene(g.gene)}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <strong className="mono">{g.gene}</strong>
                        {g.isDirectRisk && (
                          <span className="badge badge-risk">
                            {labelInheritance(true, g.inheritance, true, mode)}
                          </span>
                        )}
                        {g.isAcmg && !g.isDirectRisk && (
                          <span className="badge badge-carrier">
                            {labelInheritance(false, g.inheritance, true, mode)}
                          </span>
                        )}
                      </div>
                      <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                        {g.chrom}
                      </span>
                    </td>
                    <td>{g.shortDisease}</td>
                    <td>
                      <span className="badge badge-neutral">{g.domain}</span>
                    </td>
                    <td className="num mono">{g.variantCount}</td>
                    <td className="num mono">{formatAf(g.sumAf)}</td>
                    <td className="num mono" style={{ fontWeight: 600 }}>
                      {formatCarrierMetric(g.carrierFreq, unit)}
                    </td>
                    <td
                      className="num mono"
                      style={{
                        fontWeight: 600,
                        color: g.isDirectRisk ? 'var(--actionable)' : 'var(--carrier-mid)',
                      }}
                    >
                      ~{formatMillions(g.estCarriersIndia)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Gene / Locus</th>
                <th>DNA Diff</th>
                <th>Consequence</th>
                <th>Condition</th>
                <th className="num">Stars</th>
                <th className="num">GI AF</th>
                <th className="num">Est. Carriers</th>
              </tr>
            </thead>
            <tbody>
              {pageVariants.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 28, color: 'var(--ink-muted)' }}>
                    No matching variants found. Try clearing filters or lowering the ClinVar star threshold.
                  </td>
                </tr>
              ) : (
                pageVariants.map((v) => (
                  <tr
                    key={`${v.c}-${v.p}-${v.r}-${v.a}`}
                    onClick={() => onInspectGene(v.g, v)}
                  >
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <strong className="mono">{v.g || '—'}</strong>
                        {v.acmg === 1 && (
                          <span className="badge badge-risk">ACMG</span>
                        )}
                      </div>
                      <div className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                        {v.c}:{v.p.toLocaleString()} {v.rs ? `· ${v.rs}` : ''}
                      </div>
                    </td>
                    <td>
                      <span className="allele-diff">
                        {truncateAllele(v.r)} → {truncateAllele(v.a)}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`badge ${v.mc.startsWith('LoF') ? 'badge-risk' : 'badge-neutral'}`}
                      >
                        {labelMechanism(v.mc, mode)}
                      </span>
                    </td>
                    <td style={{ maxWidth: 260 }}>{v.dis}</td>
                    <td className="num mono">{'★'.repeat(v.st)}</td>
                    <td className="num mono">{formatAf(v.af)}</td>
                    <td className="num mono" style={{ fontWeight: 600 }}>
                      {formatCarrierMetric(v.cf, unit)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>

      <div className="pagination">
        <span>
          Showing {totalItems === 0 ? 0 : safePage * PAGE_SIZE + 1}–
          {Math.min(totalItems, (safePage + 1) * PAGE_SIZE)} of {totalItems.toLocaleString()}{' '}
          {viewMode}
        </span>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="page-btn"
            disabled={safePage === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
          >
            Previous
          </button>
          <button
            type="button"
            className="page-btn"
            disabled={safePage >= maxPage}
            onClick={() => setPage((p) => Math.min(maxPage, p + 1))}
          >
            Next
          </button>
        </div>
      </div>
    </section>
  );
};

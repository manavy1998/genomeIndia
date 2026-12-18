import React, { useEffect, useMemo, useState } from 'react';
import type {
  AtlasData,
  DisplayUnit,
  FilterState,
  SelectionVusData,
  VariantRecord,
} from './types';
import type { ReadingMode } from './utils/plainEnglish';
import { filterVariants, rollupByGene } from './utils/genomics';
import { CrowdMatrixHero } from './components/CrowdMatrixHero';
import { GlossaryStrip } from './components/GlossaryStrip';
import { HierarchyAtlasD3 } from './components/HierarchyAtlasD3';
import { AcmgSankeyD3 } from './components/AcmgSankeyD3';
import { HeterogeneityScatterD3 } from './components/HeterogeneityScatterD3';
import { AfDistributionD3 } from './components/AfDistributionD3';
import { GenomeTrackD3 } from './components/GenomeTrackD3';
import { MechanismHeatmapD3 } from './components/MechanismHeatmapD3';
import { GeneLollipopShowcaseD3 } from './components/GeneLollipopShowcaseD3';
import { VariantExplorer } from './components/VariantExplorer';
import { InspectorDrawer } from './components/InspectorDrawer';

const CHAPTERS = [
  { href: '#ch-systems', label: '2. Body Systems (Treemap)' },
  { href: '#ch-actionable', label: '3. Preventable Risk (Sankey)' },
  { href: '#ch-screening', label: '4. Screening Strategy' },
  { href: '#ch-vus', label: '5. Clearing False Alarms (VUS)' },
  { href: '#ch-genome', label: '6. 22 Chromosomes' },
  { href: '#ch-matrix', label: 'Deep Dive: DNA Breaks' },
  { href: '#ch-lollipop', label: '7. Inside a Gene (Lollipop)' },
  { href: '#ch-explorer', label: 'Search All Genes' },
];

const INITIAL_FILTERS: FilterState = {
  minStars: 2,
  excludeSingletons: false,
  codingOnly: false,
  acmgOnly: false,
  domain: null,
  chrom: null,
  codingClass: null,
  search: '',
};

export function App() {
  const [atlas, setAtlas] = useState<AtlasData | null>(null);
  const [selectionData, setSelectionData] = useState<SelectionVusData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [unit, setUnit] = useState<DisplayUnit>('one_in_n');
  const [mode, setMode] = useState<ReadingMode>('plain');
  const [inspectedGene, setInspectedGene] = useState<string | null>(null);
  const [highlightedVariant, setHighlightedVariant] = useState<VariantRecord | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/data/atlas.json').then((r) => {
        if (!r.ok) throw new Error(`atlas.json HTTP ${r.status}`);
        return r.json();
      }),
      fetch('/data/selection_vus.json').then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([atlasJson, selJson]: [AtlasData, SelectionVusData | null]) => {
        if (!active) return;
        setAtlas(atlasJson);
        setSelectionData(selJson);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load atlas data');
      });
    return () => {
      active = false;
    };
  }, []);

  const baselineVariants = useMemo(() => {
    if (!atlas) return [];
    return filterVariants(atlas.variants, {
      ...INITIAL_FILTERS,
      minStars: filters.minStars,
      excludeSingletons: filters.excludeSingletons,
      codingOnly: filters.codingOnly,
    });
  }, [atlas, filters.minStars, filters.excludeSingletons, filters.codingOnly]);

  const baselineRollups = useMemo(() => rollupByGene(baselineVariants), [baselineVariants]);

  const filteredVariants = useMemo(() => {
    if (!atlas) return [];
    return filterVariants(atlas.variants, filters);
  }, [atlas, filters]);

  const filteredRollups = useMemo(() => rollupByGene(filteredVariants), [filteredVariants]);

  const filteredAcmgStats = useMemo(() => {
    let count = 0;
    const genes = new Set<string>();
    for (const v of filteredVariants) {
      if (v.acmg === 1) {
        count += 1;
        if (v.g) genes.add(v.g);
      }
    }
    return { count, geneCount: genes.size };
  }, [filteredVariants]);

  const inspectedRollup = useMemo(() => {
    if (!inspectedGene) return null;
    return (
      filteredRollups.find((g) => g.gene === inspectedGene) ??
      baselineRollups.find((g) => g.gene === inspectedGene) ??
      null
    );
  }, [inspectedGene, filteredRollups, baselineRollups]);

  const handleInspectGene = (gene: string, variant?: VariantRecord) => {
    setInspectedGene(gene);
    setHighlightedVariant(variant ?? null);
  };

  if (error) {
    return (
      <div className="container" style={{ maxWidth: 640, paddingTop: 64 }}>
        <div className="panel">
          <h1 className="panel-title">Unable to load atlas data</h1>
          <p className="panel-desc" style={{ marginTop: 8 }}>
            Could not fetch dataset ({error}). Run{' '}
            <span className="mono">python3 scripts/build_atlas_data.py</span> and reload.
          </p>
        </div>
      </div>
    );
  }

  if (!atlas) {
    return (
      <div className="container" style={{ maxWidth: 640, paddingTop: 64 }}>
        <div className="panel">
          <div className="mono" style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
            Loading Pan-India Coding Disease Atlas…
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-mark">GI</div>
            <div>
              <div className="brand-title">Pan-India Coding Disease Atlas</div>
              <div className="brand-sub">GenomeIndia 9,768 WGS × ClinVar GRCh38</div>
            </div>
          </div>

          <div className="control-strip" role="toolbar" aria-label="Atlas global controls">
            {/* Global Plain English vs Clinical Terms Switch */}
            <div className="mode-switch" role="tablist" aria-label="Language clarity mode">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'plain'}
                className={`mode-btn ${mode === 'plain' ? 'active' : ''}`}
                onClick={() => setMode('plain')}
              >
                Plain English
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'clinical'}
                className={`mode-btn ${mode === 'clinical' ? 'active' : ''}`}
                onClick={() => setMode('clinical')}
              >
                Clinical Terms
              </button>
            </div>

            <div className="seg-group" aria-label="ClinVar review confidence">
              <button
                type="button"
                className={`seg-btn ${filters.minStars === 2 ? 'active' : ''}`}
                onClick={() => setFilters((f) => ({ ...f, minStars: 2 }))}
              >
                ≥2★ High-Conf
              </button>
              <button
                type="button"
                className={`seg-btn ${filters.minStars === 0 ? 'active' : ''}`}
                onClick={() => setFilters((f) => ({ ...f, minStars: 0 }))}
              >
                All P/LP
              </button>
            </div>

            <button
              type="button"
              className={`toggle-chip ${filters.excludeSingletons ? 'active' : ''}`}
              onClick={() =>
                setFilters((f) => ({ ...f, excludeSingletons: !f.excludeSingletons }))
              }
            >
              Non-singletons
            </button>

            <button
              type="button"
              className={`toggle-chip ${filters.acmgOnly ? 'active-alert' : ''}`}
              onClick={() => setFilters((f) => ({ ...f, acmgOnly: !f.acmgOnly }))}
            >
              {mode === 'plain' ? 'Preventable 81' : 'ACMG SF v3.2'}
            </button>

            <div className="seg-group" aria-label="Population scale display unit">
              <button
                type="button"
                className={`seg-btn ${unit === 'one_in_n' ? 'active' : ''}`}
                onClick={() => setUnit('one_in_n')}
              >
                1 in N
              </button>
              <button
                type="button"
                className={`seg-btn ${unit === 'millions' ? 'active' : ''}`}
                onClick={() => setUnit('millions')}
              >
                Millions
              </button>
              <button
                type="button"
                className={`seg-btn ${unit === 'per_100k' ? 'active' : ''}`}
                onClick={() => setUnit('per_100k')}
              >
                Per 100k
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="container">
        {/* Chapter 1: Hero & Interactive 1,000-Indians Crowd */}
        <CrowdMatrixHero
          meta={atlas.meta}
          geneRollups={baselineRollups}
          geneNotes={atlas.gene_notes}
          filteredVariantCount={filteredVariants.length}
          filteredGeneCount={filteredRollups.length}
          filteredAcmgCount={filteredAcmgStats.count}
          filteredAcmgGeneCount={filteredAcmgStats.geneCount}
          unit={unit}
          mode={mode}
          onInspectGene={(gene) => handleInspectGene(gene)}
        />

        {/* Quick Interactive Glossary Strip */}
        <GlossaryStrip />

        {/* Narrative Chapter Jump Navigation */}
        <nav className="chapter-nav" aria-label="Jump to chapter">
          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink)', marginRight: 4 }}>
            Chapters:
          </span>
          {CHAPTERS.map((ch) => (
            <a key={ch.href} href={ch.href} className="chapter-link">
              {ch.label}
            </a>
          ))}
        </nav>

        {/* Chapter 2: Body Systems Treemap (#3 Option A) */}
        <HierarchyAtlasD3
          geneRollups={filteredRollups}
          unit={unit}
          mode={mode}
          onInspectGene={(gene) => handleInspectGene(gene)}
        />

        {/* Chapter 3: Preventable ACMG Actionability Flow (#2 Sankey) */}
        <AcmgSankeyD3
          variants={filteredVariants}
          unit={unit}
          mode={mode}
          onInspectGene={(gene) => handleInspectGene(gene)}
        />

        {/* Chapter 4: Screening Strategy — 1 Famous Typo vs Many Rare Typos (#1 Option B) */}
        <HeterogeneityScatterD3
          geneRollups={filteredRollups}
          unit={unit}
          mode={mode}
          onInspectGene={(gene) => handleInspectGene(gene)}
        />

        {/* Chapter 5: Natural Selection & Clearing False-Alarm VUS (#4 Option A) */}
        <AfDistributionD3 selectionData={selectionData} mode={mode} />

        {/* Chapter 6: 22-Chromosome Karyogram (#5 Option B) */}
        <GenomeTrackD3
          meta={atlas.meta}
          variants={filteredVariants}
          activeChrom={filters.chrom}
          mode={mode}
          onSelectChrom={(c) => setFilters((f) => ({ ...f, chrom: c }))}
        />

        {/* Molecular Deep Dive: Body System x Type of DNA Break (#6 Heatmap — both % & Count) */}
        <MechanismHeatmapD3
          variants={filteredVariants}
          activeDomain={filters.domain}
          activeCodingClass={filters.codingClass}
          mode={mode}
          onSelectCell={(dom, mc) =>
            setFilters((f) => ({ ...f, domain: dom, codingClass: mc }))
          }
        />

        {/* Chapter 7: Visible Interactive Gene Lollipop Map (#7 front-and-center!) */}
        <GeneLollipopShowcaseD3
          geneRollups={filteredRollups}
          geneNotes={atlas.gene_notes}
          unit={unit}
          mode={mode}
          onInspectGene={handleInspectGene}
        />

        {/* Searchable Disease & Variant Explorer */}
        <VariantExplorer
          variants={filteredVariants}
          geneRollups={filteredRollups}
          filters={filters}
          unit={unit}
          mode={mode}
          onSearchChange={(q) => setFilters((f) => ({ ...f, search: q }))}
          onClearAllFilters={() =>
            setFilters((f) => ({
              ...f,
              acmgOnly: false,
              domain: null,
              chrom: null,
              codingClass: null,
              search: '',
            }))
          }
          onInspectGene={handleInspectGene}
        />

        <footer className="footer">
          <div>
            <strong>Data Sources &amp; Attribution:</strong> GenomeIndia Project autosomal summary
            statistics (<span className="mono">9768GI_SummaryStats</span>, N=9,768 healthy adults
            across 83 populations; DBT, Govt. of India / IBDC / CSIR-IGIB; Subramanian,
            Bhattacharyya et al. 2026) joined against NCBI ClinVar (GRCh38) and ACMG SF v3.2
            (Miller et al. 2023).
          </div>
          <div>
            <strong>Methodology &amp; Disclaimer:</strong> Carrier prevalence is estimated under
            Hardy–Weinberg equilibrium (<span className="mono">1 − Π(1 − (2p − p²))</span>) scaled
            to 1.45B population. Research &amp; educational visualization only—not for individual
            clinical diagnosis without certified genetic testing and counseling.
          </div>
        </footer>
      </main>

      <InspectorDrawer
        rollup={inspectedRollup}
        highlightedVariant={highlightedVariant}
        note={inspectedRollup ? atlas.gene_notes[inspectedRollup.gene] : undefined}
        onClose={() => {
          setInspectedGene(null);
          setHighlightedVariant(null);
        }}
      />
    </>
  );
}

export default App;

import React, { useMemo, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { AtlasMeta, DisplayUnit, GeneNote, GeneRollup } from '../types';
import type { ReadingMode } from '../utils/plainEnglish';
import { formatCarrierMetric, formatMillions, INDIA_POP } from '../utils/genomics';

interface CrowdMatrixHeroProps {
  meta: AtlasMeta;
  geneRollups: GeneRollup[];
  geneNotes: Record<string, GeneNote>;
  filteredVariantCount: number;
  filteredGeneCount: number;
  filteredAcmgCount: number;
  filteredAcmgGeneCount: number;
  unit: DisplayUnit;
  mode: ReadingMode;
  onInspectGene: (gene: string) => void;
}

interface SpotlightPreset {
  id: string;
  label: string;
  genes: string[];
  mode: 'carrier' | 'risk';
  subtitle: string;
}

const SPOTLIGHT_PRESETS: SpotlightPreset[] = [
  { id: 'HBB', label: 'HBB', genes: ['HBB'], mode: 'carrier', subtitle: 'β-Thalassemia & Sickle-Cell' },
  { id: 'ABCA4', label: 'ABCA4', genes: ['ABCA4'], mode: 'carrier', subtitle: 'Retinal Dystrophy' },
  { id: 'GJB2', label: 'GJB2', genes: ['GJB2'], mode: 'carrier', subtitle: 'Hereditary Deafness' },
  { id: 'CFTR', label: 'CFTR', genes: ['CFTR'], mode: 'carrier', subtitle: 'Cystic Fibrosis' },
  { id: 'ATP7B', label: 'ATP7B', genes: ['ATP7B'], mode: 'carrier', subtitle: 'Wilson Disease (ACMG)' },
  { id: 'BRCA', label: 'BRCA1+2', genes: ['BRCA1', 'BRCA2'], mode: 'risk', subtitle: 'Breast & Ovarian Cancer' },
  { id: 'LDLR', label: 'LDLR', genes: ['LDLR'], mode: 'risk', subtitle: 'Familial High Cholesterol' },
  { id: 'TTN', label: 'TTN', genes: ['TTN'], mode: 'risk', subtitle: 'Dilated Cardiomyopathy' },
  { id: 'RYR1', label: 'RYR1', genes: ['RYR1'], mode: 'risk', subtitle: 'Anaesthesia Hyperthermia' },
  { id: 'MYBPC3', label: 'MYBPC3', genes: ['MYBPC3'], mode: 'risk', subtitle: 'Hypertrophic Cardiomyopathy' },
];

// Deterministic dispersed indices inside a 40x25 (1,000-dot) population grid
// so lit dots feel like a true random sample of 1,000 Indians rather than a flat block.
const DISPERSED_ORDER: number[] = (() => {
  const n = 1000;
  const arr = Array.from({ length: n }, (_, i) => i);
  let seed = 9768;
  for (let i = n - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
})();

export const CrowdMatrixHero: React.FC<CrowdMatrixHeroProps> = ({
  meta,
  geneRollups,
  geneNotes,
  filteredVariantCount,
  filteredGeneCount,
  filteredAcmgCount,
  filteredAcmgGeneCount,
  unit,
  mode,
  onInspectGene,
}) => {
  const [selectedId, setSelectedId] = useState<string>('HBB');

  const rollupMap = useMemo(() => {
    const m = new Map<string, GeneRollup>();
    for (const r of geneRollups) m.set(r.gene, r);
    return m;
  }, [geneRollups]);

  const activePreset = SPOTLIGHT_PRESETS.find((p) => p.id === selectedId) ?? SPOTLIGHT_PRESETS[0];

  const activeStats = useMemo(() => {
    let nonCarrier = 1;
    let totalVariants = 0;
    for (const g of activePreset.genes) {
      const r = rollupMap.get(g);
      if (r) {
        nonCarrier *= 1 - r.carrierFreq;
        totalVariants += r.variantCount;
      }
    }
    const cf = Math.min(1 - nonCarrier, 0.999);
    const outOf1000 = Math.max(cf > 0 ? 1 : 0, Math.round(cf * 1000));
    const estIndia = Math.round(cf * INDIA_POP);
    return { cf, outOf1000, estIndia, totalVariants };
  }, [activePreset, rollupMap]);

  const litSet = useMemo(() => {
    const s = new Set<number>();
    for (let i = 0; i < activeStats.outOf1000; i++) {
      s.add(DISPERSED_ORDER[i]);
    }
    return s;
  }, [activeStats.outOf1000]);

  const isRisk = activePreset.mode === 'risk';
  const primaryGene = activePreset.genes[0];
  const note = geneNotes[primaryGene];

  return (
    <section className="hero-grid" aria-label="Pan-India Coding Disease Atlas overview">
      <div className="hero-thesis">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-dot" />
            GenomeIndia N=9,768 · ClinVar GRCh38 · ACMG SF v3.2
          </div>
          <h1 className="hero-heading">
            The coding disease variants carried across 1.45 billion Indians
          </h1>
          <p className="hero-copy">
            {mode === 'plain' ? (
              <>
                We matched <strong>{(meta.total_gi_variants / 1_000_000).toFixed(1)} million</strong>{' '}
                DNA changes from 9,768 healthy Indian adults against the world’s medical disease
                database (ClinVar). Every person has two copies of each gene—so we separate{' '}
                <strong style={{ color: 'var(--carrier)' }}>
                  healthy silent carriers (1 copy, need 2 to get sick)
                </strong>{' '}
                from{' '}
                <strong style={{ color: 'var(--actionable)' }}>
                  preventable direct-risk genes (even 1 copy raises risk)
                </strong>
                .
              </>
            ) : (
              <>
                Exact GRCh38 join of{' '}
                <strong>{(meta.total_gi_variants / 1_000_000).toFixed(1)}M</strong> autosomal
                variants from GenomeIndia (N=9,768) against NCBI ClinVar &amp; ACMG SF v3.2.
                Translates cohort allele frequencies into HWE population estimates—separating{' '}
                <strong style={{ color: 'var(--carrier)' }}>recessive carriers</strong> from{' '}
                <strong style={{ color: 'var(--actionable)' }}>
                  AD/SD medically actionable risk loci
                </strong>
                .
              </>
            )}
          </p>
        </div>

        <div className="hero-metrics">
          <div className="metric-cell">
            <div className="metric-value tabular">
              {filteredVariantCount.toLocaleString()}
            </div>
            <div className="metric-label">
              Matched Pathogenic / LP variants across {filteredGeneCount.toLocaleString()} genes
            </div>
          </div>
          <div className="metric-cell">
            <div className="metric-value alert tabular">
              {filteredAcmgCount.toLocaleString()}
            </div>
            <div className="metric-label">
              ACMG SF v3.2 medically actionable variants ({filteredAcmgGeneCount} genes)
            </div>
          </div>
          <div className="metric-cell">
            <div className="metric-value carrier tabular">
              {(meta.total_clinvar_matched / 1000).toFixed(1)}k
            </div>
            <div className="metric-label">
              Total ClinVar sites in GenomeIndia (incl. 189k VUS)
            </div>
          </div>
          <div className="metric-cell">
            <div className="metric-value tabular">9,768</div>
            <div className="metric-label">
              Healthy Indian WGS donors · 83 endogamous groups
            </div>
          </div>
        </div>
      </div>

      <div className="crowd-card">
        <div className="crowd-header">
          <div>
            <h2 className="crowd-title">In a crowd of 1,000 Indians</h2>
            <p className="crowd-sub">
              Each dot = 1 person (~1.45 million Indians). Select a gene to see carrier or
              direct-risk prevalence.
            </p>
          </div>
          <span className={isRisk ? 'badge badge-risk' : 'badge badge-carrier'}>
            {mode === 'plain'
              ? isRisk
                ? '1 copy raises risk (Preventable)'
                : 'Healthy silent carrier (1 copy)'
              : isRisk
                ? 'ACMG Direct Risk (1 copy)'
                : 'Recessive Carrier (1 copy)'}
          </span>
        </div>

        <div className="gene-pills" role="tablist" aria-label="Spotlight genes">
          {SPOTLIGHT_PRESETS.map((p) => {
            const active = p.id === activePreset.id;
            const cls = active
              ? p.mode === 'risk'
                ? 'gene-pill selected-risk'
                : 'gene-pill selected-carrier'
              : 'gene-pill';
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={cls}
                onClick={() => setSelectedId(p.id)}
              >
                <span
                  className="pill-dot"
                  style={{
                    background: active
                      ? '#FFFFFF'
                      : p.mode === 'risk'
                        ? 'var(--actionable)'
                        : 'var(--carrier)',
                  }}
                />
                {p.label}
              </button>
            );
          })}
        </div>

        <div className="crowd-svg-wrap">
          <svg
            viewBox="0 0 560 255"
            width="100%"
            role="img"
            aria-label={`${activeStats.outOf1000} out of 1,000 Indians carry a pathogenic variant in ${activePreset.label}`}
          >
            {Array.from({ length: 1000 }, (_, idx) => {
              const col = idx % 40;
              const row = Math.floor(idx / 40);
              const cx = 10 + col * 13.85;
              const cy = 10 + row * 9.8;
              const lit = litSet.has(idx);
              return (
                <circle
                  key={idx}
                  cx={cx}
                  cy={cy}
                  r={lit ? 3.55 : 2.2}
                  fill={
                    lit
                      ? isRisk
                        ? '#C83E4D'
                        : '#0E7490'
                      : '#CBD5E1'
                  }
                  opacity={lit ? 1 : 0.65}
                />
              );
            })}
          </svg>
        </div>

        <div className="crowd-readout">
          <div className="crowd-big-stat">
            <span className={`crowd-num tabular ${isRisk ? 'risk' : 'carrier'}`}>
              {activeStats.outOf1000} in 1,000
            </span>
            <span className="crowd-context">
              <strong className="mono">{formatCarrierMetric(activeStats.cf, unit)}</strong>
              {' · '}~<strong>{formatMillions(activeStats.estIndia)}</strong> Indians ({activePreset.subtitle},{' '}
              {activeStats.totalVariants} variants)
            </span>
          </div>

          <button
            type="button"
            className="inspect-link-btn"
            onClick={() => onInspectGene(primaryGene)}
          >
            Inspect {primaryGene}
            <ArrowUpRight size={14} />
          </button>
        </div>

        {note && (
          <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: -4 }}>
            {note.note}
          </div>
        )}
      </div>
    </section>
  );
};

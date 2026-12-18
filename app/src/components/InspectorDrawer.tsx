import React, { useEffect, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import type { GeneNote, GeneRollup, VariantRecord } from '../types';
import { GeneLollipopD3 } from './GeneLollipopD3';
import {
  clinvarUrl,
  formatAf,
  formatMillions,
  gidbVariantUrl,
  gnomadUrl,
  INDIA_POP,
  truncateAllele,
} from '../utils/genomics';

interface InspectorDrawerProps {
  rollup: GeneRollup | null;
  highlightedVariant: VariantRecord | null;
  note?: GeneNote;
  onClose: () => void;
}

export const InspectorDrawer: React.FC<InspectorDrawerProps> = ({
  rollup,
  highlightedVariant,
  note,
  onClose,
}) => {
  const [selectedVariant, setSelectedVariant] = useState<VariantRecord | null>(highlightedVariant);

  useEffect(() => {
    setSelectedVariant(highlightedVariant);
  }, [highlightedVariant, rollup]);

  useEffect(() => {
    if (!rollup) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rollup, onClose]);

  if (!rollup) return null;

  const estHomLowerBound = Math.round(rollup.homFreqHwe * INDIA_POP);

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Inspect gene ${rollup.gene}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="drawer-panel">
        <div className="drawer-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h2
                className="mono"
                style={{ margin: 0, fontSize: 22, letterSpacing: '-0.02em' }}
              >
                {rollup.gene}
              </h2>
              {rollup.isDirectRisk && (
                <span className="badge badge-risk">
                  ACMG Direct Risk ({rollup.inheritance})
                </span>
              )}
              {rollup.isAcmg && !rollup.isDirectRisk && (
                <span className="badge badge-carrier">ACMG Recessive (AR)</span>
              )}
              {!rollup.isAcmg && rollup.inheritance && (
                <span className="badge badge-neutral">{rollup.inheritance}</span>
              )}
              <span className="badge badge-neutral">{rollup.domain}</span>
            </div>
            <div style={{ fontSize: 14, color: 'var(--ink-secondary)', marginTop: 4 }}>
              {rollup.shortDisease} · <span className="mono">{rollup.chrom}</span>
            </div>
          </div>

          <button
            type="button"
            className="drawer-close"
            onClick={onClose}
            aria-label="Close inspector"
          >
            <X size={16} />
          </button>
        </div>

        <div className="drawer-body">
          <div className="drawer-stat-grid">
            <div className="drawer-stat-box">
              <div
                className="mono"
                style={{
                  fontSize: 18,
                  fontWeight: 700,
                  color: rollup.isDirectRisk ? 'var(--actionable)' : 'var(--carrier)',
                }}
              >
                1 in {rollup.oneInN.toLocaleString()}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                {rollup.isDirectRisk ? 'Carries ≥1 risk allele' : 'Silent carrier (≥1 copy)'}
              </div>
            </div>

            <div className="drawer-stat-box">
              <div className="mono" style={{ fontSize: 18, fontWeight: 700 }}>
                ~{formatMillions(rollup.estCarriersIndia)}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                Est. Indians (out of 1.45B)
              </div>
            </div>

            <div className="drawer-stat-box">
              <div className="mono" style={{ fontSize: 18, fontWeight: 700 }}>
                {formatAf(rollup.sumAf)}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                Combined AF ({rollup.variantCount} vars)
              </div>
            </div>
          </div>

          <GeneLollipopD3
            gene={rollup.gene}
            variants={rollup.variants}
            highlightedVariant={selectedVariant}
            onSelectVariant={(v) => setSelectedVariant(v)}
          />

          {note && <div className="note-callout">{note.note}</div>}

          {!rollup.isDirectRisk && (
            <div className="caution-callout">
              <strong>Recessive disease math &amp; endogamy note:</strong> Under random mating
              (Hardy–Weinberg p²), ~<strong>{formatMillions(estHomLowerBound)}</strong> Indians
              would carry 2 copies. Because 59 of 83 GenomeIndia groups show elevated endogamy
              (Fig. 3 of the flagship paper), real homozygous incidence in affected communities is
              often higher than this pan-India lower bound.
            </div>
          )}

          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'baseline',
                marginBottom: 10,
              }}
            >
              <h3 style={{ margin: 0, fontSize: 14, fontFamily: 'var(--font-display)' }}>
                Matched ClinVar Variants ({rollup.variants.length})
              </h3>
              <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                Sorted by GenomeIndia AF
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {rollup.variants.map((v) => {
                const isHl =
                  selectedVariant &&
                  selectedVariant.c === v.c &&
                  selectedVariant.p === v.p &&
                  selectedVariant.r === v.r &&
                  selectedVariant.a === v.a;
                const oneIn = v.cf > 0 ? Math.max(1, Math.round(1 / v.cf)) : 0;
                return (
                  <div
                    key={`${v.c}-${v.p}-${v.r}-${v.a}`}
                    className={`drawer-variant-card ${isHl ? 'highlighted' : ''}`}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className="mono" style={{ fontWeight: 600, fontSize: 12.5 }}>
                          {v.c}:{v.p.toLocaleString()}
                        </span>
                        <span className="allele-diff">
                          {truncateAllele(v.r, 12)} → {truncateAllele(v.a, 12)}
                        </span>
                        {v.rs && (
                          <span className="mono" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                            {v.rs}
                          </span>
                        )}
                      </div>
                      <span className="mono" style={{ fontSize: 12, fontWeight: 600 }}>
                        AF {formatAf(v.af)} · 1 in {oneIn.toLocaleString()}
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                      <span
                        className={`badge ${v.mc.startsWith('LoF') ? 'badge-risk' : 'badge-neutral'}`}
                      >
                        {v.mc}
                      </span>
                      <span className="badge badge-neutral">
                        {v.sig.replace(/_/g, ' ')} ({'★'.repeat(v.st)})
                      </span>
                      {v.sg === 1 && <span className="badge badge-caution">Singleton (AC=1)</span>}
                    </div>

                    <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                      {v.dis_full}
                    </div>

                    <div className="ext-links">
                      <a
                        className="ext-link"
                        href={clinvarUrl(v.cv)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        ClinVar #{v.cv} <ExternalLink size={11} />
                      </a>
                      <a
                        className="ext-link"
                        href={gnomadUrl(v)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        gnomAD v4 <ExternalLink size={11} />
                      </a>
                      <a
                        className="ext-link"
                        href={gidbVariantUrl(v)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        GI-DB Browser <ExternalLink size={11} />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

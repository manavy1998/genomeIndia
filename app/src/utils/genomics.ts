import type { DisplayUnit, FilterState, GeneRollup, VariantRecord } from '../types';

export const INDIA_POP = 1_450_000_000;

export const CONSEQUENCE_DESCRIPTIONS: Record<string, string> = {
  'Missense': 'Single amino-acid substitution — alters protein structure or function.',
  'LoF (nonsense)': 'Premature stop codon — truncates protein synthesis early (like an early return).',
  'LoF (frameshift)': 'Insertion/deletion not divisible by 3 — shifts reading frame downstream.',
  'LoF (splice)': 'Disrupts exon–intron splicing boundaries — causes exon skipping or mis-splicing.',
  'LoF (start_lost)': 'Destroys the translation start codon (ATG).',
  'LoF (stop_lost)': 'Eliminates normal stop codon, extending protein past its boundary.',
  'Inframe indel': 'Adds or deletes whole amino acids without shifting reading frame.',
  'Intronic': 'Inside non-coding intron (often deep splice-altering pathogenic sites like HBB/GAA).',
  'Synonymous': 'DNA change preserving amino acid, occasionally affecting splicing or regulation.',
  'UTR': '5′ or 3′ untranslated regulatory region of the transcript.',
};

export const CHROM_ORDER = Array.from({ length: 22 }, (_, i) => `chr${i + 1}`);

export function filterVariants(variants: VariantRecord[], f: FilterState): VariantRecord[] {
  const q = f.search.trim().toLowerCase();
  return variants.filter((v) => {
    if (v.st < f.minStars) return false;
    if (f.excludeSingletons && v.sg === 1) return false;
    if (f.codingOnly && v.cod !== 1) return false;
    if (f.acmgOnly && v.acmg !== 1) return false;
    if (f.domain && v.dom !== f.domain) return false;
    if (f.chrom && v.c !== f.chrom) return false;
    if (f.codingClass && v.mc !== f.codingClass) return false;
    if (q) {
      const hit =
        v.g.toLowerCase().includes(q) ||
        v.dis.toLowerCase().includes(q) ||
        v.dis_full.toLowerCase().includes(q) ||
        v.rs.toLowerCase().includes(q) ||
        v.c.toLowerCase() === q ||
        `${v.c}:${v.p}`.toLowerCase().includes(q) ||
        v.dom.toLowerCase().includes(q);
      if (!hit) return false;
    }
    return true;
  });
}

export function rollupByGene(variants: VariantRecord[]): GeneRollup[] {
  const map = new Map<string, VariantRecord[]>();
  for (const v of variants) {
    if (!v.g) continue;
    const arr = map.get(v.g);
    if (arr) arr.push(v);
    else map.set(v.g, [v]);
  }

  const out: GeneRollup[] = [];
  for (const [gene, list] of map.entries()) {
    list.sort((a, b) => b.af - a.af);
    const top = list[0];
    let sumAf = 0;
    let nonCarrierProb = 1;
    let maxStars = 0;
    let isAcmg = false;
    let inh = '';

    for (const v of list) {
      sumAf += v.af;
      nonCarrierProb *= 1 - Math.min(v.cf, 0.999);
      if (v.st > maxStars) maxStars = v.st;
      if (v.acmg === 1) isAcmg = true;
      if (!inh && v.inh) inh = v.inh;
    }

    const carrierFreq = Math.min(1 - nonCarrierProb, 0.999);
    const homFreqHwe = Math.min(sumAf, 1) ** 2;
    const estCarriersIndia = Math.round(carrierFreq * INDIA_POP);
    const oneInN = carrierFreq > 0 ? Math.max(1, Math.round(1 / carrierFreq)) : 0;
    const isDirectRisk = isAcmg && (inh === 'AD' || inh === 'SD');

    out.push({
      gene,
      chrom: top.c,
      domain: top.dom,
      shortDisease: top.dis,
      isAcmg,
      inheritance: inh,
      isDirectRisk,
      variantCount: list.length,
      sumAf,
      carrierFreq,
      homFreqHwe,
      estCarriersIndia,
      oneInN,
      maxStars,
      variants: list,
    });
  }

  out.sort((a, b) => b.carrierFreq - a.carrierFreq);
  return out;
}

export function formatCarrierMetric(carrierFreq: number, unit: DisplayUnit): string {
  if (carrierFreq <= 0) return '—';
  if (unit === 'one_in_n') {
    const n = Math.max(1, Math.round(1 / carrierFreq));
    return `1 in ${n.toLocaleString()}`;
  }
  if (unit === 'millions') {
    const m = (carrierFreq * INDIA_POP) / 1_000_000;
    if (m >= 10) return `${m.toFixed(1)}M`;
    if (m >= 1) return `${m.toFixed(2)}M`;
    const k = (carrierFreq * INDIA_POP) / 1_000;
    return `${Math.round(k).toLocaleString()}k`;
  }
  const per100k = carrierFreq * 100_000;
  if (per100k >= 100) return `${Math.round(per100k).toLocaleString()} / 100k`;
  return `${per100k.toFixed(1)} / 100k`;
}

export function formatMillions(count: number): string {
  if (count >= 10_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(2)}M`;
  if (count >= 1_000) return `${Math.round(count / 1_000).toLocaleString()}k`;
  return count.toLocaleString();
}

export function formatAf(af: number): string {
  if (af >= 0.01) return `${(af * 100).toFixed(2)}%`;
  if (af >= 0.001) return `${(af * 100).toFixed(3)}%`;
  return af.toExponential(2);
}

export function truncateAllele(allele: string, maxLen = 9): string {
  if (allele.length <= maxLen) return allele;
  return `${allele.slice(0, maxLen - 1)}…`;
}

export function gidbVariantUrl(v: VariantRecord): string {
  return `https://ibdc.dbt.gov.in/gidb/`;
}

export function clinvarUrl(cvId: string): string {
  return `https://www.ncbi.nlm.nih.gov/clinvar/variation/${cvId}/`;
}

export function gnomadUrl(v: VariantRecord): string {
  const ch = v.c.replace(/^chr/, '');
  return `https://gnomad.broadinstitute.org/variant/${ch}-${v.p}-${v.r}-${v.a}?dataset=gnomad_r4`;
}

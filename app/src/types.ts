export interface VariantRecord {
  c: string;        // chrom (chr1..chr22)
  p: number;        // GRCh38 position
  r: string;        // REF allele
  a: string;        // ALT allele
  af: number;       // GenomeIndia allele frequency
  cf: number;       // carrier freq (at least 1 copy = 1 - (1-af)^2)
  g: string;        // gene symbol
  rs: string;       // dbSNP rsID
  cv: string;       // ClinVar Variation ID
  sig: string;      // Pathogenic | Likely_pathogenic | Pathogenic/Likely_pathogenic
  st: number;       // ClinVar stars (0..4)
  mc: string;       // coding consequence class
  cod: number;      // 1 if protein-coding
  sg: number;       // 1 if singleton (AC=1)
  dom: string;      // organ / disease domain
  dis: string;      // clean short disease name
  dis_full: string; // full ClinVar disease string
  acmg: number;     // 1 if ACMG SF v3.2
  inh: string;      // AD | AR | SD | XL | ""
}

export interface GeneNote {
  short_disease: string;
  inheritance: string;
  note: string;
  tag: string;
}

export interface AtlasMeta {
  cohort_samples: number;
  india_population: number;
  total_gi_variants: number;
  total_clinvar_matched: number;
  clnsig_breakdown: Record<string, number>;
  plp_all_count: number;
  plp_hq_count: number;
  plp_hq_coding_count: number;
  plp_hq_genes: number;
  acmg_hq_count: number;
  acmg_hq_genes: number;
  gi_chrom_totals: Record<string, number>;
  chrom_lengths_mb: Record<string, number>;
}

export interface AtlasData {
  meta: AtlasMeta;
  gene_notes: Record<string, GeneNote>;
  variants: VariantRecord[];
}

export interface GeneRollup {
  gene: string;
  chrom: string;
  domain: string;
  shortDisease: string;
  isAcmg: boolean;
  inheritance: string;
  isDirectRisk: boolean; // AD or SD in ACMG
  variantCount: number;
  sumAf: number;
  carrierFreq: number;
  homFreqHwe: number;
  estCarriersIndia: number;
  oneInN: number;
  maxStars: number;
  variants: VariantRecord[];
}

export type DisplayUnit = 'one_in_n' | 'millions' | 'per_100k';

export interface FilterState {
  minStars: number;          // 2 (default HQ) or 0 (all)
  excludeSingletons: boolean;
  codingOnly: boolean;
  acmgOnly: boolean;
  domain: string | null;
  chrom: string | null;
  codingClass: string | null;
  search: string;
}

export interface VusCandidate {
  c: string;
  p: number;
  r: string;
  a: string;
  af: number;
  g: string;
  rs: string;
  cv: string;
  mc: string;
  dis: string;
  acmg: number;
}

export interface SelectionClassCurve {
  total: number;
  coding: number;
  singletons: number;
  gt_1pct: number;
  gt_5pct: number;
  pct_gt_1pct: number;
  pct_gt_5pct: number;
  counts: number[];
  density: number[];
}

export interface SelectionVusData {
  log_min: number;
  log_max: number;
  n_bins: number;
  bin_centers: number[];
  classes: Record<string, SelectionClassCurve>;
  vus_reclassification: {
    total_vus: number;
    bs1_gt_1pct_count: number;
    ba1_gt_5pct_count: number;
    acmg_vus_gt_1pct_count: number;
    top_genes_gt_1pct: [string, number][];
    top_ba1_examples: VusCandidate[];
    top_acmg_vus_examples: VusCandidate[];
  };
}

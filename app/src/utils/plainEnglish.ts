export type ReadingMode = 'plain' | 'clinical';

export const MECHANISM_LABELS: Record<string, { plain: string; clinical: string; explain: string }> = {
  'Missense': {
    plain: 'Swapped DNA letter',
    clinical: 'Missense',
    explain: 'A single letter change swaps one building block (amino acid) in a protein — like a typo that changes one word in a recipe.',
  },
  'LoF (nonsense)': {
    plain: 'Cut-short gene',
    clinical: 'LoF (nonsense)',
    explain: 'Inserts a premature STOP signal so the cell cuts the protein short before finishing it (like an unexpected early return).',
  },
  'LoF (frameshift)': {
    plain: 'Scrambled gene text',
    clinical: 'LoF (frameshift)',
    explain: 'Adds or deletes 1–2 DNA letters, shifting every letter after it out of alignment and scrambling the rest of the protein.',
  },
  'LoF (splice)': {
    plain: 'Broken splice switch',
    clinical: 'LoF (splice)',
    explain: 'Breaks the boundary marker that tells the cell how to stitch pieces of a gene together, causing whole sections to be skipped.',
  },
  'LoF (start_lost)': {
    plain: 'Missing start switch',
    clinical: 'LoF (start_lost)',
    explain: 'Destroys the START signal at the beginning of a gene so the protein never gets built properly.',
  },
  'Inframe indel': {
    plain: 'Extra/missing block',
    clinical: 'Inframe indel',
    explain: 'Adds or deletes a clean 3-letter block (one amino acid) without scrambling the rest of the gene.',
  },
  'Intronic': {
    plain: 'Non-coding switch',
    clinical: 'Intronic',
    explain: 'Sits between protein-coding segments, often disrupting hidden splicing switches (common in β-thalassemia HBB & Pompe GAA).',
  },
  'Synonymous': {
    plain: 'Silent letter swap',
    clinical: 'Synonymous',
    explain: 'Changes a DNA letter without changing the amino acid — occasionally still disrupts gene splicing.',
  },
  'Other Coding / Intronic': {
    plain: 'Other DNA change',
    clinical: 'Other Coding / Intronic',
    explain: 'Includes start-lost, inframe indels, and deep intronic splice sites.',
  },
  'Unannotated': {
    plain: 'Other / Unclassified',
    clinical: 'Unannotated',
    explain: 'ClinVar record without a standard Sequence Ontology molecular consequence tag.',
  },
};

export function labelMechanism(mc: string, mode: ReadingMode): string {
  const entry = MECHANISM_LABELS[mc];
  if (!entry) return mc;
  return mode === 'plain' ? entry.plain : entry.clinical;
}

export function labelInheritance(
  isDirectRisk: boolean,
  inh: string,
  isAcmg: boolean,
  mode: ReadingMode
): string {
  if (mode === 'plain') {
    if (isDirectRisk) return '1 copy raises risk';
    if (isAcmg) return '2 copies for disease (treatable)';
    return 'Silent carrier (1 copy)';
  }
  if (isDirectRisk) return `ACMG Direct Risk (${inh})`;
  if (isAcmg) return 'ACMG Recessive (AR)';
  return inh || 'Recessive (AR)';
}

export interface GlossaryItem {
  term: string;
  plainTitle: string;
  body: string;
}

export const GLOSSARY_ITEMS: GlossaryItem[] = [
  {
    term: 'Recessive vs. Dominant',
    plainTitle: '1 copy vs. 2 copies',
    body: 'You inherit two copies of every gene (one from mom, one from dad). In recessive genes (teal, e.g., thalassemia), 1 broken copy makes you a healthy "silent carrier" — illness happens only if both copies are broken. In dominant genes (red, e.g., BRCA1, LDLR), even 1 broken copy raises lifetime disease risk.',
  },
  {
    term: 'ACMG 81 Genes',
    plainTitle: 'Preventable / Actionable',
    body: 'Medical guidelines designate 81 specific genes where discovering a mutation early changes medical care — such as starting statins for early heart disease (LDLR), enhanced MRI screening (BRCA1/2), or avoiding dangerous anaesthetics (RYR1).',
  },
  {
    term: 'Allele Frequency (AF)',
    plainTitle: 'How common in India',
    body: 'The percentage of all 19,536 sequenced chromosome copies (from 9,768 healthy Indians) carrying a specific DNA change. Because each person has 2 copies, an AF of 0.5% means roughly 1% of people (~1 in 100 Indians) carry at least one copy.',
  },
  {
    term: 'VUS (Mystery Variants)',
    plainTitle: 'Unclassified DNA changes',
    body: '"Variant of Uncertain Significance" — DNA changes where global labs (historically European-skewed) lack enough evidence to say whether it is harmful or harmless. If a VUS is common in healthy Indians (≥1%–5%), GenomeIndia helps prove it is harmless.',
  },
  {
    term: 'Endogamy & p²',
    plainTitle: 'Why India needs local data',
    body: 'When communities marry mostly within the same group over generations, both parents are more likely to carry the same rare recessive mutation — raising actual disease cases above simple random-mating (p²) math.',
  },
];

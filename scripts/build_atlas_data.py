#!/usr/bin/env python3
"""
Build the curated, compact JSON payload for the Pan-India Genetic Disease Atlas UI.

Reads data/processed/gi_clinvar_plp.csv and data/processed/summary_stats.json,
fixes overlapping-gene attribution (e.g., LPAR6 inside RB1 intron, NTHL1 inside TSC2),
assigns clean organ/disease domains, computes per-gene & per-chromosome rollups,
and writes app/public/data/atlas.json.
"""

import json
import re
from collections import Counter, defaultdict
from pathlib import Path

import pandas as pd

BASE_DIR = Path("/Users/manavyadav/Documents/genomic/genomeIndia")
IN_CSV = BASE_DIR / "data" / "processed" / "gi_clinvar_plp.csv"
IN_STATS = BASE_DIR / "data" / "processed" / "summary_stats.json"
OUT_JSON = BASE_DIR / "app" / "public" / "data" / "atlas.json"
OUT_JSON.parent.mkdir(parents=True, exist_ok=True)

INDIA_POP = 1_450_000_000
SINGLETON_AF_CUTOFF = 0.00006  # ~1 / 19,536 = 5.12e-5 (AC == 1 in N=9,768)

# Known overlapping-gene disambiguations where ClinVar lists a host gene first
# even though the disease clearly belongs to the embedded/overlapping gene.
OVERLAP_GENE_FIXES = [
    ("RB1|LPAR6", "wooly hair|hypotrichosis", "LPAR6"),
    ("TSC2|NTHL1", "nthl1", "NTHL1"),
]

# Curated biological/clinical notes shown in the UI Inspector for flagship genes
GENE_NOTES = {
    "HBB": {
        "short_disease": "β-Thalassemia & Sickle-Cell Anemia",
        "inheritance": "AR",
        "note": "High carrier frequency (~1 in 23 Indians) reflects historical malaria-driven balancing selection alongside regional endogamy (featured in GenomeIndia Fig. 4). Includes rs334 (HbS sickle-cell) and β-thalassemia splice variants.",
        "tag": "Malaria-selected",
    },
    "ABCA4": {
        "short_disease": "Stargardt Disease & Retinal Dystrophy",
        "inheritance": "AR",
        "note": "Leading cause of inherited macular degeneration; highlighted in GenomeIndia (p. 16). Note that some high-frequency ABCA4 alleles (like rs1800553) are mild/hypomorphic and cause disease mainly in trans with a severe allele.",
        "tag": "Includes mild alleles",
    },
    "FLG": {
        "short_disease": "Ichthyosis Vulgaris & Atopic Dermatitis",
        "inheritance": "SD",
        "note": "Filaggrin loss-of-function variants impair skin barrier function, causing dry/scaly skin (ichthyosis vulgaris) and strongly increasing eczema/atopic dermatitis risk. Semidominant inheritance with variable penetrance.",
        "tag": "Common / mild-moderate",
    },
    "GJB2": {
        "short_disease": "Hereditary Nonsyndromic Hearing Loss",
        "inheritance": "AR",
        "note": "Most common genetic cause of congenital deafness in India; p.Trp24Ter (rs104894396, highlighted in GenomeIndia p. 16) is a classic South Asian founder mutation.",
        "tag": "Indian founder allele",
    },
    "CFTR": {
        "short_disease": "Cystic Fibrosis",
        "inheritance": "AR",
        "note": "Includes the 4-star classic ΔF508 deletion (rs113993960) plus 20 other pathogenic variants. Historically underdiagnosed in India despite ~1 in 75 carrier frequency.",
        "tag": "Underdiagnosed in India",
    },
    "ATP7B": {
        "short_disease": "Wilson Disease (Copper Overload)",
        "inheritance": "AR",
        "note": "ACMG actionable metabolic disorder causing toxic copper accumulation in liver and brain. Highly treatable with zinc/chelators if caught early; ~1 in 126 Indians carry a pathogenic allele.",
        "tag": "ACMG treatable",
    },
    "BTD": {
        "short_disease": "Biotinidase Deficiency",
        "inheritance": "AR",
        "note": "ACMG actionable newborn-screening target. Preventable entirely with inexpensive daily oral biotin supplementation.",
        "tag": "ACMG preventable",
    },
    "GAA": {
        "short_disease": "Pompe Disease (Glycogen Storage)",
        "inheritance": "AR",
        "note": "ACMG actionable lysosomal storage disorder affecting skeletal and cardiac muscle; enzyme replacement therapy is available.",
        "tag": "ACMG actionable",
    },
    "LDLR": {
        "short_disease": "Familial Hypercholesterolemia",
        "inheritance": "SD",
        "note": "ACMG semidominant cardiovascular gene: carrying even 1 pathogenic copy severely elevates LDL cholesterol and premature heart-attack risk — highly preventable with early statins/PCSK9 therapy.",
        "tag": "ACMG direct risk",
    },
    "BRCA1": {
        "short_disease": "Hereditary Breast & Ovarian Cancer",
        "inheritance": "AD",
        "note": "ACMG autosomal dominant cancer-predisposition gene. Carrying 1 copy substantially increases lifetime breast and ovarian cancer risk; actionable via enhanced MRI screening and preventive options.",
        "tag": "ACMG direct risk",
    },
    "BRCA2": {
        "short_disease": "Hereditary Breast, Ovarian & Prostate Cancer",
        "inheritance": "AD",
        "note": "ACMG autosomal dominant cancer-predisposition gene (20 distinct ≥2★ pathogenic variants observed in GenomeIndia).",
        "tag": "ACMG direct risk",
    },
    "TTN": {
        "short_disease": "Dilated Cardiomyopathy",
        "inheritance": "AD",
        "note": "ACMG cardiac gene encoding titin. Truncating variants in A-band/constitutively expressed exons predispose to adult-onset dilated cardiomyopathy (some variants also cause recessive muscular dystrophy).",
        "tag": "ACMG direct risk",
    },
    "RYR1": {
        "short_disease": "Malignant Hyperthermia Susceptibility",
        "inheritance": "AD",
        "note": "ACMG actionable pharmacogenetic/anaesthesia emergency gene: carriers can suffer life-threatening hyperthermia when exposed to specific volatile anaesthetics (halothane, sevoflurane, succinylcholine).",
        "tag": "ACMG anaesthesia alert",
    },
    "MYBPC3": {
        "short_disease": "Hypertrophic Cardiomyopathy",
        "inheritance": "AD",
        "note": "ACMG dominant heart-muscle gene linked to thickened ventricular walls and sudden cardiac death in young adults.",
        "tag": "ACMG direct risk",
    },
    "KCNQ1": {
        "short_disease": "Long QT Syndrome Type 1",
        "inheritance": "AD",
        "note": "ACMG dominant cardiac ion-channel disorder causing arrhythmia risk; highly manageable with beta-blockers and avoiding QT-prolonging drugs.",
        "tag": "ACMG direct risk",
    },
    "PAH": {
        "short_disease": "Phenylketonuria (PKU)",
        "inheritance": "AR",
        "note": "Classic newborn-screening metabolic disorder preventing phenylalanine breakdown; intellectual disability is completely preventable with early dietary management.",
        "tag": "Newborn screening target",
    },
    "SLC26A4": {
        "short_disease": "Pendred Syndrome / Hereditary Deafness",
        "inheritance": "AR",
        "note": "Major cause of autosomal recessive sensorineural hearing loss and thyroid goiter.",
        "tag": "Recessive deafness",
    },
    "AGPAT2": {
        "short_disease": "Congenital Generalized Lipodystrophy",
        "inheritance": "AR",
        "note": "Rare recessive adipose-tissue disorder causing severe insulin resistance and hypertriglyceridemia; surprisingly high carrier burden (~1 in 94) in GenomeIndia.",
        "tag": "Elevated in India",
    },
    "SBDS": {
        "short_disease": "Shwachman–Diamond Syndrome",
        "inheritance": "AR",
        "note": "Recessive bone marrow failure and exocrine pancreatic insufficiency disorder (~1 in 95 carrier rate).",
        "tag": "Recessive marrow failure",
    },
    "MUTYH": {
        "short_disease": "MUTYH-Associated Colorectal Polyposis",
        "inheritance": "AR",
        "note": "ACMG autosomal recessive colorectal cancer predisposition gene (disease risk requires 2 pathogenic copies).",
        "tag": "ACMG recessive",
    },
}

# Organ / disease domain classifier (priority-ordered keyword rules + ACMG mapping)
DOMAIN_RULES = [
    ("Cancer Predisposition", r"cancer|carcinoma|tumor|tumour|lynch|polyposis|retinoblastoma|melanoma|leukemia|lymphoma|sarcoma|neoplasia|li-fraumeni|wilms|paraganglioma|pheochromocytoma|von hippel|peutz-jeghers|brca|fanconi anemia|bloom syndrome|xeroderma"),
    ("Cardiovascular", r"cardiomyopath|arrhythm|long qt|brugada|hypercholesterolem|aortic|marfan|loeys-dietz|ehlers-danlos|amyloidosis|ventricular|tachycardia|heart|cardiac|hypertension|telangiectasia|noonan"),
    ("Blood & Hematologic", r"thalassem|sickle|hemoglobin|haemoglobin|anemia|anaemia|hemophil|von willebrand|coagul|platelet|thrombocytop|neutropen|shwachman|pyruvate kinase|spherocyt|porphyria|factor [vix]|bleeding"),
    ("Vision & Retinal", r"retinal|retinopathy|retinitis|macular|stargardt|achromatopsia|blindness|cataract|glaucoma|cone-rod|cone dystrophy|leber|usher|optic atrophy|corneal|anophthalmia|microphthalmia|oculocutaneous|albinism"),
    ("Hearing & Auditory", r"hearing loss|deafness|pendred|sensorineural|auditory|nonsyndromic.*hearing|waardenburg"),
    ("Metabolic & Storage", r"metabol|phenylketonuria|wilson|biotinidase|glycogen|pompe|fabry|gaucher|tay-sachs|niemann-pick|mucopolysaccharid|carnitine|lipodystrophy|hyperammonem|urea cycle|aciduria|acidemia|galactosem|fructose|homocystinuria|maple syrup|mitochondrial|peroxisom|lysosom|hemochromatosis|citrin|tyrosinem|hyperoxaluria|alkaptonuria"),
    ("Neurological & Muscular", r"neuropath|neuronopath|myopath|muscular dystrophy|ataxia|epilep|seizure|spastic parapleg|encephalopath|leukodystroph|microcephal|neurodevelop|intellectual|autism|charcot-marie|spinal muscular|amyotrophic|parkinson|alzheimer|dementia|aicardi|joubert|malignant hyperthermia|myasthen|dystonia|chorea|cerebellar"),
    ("Skin & Connective Tissue", r"ichthyosis|dermatitis|eczema|epidermolysis|keratoderma|wooly hair|hypotrichosis|ectodermal|cutis laxa|osteogenesis|skeletal dysplasia|achondroplasia|collagen|chondrodysplasia|marfan|stickler"),
    ("Pulmonary & Ciliopathies", r"cystic fibrosis|cftr|ciliary dyskinesia|ciliopath|bronchiectasis|pulmonary|surfactant|alpha-1 antitrypsin|emphysema|bardet-biedl"),
    ("Endocrine, Renal & Immune", r"hypothyroid|thyroid|pituitary|adrenal|diabetes|mody|hyperinsulin|polycystic kidney|nephrotic|nephronophthisis|renal|alport|bartter|gitelman|immunodeficienc|agammaglobulin|complement.*deficienc|severe combined|autoinflammatory|familial mediterranean|polyendocrin"),
]

COMPILED_DOMAIN_RULES = [(name, re.compile(pat, re.I)) for name, pat in DOMAIN_RULES]


def fix_overlapping_gene(row: pd.Series) -> tuple[str, int, str, str, str]:
    gene = str(row["gene"]) if pd.notna(row["gene"]) else ""
    all_genes = str(row["all_genes"]) if pd.notna(row["all_genes"]) else ""
    dis_l = str(row["disease"]).lower()
    is_acmg = int(row["is_acmg"])
    acmg_domain = str(row["acmg_domain"]) if pd.notna(row["acmg_domain"]) else ""
    acmg_cond = str(row["acmg_condition"]) if pd.notna(row["acmg_condition"]) else ""
    acmg_inh = str(row["acmg_inheritance"]) if pd.notna(row["acmg_inheritance"]) else ""

    for pair, pat, true_gene in OVERLAP_GENE_FIXES:
        if all_genes == pair and re.search(pat, dis_l):
            return (true_gene, 0, "", "", "")

    return (gene, is_acmg, acmg_domain, acmg_cond, acmg_inh)


def classify_domain(gene: str, disease: str, is_acmg: int, acmg_domain: str) -> str:
    if gene in ("HBB", "PKLR", "SBDS", "VWF"):
        return "Blood & Hematologic"
    if gene in ("PAH", "AGPAT2", "SLC22A5", "CA5A", "GYS2", "ATP7B", "BTD", "GAA"):
        return "Metabolic & Storage"
    if gene in ("ABCA4", "CNGA3", "RPE65", "EYS", "RPGRIP1"):
        return "Vision & Retinal"
    if gene in ("GJB2", "SLC26A4", "MYO15A", "OTOF", "USH2A"):
        return "Hearing & Auditory"
    if gene in ("FLG", "LPAR6"):
        return "Skin & Connective Tissue"
    if gene in ("CFTR", "DNAAF19", "DNAH5", "DNAH11"):
        return "Pulmonary & Ciliopathies"
    if is_acmg:
        if acmg_domain == "Cancer":
            return "Cancer Predisposition"
        if acmg_domain == "Cardiovascular":
            return "Cardiovascular"
        if acmg_domain == "Metabolic":
            return "Metabolic & Storage"
        if acmg_domain == "Eye / Sensory":
            return "Vision & Retinal"

    text = f"{disease} {acmg_domain}"
    for domain, regex in COMPILED_DOMAIN_RULES:
        if regex.search(text):
            return domain
    return "Other / Multisystem"


def shorten_disease(disease: str, gene: str) -> str:
    if gene in GENE_NOTES:
        return GENE_NOTES[gene]["short_disease"]
    if not disease or disease == "Not specified":
        return f"{gene}-related disorder" if gene else "Genetic disorder"
    # Pick the most informative non-generic label from pipe-separated ClinVar diseases
    generic = (
        "inborn genetic diseases",
        "not provided",
        "not specified",
        "paediatric disorders",
        "fetal anomalies with a likely genetic cause",
        "cardiovascular phenotype",
    )
    parts = [p.strip() for p in str(disease).split("|") if p.strip()]
    best = None
    for p in parts:
        pl = p.lower()
        if pl in generic or pl.endswith("-related disorder") or pl.endswith("-related disorders"):
            continue
        best = p
        break
    if not best:
        best = parts[0]
    if len(best) > 68:
        best = best[:65].rstrip() + "..."
    return best


def trim_disease_full(disease: str, max_len: int = 210) -> str:
    """Trim pipe-separated ClinVar diseases cleanly at whole-entry boundaries."""
    parts = [p.strip() for p in str(disease).split("|") if p.strip()]
    out = []
    cur = 0
    for p in parts:
        add = len(p) + (3 if out else 0)
        if out and cur + add > max_len:
            break
        out.append(p)
        cur += add
    res = " | ".join(out) if out else "Not specified"
    if len(out) < len(parts):
        res += f" (+{len(parts) - len(out)} more)"
    return res


def main():
    df = pd.read_csv(IN_CSV)
    with open(IN_STATS) as f:
        raw_stats = json.load(f)

    # Fix overlapping genes cleanly
    fixed = df.apply(fix_overlapping_gene, axis=1)
    df["gene"] = [x[0] for x in fixed]
    df["is_acmg"] = [x[1] for x in fixed]
    df["acmg_domain"] = [x[2] for x in fixed]
    df["acmg_condition"] = [x[3] for x in fixed]
    df["acmg_inheritance"] = [x[4] for x in fixed]

    df["domain"] = [
        classify_domain(r["gene"], str(r["disease"]), int(r["is_acmg"]), str(r["acmg_domain"]))
        for _, r in df.iterrows()
    ]
    df["short_disease"] = [
        shorten_disease(str(r["disease"]), str(r["gene"]))
        for _, r in df.iterrows()
    ]
    df["is_singleton"] = (df["gi_af"] <= SINGLETON_AF_CUTOFF).astype(int)

    # Sort descending by GenomeIndia AF so top variants appear first
    df = df.sort_values(["gi_af", "stars"], ascending=[False, False]).reset_index(drop=True)

    # Build compact variant array (short keys keep JSON ~500KB raw / ~110KB gzipped!)
    # Field legend stored in meta.fields
    variants = []
    for _, r in df.iterrows():
        af = float(r["gi_af"])
        cf = 2.0 * af * (1.0 - af) + af * af
        variants.append({
            "c": r["chrom"],                          # chrom
            "p": int(r["pos"]),                       # pos (GRCh38)
            "r": str(r["ref"]),                       # ref
            "a": str(r["alt"]),                       # alt
            "af": round(af, 7),                       # GenomeIndia AF
            "cf": round(cf, 7),                       # carrier freq (at least 1 copy)
            "g": str(r["gene"]) if pd.notna(r["gene"]) else "",
            "rs": str(r["rsid"]).split("|")[0] if pd.notna(r["rsid"]) else "",
            "cv": str(r["clinvar_id"]),               # ClinVar Variation ID
            "sig": str(r["clnsig_bucket"]),           # Pathogenic / Likely_pathogenic / P/LP
            "st": int(r["stars"]),                    # ClinVar stars (0..4)
            "mc": "Unannotated" if str(r["coding_class"]) == "unknown" else str(r["coding_class"]),
            "cod": int(r["is_coding"]),               # 1 if coding
            "sg": int(r["is_singleton"]),             # 1 if singleton (AC=1)
            "dom": str(r["domain"]),                  # Organ / disease domain
            "dis": str(r["short_disease"]),           # Clean short disease name
            "dis_full": trim_disease_full(str(r["disease"])),  # Clean boundary-trimmed ClinVar string
            "acmg": int(r["is_acmg"]),                # 1 if ACMG SF v3.2
            "inh": str(r["acmg_inheritance"]) if int(r["is_acmg"]) else (
                GENE_NOTES[r["gene"]]["inheritance"] if r["gene"] in GENE_NOTES else ""
            ),
        })

    # Chromosome-level GI total variant counts (from our exact wc -l on 9768GI_SummaryStats)
    gi_chrom_totals = {
        "chr1": 10351503, "chr2": 11375143, "chr3": 9503470, "chr4": 9090939,
        "chr5": 8522013, "chr6": 8062202, "chr7": 7505367, "chr8": 7336218,
        "chr9": 5645742, "chr10": 6371357, "chr11": 6453579, "chr12": 6248367,
        "chr13": 4571999, "chr14": 4192695, "chr15": 3809491, "chr16": 4223999,
        "chr17": 3729290, "chr18": 3620174, "chr19": 2910729, "chr20": 3002669,
        "chr21": 1658726, "chr22": 1753217,
    }
    # GRCh38 autosomal lengths (Mbp) for proportional karyogram rendering
    chrom_lengths_mb = {
        "chr1": 248.96, "chr2": 242.19, "chr3": 198.30, "chr4": 190.21,
        "chr5": 181.54, "chr6": 170.81, "chr7": 159.35, "chr8": 145.14,
        "chr9": 138.39, "chr10": 133.80, "chr11": 135.09, "chr12": 133.28,
        "chr13": 114.36, "chr14": 107.04, "chr15": 101.99, "chr16": 90.34,
        "chr17": 83.26, "chr18": 80.37, "chr19": 58.62, "chr20": 64.44,
        "chr21": 46.71, "chr22": 50.82,
    }

    hq = df[df["stars"] >= 2]
    acmg_hq = hq[hq["is_acmg"] == 1]

    payload = {
        "meta": {
            "cohort_samples": 9768,
            "india_population": INDIA_POP,
            "total_gi_variants": raw_stats["total_gi_variants_scanned"],
            "total_clinvar_matched": raw_stats["total_clinvar_matched"],
            "clnsig_breakdown": raw_stats["clnsig_breakdown"],
            "plp_all_count": len(df),
            "plp_hq_count": len(hq),
            "plp_hq_coding_count": int(hq["is_coding"].sum()),
            "plp_hq_genes": int(hq["gene"].nunique()),
            "acmg_hq_count": len(acmg_hq),
            "acmg_hq_genes": int(acmg_hq["gene"].nunique()),
            "gi_chrom_totals": gi_chrom_totals,
            "chrom_lengths_mb": chrom_lengths_mb,
        },
        "gene_notes": GENE_NOTES,
        "variants": variants,
    }

    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(payload, f, separators=(",", ":"))

    size_kb = OUT_JSON.stat().st_size / 1024
    print(f"Wrote {OUT_JSON} ({size_kb:.1f} KB)")
    print(f"HQ (>=2*): {len(hq):,} variants across {hq['gene'].nunique():,} genes")
    print(f"ACMG SF v3.2 HQ (after overlap fix): {len(acmg_hq):,} variants across {acmg_hq['gene'].nunique()} genes")
    print("\nDomain breakdown (HQ >=2*):")
    for dom, cnt in Counter(hq["domain"]).most_common():
        print(f"  {dom:28s}: {cnt:4,}")


if __name__ == "__main__":
    main()

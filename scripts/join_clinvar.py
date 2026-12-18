#!/usr/bin/env python3
"""
Join NCBI ClinVar (GRCh38) with the GenomeIndia 9,768 autosomal summary stats.

Streams ClinVar per chromosome into an in-memory lookup dict keyed by
(pos, ref, alt), then streams through the corresponding GenomeIndia TSV
(129,938,889 total variants across chr1-chr22) for exact variant matching.

Outputs:
  - data/processed/gi_clinvar_all_matched.tsv.gz : Every matched ClinVar variant
  - data/processed/gi_clinvar_plp.csv            : Pathogenic / Likely Pathogenic matches
  - data/processed/summary_stats.json            : High-level summary counts & breakdowns
"""

import csv
import gzip
import json
import os
import re
import time
from collections import Counter, defaultdict
from pathlib import Path

BASE_DIR = Path("/Users/manavyadav/Documents/genomic/genomeIndia")
CLINVAR_VCF = BASE_DIR / "data" / "clinvar.vcf.gz"
GI_DIR = BASE_DIR / "data" / "9768GI_SummaryStats"
OUT_DIR = BASE_DIR / "data" / "processed"
OUT_DIR.mkdir(parents=True, exist_ok=True)

INDIA_POPULATION = 1_450_000_000  # ~1.45B for human-scale carrier estimates

# Official ACMG SF v3.2 (Miller et al., 2023, Genetics in Medicine) - all 81 genes
# Tuple: (clinical_domain, condition_group, inheritance)
ACMG_SF_V32 = {
    # Cancer predisposition (28)
    "APC": ("Cancer", "Familial adenomatous polyposis", "AD"),
    "BMPR1A": ("Cancer", "Juvenile polyposis syndrome", "AD"),
    "BRCA1": ("Cancer", "Hereditary breast & ovarian cancer", "AD"),
    "BRCA2": ("Cancer", "Hereditary breast & ovarian cancer", "AD"),
    "MAX": ("Cancer", "Hereditary paraganglioma-pheochromocytoma", "AD"),
    "MEN1": ("Cancer", "Multiple endocrine neoplasia type 1", "AD"),
    "MLH1": ("Cancer", "Lynch syndrome", "AD"),
    "MSH2": ("Cancer", "Lynch syndrome", "AD"),
    "MSH6": ("Cancer", "Lynch syndrome", "AD"),
    "MUTYH": ("Cancer", "MUTYH-associated polyposis", "AR"),
    "NF2": ("Cancer", "Neurofibromatosis type 2", "AD"),
    "PALB2": ("Cancer", "Hereditary breast cancer", "AD"),
    "PMS2": ("Cancer", "Lynch syndrome", "AD"),
    "PTEN": ("Cancer", "PTEN hamartoma tumor syndrome", "AD"),
    "RB1": ("Cancer", "Retinoblastoma", "AD"),
    "RET": ("Cancer", "Multiple endocrine neoplasia type 2", "AD"),
    "SDHAF2": ("Cancer", "Hereditary paraganglioma-pheochromocytoma", "AD"),
    "SDHB": ("Cancer", "Hereditary paraganglioma-pheochromocytoma", "AD"),
    "SDHC": ("Cancer", "Hereditary paraganglioma-pheochromocytoma", "AD"),
    "SDHD": ("Cancer", "Hereditary paraganglioma-pheochromocytoma", "AD"),
    "SMAD4": ("Cancer", "Juvenile polyposis / HHT", "AD"),
    "STK11": ("Cancer", "Peutz-Jeghers syndrome", "AD"),
    "TMEM127": ("Cancer", "Hereditary paraganglioma-pheochromocytoma", "AD"),
    "TP53": ("Cancer", "Li-Fraumeni syndrome", "AD"),
    "TSC1": ("Cancer", "Tuberous sclerosis complex", "AD"),
    "TSC2": ("Cancer", "Tuberous sclerosis complex", "AD"),
    "VHL": ("Cancer", "Von Hippel-Lindau syndrome", "AD"),
    "WT1": ("Cancer", "WT1-related Wilms tumor", "AD"),
    # Cardiovascular & Vascular & Lipid (42)
    "ACTA2": ("Cardiovascular", "Thoracic aortic aneurysm & dissection", "AD"),
    "ACTC1": ("Cardiovascular", "Hypertrophic / dilated cardiomyopathy", "AD"),
    "ACVRL1": ("Cardiovascular", "Hereditary hemorrhagic telangiectasia", "AD"),
    "APOB": ("Cardiovascular", "Familial hypercholesterolemia", "AD"),
    "BAG3": ("Cardiovascular", "Dilated cardiomyopathy", "AD"),
    "CALM1": ("Cardiovascular", "Long QT syndrome / CPVT", "AD"),
    "CALM2": ("Cardiovascular", "Long QT syndrome / CPVT", "AD"),
    "CALM3": ("Cardiovascular", "Long QT syndrome / CPVT", "AD"),
    "CASQ2": ("Cardiovascular", "Catecholaminergic polymorphic VT", "AR"),
    "COL3A1": ("Cardiovascular", "Vascular Ehlers-Danlos syndrome", "AD"),
    "DES": ("Cardiovascular", "Desminopathy / cardiomyopathy", "AD"),
    "DSC2": ("Cardiovascular", "Arrhythmogenic RV cardiomyopathy", "AD"),
    "DSG2": ("Cardiovascular", "Arrhythmogenic RV cardiomyopathy", "AD"),
    "DSP": ("Cardiovascular", "Arrhythmogenic / dilated cardiomyopathy", "AD"),
    "ENG": ("Cardiovascular", "Hereditary hemorrhagic telangiectasia", "AD"),
    "FBN1": ("Cardiovascular", "Marfan syndrome", "AD"),
    "FLNC": ("Cardiovascular", "Dilated / arrhythmogenic cardiomyopathy", "AD"),
    "KCNH2": ("Cardiovascular", "Long QT syndrome type 2", "AD"),
    "KCNQ1": ("Cardiovascular", "Long QT syndrome type 1", "AD"),
    "LDLR": ("Cardiovascular", "Familial hypercholesterolemia", "SD"),
    "LMNA": ("Cardiovascular", "Dilated cardiomyopathy / laminopathy", "AD"),
    "MYBPC3": ("Cardiovascular", "Hypertrophic cardiomyopathy", "AD"),
    "MYH11": ("Cardiovascular", "Thoracic aortic aneurysm & dissection", "AD"),
    "MYH7": ("Cardiovascular", "Hypertrophic / dilated cardiomyopathy", "AD"),
    "MYL2": ("Cardiovascular", "Hypertrophic cardiomyopathy", "AD"),
    "MYL3": ("Cardiovascular", "Hypertrophic cardiomyopathy", "AD"),
    "PCSK9": ("Cardiovascular", "Familial hypercholesterolemia", "AD"),
    "PKP2": ("Cardiovascular", "Arrhythmogenic RV cardiomyopathy", "AD"),
    "PRKAG2": ("Cardiovascular", "PRKAG2 cardiomyopathy", "AD"),
    "RBM20": ("Cardiovascular", "Dilated cardiomyopathy", "AD"),
    "RYR2": ("Cardiovascular", "Catecholaminergic polymorphic VT", "AD"),
    "SCN5A": ("Cardiovascular", "Brugada / Long QT / cardiomyopathy", "AD"),
    "SMAD3": ("Cardiovascular", "Loeys-Dietz syndrome", "AD"),
    "TGFBR1": ("Cardiovascular", "Loeys-Dietz syndrome", "AD"),
    "TGFBR2": ("Cardiovascular", "Loeys-Dietz syndrome", "AD"),
    "TMEM43": ("Cardiovascular", "Arrhythmogenic RV cardiomyopathy", "AD"),
    "TNNC1": ("Cardiovascular", "Dilated / hypertrophic cardiomyopathy", "AD"),
    "TNNI3": ("Cardiovascular", "Hypertrophic / dilated cardiomyopathy", "AD"),
    "TNNT2": ("Cardiovascular", "Hypertrophic / dilated cardiomyopathy", "AD"),
    "TPM1": ("Cardiovascular", "Hypertrophic / dilated cardiomyopathy", "AD"),
    "TRDN": ("Cardiovascular", "Long QT syndrome / CPVT", "AR"),
    "TTN": ("Cardiovascular", "Dilated cardiomyopathy", "AD"),
    "TTR": ("Cardiovascular", "Hereditary transthyretin amyloidosis", "AD"),
    # Metabolic & Inborn Errors (5)
    "ATP7B": ("Metabolic", "Wilson disease", "AR"),
    "BTD": ("Metabolic", "Biotinidase deficiency", "AR"),
    "GAA": ("Metabolic", "Pompe disease (glycogen storage)", "AR"),
    "GLA": ("Metabolic", "Fabry disease", "XL"),
    "OTC": ("Metabolic", "Ornithine transcarbamylase deficiency", "XL"),
    # Miscellaneous (6)
    "CACNA1S": ("Miscellaneous", "Malignant hyperthermia", "AD"),
    "HFE": ("Miscellaneous", "Hereditary hemochromatosis", "AR"),
    "HNF1A": ("Miscellaneous", "MODY3 (monogenic diabetes)", "AD"),
    "RPE65": ("Eye / Sensory", "RPE65-related retinal dystrophy", "AR"),
    "RYR1": ("Miscellaneous", "Malignant hyperthermia", "AD"),
}
assert len(ACMG_SF_V32) == 81, f"Expected 81 ACMG genes, got {len(ACMG_SF_V32)}"

# ClinVar review status -> star rating
REVSTAT_STARS = {
    "practice_guideline": 4,
    "reviewed_by_expert_panel": 3,
    "criteria_provided,_multiple_submitters,_no_conflicts": 2,
    "criteria_provided,_single_submitter": 1,
    "criteria_provided,_conflicting_classifications": 1,
    "criteria_provided,_conflicting_interpretations": 1,
    "no_assertion_criteria_provided": 0,
    "no_classification_provided": 0,
    "no_interpretation_for_the_single_variant": 0,
    "no_classification_for_the_single_variant": 0,
    "no_classifications_from_unflagged_records": 0,
    "no_assertion_provided": 0,
}

HEX_ESCAPE_RE = re.compile(r"\\x([0-9a-fA-F]{2})")


def unescape_vcf(val: str) -> str:
    if not val:
        return ""
    val = HEX_ESCAPE_RE.sub(lambda m: chr(int(m.group(1), 16)), val)
    return val.replace("_", " ")


def clean_disease(clndn: str) -> str:
    if not clndn:
        return ""
    parts = [unescape_vcf(p).strip() for p in clndn.split("|")]
    ignore = {"not provided", "not specified", "see cases", ""}
    filtered = []
    seen = set()
    for p in parts:
        pl = p.lower()
        if pl not in ignore and pl not in seen:
            seen.add(pl)
            filtered.append(p)
    return " | ".join(filtered) if filtered else "Not specified"


def parse_gene(geneinfo: str) -> tuple[str, str]:
    """Return (primary_gene_symbol, all_gene_symbols_pipe_joined)."""
    if not geneinfo:
        return ("", "")
    genes = []
    for entry in geneinfo.split("|"):
        sym = entry.split(":")[0].strip()
        if sym and sym not in genes:
            genes.append(sym)
    return (genes[0] if genes else "", "|".join(genes))


def classify_mc(mc: str) -> tuple[str, str, bool]:
    """
    Parse ClinVar MC field into (primary_consequence, coding_class, is_coding).
    Coding priority order follows functional severity.
    """
    if not mc:
        return ("unknown", "unknown", False)
    terms = []
    for item in mc.split(","):
        parts = item.split("|")
        term = parts[-1].strip() if parts else ""
        if term and term not in terms:
            terms.append(term)
    tset = set(terms)

    priority = [
        ("nonsense", "LoF (nonsense)", True),
        ("frameshift_variant", "LoF (frameshift)", True),
        ("splice_donor_variant", "LoF (splice)", True),
        ("splice_acceptor_variant", "LoF (splice)", True),
        ("initiatior_codon_variant", "LoF (start_lost)", True),
        ("initiator_codon_variant", "LoF (start_lost)", True),
        ("stop_lost", "LoF (stop_lost)", True),
        ("missense_variant", "Missense", True),
        ("inframe_deletion", "Inframe indel", True),
        ("inframe_insertion", "Inframe indel", True),
        ("inframe_indel", "Inframe indel", True),
        ("synonymous_variant", "Synonymous", True),
        ("5_prime_UTR_variant", "UTR", False),
        ("3_prime_UTR_variant", "UTR", False),
        ("intron_variant", "Intronic", False),
        ("non-coding_transcript_variant", "Non-coding", False),
        ("genic_upstream_transcript_variant", "Upstream/Downstream", False),
        ("genic_downstream_transcript_variant", "Upstream/Downstream", False),
    ]
    for term, label, is_coding in priority:
        if term in tset:
            return (term, label, is_coding)
    return (terms[0] if terms else "other", "Other", False)


def classify_clnsig(clnsig: str) -> str:
    """Bucket raw CLNSIG into clean primary clinical categories."""
    if not clnsig:
        return "Other"
    # Primary assertion is before any '|' or ',' modifiers like drug_response/risk_factor
    primary = re.split(r"[|,]", clnsig)[0].strip()
    if primary in ("Pathogenic", "Likely_pathogenic", "Pathogenic/Likely_pathogenic"):
        return primary
    if "Conflicting" in clnsig:
        return "Conflicting"
    if primary in ("Benign", "Likely_benign", "Benign/Likely_benign"):
        return primary
    if primary == "Uncertain_significance":
        return "Uncertain_significance"
    if "Pathogenic" in clnsig and "Benign" not in clnsig and "Conflicting" not in clnsig:
        return "Pathogenic_other"
    return primary or "Other"


def get_stars(revstat: str) -> int:
    if not revstat:
        return 0
    if revstat in REVSTAT_STARS:
        return REVSTAT_STARS[revstat]
    r = revstat.lower()
    if "practice_guideline" in r:
        return 4
    if "reviewed_by_expert_panel" in r:
        return 3
    if "multiple_submitters,_no_conflicts" in r:
        return 2
    if "criteria_provided" in r:
        return 1
    return 0


def parse_info(info_str: str) -> dict[str, str]:
    d = {}
    for item in info_str.split(";"):
        if "=" in item:
            k, v = item.split("=", 1)
            d[k] = v
    return d


def load_clinvar_by_chrom() -> dict[str, dict[tuple[int, str, str], dict]]:
    """Load autosomal ClinVar variants grouped by chr1..chr22."""
    t0 = time.time()
    by_chrom: dict[str, dict[tuple[int, str, str], dict]] = defaultdict(dict)
    valid_chroms = {str(i) for i in range(1, 23)}
    total_rows = 0
    kept_rows = 0

    with gzip.open(CLINVAR_VCF, "rt", encoding="utf-8", errors="replace") as f:
        for line in f:
            if line.startswith("#"):
                continue
            total_rows += 1
            parts = line.rstrip("\n").split("\t")
            if len(parts) < 8:
                continue
            raw_chrom = parts[0].removeprefix("chr")
            if raw_chrom not in valid_chroms:
                continue
            pos = int(parts[1])
            vid = parts[2]
            ref = parts[3]
            alt_field = parts[4]
            if not alt_field or alt_field == "." or "<" in alt_field:
                continue

            info = parse_info(parts[7])
            clnsig = info.get("CLNSIG", "")
            clnsig_bucket = classify_clnsig(clnsig)
            revstat = info.get("CLNREVSTAT", "")
            stars = get_stars(revstat)
            gene, all_genes = parse_gene(info.get("GENEINFO", ""))
            disease = clean_disease(info.get("CLNDN", ""))
            mc_raw = info.get("MC", "")
            mc_term, coding_class, is_coding = classify_mc(mc_raw)
            rs_raw = info.get("RS", "")
            rsid = f"rs{rs_raw}" if rs_raw else ""
            allele_id = info.get("ALLELEID", "")
            clnvc = info.get("CLNVC", "")
            origin = info.get("ORIGIN", "")

            chrom_key = f"chr{raw_chrom}"
            for alt in alt_field.split(","):
                if not alt or alt == "." or "<" in alt:
                    continue
                by_chrom[chrom_key][(pos, ref, alt)] = {
                    "clinvar_id": vid,
                    "allele_id": allele_id,
                    "rsid": rsid,
                    "gene": gene,
                    "all_genes": all_genes,
                    "clnsig_raw": clnsig,
                    "clnsig_bucket": clnsig_bucket,
                    "stars": stars,
                    "revstat": revstat,
                    "disease": disease,
                    "mc_term": mc_term,
                    "coding_class": coding_class,
                    "is_coding": is_coding,
                    "clnvc": clnvc,
                    "origin": origin,
                }
                kept_rows += 1

    dt = time.time() - t0
    print(f"Loaded ClinVar: {total_rows:,} total VCF rows -> {kept_rows:,} autosomal variants in {dt:.1f}s")
    return by_chrom


def main():
    by_chrom = load_clinvar_by_chrom()

    all_out_path = OUT_DIR / "gi_clinvar_all_matched.tsv.gz"
    plp_out_path = OUT_DIR / "gi_clinvar_plp.csv"

    header = [
        "chrom", "pos", "ref", "alt", "gi_af",
        "carrier_freq", "hom_freq_hwe", "est_carriers_india", "one_in_n_carriers",
        "clinvar_id", "allele_id", "rsid", "gene", "all_genes",
        "clnsig_bucket", "clnsig_raw", "stars", "revstat",
        "disease", "mc_term", "coding_class", "is_coding", "clnvc", "origin",
        "is_acmg", "acmg_domain", "acmg_condition", "acmg_inheritance",
    ]

    total_gi_scanned = 0
    total_matched = 0
    plp_count = 0
    plp_2star_count = 0
    plp_2star_coding_count = 0
    acmg_plp_2star_count = 0

    sig_counts = Counter()
    plp_2star_coding_classes = Counter()
    plp_2star_genes = Counter()
    acmg_2star_genes = Counter()

    t_start = time.time()
    with gzip.open(all_out_path, "wt", encoding="utf-8", newline="") as f_all, \
         open(plp_out_path, "w", encoding="utf-8", newline="") as f_plp:
        w_all = csv.writer(f_all, delimiter="\t")
        w_plp = csv.writer(f_plp)
        w_all.writerow(header)
        w_plp.writerow(header)

        for ch_num in range(1, 23):
            chrom = f"chr{ch_num}"
            gi_file = GI_DIR / f"GI_9768_CBR-NIBMG_JointCall_AF_{chrom}.tsv"
            cv_map = by_chrom.get(chrom, {})
            ch_matched = 0
            ch_scanned = 0
            t_ch = time.time()

            with open(gi_file, "r", encoding="utf-8") as fg:
                for line in fg:
                    ch_scanned += 1
                    parts = line.rstrip("\n").split("\t")
                    pos = int(parts[1])
                    ref = parts[3]
                    alt = parts[4]
                    rec = cv_map.get((pos, ref, alt))
                    if rec is None:
                        continue

                    af = float(parts[5])
                    carrier_freq = 2.0 * af * (1.0 - af) + af * af  # 1 - (1-af)^2 = at least 1 copy
                    hom_freq = af * af
                    est_carriers = int(round(carrier_freq * INDIA_POPULATION))
                    one_in_n = int(round(1.0 / carrier_freq)) if carrier_freq > 0 else 0

                    # Check ACMG membership across all annotated genes
                    acmg_hit = None
                    for g in rec["all_genes"].split("|"):
                        if g in ACMG_SF_V32:
                            acmg_hit = (g, *ACMG_SF_V32[g])
                            break
                    is_acmg = acmg_hit is not None
                    acmg_domain = acmg_hit[1] if acmg_hit else ""
                    acmg_condition = acmg_hit[2] if acmg_hit else ""
                    acmg_inheritance = acmg_hit[3] if acmg_hit else ""

                    row = [
                        chrom, pos, ref, alt, f"{af:.8g}",
                        f"{carrier_freq:.8g}", f"{hom_freq:.8g}", est_carriers, one_in_n,
                        rec["clinvar_id"], rec["allele_id"], rec["rsid"], rec["gene"], rec["all_genes"],
                        rec["clnsig_bucket"], rec["clnsig_raw"], rec["stars"], rec["revstat"],
                        rec["disease"], rec["mc_term"], rec["coding_class"], int(rec["is_coding"]),
                        rec["clnvc"], rec["origin"],
                        int(is_acmg), acmg_domain, acmg_condition, acmg_inheritance,
                    ]
                    w_all.writerow(row)
                    ch_matched += 1
                    sig_counts[rec["clnsig_bucket"]] += 1

                    is_plp = rec["clnsig_bucket"] in (
                        "Pathogenic", "Likely_pathogenic", "Pathogenic/Likely_pathogenic"
                    )
                    if is_plp:
                        w_plp.writerow(row)
                        plp_count += 1
                        if rec["stars"] >= 2:
                            plp_2star_count += 1
                            if rec["is_coding"]:
                                plp_2star_coding_count += 1
                                plp_2star_coding_classes[rec["coding_class"]] += 1
                            if rec["gene"]:
                                plp_2star_genes[rec["gene"]] += 1
                            if is_acmg:
                                acmg_plp_2star_count += 1
                                acmg_2star_genes[acmg_hit[0]] += 1

            total_gi_scanned += ch_scanned
            total_matched += ch_matched
            # Free chromosome dict immediately
            by_chrom.pop(chrom, None)
            print(f"  {chrom:5s}: scanned {ch_scanned:10,} GI rows -> matched {ch_matched:7,} ClinVar ({time.time()-t_ch:.1f}s)")

    summary = {
        "total_gi_variants_scanned": total_gi_scanned,
        "total_clinvar_matched": total_matched,
        "clnsig_breakdown": dict(sig_counts.most_common()),
        "plp_all_stars": plp_count,
        "plp_2plus_stars": plp_2star_count,
        "plp_2plus_stars_coding": plp_2star_coding_count,
        "plp_2plus_stars_coding_classes": dict(plp_2star_coding_classes.most_common()),
        "acmg_plp_2plus_stars": acmg_plp_2star_count,
        "top_20_plp_2star_genes": plp_2star_genes.most_common(20),
        "acmg_2star_genes": acmg_2star_genes.most_common(),
        "elapsed_seconds": round(time.time() - t_start, 1),
    }
    summary_path = OUT_DIR / "summary_stats.json"
    with open(summary_path, "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)

    print("\n=== DONE ===")
    print(f"Scanned {total_gi_scanned:,} GI variants in {time.time()-t_start:.1f}s")
    print(f"Total ClinVar matched: {total_matched:,}")
    print(f"P/LP (all stars): {plp_count:,}")
    print(f"P/LP (>=2 stars): {plp_2star_count:,} (coding: {plp_2star_coding_count:,})")
    print(f"ACMG SF v3.2 P/LP (>=2 stars): {acmg_plp_2star_count:,} across {len(acmg_2star_genes)} genes")
    print(f"Outputs written to {OUT_DIR}")


if __name__ == "__main__":
    main()

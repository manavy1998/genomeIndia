#!/usr/bin/env python3
"""
Compute genome-wide ClinVar allele-frequency distributions across clinical classes
(Pathogenic, Likely Pathogenic, VUS, Conflicting, Benign/Likely Benign) from all
545,596 matched ClinVar variants in data/processed/gi_clinvar_all_matched.tsv.gz,
plus identify global VUS variants that are common in healthy Indians
(ACMG BS1 >= 1% AF and BA1 >= 5% AF reclassification candidates).

Outputs:
  - app/public/data/selection_vus.json
"""

import csv
import gzip
import json
import math
from collections import Counter, defaultdict
from pathlib import Path

BASE_DIR = Path("/Users/manavyadav/Documents/genomic/genomeIndia")
IN_GZ = BASE_DIR / "data" / "processed" / "gi_clinvar_all_matched.tsv.gz"
OUT_JSON = BASE_DIR / "app" / "public" / "data" / "selection_vus.json"

# 60 evenly spaced bins in log10(AF) from -4.5 (3.16e-5) to 0.0 (1.0)
LOG_MIN = -4.5
LOG_MAX = 0.0
N_BINS = 60
BIN_W = (LOG_MAX - LOG_MIN) / N_BINS

CLASS_ORDER = [
    "Pathogenic / LP",
    "Uncertain (VUS)",
    "Conflicting",
    "Benign / LB",
]


def map_class(bucket: str) -> str | None:
    if bucket in ("Pathogenic", "Likely_pathogenic", "Pathogenic/Likely_pathogenic"):
        return "Pathogenic / LP"
    if bucket == "Uncertain_significance":
        return "Uncertain (VUS)"
    if bucket == "Conflicting":
        return "Conflicting"
    if bucket in ("Benign", "Likely_benign", "Benign/Likely_benign"):
        return "Benign / LB"
    return None


def main():
    bins = {k: [0] * N_BINS for k in CLASS_ORDER}
    totals = Counter()
    coding_totals = Counter()
    gt_1pct = Counter()
    gt_5pct = Counter()
    singleton_counts = Counter()

    vus_ba1_5pct = []  # VUS with GI AF >= 0.05 (ACMG BA1 stand-alone benign threshold)
    vus_bs1_1pct_count = 0
    vus_ba1_5pct_count = 0
    vus_acmg_gt_1pct = []
    vus_top_genes_gt1 = Counter()

    with gzip.open(IN_GZ, "rt", encoding="utf-8") as f:
        reader = csv.DictReader(f, delimiter="\t")
        for row in reader:
            cls = map_class(row["clnsig_bucket"])
            if cls is None:
                continue
            af = float(row["gi_af"])
            if af <= 0:
                continue
            totals[cls] += 1
            if row["is_coding"] == "1":
                coding_totals[cls] += 1
            if af <= 0.00006:
                singleton_counts[cls] += 1
            if af >= 0.01:
                gt_1pct[cls] += 1
            if af >= 0.05:
                gt_5pct[cls] += 1

            log_af = math.log10(af)
            idx = int((log_af - LOG_MIN) / BIN_W)
            idx = max(0, min(N_BINS - 1, idx))
            bins[cls][idx] += 1

            if cls == "Uncertain (VUS)" and af >= 0.01:
                vus_bs1_1pct_count += 1
                gene = row["gene"]
                if gene:
                    vus_top_genes_gt1[gene] += 1
                is_acmg = row["is_acmg"] == "1"
                rec = {
                    "c": row["chrom"],
                    "p": int(row["pos"]),
                    "r": row["ref"],
                    "a": row["alt"],
                    "af": round(af, 5),
                    "g": gene,
                    "rs": row["rsid"].split("|")[0] if row["rsid"] else "",
                    "cv": row["clinvar_id"],
                    "mc": row["coding_class"],
                    "dis": row["disease"].split("|")[0][:70],
                    "acmg": int(is_acmg),
                }
                if af >= 0.05:
                    vus_ba1_5pct_count += 1
                    vus_ba1_5pct.append(rec)
                if is_acmg:
                    vus_acmg_gt_1pct.append(rec)

    vus_ba1_5pct.sort(key=lambda x: x["af"], reverse=True)
    vus_acmg_gt_1pct.sort(key=lambda x: x["af"], reverse=True)

    # Convert counts to smoothed normalized density curves (Gaussian kernel sigma=1.2 bins)
    bin_centers = [round(LOG_MIN + (i + 0.5) * BIN_W, 4) for i in range(N_BINS)]
    densities = {}
    for cls in CLASS_ORDER:
        raw = bins[cls]
        n = max(1, totals[cls])
        # Proportion per bin
        props = [c / n for c in raw]
        # Light Gaussian smoothing for crisp KDE curves
        smoothed = []
        sigma = 1.15
        for i in range(N_BINS):
            w_sum = 0.0
            v_sum = 0.0
            for j in range(max(0, i - 4), min(N_BINS, i + 5)):
                w = math.exp(-0.5 * ((i - j) / sigma) ** 2)
                w_sum += w
                v_sum += w * props[j]
            smoothed.append(round(v_sum / w_sum, 6))
        densities[cls] = {
            "total": totals[cls],
            "coding": coding_totals[cls],
            "singletons": singleton_counts[cls],
            "gt_1pct": gt_1pct[cls],
            "gt_5pct": gt_5pct[cls],
            "pct_gt_1pct": round(gt_1pct[cls] / n * 100, 2),
            "pct_gt_5pct": round(gt_5pct[cls] / n * 100, 2),
            "counts": raw,
            "density": smoothed,
        }

    payload = {
        "log_min": LOG_MIN,
        "log_max": LOG_MAX,
        "n_bins": N_BINS,
        "bin_centers": bin_centers,
        "classes": densities,
        "vus_reclassification": {
            "total_vus": totals["Uncertain (VUS)"],
            "bs1_gt_1pct_count": vus_bs1_1pct_count,
            "ba1_gt_5pct_count": vus_ba1_5pct_count,
            "acmg_vus_gt_1pct_count": len(vus_acmg_gt_1pct),
            "top_genes_gt_1pct": vus_top_genes_gt1.most_common(12),
            "top_ba1_examples": vus_ba1_5pct[:20],
            "top_acmg_vus_examples": vus_acmg_gt_1pct[:15],
        },
    }

    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(payload, f, separators=(",", ":"))

    print(f"Wrote {OUT_JSON} ({OUT_JSON.stat().st_size / 1024:.1f} KB)")
    for cls in CLASS_ORDER:
        d = densities[cls]
        print(
            f"  {cls:18s}: total={d['total']:7,} | >=1% AF: {d['gt_1pct']:6,} ({d['pct_gt_1pct']:5.2f}%) "
            f"| >=5% AF: {d['gt_5pct']:6,} ({d['pct_gt_5pct']:5.2f}%)"
        )
    print(f"\nIndian VUS Reclassification Candidates:")
    print(f"  VUS >= 1% AF (BS1): {vus_bs1_1pct_count:,}")
    print(f"  VUS >= 5% AF (BA1): {vus_ba1_5pct_count:,}")
    print(f"  ACMG gene VUS >= 1% AF: {len(vus_acmg_gt_1pct):,}")


if __name__ == "__main__":
    main()

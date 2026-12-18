#!/usr/bin/env python3
"""Quick CLI summary of GenomeIndia x ClinVar pathogenic & ACMG findings."""
import json
from pathlib import Path
import pandas as pd

BASE = Path("/Users/manavyadav/Documents/genomic/genomeIndia/data/processed")
df = pd.read_csv(BASE / "gi_clinvar_plp.csv")
with open(BASE / "summary_stats.json") as f:
    stats = json.load(f)

print("=== OVERALL MATCH SUMMARY ===")
print(f"GI autosomal variants scanned : {stats['total_gi_variants_scanned']:,}")
print(f"Total ClinVar matched         : {stats['total_clinvar_matched']:,}")
for k, v in list(stats["clnsig_breakdown"].items())[:8]:
    print(f"  {k:32s}: {v:,}")

hq = df[df["stars"] >= 2].copy()
print(f"\nHigh-confidence P/LP (>=2*): {len(hq):,} variants across {hq['gene'].nunique():,} genes (coding: {int(hq['is_coding'].sum()):,})")

print("\n--- Coding Consequence Breakdown (>=2* P/LP) ---")
for k, v in hq["coding_class"].value_counts().items():
    print(f"  {k:22s}: {v:5,} ({v/len(hq)*100:5.1f}%)")

print("\n--- TOP 25 HIGHEST-AF HIGH-CONFIDENCE (>=2*) P/LP VARIANTS ---")
for _, r in hq.sort_values("gi_af", ascending=False).head(25).iterrows():
    dis = str(r["disease"])[:62]
    acmg = "[ACMG]" if r["is_acmg"] else ""
    gene = str(r["gene"])
    rsid = str(r["rsid"]) if pd.notna(r["rsid"]) else "-"
    print(
        f"  {gene:10s} {rsid:12s} AF={r['gi_af']:.5f} "
        f"(1 in {int(r['one_in_n_carriers']):>5,}, {r['est_carriers_india']/1e6:6.2f}M) "
        f"{int(r['stars'])}* {str(r['coding_class']):16s} {acmg:6s} | {dis}"
    )

print("\n--- TOP 20 GENES BY AGGREGATE CARRIER RATE (>=2* P/LP) ---")
g = (
    hq.groupby("gene")
    .agg(
        n_variants=("gi_af", "count"),
        sum_af=("gi_af", "sum"),
        max_af=("gi_af", "max"),
        is_acmg=("is_acmg", "max"),
        top_disease=("disease", lambda s: str(s.iloc[0])[:55]),
    )
    .reset_index()
)
g["carrier_pct"] = (1.0 - (1.0 - g["sum_af"].clip(upper=0.99)) ** 2) * 100
g = g.sort_values("sum_af", ascending=False)
for _, r in g.head(20).iterrows():
    acmg = "[ACMG]" if r["is_acmg"] else ""
    print(
        f"  {r['gene']:10s} n={int(r['n_variants']):3d} sumAF={r['sum_af']:.5f} "
        f"(~{r['carrier_pct']:5.2f}% / {r['carrier_pct']/100*1450:6.1f}M) {acmg:6s} | {r['top_disease']}"
    )

print("\n--- ALL ACMG SF v3.2 GENES WITH >=2* P/LP VARIANTS ---")
acmg_df = hq[hq["is_acmg"] == 1]
ag = (
    acmg_df.groupby(["gene", "acmg_domain", "acmg_inheritance", "acmg_condition"])
    .agg(n_variants=("gi_af", "count"), sum_af=("gi_af", "sum"), max_af=("gi_af", "max"))
    .reset_index()
    .sort_values("sum_af", ascending=False)
)
for _, r in ag.iterrows():
    cf = 1.0 - (1.0 - min(r["sum_af"], 0.99)) ** 2
    one_in = int(round(1.0 / cf)) if cf > 0 else 0
    print(
        f"  {r['gene']:8s} [{r['acmg_domain']:14s}|{r['acmg_inheritance']:2s}] "
        f"n={int(r['n_variants']):2d} sumAF={r['sum_af']:.5f} "
        f"(1 in {one_in:>6,}, {cf*1450:6.2f}M) | {r['acmg_condition']}"
    )

#!/usr/bin/env python3
"""
Biotech Google Lab — Local Python Scientific Compute Engine
Provides optional local integration with:
  - Google DeepMind `alphagenome` SDK v2 + Atlas AVI
  - `rdkit` physicochemical & ADMET descriptors
  - `biopython` & `google-genai` diagnostics
Never logs or prints API key values.
"""

import argparse
import json
import os
import sys


def check_env():
    pkgs = {}
    for mod, label in [
        ("alphagenome", "alphagenome"),
        ("rdkit", "rdkit"),
        ("Bio", "biopython"),
        ("google.genai", "google-genai"),
        ("numpy", "numpy"),
        ("scipy", "scipy"),
        ("pandas", "pandas"),
    ]:
        try:
            __import__(mod)
            pkgs[label] = True
        except Exception:
            pkgs[label] = False
    print(json.dumps({"ok": True, "python": sys.version.split()[0], "packages": pkgs}))


def compute_rdkit(smiles: str):
    try:
        from rdkit import Chem
        from rdkit.Chem import Descriptors, QED, Lipinski, rdMolDescriptors

        mol = Chem.MolFromSmiles(smiles)
        if mol is None:
            print(json.dumps({"ok": False, "error": "Invalid SMILES string"}))
            return

        mw = float(Descriptors.MolWt(mol))
        logp = float(Descriptors.MolLogP(mol))
        tpsa = float(rdMolDescriptors.CalcTPSA(mol))
        hbd = int(Lipinski.NumHDonors(mol))
        hba = int(Lipinski.NumHAcceptors(mol))
        rot = int(Lipinski.NumRotatableBonds(mol))
        qed = float(QED.qed(mol))
        violations = int(mw > 500) + int(logp > 5) + int(hbd > 5) + int(hba > 10)
        bbb = bool(tpsa < 90 and mw < 450 and logp > 0 and logp < 5)

        print(
            json.dumps(
                {
                    "ok": True,
                    "molecularWeight": round(mw, 2),
                    "xLogP": round(logp, 2),
                    "tpsa": round(tpsa, 2),
                    "hBondDonors": hbd,
                    "hBondAcceptors": hba,
                    "rotatableBonds": rot,
                    "qedScore": round(qed, 3),
                    "lipinskiViolations": violations,
                    "bbbPermeable": bbb,
                    "formula": rdMolDescriptors.CalcMolFormula(mol),
                }
            )
        )
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}))


def run_alphagenome(variant_str: str, condition: str):
    api_key = os.environ.get("ALPHAGENOME_API_KEY", "").strip()
    if not api_key:
        print(json.dumps({"ok": False, "error": "ALPHAGENOME_API_KEY not configured"}))
        return

    try:
        from alphagenome.data import genome
        from alphagenome.models.v2 import dna_client, variant_scorers

        client = dna_client.create(api_key, timeout=40)
        variant = genome.Variant.from_str(variant_str)
        interval = variant.reference_interval.resize(dna_client.SEQUENCE_LENGTH_100KB)

        scorers = [
            variant_scorers.RECOMMENDED_VARIANT_SCORERS[k]
            for k in ("RNA_SEQ", "ATAC", "DNASE", "SPLICE_SITES", "SPLICE_SITE_USAGE")
            if k in variant_scorers.RECOMMENDED_VARIANT_SCORERS
        ]
        scores = client.score_variant(
            interval=interval,
            variant=variant,
            condition=condition or "UBERON:0000178_CL:0001054",
            variant_scorers=scorers,
        )
        df = variant_scorers.tidy_scores(scores, stringify_objects=True)
        modalities = []
        if not df.empty and "output_type" in df.columns and "raw_score" in df.columns:
            grouped = df.groupby("output_type")["raw_score"].apply(lambda s: float(s.abs().max()))
            for name, val in grouped.items():
                modalities.append({"name": str(name), "score": round(val, 4), "direction": "unsigned"})

        print(
            json.dumps(
                {
                    "ok": True,
                    "variant": variant_str,
                    "condition": condition,
                    "modalities": modalities,
                    "rowCount": int(len(df)),
                }
            )
        )
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}))


def main():
    parser = argparse.ArgumentParser(description="Biotech Google Lab Python Engine")
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--rdkit-smiles", type=str)
    parser.add_argument("--alphagenome-variant", type=str)
    parser.add_argument("--condition", type=str, default="UBERON:0000178_CL:0001054")
    args = parser.parse_args()

    if args.check:
        check_env()
    elif args.rdkit_smiles:
        compute_rdkit(args.rdkit_smiles)
    elif args.alphagenome_variant:
        run_alphagenome(args.alphagenome_variant, args.condition)
    else:
        check_env()


if __name__ == "__main__":
    main()

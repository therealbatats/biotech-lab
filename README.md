# Biotech Lab

An Apple Liquid Glass inspired macOS desktop workstation and interactive scientific interface for Google DeepMind and open computational biology engines.

> **Open-Source Interface Edition (v2.3.1)**: This public repository contains the complete macOS desktop & web UI, unified machined Liquid Glass design system, interactive 3D/2D scientific visualizers, macOS `.app` packager, and plug-and-play API connector layer ready to connect to your own endpoints and keys. Zero personal data, API keys, or private configurations are bundled.

---

## Visual & Scientific Workbenches

| Index | Module | Visualizers & Capabilities |
| :--- | :--- | :--- |
| `00` | **Overview** | 2x2 architectural crosshair hero with live 3D WebGL molecular stage, obsidian engine index, scroll-scrubbed thesis, interactive DNA/ASCII optical glass lens, and editorial footer |
| `01` | **AlphaFold 2 / DB** | UniProtKB live search, interactive 3Dmol.js WebGL protein viewer (pLDDT / Spectrum / Chain / Surface), high-DPI PAE heatmap canvas, rigid domain segmentation, per-residue pLDDT track |
| `02` | **AlphaFold 3** | Dialect v4 `fold_input.json` complex composer (proteins, PTMs, DNA, RNA, ligands, covalent bonds), 1-based residue validator, local `.cif`/`.pdb` & `summary_confidences.json` dropzone, RCSB complex viewer, Cloud Run L4 / Cloud Batch estimator |
| `03` | **AlphaMissense** | Zoomable 20xL saturation mutagenesis Canvas heatmap synced with 3D structural pathogenicity mapping, hotspot locator (`R175H`, `V600E`, `G12D`), CSV export |
| `04` | **AlphaGenome** | Synchronized multi-track SVG genomic signal browser (`RNA-seq`, `ATAC-seq`, `DNase-seq`, `Splice Site Usage`), Sashimi splice junction arcs, GENCODE exon gene model, AVI feature attribution chart, AlphaGenome Atlas deep-links |
| `05` | **AlphaProteo & Foldseek** | Interactive 3D target hotspot picker for de novo binder spec generation, Foldseek 3Di structural homology search (`afdb-swissprot`, `pdb100`, `afdb50`, `cath50`), interactive STRING human PPI network |
| `06` | **TxGemma & Chemistry** | PubChem 2D depiction + 3D SDF conformer viewer, 6-axis ADMET & Lipinski radar chart, ChEMBL log-scale IC50/Ki potency bars, Open Targets Platform GraphQL disease evidence matrix, TxGemma / MedGemma / Gemini synthesis console |
| `07` | **DeepVariant & Literature** | VCF drag-and-drop & paste parser, Ensembl VEP & ClinVar annotation, QUAL vs VAF scatter plot, Ti/Tv substitution spectrum, Europe PMC scientific literature explorer with BibTeX export |

---

## Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Run in development mode (Web UI + Local Connector Bridge)
```bash
npm run dev
```
Open `http://127.0.0.1:5173` (or run `npm run start:electron` for the native macOS Electron window).

### 3. Connect APIs in One Click
This public repository launches in **Public Interface Mode** with curated preview datasets so every 3D/2D visualizer is immediately interactive.

To connect live endpoints:
1. Click **Connect APIs** in the top bar.
2. Toggle **Open Scientific APIs** ON to enable public endpoints immediately (AlphaFold DB EBI, AlphaMissense CSVs, UniProt, RCSB PDB, Foldseek, Ensembl REST/VEP, Open Targets, PubChem, ChEMBL, STRING, Europe PMC).
3. Optionally enter your own keys in the drawer (stored locally in `~/Library/Application Support/Biotech Lab/vault/credentials.json` with `0600` permissions, never committed to Git) or copy `.env.example` to `.env`:
   - `ALPHAGENOME_API_KEY`: [Google DeepMind AlphaGenome API](https://alphagenome.google/api)
   - `GEMINI_API_KEY`: [Google AI Studio](https://ai.google.dev/)
   - `HF_TOKEN`: Hugging Face Inference (`google/txgemma-9b-predict`, `google/medgemma-4b-it`)
   - `GCP_PROJECT_ID` & `GCP_BUCKET`: AlphaFold 3 Cloud Batch / Cloud Run L4 bridge
   - `OLLAMA_URL`: Optional local Ollama server

### 4. Optional Python Scientific Engine
For live AlphaGenome SDK v2 scoring and RDKit QED/ADMET descriptors:
```bash
python3 -m venv .venv
.venv/bin/pip install alphagenome rdkit biopython google-genai numpy pandas scipy httpx python-dotenv
```

### 5. Build the Native macOS `.app` Bundle
```bash
npm run build:mac
```
This builds a local ad-hoc signed macOS application bundle at:
```text
dist-mac/Biotech Lab.app
```

---

## Research Notice

Computational outputs from AlphaFold 2/3, AlphaMissense, AlphaGenome, TxGemma, MedGemma, Foldseek, Open Targets, and PubChem are strictly for non-commercial computational research and do not constitute clinical diagnosis or medical advice.

## License

Built by Ali Ahmed Fadel. MIT License. Copyright (c) 2026 Ali Ahmed Fadel. All rights reserved to Ali Ahmed Fadel. See [LICENSE](LICENSE).

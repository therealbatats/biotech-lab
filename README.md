# Biotech Google Lab

An Apple Liquid Glass inspired macOS desktop application and visual scientific workbench for Google DeepMind and open computational biology engines.

> **Open-Source Interface Edition**: This public repository contains the complete desktop & web UI, interactive 3D/2D scientific visualizers, macOS `.app` packager, and plug-and-play API connector layer — ready to be connected to your own endpoints and API keys. No personal data, credentials, or private configurations are included.

---

## Visual & Scientific Modules

| Index | Module | Visualizers & Capabilities |
| :--- | :--- | :--- |
| `00` | **Overview** | Architectural 2x2 crosshair hero, live 3D WebGL molecular stage, module matrix, and connection telemetry |
| `01` | **AlphaFold 2 / DB** | UniProt search, interactive 3Dmol.js WebGL protein viewer (pLDDT / Spectrum / Chain / Surface), high-DPI PAE heatmap canvas, rigid domain segmentation, per-residue pLDDT track |
| `02` | **AlphaFold 3** | Schema v4 `fold_input.json` complex composer (proteins, PTMs, DNA, RNA, ligands, bonds), 1-based residue validator, local `.cif`/`.pdb` & `summary_confidences.json` dropzone, RCSB complex viewer, GCP Cloud Run L4 / Cloud Batch cost estimator |
| `03` | **AlphaMissense** | Zoomable 20xL saturation mutagenesis Canvas heatmap synced with 3D structural pathogenicity painting, hotspot search (`R175H`, `V600E`, `G12D`), CSV export |
| `04` | **AlphaGenome** | Synchronized multi-track SVG genomic signal browser (`RNA-seq`, `ATAC-seq`, `DNase-seq`, `Splice Site Usage`), Sashimi splice junction arcs, GENCODE exon gene model, AVI feature attribution chart, AlphaGenome Atlas deep-links |
| `05` | **AlphaProteo & Foldseek** | Interactive 3D target hotspot picker for de novo binder spec generation, Foldseek 3Di structural homology search (`afdb-swissprot`, `pdb100`, `afdb50`, `cath50`), interactive STRING human PPI network |
| `06` | **TxGemma & Chemistry** | PubChem 2D structure + 3D SDF conformer viewer, 6-axis ADMET & Lipinski radar chart, ChEMBL log-scale IC50/Ki potency bars, Open Targets Platform GraphQL disease evidence matrix, TxGemma / MedGemma / Gemini synthesis console |
| `07` | **DeepVariant & Literature** | VCF drag-and-drop & paste parser, Ensembl VEP & ClinVar annotation, QUAL vs VAF scatter plot, Ti/Tv substitution spectrum, Europe PMC scientific literature explorer with BibTeX export |

---

## Quick Start (Interface + Connect Your APIs)

### 1. Install dependencies
```bash
npm install
```

### 2. Run in development mode (Web UI + Local Connector Bridge)
```bash
npm run dev
```
Open `http://127.0.0.1:5173` (or run `npm run start:electron` for the native macOS Electron window).

### 3. Connect APIs in one click
The public repository launches cleanly in **Public Interface Mode** with curated scientific preview snapshots so you can explore every 3D/2D visualizer immediately.

To go live:
1. Click **Connections** in the top bar.
2. Toggle **Open Scientific APIs** ON to immediately connect free public endpoints (AlphaFold DB EBI, AlphaMissense CSVs, UniProt, RCSB PDB, Foldseek, Ensembl REST/VEP, Open Targets, PubChem, ChEMBL, STRING, Europe PMC).
3. Optionally enter your own keys in the drawer (saved locally in `~/Library/Application Support/Biotech Google Lab/vault/credentials.json` with `0600` permissions — never committed to Git) or copy `.env.example` to `.env`:
   - `ALPHAGENOME_API_KEY` — [Google DeepMind AlphaGenome API](https://alphagenome.google/api)
   - `GEMINI_API_KEY` — [Google AI Studio](https://ai.google.dev/)
   - `HF_TOKEN` — Hugging Face Inference (`google/txgemma-9b-predict`, `google/medgemma-4b-it`)
   - `GCP_PROJECT_ID` & `GCP_BUCKET` — AlphaFold 3 Cloud Batch / Cloud Run L4 bridge
   - `OLLAMA_URL` — Optional local Ollama model server

### 4. Optional Python Scientific SDK Engine
For live AlphaGenome SDK v2 scoring and RDKit QED/ADMET descriptors:
```bash
python3 -m venv .venv
.venv/bin/pip install alphagenome rdkit biopython google-genai numpy pandas scipy httpx python-dotenv
```

### 5. Build the Native macOS `.app` Bundle
```bash
npm run build:mac
```
This packages a local ad-hoc signed macOS application bundle at:
```text
dist-mac/Biotech Google Lab.app
```

---

## Security & Research Notice

- **Zero Bundled Secrets**: Credentials entered in the desktop Connections Drawer are stored strictly outside the repository in your OS user data directory (`0600`).
- **Research Use Only**: Outputs from AlphaFold 3, AlphaMissense, AlphaGenome, TxGemma, and MedGemma are intended strictly for non-commercial computational biology research and are not medical advice or clinical diagnoses. Please review the respective terms of use for each external model or database you connect.

## License

MIT — see [LICENSE](LICENSE).

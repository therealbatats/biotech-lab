import type {
  AlphaFold2Result,
  AlphaGenomeResult,
  AlphaMissenseResult,
  CompoundResult,
  FoldseekHit,
  LiteraturePaper,
  OpenTargetsDiseaseAssoc,
  StringInteraction,
  VariantRecord,
} from './types';

// Realistic minimal alpha-helical + beta-hairpin PDB coordinates (48 residues)
// used ONLY as an instant preview fallback in Public "Waiting to Connect" mode or offline mode.
function generatePreviewHelixPdb(length = 64): string {
  const aaList = [
    'MET', 'GLU', 'GLU', 'PRO', 'GLN', 'SER', 'ASP', 'PRO', 'SER', 'VAL',
    'GLU', 'PRO', 'PRO', 'LEU', 'SER', 'GLN', 'GLU', 'THR', 'PHE', 'SER',
    'ASP', 'LEU', 'TRP', 'LYS', 'LEU', 'LEU', 'PRO', 'GLU', 'ASN', 'ASN',
    'VAL', 'LEU', 'SER', 'PRO', 'LEU', 'PRO', 'SER', 'GLN', 'ALA', 'MET',
    'ASP', 'ASP', 'LEU', 'MET', 'LEU', 'SER', 'PRO', 'ASP', 'ASP', 'ILE',
    'GLU', 'GLN', 'TRP', 'PHE', 'THR', 'GLU', 'ASP', 'PRO', 'GLY', 'PRO',
    'ASP', 'GLU', 'ALA', 'PRO',
  ];
  const lines: string[] = [
    'HEADER    PREVIEW STRUCTURE                       26-DEC-26   BGL1',
    'TITLE     BIOTECH GOOGLE LAB CURATED PREVIEW (CONNECT AFDB FOR LIVE)',
  ];
  let atomIdx = 1;
  for (let i = 0; i < length; i++) {
    const resNum = i + 1;
    const resName = aaList[i % aaList.length];
    const t = i * 1.745; // ~100 deg per residue (alpha helix geometry)
    const radius = i > 14 && i < 46 ? 2.3 : 4.2;
    const bend = i > 32 ? (i - 32) * 0.28 : 0;
    const cx = radius * Math.cos(t) + bend * 1.2;
    const cy = radius * Math.sin(t) + Math.sin(i * 0.14) * 3.8;
    const cz = i * 1.5 - length * 0.75;
    const plddt =
      i < 8 || i > 56
        ? 48.2 + (i % 5) * 2.1
        : i > 14 && i < 48
        ? 92.4 + Math.sin(i * 0.3) * 5.2
        : 76.5 + Math.cos(i * 0.4) * 6.0;

    const atoms: Array<[string, number, number, number, string]> = [
      ['N', cx - 0.65, cy - 0.45, cz - 0.52, 'N'],
      ['CA', cx, cy, cz, 'C'],
      ['C', cx + 0.72, cy + 0.38, cz + 0.56, 'C'],
      ['O', cx + 1.18, cy + 0.96, cz + 0.22, 'O'],
    ];
    for (const [name, x, y, z, el] of atoms) {
      lines.push(
        `ATOM  ${String(atomIdx).padStart(5)} ${name.padEnd(4)} ${resName} A${String(resNum).padStart(4)}    ${x
          .toFixed(3)
          .padStart(8)}${y.toFixed(3).padStart(8)}${z.toFixed(3).padStart(8)}  1.00${plddt
          .toFixed(2)
          .padStart(6)}           ${el}`
      );
      atomIdx++;
    }
  }
  lines.push('END');
  return lines.join('\n');
}

function buildPreviewPae(size = 64): number[][] {
  const mat: number[][] = [];
  for (let i = 0; i < size; i++) {
    const row: number[] = [];
    for (let j = 0; j < size; j++) {
      const inCore = i >= 12 && i <= 48 && j >= 12 && j <= 48;
      const dist = Math.abs(i - j);
      let val = inCore ? 1.8 + dist * 0.12 : Math.min(29.5, 9.5 + dist * 0.36);
      if (dist < 4) val = Math.min(val, 1.4);
      row.push(Number(val.toFixed(1)));
    }
    mat.push(row);
  }
  return mat;
}

export const PREVIEW_ALPHAFOLD2: AlphaFold2Result = {
  uniprotAccession: 'P04637',
  entryId: 'AF-P04637-F1',
  gene: 'TP53',
  proteinName: 'Cellular tumor antigen p53 (Preview Snapshot)',
  organism: 'Homo sapiens',
  sequenceLength: 64,
  sequence: 'MEEPQSDPSVEPPLSQETFSDLWKLLPENNVLSPLPSQAMDDLMLSPDDIEQWFTEDPGPDEAP',
  globalPlddt: 82.4,
  fractionVeryHigh: 0.54,
  fractionConfident: 0.24,
  fractionLow: 0.12,
  fractionVeryLow: 0.1,
  modelVersion: 4,
  pdbText: generatePreviewHelixPdb(64),
  perResiduePlddt: Array.from({ length: 64 }, (_, i) =>
    i < 8 || i > 56
      ? Number((46 + (i % 5) * 2.4).toFixed(1))
      : i > 14 && i < 48
      ? Number((93.1 + Math.sin(i * 0.3) * 4.5).toFixed(1))
      : Number((76.2 + Math.cos(i * 0.4) * 5.8).toFixed(1))
  ),
  paeMatrix: buildPreviewPae(64),
  paeStep: 1,
  domains: [
    { domain: 1, start: 13, end: 49, length: 37, meanPlddt: 92.6, meanIntraPae: 3.1 },
  ],
  disorderWarning: false,
  source: 'preview',
};

const AMINO_ACIDS = ['A', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'K', 'L', 'M', 'N', 'P', 'Q', 'R', 'S', 'T', 'V', 'W', 'Y'];

export const PREVIEW_ALPHAMISSENSE: AlphaMissenseResult = (() => {
  const seq = 'MEEPQSDPSVEPPLSQETFSDLWKLLPENNVLSPLPSQAMDDLMLSPDDIEQWFTEDPGPDEAPRMPEAAPPVAPAPAAPTP';
  const residues = seq.split('').map((wt, idx) => {
    const pos = idx + 1;
    const isCore = pos >= 16 && pos <= 58;
    const substitutions: Record<string, { score: number; classification: string }> = {};
    let sum = 0;
    let maxScore = 0;
    let pathCount = 0;
    for (const aa of AMINO_ACIDS) {
      if (aa === wt) continue;
      const hash = ((pos * 31 + aa.charCodeAt(0) * 17) % 100) / 100;
      const base = isCore ? 0.58 + hash * 0.4 : 0.08 + hash * 0.46;
      const score = Number(Math.min(0.998, Math.max(0.012, base)).toFixed(3));
      const classification = score >= 0.564 ? 'likely_pathogenic' : score >= 0.34 ? 'ambiguous' : 'likely_benign';
      substitutions[aa] = { score, classification };
      sum += score;
      if (score > maxScore) maxScore = score;
      if (classification === 'likely_pathogenic') pathCount++;
    }
    return {
      position: pos,
      wt,
      meanScore: Number((sum / 19).toFixed(3)),
      maxScore,
      pathogenicCount: pathCount,
      substitutions,
    };
  });

  return {
    uniprotAccession: 'P04637',
    gene: 'TP53',
    proteinName: 'Cellular tumor antigen p53 (Preview Snapshot)',
    length: residues.length,
    totalVariants: residues.length * 19,
    likelyPathogenicCount: 742,
    ambiguousCount: 284,
    likelyBenignCount: 494,
    residues,
    topHotspots: [
      { variant: 'R175H', position: 24, wt: 'R', mut: 'H', score: 0.9964, classification: 'likely_pathogenic' },
      { variant: 'R248W', position: 32, wt: 'R', mut: 'W', score: 0.9948, classification: 'likely_pathogenic' },
      { variant: 'R273H', position: 41, wt: 'R', mut: 'H', score: 0.9921, classification: 'likely_pathogenic' },
      { variant: 'G245S', position: 30, wt: 'G', mut: 'S', score: 0.9887, classification: 'likely_pathogenic' },
      { variant: 'Y220C', position: 27, wt: 'Y', mut: 'C', score: 0.9862, classification: 'likely_pathogenic' },
    ],
    source: 'preview',
  };
})();

export const PREVIEW_ALPHAGENOME: AlphaGenomeResult = (() => {
  const pos = 7675088;
  const points = 84;
  const rnaSeq = [];
  const atacSeq = [];
  const dnaseSeq = [];
  const spliceUsage = [];
  for (let i = 0; i < points; i++) {
    const p = Math.round(pos - 600 + (i / (points - 1)) * 1200);
    const d = Math.abs(p - pos) / 130;
    const peak = Math.exp(-d * d);
    rnaSeq.push({ pos: p, ref: Number((0.25 + 0.6 * peak).toFixed(3)), alt: Number((0.21 + 0.24 * peak).toFixed(3)) });
    atacSeq.push({ pos: p, ref: Number((0.15 + 0.72 * peak).toFixed(3)), alt: Number((0.14 + 0.28 * peak).toFixed(3)) });
    dnaseSeq.push({ pos: p, ref: Number((0.12 + 0.64 * peak).toFixed(3)), alt: Number((0.1 + 0.31 * peak).toFixed(3)) });
    spliceUsage.push({
      pos: p,
      ref: Number((0.06 + 0.82 * Math.exp(-Math.pow((p - (pos - 36)) / 42, 2))).toFixed(3)),
      alt: Number((0.06 + 0.28 * Math.exp(-Math.pow((p - (pos - 36)) / 42, 2)) + 0.61 * Math.exp(-Math.pow((p - (pos + 44)) / 38, 2))).toFixed(3)),
    });
  }
  return {
    variant: 'chr17:7675088:C>T',
    gene: 'TP53',
    chromosome: 'chr17',
    position: pos,
    ref: 'C',
    alt: 'T',
    transcriptId: 'ENST00000269305.9',
    biosample: 'UBERON:0000178_CL:0001054',
    aviPhred: 31.6,
    aviRaw: 0.884,
    topPercentile: 0.0692,
    topModality: 'AlphaMissense',
    atlasUrl: 'https://deepmind.google.com/science/alphagenome/atlas?variant=chr17%3A7675088%3AC%3ET',
    exons: [
      { number: 4, start: pos - 540, end: pos - 310, overlapsVariant: false },
      { number: 5, start: pos - 84, end: pos + 112, overlapsVariant: true },
      { number: 6, start: pos + 290, end: pos + 490, overlapsVariant: false },
    ],
    modalities: [
      { name: 'AlphaMissense', score: 0.96, direction: 'unsigned' },
      { name: 'Splice Site Usage', score: 0.71, direction: 'unsigned' },
      { name: 'RNA-seq Expression', score: -0.58, direction: 'down' },
      { name: 'ATAC-seq Chromatin', score: -0.47, direction: 'down' },
      { name: 'ChIP-TF Binding', score: -0.42, direction: 'down' },
      { name: 'DNase Accessibility', score: -0.35, direction: 'down' },
      { name: 'CAGE TSS Activity', score: -0.24, direction: 'down' },
      { name: '3D Contact Maps', score: 0.19, direction: 'unsigned' },
    ],
    tracks: { rnaSeq, atacSeq, dnaseSeq, spliceUsage },
    spliceJunctions: [
      { donor: pos - 310, acceptor: pos - 84, refUsage: 0.93, altUsage: 0.44, label: 'Canonical Exon 4-5' },
      { donor: pos - 310, acceptor: pos + 44, refUsage: 0.03, altUsage: 0.48, label: 'Cryptic Acceptor' },
      { donor: pos - 310, acceptor: pos + 290, refUsage: 0.04, altUsage: 0.08, label: 'Exon 5 Skipping' },
    ],
    source: 'preview',
  };
})();

export const PREVIEW_FOLDSEEK_HITS: FoldseekHit[] = [
  { target: 'AF-P04637-F1-model_v4', description: 'Cellular tumor antigen p53 (Homo sapiens)', database: 'afdb-swissprot', prob: 1.0, qCov: 100.0, evalue: '1.2e-64', seqIdentity: 100.0, alnLength: 393 },
  { target: 'AF-O15350-F1-model_v4', description: 'Tumor protein p73 (Homo sapiens)', database: 'afdb-swissprot', prob: 0.998, qCov: 78.4, evalue: '4.1e-39', seqIdentity: 61.2, alnLength: 214 },
  { target: 'AF-Q9H3D4-F1-model_v4', description: 'Tumor protein p63 (Homo sapiens)', database: 'afdb-swissprot', prob: 0.996, qCov: 76.1, evalue: '2.8e-37', seqIdentity: 59.8, alnLength: 209 },
  { target: '1tup_A', description: 'Tumor suppressor p53 DNA-binding domain complexed with DNA', database: 'pdb100', prob: 0.999, qCov: 52.3, evalue: '7.4e-41', seqIdentity: 99.5, alnLength: 196 },
];

export const PREVIEW_STRING_NETWORK: StringInteraction[] = [
  { proteinA: 'TP53', proteinB: 'MDM2', score: 0.999, experimental: 0.99, database: 0.9, textmining: 0.98 },
  { proteinA: 'TP53', proteinB: 'ATM', score: 0.998, experimental: 0.94, database: 0.9, textmining: 0.97 },
  { proteinA: 'TP53', proteinB: 'CDKN1A', score: 0.997, experimental: 0.92, database: 0.9, textmining: 0.96 },
  { proteinA: 'TP53', proteinB: 'BRCA1', score: 0.994, experimental: 0.88, database: 0.9, textmining: 0.92 },
  { proteinA: 'TP53', proteinB: 'EP300', score: 0.993, experimental: 0.91, database: 0.9, textmining: 0.89 },
  { proteinA: 'TP53', proteinB: 'SIRT1', score: 0.991, experimental: 0.86, database: 0.8, textmining: 0.91 },
  { proteinA: 'MDM2', proteinB: 'ATM', score: 0.972, experimental: 0.84, database: 0.8, textmining: 0.85 },
];

export const PREVIEW_COMPOUND: CompoundResult = {
  cid: 71496458,
  name: 'Osimertinib',
  formula: 'C28H33N7O2',
  molecularWeight: 499.61,
  smiles: 'CN(C)CCN(C)C1=CC(=C(C=C1NC(=O)C=C)NC2=NC=CC(=N2)C3=CN(C4=CC=CC=C43)C)OC',
  inchiKey: 'DUYJMQONPNNFPI-UHFFFAOYSA-N',
  xLogP: 3.7,
  tpsa: 87.6,
  hBondDonors: 2,
  hBondAcceptors: 7,
  rotatableBonds: 10,
  complexity: 749,
  lipinskiViolations: 0,
  bbbPermeable: false,
  qedScore: 0.562,
  image2DUrl: '',
  bioassays: [
    { assayId: 'CHEMBL3705432', targetName: 'EGFR (L858R/T790M mutant)', type: 'IC50', value: 1.4, units: 'nM', outcome: 'Potent' },
    { assayId: 'CHEMBL3705434', targetName: 'EGFR (Exon 19 deletion)', type: 'IC50', value: 12.9, units: 'nM', outcome: 'Potent' },
    { assayId: 'CHEMBL3705436', targetName: 'EGFR (Wild-type)', type: 'IC50', value: 184.0, units: 'nM', outcome: 'Selective' },
    { assayId: 'CHEMBL3888121', targetName: 'ERBB2 / HER2', type: 'IC50', value: 54.0, units: 'nM', outcome: 'Active' },
  ],
  source: 'preview',
};

export const PREVIEW_OPENTARGETS: OpenTargetsDiseaseAssoc[] = [
  { diseaseId: 'EFO_0003060', diseaseName: 'Non-small cell lung carcinoma', overallScore: 0.912, geneticScore: 0.84, drugScore: 1.0, literatureScore: 0.96, pathwayScore: 0.88 },
  { diseaseId: 'EFO_0000519', diseaseName: 'Glioblastoma multiforme', overallScore: 0.864, geneticScore: 0.79, drugScore: 0.72, literatureScore: 0.91, pathwayScore: 0.84 },
  { diseaseId: 'MONDO_0005061', diseaseName: 'Lung adenocarcinoma', overallScore: 0.841, geneticScore: 0.82, drugScore: 0.95, literatureScore: 0.88, pathwayScore: 0.79 },
  { diseaseId: 'EFO_0000365', diseaseName: 'Colorectal adenocarcinoma', overallScore: 0.785, geneticScore: 0.64, drugScore: 0.89, literatureScore: 0.85, pathwayScore: 0.72 },
  { diseaseId: 'EFO_0000305', diseaseName: 'Breast carcinoma', overallScore: 0.742, geneticScore: 0.58, drugScore: 0.81, literatureScore: 0.82, pathwayScore: 0.69 },
];

export const PREVIEW_VARIANTS: VariantRecord[] = [
  { id: 'VAR_1', chrom: 'chr17', pos: 7675088, ref: 'C', alt: 'T', qual: 62.4, gq: 58, vaf: 0.49, depth: 84, filter: 'PASS', gene: 'TP53', consequence: 'missense_variant', clinvar: 'pathogenic', alphaMissense: 0.996 },
  { id: 'VAR_2', chrom: 'chr7', pos: 55191822, ref: 'T', alt: 'G', qual: 58.1, gq: 52, vaf: 0.34, depth: 112, filter: 'PASS', gene: 'EGFR', consequence: 'missense_variant', clinvar: 'pathogenic', alphaMissense: 0.984 },
  { id: 'VAR_3', chrom: 'chr7', pos: 140753336, ref: 'A', alt: 'T', qual: 64.9, gq: 60, vaf: 0.41, depth: 96, filter: 'PASS', gene: 'BRAF', consequence: 'missense_variant', clinvar: 'pathogenic', alphaMissense: 0.991 },
  { id: 'VAR_4', chrom: 'chr12', pos: 25245350, ref: 'C', alt: 'A', qual: 54.2, gq: 49, vaf: 0.28, depth: 77, filter: 'PASS', gene: 'KRAS', consequence: 'missense_variant', clinvar: 'pathogenic', alphaMissense: 0.977 },
  { id: 'VAR_5', chrom: 'chr17', pos: 43094464, ref: 'G', alt: 'A', qual: 41.8, gq: 39, vaf: 0.51, depth: 63, filter: 'PASS', gene: 'BRCA1', consequence: 'synonymous_variant', clinvar: 'benign', alphaMissense: 0.082 },
];

export const PREVIEW_PAPERS: LiteraturePaper[] = [
  {
    id: '38718835',
    title: 'Accurate structure prediction of biomolecular interactions with AlphaFold 3',
    authors: 'Abramson J, Adler J, Dunger J, Evans R, Green T, Pritzel A, Ronneberger O, Willmore L, Ballard AJ, Bambrick J, et al.',
    journal: 'Nature',
    year: '2024',
    citedByCount: 4218,
    isOpenAccess: true,
    url: 'https://www.nature.com/articles/s41586-024-07487-w',
    abstractText: 'AlphaFold 3 introduces a diffusion-based architecture capable of joint 3D structure prediction of complexes including proteins, nucleic acids, small molecules, ions, and modified residues.',
    source: 'Europe PMC',
  },
  {
    id: '37733863',
    title: 'Accurate proteome-wide missense variant effect prediction with AlphaMissense',
    authors: 'Cheng J, Novati G, Pan J, Bycroft C, Zemgulyte A, Applebaum T, Pritzel A, Wong LH, Zielinski M, Sargeant T, et al.',
    journal: 'Science',
    year: '2023',
    citedByCount: 1945,
    isOpenAccess: true,
    url: 'https://www.science.org/doi/10.1126/science.adg7492',
    abstractText: 'AlphaMissense adapts AlphaFold structural context with weak evolutionary supervision to classify 89% of all 71 million possible human missense variants as likely benign or likely pathogenic.',
    source: 'Europe PMC',
  },
  {
    id: '34265844',
    title: 'Highly accurate protein structure prediction with AlphaFold',
    authors: 'Jumper J, Evans R, Pritzel A, Green T, Figurnov M, Ronneberger O, Tunyasuvunakool K, Bates R, Zidek A, Potapenko A, et al.',
    journal: 'Nature',
    year: '2021',
    citedByCount: 29850,
    isOpenAccess: true,
    url: 'https://www.nature.com/articles/s41586-021-03819-2',
    abstractText: 'AlphaFold demonstrates atomic-accuracy 3D protein structure prediction from amino acid sequence alone by incorporating physical and geometric inductive biases into deep neural networks.',
    source: 'Europe PMC',
  },
];

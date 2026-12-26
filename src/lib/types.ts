export type AppEdition = 'personal' | 'public';

export type ModuleId =
  | 'overview'
  | 'alphafold2'
  | 'alphafold3'
  | 'alphamissense'
  | 'alphagenome'
  | 'alphaproteo'
  | 'txgemma'
  | 'deepvariant';

export type ProviderId =
  | 'alphafold_db'
  | 'alphafold3_cloud'
  | 'alphamissense'
  | 'alphagenome'
  | 'foldseek'
  | 'gemini_txgemma'
  | 'huggingface'
  | 'open_databases';

export type ConnectionState = 'connected' | 'ready' | 'needs_key' | 'disconnected' | 'error';

export interface ProviderStatus {
  id: ProviderId;
  name: string;
  category: 'Google DeepMind' | 'Google Research' | 'Open Bio API';
  requiresKey: boolean;
  keyEnvName?: string;
  docsUrl: string;
  description: string;
  state: ConnectionState;
  detail: string;
}

export interface CredentialsConfig {
  ALPHAGENOME_API_KEY?: string;
  GEMINI_API_KEY?: string;
  HF_TOKEN?: string;
  GCP_PROJECT_ID?: string;
  GCP_BUCKET?: string;
  OLLAMA_URL?: string;
  ENABLE_OPEN_APIS?: boolean;
}

export interface UniProtHit {
  accession: string;
  id: string;
  proteinName: string;
  geneName: string;
  organism: string;
  length: number;
  reviewed: boolean;
  functionSummary?: string;
}

export interface DomainSegment {
  domain: number;
  start: number;
  end: number;
  length: number;
  meanPlddt: number;
  meanIntraPae: number;
}

export interface AlphaFold2Result {
  uniprotAccession: string;
  entryId: string;
  gene: string;
  proteinName: string;
  organism: string;
  sequenceLength: number;
  sequence: string;
  globalPlddt: number;
  fractionVeryHigh: number;
  fractionConfident: number;
  fractionLow: number;
  fractionVeryLow: number;
  modelVersion: number;
  pdbText: string;
  cifUrl?: string;
  pdbUrl?: string;
  paeUrl?: string;
  amAnnotationsUrl?: string;
  amAnnotationsHg38Url?: string;
  perResiduePlddt: number[];
  paeMatrix: number[][];
  paeStep: number;
  domains: DomainSegment[];
  disorderWarning: boolean;
  source: 'live' | 'preview';
}

export interface AF3Entity {
  id: string;
  type: 'protein' | 'dna' | 'rna' | 'ligand';
  chainIds: string[];
  sequence?: string;
  ccdCodes?: string[];
  smiles?: string;
  modifications?: Array<{ ptmType: string; ptmPosition: number }>;
}

export interface AF3Bond {
  atom1: [string, number, string];
  atom2: [string, number, string];
}

export interface AF3ConfidenceSummary {
  name: string;
  rankingScore: number;
  ptm: number;
  iptm: number | null;
  fractionDisordered: number;
  hasClash: number;
  chainIds: string[];
  chainPtm: number[];
  chainPairIptm: number[][];
  chainPairPaeMin: number[][];
  tokenCount: number;
  estimatedSpotUsd: number;
  estimatedStandardUsd: number;
}

export interface AlphaMissenseResidue {
  position: number;
  wt: string;
  meanScore: number;
  maxScore: number;
  pathogenicCount: number;
  substitutions: Record<string, { score: number; classification: string }>;
}

export interface AlphaMissenseResult {
  uniprotAccession: string;
  gene: string;
  proteinName: string;
  length: number;
  totalVariants: number;
  likelyPathogenicCount: number;
  ambiguousCount: number;
  likelyBenignCount: number;
  residues: AlphaMissenseResidue[];
  topHotspots: Array<{
    variant: string;
    position: number;
    wt: string;
    mut: string;
    score: number;
    classification: string;
  }>;
  source: 'live' | 'preview';
}

export interface AlphaGenomeTrackPoint {
  pos: number;
  ref: number;
  alt: number;
}

export interface AlphaGenomeResult {
  variant: string;
  gene: string;
  chromosome: string;
  position: number;
  ref: string;
  alt: string;
  transcriptId: string;
  biosample: string;
  aviPhred: number;
  aviRaw: number;
  topPercentile: number;
  topModality: string;
  atlasUrl: string;
  exons: Array<{ number: number; start: number; end: number; overlapsVariant: boolean }>;
  modalities: Array<{ name: string; score: number; direction: 'up' | 'down' | 'unsigned' }>;
  tracks: {
    rnaSeq: AlphaGenomeTrackPoint[];
    atacSeq: AlphaGenomeTrackPoint[];
    dnaseSeq: AlphaGenomeTrackPoint[];
    spliceUsage: AlphaGenomeTrackPoint[];
  };
  spliceJunctions: Array<{
    donor: number;
    acceptor: number;
    refUsage: number;
    altUsage: number;
    label: string;
  }>;
  source: 'live_alphagenome' | 'live_ensembl' | 'preview';
}

export interface FoldseekHit {
  target: string;
  description: string;
  database: string;
  prob: number;
  qCov: number;
  evalue: string;
  seqIdentity: number;
  alnLength: number;
  tmScore?: number;
}

export interface StringInteraction {
  proteinA: string;
  proteinB: string;
  score: number;
  experimental: number;
  database: number;
  textmining: number;
}

export interface CompoundResult {
  cid: number;
  name: string;
  formula: string;
  molecularWeight: number;
  smiles: string;
  inchiKey: string;
  xLogP: number;
  tpsa: number;
  hBondDonors: number;
  hBondAcceptors: number;
  rotatableBonds: number;
  complexity: number;
  lipinskiViolations: number;
  bbbPermeable: boolean;
  qedScore: number;
  image2DUrl: string;
  sdf3D?: string;
  bioassays: Array<{
    assayId: string;
    targetName: string;
    type: string;
    value: number;
    units: string;
    outcome: string;
  }>;
  source: 'live' | 'preview';
}

export interface OpenTargetsDiseaseAssoc {
  diseaseId: string;
  diseaseName: string;
  overallScore: number;
  geneticScore: number;
  drugScore: number;
  literatureScore: number;
  pathwayScore: number;
}

export interface VariantRecord {
  id: string;
  chrom: string;
  pos: number;
  ref: string;
  alt: string;
  qual: number;
  gq: number;
  vaf: number;
  depth: number;
  filter: string;
  gene: string;
  consequence: string;
  clinvar: string;
  alphaMissense?: number;
}

export interface LiteraturePaper {
  id: string;
  title: string;
  authors: string;
  journal: string;
  year: string;
  citedByCount: number;
  isOpenAccess: boolean;
  url: string;
  abstractText: string;
  source: 'Europe PMC' | 'arXiv' | 'PubMed';
}

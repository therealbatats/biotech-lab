import { getApiBaseUrl, getAppEdition } from './edition';
import {
  PREVIEW_ALPHAFOLD2,
  PREVIEW_ALPHAGENOME,
  PREVIEW_ALPHAMISSENSE,
  PREVIEW_COMPOUND,
  PREVIEW_FOLDSEEK_HITS,
  PREVIEW_OPENTARGETS,
  PREVIEW_PAPERS,
  PREVIEW_STRING_NETWORK,
  PREVIEW_VARIANTS,
} from './sampleDatasets';
import type {
  AF3Bond,
  AF3Entity,
  AlphaFold2Result,
  AlphaGenomeResult,
  AlphaMissenseResult,
  CompoundResult,
  CredentialsConfig,
  FoldseekHit,
  LiteraturePaper,
  OpenTargetsDiseaseAssoc,
  ProviderStatus,
  StringInteraction,
  UniProtHit,
  VariantRecord,
} from './types';

const PUBLIC_STORAGE_KEY = 'bgl_public_connectors_v1';

export interface ProvidersResponse {
  edition: 'personal' | 'public';
  openApisEnabled: boolean;
  python?: { ok: boolean; python?: string; packages?: Record<string, boolean> };
  credentialsConfigured: Record<string, boolean>;
  providers: ProviderStatus[];
}

function getBase(): string {
  return getApiBaseUrl();
}

function getPublicLocalPrefs(): CredentialsConfig {
  try {
    const raw = localStorage.getItem(PUBLIC_STORAGE_KEY);
    if (!raw) return { ENABLE_OPEN_APIS: false };
    return JSON.parse(raw);
  } catch {
    return { ENABLE_OPEN_APIS: false };
  }
}

function setPublicLocalPrefs(patch: CredentialsConfig): CredentialsConfig {
  const next = { ...getPublicLocalPrefs(), ...patch };
  try {
    localStorage.setItem(PUBLIC_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

function buildPublicProviders(prefs: CredentialsConfig): ProvidersResponse {
  const openOn = Boolean(prefs.ENABLE_OPEN_APIS);
  const hasAg = Boolean(prefs.ALPHAGENOME_API_KEY);
  const hasGem = Boolean(prefs.GEMINI_API_KEY);
  const hasHf = Boolean(prefs.HF_TOKEN);
  const hasGcp = Boolean(prefs.GCP_PROJECT_ID);

  return {
    edition: 'public',
    openApisEnabled: openOn,
    credentialsConfigured: {
      ALPHAGENOME_API_KEY: hasAg,
      GEMINI_API_KEY: hasGem,
      HF_TOKEN: hasHf,
      GCP_PROJECT_ID: hasGcp,
      GCP_BUCKET: Boolean(prefs.GCP_BUCKET),
      OLLAMA_URL: Boolean(prefs.OLLAMA_URL),
      ENABLE_OPEN_APIS: openOn,
    },
    providers: [
      {
        id: 'alphafold_db',
        name: 'AlphaFold 2 / AFDB EBI',
        category: 'Google DeepMind',
        requiresKey: false,
        docsUrl: 'https://alphafold.ebi.ac.uk/api-docs',
        description: 'Live 3D PDB/mmCIF coordinates, PAE matrices, and pLDDT confidence metrics.',
        state: openOn ? 'connected' : 'disconnected',
        detail: openOn ? 'Connected to live EBI endpoint' : 'Waiting to connect (toggle Open Bio APIs)',
      },
      {
        id: 'alphamissense',
        name: 'AlphaMissense Proteome',
        category: 'Google DeepMind',
        requiresKey: false,
        docsUrl: 'https://alphafold.ebi.ac.uk/',
        description: 'Full 19xL amino-acid substitution pathogenicity saturation matrices.',
        state: openOn ? 'connected' : 'disconnected',
        detail: openOn ? 'Connected to AFDB saturation CSVs' : 'Waiting to connect (toggle Open Bio APIs)',
      },
      {
        id: 'alphagenome',
        name: 'AlphaGenome v2 & Atlas AVI',
        category: 'Google DeepMind',
        requiresKey: true,
        keyEnvName: 'ALPHAGENOME_API_KEY',
        docsUrl: 'https://alphagenome.google/api',
        description: '1Mb DNA regulatory tracks, splicing junctions, and AVI variant scoring.',
        state: hasAg ? 'connected' : 'needs_key',
        detail: hasAg ? 'API key configured locally' : 'Add your ALPHAGENOME_API_KEY to connect',
      },
      {
        id: 'alphafold3_cloud',
        name: 'AlphaFold 3 Complex Engine',
        category: 'Google DeepMind',
        requiresKey: true,
        keyEnvName: 'GCP_PROJECT_ID',
        docsUrl: 'https://alphafoldserver.com/',
        description: 'Multi-chain protein, DNA, RNA, PTM & ligand composer + Cloud Batch / L4 GPU bridge.',
        state: hasGcp ? 'connected' : 'ready',
        detail: hasGcp ? `Linked GCP project (${prefs.GCP_PROJECT_ID})` : 'Ready for local CIF/PDB or GCP project link',
      },
      {
        id: 'foldseek',
        name: 'Foldseek 3D Search & AlphaProteo',
        category: 'Google Research',
        requiresKey: false,
        docsUrl: 'https://search.foldseek.com/',
        description: '3Di structural alignment against AFDB50/PDB100 + binder hotspot workbench.',
        state: openOn ? 'connected' : 'disconnected',
        detail: openOn ? 'Connected to Foldseek & STRING APIs' : 'Waiting to connect',
      },
      {
        id: 'gemini_txgemma',
        name: 'TxGemma, MedGemma & Gemini Bio',
        category: 'Google DeepMind',
        requiresKey: true,
        keyEnvName: 'GEMINI_API_KEY',
        docsUrl: 'https://ai.google.dev/',
        description: 'Therapeutic property reasoning, ADMET synthesis, and biomedical assistant.',
        state: hasGem || hasHf ? 'connected' : 'needs_key',
        detail: hasGem ? 'Gemini Bio connected' : hasHf ? 'Hugging Face TxGemma/MedGemma connected' : 'Add GEMINI_API_KEY or HF_TOKEN',
      },
      {
        id: 'open_databases',
        name: 'Open Targets, PubChem, ChEMBL, Ensembl',
        category: 'Open Bio API',
        requiresKey: false,
        docsUrl: 'https://platform-docs.opentargets.org/',
        description: 'Target-disease GraphQL, small-molecule 3D conformers, VEP, ClinVar, Europe PMC.',
        state: openOn ? 'connected' : 'disconnected',
        detail: openOn ? 'Connected to open scientific endpoints' : 'Waiting to connect',
      },
    ],
  };
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${getBase()}${path}`, init);
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error(errBody.error || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export async function fetchProvidersStatus(): Promise<ProvidersResponse> {
  const edition = getAppEdition();
  try {
    return await apiFetch<ProvidersResponse>('/api/providers');
  } catch {
    if (edition === 'public') {
      return buildPublicProviders(getPublicLocalPrefs());
    }
    return buildPublicProviders({ ENABLE_OPEN_APIS: false });
  }
}

export async function saveCredentialsConfig(patch: CredentialsConfig): Promise<ProvidersResponse> {
  try {
    const res = await apiFetch<{ ok: boolean; status: ProvidersResponse }>('/api/credentials', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    return res.status;
  } catch {
    const next = setPublicLocalPrefs(patch);
    return buildPublicProviders(next);
  }
}

export async function searchUniProt(query: string): Promise<{ results: UniProtHit[]; source: 'live' | 'preview' }> {
  try {
    return await apiFetch(`/api/uniprot/search?q=${encodeURIComponent(query)}`);
  } catch {
    return {
      source: 'preview',
      results: [
        { accession: 'P04637', id: 'P53_HUMAN', proteinName: 'Cellular tumor antigen p53', geneName: 'TP53', organism: 'Homo sapiens', length: 393, reviewed: true },
        { accession: 'P00533', id: 'EGFR_HUMAN', proteinName: 'Epidermal growth factor receptor', geneName: 'EGFR', organism: 'Homo sapiens', length: 1210, reviewed: true },
        { accession: 'P68871', id: 'HBB_HUMAN', proteinName: 'Hemoglobin subunit beta', geneName: 'HBB', organism: 'Homo sapiens', length: 147, reviewed: true },
        { accession: 'P01308', id: 'INS_HUMAN', proteinName: 'Insulin', geneName: 'INS', organism: 'Homo sapiens', length: 110, reviewed: true },
      ],
    };
  }
}

export async function fetchAlphaFold2(accession: string, forcePreview = false): Promise<AlphaFold2Result> {
  if (forcePreview) return PREVIEW_ALPHAFOLD2;
  try {
    return await apiFetch<AlphaFold2Result>(`/api/alphafold2/${encodeURIComponent(accession)}`);
  } catch {
    return PREVIEW_ALPHAFOLD2;
  }
}

export async function fetchAlphaMissense(accession: string, forcePreview = false): Promise<AlphaMissenseResult> {
  if (forcePreview) return PREVIEW_ALPHAMISSENSE;
  try {
    return await apiFetch<AlphaMissenseResult>(`/api/alphamissense/${encodeURIComponent(accession)}`);
  } catch {
    return PREVIEW_ALPHAMISSENSE;
  }
}

export async function fetchRcsbPdb(pdbId: string): Promise<{
  pdbId: string;
  title: string;
  method: string;
  resolution: number | null;
  entityCount: number;
  nonPolymerCount: number;
  pdbText: string;
  source: 'live' | 'preview';
}> {
  try {
    return await apiFetch(`/api/pdb/${encodeURIComponent(pdbId)}`);
  } catch {
    return {
      pdbId: pdbId.toUpperCase(),
      title: 'Preview Biomolecular Complex (Connect Live APIs to Fetch RCSB)',
      method: 'X-RAY DIFFRACTION',
      resolution: 2.2,
      entityCount: 2,
      nonPolymerCount: 1,
      pdbText: PREVIEW_ALPHAFOLD2.pdbText,
      source: 'preview',
    };
  }
}

export async function validateAlphaFold3Input(payload: {
  name: string;
  entities: AF3Entity[];
  bondedAtomPairs: AF3Bond[];
}) {
  try {
    return await apiFetch<{
      ok: boolean;
      errors: string[];
      warnings: string[];
      tokenCount: number;
      gpuTier: string;
      estimatedSpotUsd: number;
      estimatedStandardUsd: number;
      foldInput: Record<string, unknown>;
      gcpProjectConfigured: boolean;
    }>('/api/alphafold3/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    const tokenCount = payload.entities.reduce((acc, e) => acc + (e.sequence?.length || 16) * e.chainIds.length, 0);
    return {
      ok: true,
      errors: [],
      warnings: [],
      tokenCount,
      gpuTier: tokenCount <= 1280 ? 'Cloud Run NVIDIA L4 (24 GB VRAM)' : 'Cloud Batch NVIDIA A100',
      estimatedSpotUsd: tokenCount <= 1280 ? 0.58 : 1.45,
      estimatedStandardUsd: tokenCount <= 1280 ? 1.24 : 3.15,
      foldInput: {
        dialect: 'alphafold3',
        version: 4,
        name: payload.name.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
        modelSeeds: [1, 2, 3],
        sequences: payload.entities,
      },
      gcpProjectConfigured: false,
    };
  }
}

export async function analyzeAlphaGenome(params: {
  variant: string;
  gene: string;
  biosample: string;
}, forcePreview = false): Promise<AlphaGenomeResult> {
  if (forcePreview) return PREVIEW_ALPHAGENOME;
  try {
    return await apiFetch<AlphaGenomeResult>('/api/alphagenome/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
  } catch {
    return PREVIEW_ALPHAGENOME;
  }
}

export async function runFoldseekSearch(pdbText: string, databases: string[], forcePreview = false): Promise<{
  hits: FoldseekHit[];
  ticketId?: string;
  source: 'live' | 'preview';
}> {
  if (forcePreview) return { hits: PREVIEW_FOLDSEEK_HITS, source: 'preview' };
  try {
    return await apiFetch('/api/foldseek/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pdbText, databases }),
    });
  } catch {
    return { hits: PREVIEW_FOLDSEEK_HITS, source: 'preview' };
  }
}

export async function fetchStringNetwork(gene: string, forcePreview = false): Promise<{
  gene: string;
  interactions: StringInteraction[];
  source: 'live' | 'preview';
}> {
  if (forcePreview) return { gene, interactions: PREVIEW_STRING_NETWORK, source: 'preview' };
  try {
    return await apiFetch(`/api/string/network?gene=${encodeURIComponent(gene)}`);
  } catch {
    return { gene, interactions: PREVIEW_STRING_NETWORK, source: 'preview' };
  }
}

export async function fetchCompoundProfile(query: string, forcePreview = false): Promise<CompoundResult> {
  if (forcePreview) return PREVIEW_COMPOUND;
  try {
    return await apiFetch<CompoundResult>(`/api/pubchem/compound?q=${encodeURIComponent(query)}`);
  } catch {
    return PREVIEW_COMPOUND;
  }
}

export async function fetchOpenTargets(gene: string, forcePreview = false): Promise<{
  ensemblId: string;
  symbol: string;
  approvedName: string;
  tractability: Array<{ label: string; modality: string; value: boolean }>;
  associations: OpenTargetsDiseaseAssoc[];
  source: 'live' | 'preview';
}> {
  if (forcePreview) {
    return {
      ensemblId: 'ENSG00000146648',
      symbol: gene.toUpperCase(),
      approvedName: 'Epidermal growth factor receptor (Preview)',
      tractability: [
        { label: 'Approved Drug', modality: 'SM', value: true },
        { label: 'Structure with Ligand', modality: 'SM', value: true },
        { label: 'Approved Drug', modality: 'AB', value: true },
      ],
      associations: PREVIEW_OPENTARGETS,
      source: 'preview',
    };
  }
  try {
    return await apiFetch(`/api/opentargets/target?gene=${encodeURIComponent(gene)}`);
  } catch {
    return {
      ensemblId: 'ENSG00000146648',
      symbol: gene.toUpperCase(),
      approvedName: 'Target preview snapshot',
      tractability: [],
      associations: PREVIEW_OPENTARGETS,
      source: 'preview',
    };
  }
}

export async function runTxGemmaReason(payload: {
  prompt: string;
  mode: 'txgemma' | 'medgemma';
  context?: string;
}): Promise<{ provider: string; answer: string; needsKey?: boolean; source: 'live' | 'preview' }> {
  try {
    return await apiFetch('/api/txgemma/reason', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    return {
      provider: 'Connector Standby',
      needsKey: true,
      answer:
        'Connect GEMINI_API_KEY, HF_TOKEN (TxGemma / MedGemma), or a local Ollama endpoint in the Connections Drawer to run live generative therapeutic synthesis.',
      source: 'preview',
    };
  }
}

export async function annotateVariants(variants: Partial<VariantRecord>[], forcePreview = false): Promise<{
  variants: VariantRecord[];
  source: 'live' | 'preview';
}> {
  if (forcePreview) return { variants: PREVIEW_VARIANTS, source: 'preview' };
  try {
    return await apiFetch('/api/deepvariant/annotate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ variants }),
    });
  } catch {
    return { variants: PREVIEW_VARIANTS, source: 'preview' };
  }
}

export async function searchLiterature(query: string, forcePreview = false): Promise<{
  papers: LiteraturePaper[];
  source: 'live' | 'preview';
}> {
  if (forcePreview) return { papers: PREVIEW_PAPERS, source: 'preview' };
  try {
    return await apiFetch(`/api/literature/search?q=${encodeURIComponent(query)}`);
  } catch {
    return { papers: PREVIEW_PAPERS, source: 'preview' };
  }
}

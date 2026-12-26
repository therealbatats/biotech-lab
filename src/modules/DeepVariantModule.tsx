import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowSquareOut,
  ArrowsDownUp,
  BookOpenText,
  Books,
  Check,
  Copy,
  Dna,
  DownloadSimple,
  FileArrowUp,
  Funnel,
  MagnifyingGlass,
  PlugsConnected,
  Quotes,
  Sparkle,
  WarningCircle,
} from '@phosphor-icons/react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { clsx } from 'clsx';
import { LiquidGlassCard } from '../components/LiquidGlassCard';
import { SplitCurtainButton } from '../components/SplitCurtainButton';
import { annotateVariants, searchLiterature } from '../lib/apiClient';
import { PREVIEW_PAPERS, PREVIEW_VARIANTS } from '../lib/sampleDatasets';
import { soundEngine } from '../lib/sound';
import type { LiteraturePaper, VariantRecord } from '../lib/types';

export interface DeepVariantModuleProps {
  darkTheme: boolean;
  openApisEnabled: boolean;
  onOpenConnections: () => void;
}

type ActiveTab = 'deepvariant' | 'literature';
type ClinvarFilter = 'all' | 'pathogenic' | 'vus' | 'benign';
type SortField = 'qual' | 'vaf' | 'depth' | 'pos';
type LitSortMode = 'cited' | 'year';

const EASE_EXPO = [0.19, 1, 0.22, 1] as const;
const EASE_QUINT = [0.23, 1, 0.32, 1] as const;

const LITERATURE_TOPICS = [
  'AlphaFold 3',
  'AlphaGenome',
  'AlphaMissense',
  'TxGemma',
  'CRISPR base editing',
] as const;

const SAMPLE_ONCOLOGY_PANEL: Partial<VariantRecord>[] = [
  { id: 'ONC_TP53_R175H', chrom: 'chr17', pos: 7675088, ref: 'C', alt: 'T', qual: 62.4, gq: 58, vaf: 0.49, depth: 84, filter: 'PASS', gene: 'TP53', consequence: 'missense_variant', clinvar: 'pathogenic', alphaMissense: 0.996 },
  { id: 'ONC_EGFR_L858R', chrom: 'chr7', pos: 55191822, ref: 'T', alt: 'G', qual: 58.1, gq: 52, vaf: 0.34, depth: 112, filter: 'PASS', gene: 'EGFR', consequence: 'missense_variant', clinvar: 'pathogenic', alphaMissense: 0.984 },
  { id: 'ONC_BRAF_V600E', chrom: 'chr7', pos: 140753336, ref: 'A', alt: 'T', qual: 64.9, gq: 60, vaf: 0.41, depth: 96, filter: 'PASS', gene: 'BRAF', consequence: 'missense_variant', clinvar: 'pathogenic', alphaMissense: 0.991 },
  { id: 'ONC_KRAS_G12C', chrom: 'chr12', pos: 25245350, ref: 'C', alt: 'A', qual: 54.2, gq: 49, vaf: 0.28, depth: 77, filter: 'PASS', gene: 'KRAS', consequence: 'missense_variant', clinvar: 'pathogenic', alphaMissense: 0.977 },
  { id: 'ONC_PIK3CA_H1047R', chrom: 'chr3', pos: 179234297, ref: 'A', alt: 'G', qual: 59.6, gq: 55, vaf: 0.36, depth: 105, filter: 'PASS', gene: 'PIK3CA', consequence: 'missense_variant', clinvar: 'pathogenic', alphaMissense: 0.968 },
  { id: 'ONC_IDH1_R132H', chrom: 'chr2', pos: 208248388, ref: 'C', alt: 'T', qual: 51.3, gq: 47, vaf: 0.22, depth: 68, filter: 'PASS', gene: 'IDH1', consequence: 'missense_variant', clinvar: 'likely_pathogenic', alphaMissense: 0.952 },
  { id: 'ONC_PTEN_R130X', chrom: 'chr10', pos: 87933147, ref: 'C', alt: 'T', qual: 46.8, gq: 44, vaf: 0.19, depth: 54, filter: 'PASS', gene: 'PTEN', consequence: 'stop_gained', clinvar: 'pathogenic' },
  { id: 'ONC_BRCA2_VUS', chrom: 'chr13', pos: 32339421, ref: 'G', alt: 'A', qual: 37.5, gq: 35, vaf: 0.47, depth: 58, filter: 'PASS', gene: 'BRCA2', consequence: 'missense_variant', clinvar: 'uncertain_significance', alphaMissense: 0.431 },
  { id: 'ONC_BRCA1_SYN', chrom: 'chr17', pos: 43094464, ref: 'G', alt: 'A', qual: 41.8, gq: 39, vaf: 0.51, depth: 63, filter: 'PASS', gene: 'BRCA1', consequence: 'synonymous_variant', clinvar: 'benign', alphaMissense: 0.082 },
];

const SAMPLE_VCF_TEXT = `##fileformat=VCFv4.2
##source=DeepVariant_v1.6.1
##INFO=<ID=DP,Number=1,Type=Integer,Description="Approximate read depth">
##FORMAT=<ID=GT:GQ:DP:AD:VAF,Number=1,Type=String,Description="Genotype fields">
#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\tFORMAT\tTUMOR_SAMPLE
chr17\t7675088\tONC_TP53_R175H\tC\tT\t62.4\tPASS\tDP=84;GENE=TP53\tGT:GQ:DP:AD:VAF\t0/1:58:84:43,41:0.49
chr7\t55191822\tONC_EGFR_L858R\tT\tG\t58.1\tPASS\tDP=112;GENE=EGFR\tGT:GQ:DP:AD:VAF\t0/1:52:112:74,38:0.34
chr7\t140753336\tONC_BRAF_V600E\tA\tT\t64.9\tPASS\tDP=96;GENE=BRAF\tGT:GQ:DP:AD:VAF\t0/1:60:96:57,39:0.41
chr12\t25245350\tONC_KRAS_G12C\tC\tA\t54.2\tPASS\tDP=77;GENE=KRAS\tGT:GQ:DP:AD:VAF\t0/1:49:77:55,22:0.28
chr3\t179234297\tONC_PIK3CA_H1047R\tA\tG\t59.6\tPASS\tDP=105;GENE=PIK3CA\tGT:GQ:DP:AD:VAF\t0/1:55:105:67,38:0.36
chr2\t208248388\tONC_IDH1_R132H\tC\tT\t51.3\tPASS\tDP=68;GENE=IDH1\tGT:GQ:DP:AD:VAF\t0/1:47:68:53,15:0.22
chr10\t87933147\tONC_PTEN_R130X\tC\tT\t46.8\tPASS\tDP=54;GENE=PTEN\tGT:GQ:DP:AD:VAF\t0/1:44:54:44,10:0.19
chr13\t32339421\tONC_BRCA2_VUS\tG\tA\t37.5\tPASS\tDP=58;GENE=BRCA2\tGT:GQ:DP:AD:VAF\t0/1:35:58:31,27:0.47
chr17\t43094464\tONC_BRCA1_SYN\tG\tA\t41.8\tPASS\tDP=63;GENE=BRCA1\tGT:GQ:DP:AD:VAF\t0/1:39:63:31,32:0.51`;

function classifyClinvar(raw: string): 'pathogenic' | 'vus' | 'benign' | 'other' {
  const s = (raw || '').toLowerCase();
  if (s.includes('pathogenic')) return 'pathogenic';
  if (s.includes('benign')) return 'benign';
  if (s.includes('uncertain') || s.includes('vus') || s.includes('conflict')) return 'vus';
  return 'other';
}

function clinvarColor(raw: string): string {
  const tier = classifyClinvar(raw);
  if (tier === 'pathogenic') return '#e11d48';
  if (tier === 'vus') return '#d97706';
  if (tier === 'benign') return '#10b981';
  return '#0055ff';
}

function formatClinvarLabel(raw: string): string {
  if (!raw) return 'Not provided';
  return raw
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

function formatConsequence(raw: string): string {
  return (raw || 'variant').replace(/_/g, ' ');
}

function parseVcfText(text: string): Partial<VariantRecord>[] {
  const rows: Partial<VariantRecord>[] = [];
  const lines = text.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    // Support shorthand chr17:7675088:C>T
    const shorthand = line.match(/^(chr?[0-9XYM]+):(\d+):([ACGT]+)>([ACGT]+)(?:\s+([A-Za-z0-9_-]+))?$/i);
    if (shorthand) {
      const chrom = shorthand[1].toLowerCase().startsWith('chr') ? shorthand[1] : `chr${shorthand[1]}`;
      rows.push({
        id: shorthand[5] || `VAR_${rows.length + 1}`,
        chrom,
        pos: parseInt(shorthand[2], 10),
        ref: shorthand[3].toUpperCase(),
        alt: shorthand[4].toUpperCase(),
        qual: 50,
        gq: 45,
        vaf: 0.45,
        depth: 72,
        filter: 'PASS',
      });
      continue;
    }

    const cols = line.split(/\t|\s+/);
    if (cols.length < 4) continue;

    // Standard VCF: CHROM POS ID REF ALT QUAL FILTER INFO FORMAT SAMPLE
    const isFourCol = cols.length === 4 || !/^\d+$/.test(cols[1]) ? false : cols.length === 4;
    if (cols.length === 4 && /^\d+$/.test(cols[1])) {
      const chrom = cols[0].toLowerCase().startsWith('chr') ? cols[0] : `chr${cols[0]}`;
      rows.push({
        id: `VAR_${rows.length + 1}`,
        chrom,
        pos: parseInt(cols[1], 10),
        ref: cols[2].toUpperCase(),
        alt: cols[3].split(',')[0].toUpperCase(),
        qual: 48,
        gq: 42,
        vaf: 0.45,
        depth: 64,
        filter: 'PASS',
      });
      continue;
    }

    if (isFourCol) continue;

    const chromRaw = cols[0];
    const pos = parseInt(cols[1], 10);
    if (Number.isNaN(pos)) continue;

    const id = cols[2] && cols[2] !== '.' ? cols[2] : `VAR_${rows.length + 1}`;
    const ref = (cols[3] || 'A').toUpperCase();
    const alt = (cols[4] || 'G').split(',')[0].toUpperCase();
    const qual = Number.isFinite(parseFloat(cols[5])) ? parseFloat(cols[5]) : 48;
    const filter = cols[6] && cols[6] !== '.' ? cols[6] : 'PASS';
    const infoStr = cols[7] || '';
    const formatStr = cols[8] || '';
    const sampleStr = cols[9] || '';

    let depth = 64;
    let vaf = 0.48;
    let gq = 42;
    let gene: string | undefined;
    let clinvar: string | undefined;

    if (infoStr && infoStr !== '.') {
      for (const pair of infoStr.split(';')) {
        const [k, v] = pair.split('=');
        if (!v) continue;
        if (k === 'DP' && Number.isFinite(parseFloat(v))) depth = Math.round(parseFloat(v));
        if ((k === 'AF' || k === 'VAF') && Number.isFinite(parseFloat(v))) vaf = parseFloat(v.split(',')[0]);
        if (k === 'GENE' || k === 'SYMBOL') gene = v;
        if (k === 'CLNSIG') clinvar = v.toLowerCase();
      }
    }

    if (formatStr && sampleStr) {
      const keys = formatStr.split(':');
      const vals = sampleStr.split(':');
      const map = Object.fromEntries(keys.map((k, i) => [k, vals[i]]));
      if (map.GQ && Number.isFinite(parseFloat(map.GQ))) gq = Math.round(parseFloat(map.GQ));
      if (map.DP && Number.isFinite(parseFloat(map.DP))) depth = Math.round(parseFloat(map.DP));
      if (map.VAF && Number.isFinite(parseFloat(map.VAF))) {
        vaf = parseFloat(map.VAF.split(',')[0]);
      } else if (map.AD) {
        const parts = map.AD.split(',').map((n) => parseFloat(n));
        if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1]) && parts[0] + parts[1] > 0) {
          vaf = Number((parts[1] / (parts[0] + parts[1])).toFixed(3));
        }
      }
    }

    rows.push({
      id,
      chrom: chromRaw.toLowerCase().startsWith('chr') ? chromRaw : `chr${chromRaw}`,
      pos,
      ref,
      alt,
      qual: Number(qual.toFixed(1)),
      gq,
      vaf: Math.min(1, Math.max(0, Number(vaf.toFixed(3)))),
      depth,
      filter,
      gene,
      clinvar,
    });
  }

  return rows;
}

const COMPLEMENT: Record<string, string> = { A: 'T', T: 'A', C: 'G', G: 'C' };

function computeTiTvStats(variants: VariantRecord[]) {
  let transitions = 0;
  let transversions = 0;
  let indels = 0;
  const spectrum: Record<string, number> = {
    'C>A': 0,
    'C>G': 0,
    'C>T': 0,
    'T>A': 0,
    'T>C': 0,
    'T>G': 0,
  };

  for (const v of variants) {
    const r = (v.ref || '').toUpperCase();
    const a = (v.alt || '').toUpperCase();
    if (r.length !== 1 || a.length !== 1 || !COMPLEMENT[r] || !COMPLEMENT[a]) {
      indels++;
      continue;
    }
    const pair = `${r}>${a}`;
    const isTi = pair === 'A>G' || pair === 'G>A' || pair === 'C>T' || pair === 'T>C';
    if (isTi) transitions++;
    else transversions++;

    // Pyrimidine-normalized 6-class substitution channel
    const normRef = r === 'C' || r === 'T' ? r : COMPLEMENT[r];
    const normAlt = r === 'C' || r === 'T' ? a : COMPLEMENT[a];
    const key = `${normRef}>${normAlt}`;
    if (key in spectrum) {
      spectrum[key] += 1;
    }
  }

  const ratio = transversions > 0 ? transitions / transversions : transitions > 0 ? transitions : 0;
  return { transitions, transversions, indels, ratio, spectrum };
}

function buildBibtex(paper: LiteraturePaper): string {
  const firstAuthor = (paper.authors.split(',')[0] || 'author')
    .trim()
    .split(/\s+/)[0]
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase();
  const titleWord = (paper.title.match(/[A-Za-z]{4,}/)?.[0] || 'study').toLowerCase();
  const citeKey = `${firstAuthor || 'ref'}${paper.year || '2025'}${titleWord}`;
  const cleanTitle = paper.title.replace(/[{}]/g, '');
  const cleanAuthors = paper.authors.replace(/\s*,\s*/g, ' and ');
  return [
    `@article{${citeKey},`,
    `  title = {${cleanTitle}},`,
    `  author = {${cleanAuthors}},`,
    `  journal = {${paper.journal}},`,
    `  year = {${paper.year || 'n.d.'}},`,
    `  note = {ID: ${paper.id}; Citations: ${paper.citedByCount}},`,
    `  url = {${paper.url}}`,
    `}`,
  ].join('\n');
}

export function DeepVariantModule({
  darkTheme,
  openApisEnabled,
  onOpenConnections,
}: DeepVariantModuleProps) {
  const prefersReducedMotion = useReducedMotion();
  const [activeTab, setActiveTab] = useState<ActiveTab>('deepvariant');

  // DeepVariant / VCF state
  const [vcfText, setVcfText] = useState<string>(SAMPLE_VCF_TEXT);
  const [variants, setVariants] = useState<VariantRecord[]>(SAMPLE_ONCOLOGY_PANEL as VariantRecord[]);
  const [variantSource, setVariantSource] = useState<'live' | 'preview'>('preview');
  const [loadingVariants, setLoadingVariants] = useState<boolean>(false);
  const [variantError, setVariantError] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(SAMPLE_ONCOLOGY_PANEL[0]?.id ?? null);
  const [hoveredVariantId, setHoveredVariantId] = useState<string | null>(null);
  const [tableSearch, setTableSearch] = useState<string>('');
  const [clinvarFilter, setClinvarFilter] = useState<ClinvarFilter>('all');
  const [passOnly, setPassOnly] = useState<boolean>(false);
  const [sortField, setSortField] = useState<SortField>('qual');
  const [sortAsc, setSortAsc] = useState<boolean>(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Literature Explorer state
  const [litQuery, setLitQuery] = useState<string>('AlphaFold 3');
  const [papers, setPapers] = useState<LiteraturePaper[]>(PREVIEW_PAPERS);
  const [litSource, setLitSource] = useState<'live' | 'preview'>('preview');
  const [loadingLit, setLoadingLit] = useState<boolean>(false);
  const [litError, setLitError] = useState<string | null>(null);
  const [expandedPaperIds, setExpandedPaperIds] = useState<Record<string, boolean>>({});
  const [copiedBibtexId, setCopiedBibtexId] = useState<string | null>(null);
  const [litSort, setLitSort] = useState<LitSortMode>('cited');
  const [openAccessOnly, setOpenAccessOnly] = useState<boolean>(false);

  const runAnnotation = useCallback(
    async (inputList: Partial<VariantRecord>[]) => {
      if (!inputList.length) {
        setVariantError('No valid VCF variant rows detected. Paste VCF lines or load the sample oncology panel.');
        return;
      }
      setLoadingVariants(true);
      setVariantError(null);
      try {
        const res = await annotateVariants(inputList, !openApisEnabled);
        // Merge any known AlphaMissense hints from input when live VEP omits AM
        const hintMap = new Map(inputList.map((v) => [`${v.chrom}:${v.pos}`, v]));
        const merged = res.variants.map((v) => {
          const hint = hintMap.get(`${v.chrom}:${v.pos}`);
          return {
            ...v,
            alphaMissense: v.alphaMissense ?? hint?.alphaMissense,
          };
        });
        setVariants(merged);
        setVariantSource(res.source);
        setSelectedVariantId(merged[0]?.id ?? null);
        soundEngine.playSuccess();
      } catch (err) {
        setVariantError(err instanceof Error ? err.message : 'Failed to annotate variants.');
      } finally {
        setLoadingVariants(false);
      }
    },
    [openApisEnabled]
  );

  const handleAnnotateSamplePanel = useCallback(() => {
    setUploadedFileName('sample_oncology_panel.vcf');
    setVcfText(SAMPLE_VCF_TEXT);
    void runAnnotation(SAMPLE_ONCOLOGY_PANEL);
  }, [runAnnotation]);

  const handleAnnotatePasted = useCallback(() => {
    const parsed = parseVcfText(vcfText);
    void runAnnotation(parsed);
  }, [runAnnotation, vcfText]);

  const handleFileRead = useCallback(
    (file: File) => {
      setUploadedFileName(file.name);
      const reader = new FileReader();
      reader.onload = () => {
        const content = String(reader.result || '');
        setVcfText(content);
        const parsed = parseVcfText(content);
        if (parsed.length) {
          void runAnnotation(parsed);
        } else {
          setVariantError(`Loaded "${file.name}", but no standard VCF variant records were parsed.`);
        }
      };
      reader.onerror = () => {
        setVariantError(`Could not read file "${file.name}".`);
      };
      reader.readAsText(file);
    },
    [runAnnotation]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDraggingFile(false);
      const file = e.dataTransfer.files?.[0];
      if (file) handleFileRead(file);
    },
    [handleFileRead]
  );

  const handleExportAnnotated = useCallback(async () => {
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        source: variantSource,
        variantCount: variants.length,
        variants,
      },
      null,
      2
    );
    try {
      if (window.biotechDesktop?.saveFileDialog) {
        const res = await window.biotechDesktop.saveFileDialog('deepvariant_annotated.json', payload);
        if (res.saved) {
          setExportMessage('Saved JSON');
          soundEngine.playSuccess();
          setTimeout(() => setExportMessage(null), 2200);
        }
        return;
      }
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'deepvariant_annotated.json';
      a.click();
      URL.revokeObjectURL(url);
      setExportMessage('Exported JSON');
      soundEngine.playSuccess();
      setTimeout(() => setExportMessage(null), 2200);
    } catch {
      setExportMessage('Export failed');
      setTimeout(() => setExportMessage(null), 2200);
    }
  }, [variantSource, variants]);

  const runLitSearch = useCallback(
    async (queryText: string) => {
      const trimmed = queryText.trim();
      if (!trimmed) return;
      setLoadingLit(true);
      setLitError(null);
      try {
        const res = await searchLiterature(trimmed, !openApisEnabled);
        setPapers(res.papers);
        setLitSource(res.source);
        setExpandedPaperIds({});
        soundEngine.playSuccess();
      } catch (err) {
        setLitError(err instanceof Error ? err.message : 'Europe PMC search failed.');
      } finally {
        setLoadingLit(false);
      }
    },
    [openApisEnabled]
  );

  // Trigger initial live literature hydration when user switches to literature tab with openApisEnabled
  const litHydratedRef = useRef(false);
  useEffect(() => {
    if (activeTab === 'literature' && openApisEnabled && !litHydratedRef.current) {
      litHydratedRef.current = true;
      void runLitSearch(litQuery);
    }
  }, [activeTab, litQuery, openApisEnabled, runLitSearch]);

  const handleCopyBibtex = useCallback((paper: LiteraturePaper) => {
    const bib = buildBibtex(paper);
    navigator.clipboard?.writeText(bib).catch(() => {});
    setCopiedBibtexId(paper.id);
    soundEngine.playSuccess();
    setTimeout(() => setCopiedBibtexId((prev) => (prev === paper.id ? null : prev)), 2000);
  }, []);

  const handleOpenExternal = useCallback((url: string) => {
    soundEngine.playTick();
    if (window.biotechDesktop?.openExternal) {
      void window.biotechDesktop.openExternal(url);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }, []);

  // Computed QC metrics & breakdowns
  const qcMetrics = useMemo(() => {
    const total = variants.length;
    const pathogenic = variants.filter((v) => classifyClinvar(v.clinvar) === 'pathogenic').length;
    const meanQual = total ? variants.reduce((s, v) => s + v.qual, 0) / total : 0;
    const depths = variants.map((v) => v.depth).sort((a, b) => a - b);
    const medianDepth = depths.length ? depths[Math.floor(depths.length / 2)] : 0;
    const titv = computeTiTvStats(variants);

    const consMap = new Map<string, number>();
    for (const v of variants) {
      const key = v.consequence || 'variant';
      consMap.set(key, (consMap.get(key) || 0) + 1);
    }
    const consequences = Array.from(consMap.entries())
      .map(([name, count]) => ({ name, count, pct: total ? (count / total) * 100 : 0 }))
      .sort((a, b) => b.count - a.count);

    return { total, pathogenic, meanQual, medianDepth, titv, consequences };
  }, [variants]);

  const filteredVariants = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return variants
      .filter((v) => {
        if (passOnly && v.filter.toUpperCase() !== 'PASS') return false;
        if (clinvarFilter !== 'all' && classifyClinvar(v.clinvar) !== clinvarFilter) return false;
        if (q) {
          const hay = `${v.chrom}:${v.pos} ${v.gene} ${v.id} ${v.consequence} ${v.clinvar} ${v.ref}>${v.alt}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const delta = a[sortField] - b[sortField];
        return sortAsc ? delta : -delta;
      });
  }, [clinvarFilter, passOnly, sortAsc, sortField, tableSearch, variants]);

  const activeScatterVariant = useMemo(() => {
    const targetId = hoveredVariantId || selectedVariantId;
    return variants.find((v) => v.id === targetId) || null;
  }, [hoveredVariantId, selectedVariantId, variants]);

  const sortedPapers = useMemo(() => {
    return papers
      .filter((p) => (!openAccessOnly ? true : p.isOpenAccess))
      .slice()
      .sort((a, b) => {
        if (litSort === 'year') {
          return Number(b.year || 0) - Number(a.year || 0);
        }
        return b.citedByCount - a.citedByCount;
      });
  }, [litSort, openAccessOnly, papers]);

  // SVG Scatter geometry
  const scatterW = 560;
  const scatterH = 290;
  const padL = 48;
  const padR = 22;
  const padT = 22;
  const padB = 42;
  const plotW = scatterW - padL - padR;
  const plotH = scatterH - padT - padB;
  const maxQual = useMemo(() => {
    const peak = variants.reduce((m, v) => Math.max(m, v.qual), 60);
    return Math.ceil(peak / 10) * 10 + 10;
  }, [variants]);

  const toggleSort = (field: SortField) => {
    soundEngine.playTick();
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const spectrumEntries = Object.entries(qcMetrics.titv.spectrum);
  const maxSpectrumCount = Math.max(1, ...spectrumEntries.map(([, c]) => c));

  return (
    <div className="space-y-6 pb-10">
      {/* Module Header */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex items-start gap-4">
          <span
            className="font-mono text-5xl sm:text-6xl font-light tracking-[-0.05em] leading-none select-none text-[var(--ink-muted)]/45"
            aria-hidden="true"
          >
            07
          </span>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="baseline-chip">
                <Dna size={12} weight="regular" />
                DeepVariant + VEP + Europe PMC
              </span>
              <span
                className={clsx(
                  'baseline-chip',
                  openApisEnabled
                    ? 'border-[var(--accent-cobalt)]/40 text-[var(--accent-cobalt)]'
                    : 'text-[var(--ink-secondary)]'
                )}
              >
                <span
                  className={clsx(
                    'w-1.5 h-1.5 rounded-full',
                    openApisEnabled ? 'bg-[var(--accent-cobalt)]' : 'bg-[var(--ink-muted)]'
                  )}
                />
                {openApisEnabled ? 'Live API Mode' : 'Preview Snapshot'}
              </span>
              {!openApisEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playTick();
                    onOpenConnections();
                  }}
                  className="baseline-chip cursor-pointer hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)] transition-colors active:scale-[0.98]"
                >
                  <PlugsConnected size={12} weight="regular" />
                  Connect Live APIs
                </button>
              )}
            </div>

            <h1 className="text-xl sm:text-2xl font-medium tracking-[-0.025em] leading-snug max-w-2xl">
              <span className="text-[var(--ink-secondary)]">Genomic variant curation and biomedical literature: </span>
              <span className="text-[var(--ink-primary)]">
                inspect DeepVariant VCF quality, ClinVar impact, and citation-ranked papers.
              </span>
            </h1>
          </div>
        </div>

        {/* Segmented Liquid Glass Pill Tabs */}
        <div
          role="tablist"
          aria-label="DeepVariant and Literature workspaces"
          className="liquid-glass-pill inline-flex p-1 rounded-full self-start lg:self-auto"
        >
          {(
            [
              { id: 'deepvariant', label: 'DeepVariant & VCF Inspector', icon: Dna },
              { id: 'literature', label: 'Scientific Literature Explorer', icon: Books },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => {
                  soundEngine.playTick();
                  setActiveTab(tab.id);
                }}
                className={clsx(
                  'relative px-4 py-2 rounded-full text-xs font-medium tracking-[-0.01em] transition-colors flex items-center gap-2 cursor-pointer active:scale-[0.98]',
                  isActive ? 'text-white' : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="dv-active-tab-pill"
                    transition={{ duration: prefersReducedMotion ? 0 : 0.34, ease: EASE_EXPO }}
                    className="absolute inset-0 rounded-full bg-[var(--accent-cobalt)] shadow-[0_6px_20px_rgba(0,85,255,0.35)]"
                  />
                )}
                <Icon size={14} weight="regular" className="relative z-10" />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="baseline-dashed-rule" />

      <AnimatePresence mode="wait">
        {activeTab === 'deepvariant' ? (
          <motion.div
            key="tab-deepvariant"
            initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: prefersReducedMotion ? 0 : -8 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.32, ease: EASE_EXPO }}
            className="space-y-6"
          >
            {/* VCF Intake + KPI Strip */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
              {/* VCF Dropzone & Paste Console */}
              <LiquidGlassCard className="xl:col-span-7" padding="md">
                <div className="flex items-center justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] text-[var(--ink-muted)] select-none">+</span>
                    <h2 className="text-sm font-medium tracking-[-0.015em] text-[var(--ink-primary)]">
                      VCF 4.x Intake &amp; Ensembl VEP / ClinVar Annotator
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    {uploadedFileName && (
                      <span className="baseline-chip">{uploadedFileName}</span>
                    )}
                    <span className="baseline-chip">
                      {variantSource === 'live' ? 'Live Ensembl VEP' : 'Curated Preview'}
                    </span>
                  </div>
                </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(true);
                  }}
                  onDragLeave={() => setIsDraggingFile(false)}
                  onDrop={handleDrop}
                  className={clsx(
                    'rounded-2xl border border-dashed transition-colors p-3 mb-3',
                    isDraggingFile
                      ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)]'
                      : 'border-[var(--hairline-strong)] bg-[var(--surface-canvas)]/45'
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-[var(--hairline)]">
                    <div className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
                      <FileArrowUp size={15} weight="light" className="text-[var(--accent-cobalt)]" />
                      <span>Drop a `.vcf` file here or paste DeepVariant / shorthand `chr:pos:ref&gt;alt` lines</span>
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".vcf,.txt,.tsv"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleFileRead(f);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playTick();
                        fileInputRef.current?.click();
                      }}
                      className="baseline-chip cursor-pointer hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)] transition-colors active:scale-[0.98]"
                    >
                      Browse .vcf
                    </button>
                  </div>

                  <textarea
                    value={vcfText}
                    onChange={(e) => setVcfText(e.target.value)}
                    rows={5}
                    spellCheck={false}
                    aria-label="VCF variant lines"
                    placeholder="Paste VCF records or chr17:7675088:C>T lines..."
                    className="w-full bg-transparent font-mono text-[11px] leading-relaxed text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none resize-y"
                  />
                </div>

                {variantError && (
                  <div className="mb-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs text-rose-400">
                    <span className="flex items-center gap-2">
                      <WarningCircle size={15} weight="regular" />
                      {variantError}
                    </span>
                    <button
                      type="button"
                      onClick={handleAnnotatePasted}
                      className="font-mono underline underline-offset-2 cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <SplitCurtainButton
                      label={loadingVariants ? 'Annotating Panel...' : 'Annotate Sample Oncology Panel'}
                      variant="cobalt"
                      disabled={loadingVariants}
                      icon={<Sparkle size={13} weight="regular" />}
                      onClick={handleAnnotateSamplePanel}
                    />
                    <SplitCurtainButton
                      label="Annotate Pasted VCF"
                      variant="default"
                      disabled={loadingVariants}
                      onClick={handleAnnotatePasted}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleExportAnnotated}
                    className="baseline-chip cursor-pointer hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)] transition-colors active:scale-[0.98]"
                  >
                    <DownloadSimple size={12} weight="regular" />
                    {exportMessage || 'Export JSON'}
                  </button>
                </div>
              </LiquidGlassCard>

              {/* Swiss 2x2 KPI Telemetry Matrix */}
              <LiquidGlassCard className="xl:col-span-5" padding="md">
                <div className="flex items-center justify-between mb-3">
                  <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                    Callset Telemetry
                  </span>
                  <span className="font-mono text-[10px] text-[var(--ink-muted)] select-none">+</span>
                </div>

                <div className="relative grid grid-cols-2 border border-[var(--hairline)] rounded-2xl overflow-hidden">
                  {/* Center hairline crosshair */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 font-mono text-[11px] text-[var(--ink-muted)] bg-[var(--surface-canvas)]/70 px-1 rounded"
                  >
                    +
                  </span>

                  <div className="p-4 border-r border-b border-[var(--hairline)]">
                    <div className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                      Annotated Calls
                    </div>
                    <div className="mt-1.5 flex items-baseline gap-2">
                      <span className="font-editorial text-3xl text-[var(--ink-primary)] tabular-nums">
                        {qcMetrics.total}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                        {qcMetrics.pathogenic} pathogenic
                      </span>
                    </div>
                  </div>

                  <div className="p-4 border-b border-[var(--hairline)]">
                    <div className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                      Mean Phred QUAL
                    </div>
                    <div className="mt-1.5 flex items-baseline gap-2">
                      <span className="font-editorial text-3xl text-[var(--ink-primary)] tabular-nums">
                        {qcMetrics.meanQual.toFixed(1)}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--accent-cobalt)]">
                        Q{Math.round(qcMetrics.meanQual)}
                      </span>
                    </div>
                  </div>

                  <div className="p-4 border-r border-[var(--hairline)]">
                    <div className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                      Median Depth (DP)
                    </div>
                    <div className="mt-1.5 flex items-baseline gap-2">
                      <span className="font-editorial text-3xl text-[var(--ink-primary)] tabular-nums">
                        {qcMetrics.medianDepth}x
                      </span>
                      <span className="font-mono text-[11px] text-[var(--ink-muted)]">reads</span>
                    </div>
                  </div>

                  <div className="p-4">
                    <div className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                      SNV Ti / Tv Ratio
                    </div>
                    <div className="mt-1.5 flex items-baseline gap-2">
                      <span className="font-editorial text-3xl text-[var(--ink-primary)] tabular-nums">
                        {qcMetrics.titv.ratio.toFixed(2)}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                        {qcMetrics.titv.transitions}:{qcMetrics.titv.transversions}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ink-secondary)]">
                  <span>Exome baseline expected Ti/Tv: 2.0 to 3.0</span>
                  <span className="font-mono text-[var(--ink-muted)]">GRCh38 / Ensembl VEP</span>
                </div>
              </LiquidGlassCard>
            </div>

            {/* Two Side-by-Side Custom SVG Plots */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
              {/* Plot 1: QUAL vs VAF Scatter Plot */}
              <LiquidGlassCard className="xl:col-span-7" padding="md">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-[var(--ink-muted)]">FIG 07.A</span>
                      <h3 className="text-sm font-medium text-[var(--ink-primary)]">
                        Variant Quality (QUAL) vs Variant Allele Frequency (VAF)
                      </h3>
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                      Point radius scales with read depth (DP); color encodes ClinVar clinical significance.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      { label: 'Pathogenic', color: '#e11d48' },
                      { label: 'VUS', color: '#d97706' },
                      { label: 'Benign', color: '#10b981' },
                      { label: 'Other', color: '#0055ff' },
                    ].map((item) => (
                      <span key={item.label} className="inline-flex items-center gap-1.5 font-mono text-[10px] text-[var(--ink-secondary)]">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color }} />
                        {item.label}
                      </span>
                    ))}
                  </div>
                </div>

                {loadingVariants ? (
                  <div className="h-[290px] rounded-2xl border border-[var(--hairline)] bg-[var(--surface-canvas)]/40 animate-pulse flex items-center justify-center">
                    <span className="font-mono text-xs text-[var(--ink-muted)]">
                      Querying Ensembl VEP and computing callset distributions...
                    </span>
                  </div>
                ) : (
                  <div className="relative rounded-2xl border border-[var(--hairline)] bg-[var(--surface-canvas)]/45 p-2">
                    <svg
                      viewBox={`0 0 ${scatterW} ${scatterH}`}
                      className="w-full h-auto block select-none"
                      role="img"
                      aria-label="Scatter plot of Phred QUAL versus Variant Allele Frequency"
                    >
                      {/* Horizontal grid lines */}
                      {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                        const y = padT + plotH * (1 - frac);
                        const val = Math.round(maxQual * frac);
                        return (
                          <g key={`y-${frac}`}>
                            <line
                              x1={padL}
                              x2={padL + plotW}
                              y1={y}
                              y2={y}
                              stroke="var(--hairline)"
                              strokeWidth="1"
                            />
                            <text
                              x={padL - 8}
                              y={y + 3.5}
                              textAnchor="end"
                              fill="var(--ink-muted)"
                              fontSize="10"
                              fontFamily="var(--font-mono)"
                            >
                              {val}
                            </text>
                          </g>
                        );
                      })}

                      {/* Vertical VAF grid lines */}
                      {[0, 0.2, 0.4, 0.5, 0.6, 0.8, 1.0].map((vafTick) => {
                        const x = padL + vafTick * plotW;
                        const isHet = vafTick === 0.5;
                        return (
                          <g key={`x-${vafTick}`}>
                            <line
                              x1={x}
                              x2={x}
                              y1={padT}
                              y2={padT + plotH}
                              stroke={isHet ? 'var(--accent-cobalt)' : 'var(--hairline)'}
                              strokeOpacity={isHet ? 0.55 : 1}
                              strokeDasharray={isHet ? '3 4' : undefined}
                              strokeWidth="1"
                            />
                            <text
                              x={x}
                              y={padT + plotH + 16}
                              textAnchor="middle"
                              fill={isHet ? 'var(--accent-cobalt)' : 'var(--ink-muted)'}
                              fontSize="10"
                              fontFamily="var(--font-mono)"
                            >
                              {vafTick.toFixed(1)}
                            </text>
                          </g>
                        );
                      })}

                      {/* Het guide label */}
                      <text
                        x={padL + 0.5 * plotW + 5}
                        y={padT + 11}
                        fill="var(--accent-cobalt)"
                        fontSize="9"
                        fontFamily="var(--font-mono)"
                      >
                        HET 0.50
                      </text>

                      {/* Axis titles */}
                      <text
                        x={padL + plotW / 2}
                        y={scatterH - 6}
                        textAnchor="middle"
                        fill="var(--ink-secondary)"
                        fontSize="10"
                        fontFamily="var(--font-mono)"
                      >
                        Variant Allele Frequency (VAF)
                      </text>
                      <text
                        x={14}
                        y={padT + plotH / 2}
                        textAnchor="middle"
                        fill="var(--ink-secondary)"
                        fontSize="10"
                        fontFamily="var(--font-mono)"
                        transform={`rotate(-90 14 ${padT + plotH / 2})`}
                      >
                        Phred QUAL
                      </text>

                      {/* Data points */}
                      {variants.map((v) => {
                        const cx = padL + Math.min(1, Math.max(0, v.vaf)) * plotW;
                        const cy = padT + plotH * (1 - Math.min(maxQual, Math.max(0, v.qual)) / maxQual);
                        const r = Math.min(15, Math.max(5.5, Math.sqrt(Math.max(10, v.depth)) * 1.15));
                        const fill = clinvarColor(v.clinvar);
                        const isSelected = selectedVariantId === v.id;
                        const isHovered = hoveredVariantId === v.id;

                        return (
                          <g
                            key={v.id}
                            className="cursor-pointer"
                            onMouseEnter={() => setHoveredVariantId(v.id)}
                            onMouseLeave={() => setHoveredVariantId(null)}
                            onClick={() => {
                              soundEngine.playTick();
                              setSelectedVariantId(v.id);
                            }}
                          >
                            {(isSelected || isHovered) && (
                              <circle
                                cx={cx}
                                cy={cy}
                                r={r + 5}
                                fill="none"
                                stroke={fill}
                                strokeOpacity={0.55}
                                strokeWidth={1.5}
                              />
                            )}
                            <circle
                              cx={cx}
                              cy={cy}
                              r={r}
                              fill={fill}
                              fillOpacity={isSelected || isHovered ? 0.92 : 0.72}
                              stroke={darkTheme ? '#f5f7fb' : '#0b0d12'}
                              strokeOpacity={isSelected ? 0.9 : 0.3}
                              strokeWidth={isSelected ? 1.5 : 1}
                            />
                            <text
                              x={cx}
                              y={cy - r - 5}
                              textAnchor="middle"
                              fill="var(--ink-primary)"
                              fontSize="9.5"
                              fontFamily="var(--font-mono)"
                              opacity={isSelected || isHovered ? 1 : 0.75}
                            >
                              {v.gene}
                            </text>
                          </g>
                        );
                      })}
                    </svg>

                    {/* Active point inspector bar */}
                    {activeScatterVariant && (
                      <div className="mt-2 pt-2.5 border-t border-[var(--hairline)] px-2 pb-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: clinvarColor(activeScatterVariant.clinvar) }}
                          />
                          <span className="font-medium text-[var(--ink-primary)]">
                            {activeScatterVariant.gene}
                          </span>
                          <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
                            {activeScatterVariant.chrom}:{activeScatterVariant.pos.toLocaleString()} {activeScatterVariant.ref}&gt;{activeScatterVariant.alt}
                          </span>
                          <span className="baseline-chip">{formatClinvarLabel(activeScatterVariant.clinvar)}</span>
                        </div>
                        <div className="flex items-center gap-3 font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
                          <span>QUAL {activeScatterVariant.qual.toFixed(1)}</span>
                          <span>VAF {(activeScatterVariant.vaf * 100).toFixed(1)}%</span>
                          <span>DP {activeScatterVariant.depth}x</span>
                          <span>GQ {activeScatterVariant.gq}</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </LiquidGlassCard>

              {/* Plot 2: Ti/Tv Spectrum & Consequence Breakdown */}
              <LiquidGlassCard className="xl:col-span-5" padding="md">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-[var(--ink-muted)] whitespace-nowrap shrink-0">FIG 07.B</span>
                      <h3 className="text-sm font-medium text-[var(--ink-primary)] truncate">
                        Ti/Tv Spectrum &amp; Consequences
                      </h3>
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                      Pyrimidine-normalized SNV channels and VEP consequence counts.
                    </p>
                  </div>
                  <span className="baseline-chip shrink-0">
                    Ti/Tv {qcMetrics.titv.ratio.toFixed(2)}
                  </span>
                </div>

                {/* Ti/Tv Ring + 6-Channel Substitution Bar SVG */}
                <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface-canvas)]/45 p-3.5">
                  <div className="flex items-center gap-4">
                    {/* Donut Gauge */}
                    <svg width="96" height="96" viewBox="0 0 96 96" className="shrink-0" role="img" aria-label="Transition versus transversion ring chart">
                      {(() => {
                        const r = 36;
                        const circ = 2 * Math.PI * r;
                        const snvTotal = Math.max(1, qcMetrics.titv.transitions + qcMetrics.titv.transversions);
                        const tiFrac = qcMetrics.titv.transitions / snvTotal;
                        const tiLen = circ * tiFrac;
                        return (
                          <g>
                            <circle
                              cx="48"
                              cy="48"
                              r={r}
                              fill="none"
                              stroke="var(--hairline-strong)"
                              strokeWidth="8"
                            />
                            <circle
                              cx="48"
                              cy="48"
                              r={r}
                              fill="none"
                              stroke="var(--accent-cobalt)"
                              strokeWidth="8"
                              strokeDasharray={`${tiLen} ${circ}`}
                              strokeLinecap="round"
                              transform="rotate(-90 48 48)"
                            />
                            <text
                              x="48"
                              y="45"
                              textAnchor="middle"
                              fill="var(--ink-primary)"
                              fontSize="15"
                              fontFamily="var(--font-mono)"
                              fontWeight="600"
                            >
                              {qcMetrics.titv.ratio.toFixed(2)}
                            </text>
                            <text
                              x="48"
                              y="59"
                              textAnchor="middle"
                              fill="var(--ink-muted)"
                              fontSize="9"
                              fontFamily="var(--font-mono)"
                            >
                              Ti / Tv
                            </text>
                          </g>
                        );
                      })()}
                    </svg>

                    {/* 6-Channel SNV Spectrum SVG */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between text-[11px] font-mono text-[var(--ink-secondary)] mb-1.5">
                        <span>Transitions: {qcMetrics.titv.transitions}</span>
                        <span>Transversions: {qcMetrics.titv.transversions}</span>
                      </div>
                      <svg viewBox="0 0 240 100" className="w-full h-auto block overflow-visible" role="img" aria-label="Six-channel SNV substitution spectrum">
                        {spectrumEntries.map(([channel, count], idx) => {
                          const colW = 34;
                          const gap = 6;
                          const x = idx * (colW + gap) + 4;
                          const barMaxH = 54;
                          const h = Math.max(4, (count / maxSpectrumCount) * barMaxH);
                          const y = 74 - h;
                          const isTransition = channel === 'C>T' || channel === 'T>C';
                          return (
                            <g key={channel}>
                              <rect
                                x={x}
                                y={20}
                                width={colW}
                                height={barMaxH}
                                rx="5"
                                fill="var(--hairline)"
                                fillOpacity={0.35}
                              />
                              <rect
                                x={x}
                                y={y}
                                width={colW}
                                height={h}
                                rx="5"
                                fill={isTransition ? 'var(--accent-cobalt)' : 'var(--ink-secondary)'}
                                fillOpacity={isTransition ? 0.9 : 0.65}
                              />
                              <text
                                x={x + colW / 2}
                                y={y - 5}
                                textAnchor="middle"
                                fill="var(--ink-primary)"
                                fontSize="9.5"
                                fontFamily="var(--font-mono)"
                              >
                                {count}
                              </text>
                              <text
                                x={x + colW / 2}
                                y={91}
                                textAnchor="middle"
                                fill={isTransition ? 'var(--accent-cobalt)' : 'var(--ink-muted)'}
                                fontSize="9.5"
                                fontFamily="var(--font-mono)"
                              >
                                {channel}
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                  </div>

                  <div className="baseline-dashed-rule my-3.5" />

                  {/* Consequence Breakdown */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                        VEP Consequence Breakdown
                      </span>
                      <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                        {qcMetrics.consequences.length} classes
                      </span>
                    </div>
                    {qcMetrics.consequences.slice(0, 5).map((item, idx) => (
                      <div key={item.name} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono text-[11px] text-[var(--ink-primary)] truncate">
                            {formatConsequence(item.name)}
                          </span>
                          <span className="font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums shrink-0 ml-2">
                            {item.count} ({item.pct.toFixed(0)}%)
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-[var(--hairline)] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${Math.max(6, item.pct)}%`,
                              backgroundColor: idx === 0 ? 'var(--accent-cobalt)' : 'var(--ink-secondary)',
                              opacity: idx === 0 ? 0.92 : 0.55,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </LiquidGlassCard>
            </div>

            {/* Filterable Variant Table */}
            <LiquidGlassCard padding="md">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between mb-4">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] text-[var(--ink-muted)]">+</span>
                  <h3 className="text-sm font-medium text-[var(--ink-primary)]">
                    Annotated Variant Table
                  </h3>
                  <span className="baseline-chip tabular-nums">
                    {filteredVariants.length} / {variants.length}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Search box */}
                  <div className="relative">
                    <MagnifyingGlass
                      size={13}
                      weight="regular"
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]"
                    />
                    <input
                      type="text"
                      value={tableSearch}
                      onChange={(e) => setTableSearch(e.target.value)}
                      placeholder="Filter gene, locus, consequence..."
                      className="pl-8 pr-3 py-1.5 rounded-full text-xs bg-[var(--surface-glass-pill)] border border-[var(--hairline-strong)] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent-cobalt)] w-56"
                    />
                  </div>

                  {/* ClinVar filter pills */}
                  <div className="inline-flex items-center gap-1 p-0.5 rounded-full border border-[var(--hairline)] bg-[var(--surface-canvas)]/40">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'pathogenic', label: 'Pathogenic' },
                        { id: 'vus', label: 'VUS' },
                        { id: 'benign', label: 'Benign' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playTick();
                          setClinvarFilter(f.id);
                        }}
                        className={clsx(
                          'px-2.5 py-1 rounded-full font-mono text-[10px] transition-colors cursor-pointer active:scale-[0.98]',
                          clinvarFilter === f.id
                            ? 'bg-[var(--accent-cobalt)] text-white'
                            : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        )}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playTick();
                      setPassOnly((prev) => !prev);
                    }}
                    className={clsx(
                      'baseline-chip cursor-pointer transition-colors active:scale-[0.98]',
                      passOnly && 'border-[var(--accent-cobalt)] text-[var(--accent-cobalt)]'
                    )}
                  >
                    <Funnel size={11} weight="regular" />
                    PASS Only
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-[var(--hairline)]">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--hairline)] bg-[var(--surface-canvas)]/45 font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                      <th className="py-2.5 px-3.5">
                        <button
                          type="button"
                          onClick={() => toggleSort('pos')}
                          className="inline-flex items-center gap-1 hover:text-[var(--ink-primary)] cursor-pointer"
                        >
                          Locus <ArrowsDownUp size={11} weight="light" />
                        </button>
                      </th>
                      <th className="py-2.5 px-3">Gene</th>
                      <th className="py-2.5 px-3">Ref&gt;Alt</th>
                      <th className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => toggleSort('vaf')}
                          className="inline-flex items-center gap-1 hover:text-[var(--ink-primary)] cursor-pointer"
                        >
                          VAF <ArrowsDownUp size={11} weight="light" />
                        </button>
                      </th>
                      <th className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => toggleSort('depth')}
                          className="inline-flex items-center gap-1 hover:text-[var(--ink-primary)] cursor-pointer"
                        >
                          Depth <ArrowsDownUp size={11} weight="light" />
                        </button>
                      </th>
                      <th className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => toggleSort('qual')}
                          className="inline-flex items-center gap-1 hover:text-[var(--ink-primary)] cursor-pointer"
                        >
                          QUAL <ArrowsDownUp size={11} weight="light" />
                        </button>
                      </th>
                      <th className="py-2.5 px-3">Consequence</th>
                      <th className="py-2.5 px-3.5">ClinVar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--hairline)] text-xs">
                    {filteredVariants.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-[var(--ink-muted)] font-mono text-xs">
                          No variants match the active filter criteria.
                        </td>
                      </tr>
                    ) : (
                      filteredVariants.map((v) => {
                        const isSelected = selectedVariantId === v.id;
                        const cColor = clinvarColor(v.clinvar);
                        return (
                          <tr
                            key={v.id}
                            onClick={() => {
                              soundEngine.playTick();
                              setSelectedVariantId(v.id);
                            }}
                            className={clsx(
                              'cursor-pointer transition-colors',
                              isSelected
                                ? 'bg-[var(--accent-cobalt-soft)]'
                                : 'hover:bg-[var(--surface-glass-pill)]/50'
                            )}
                          >
                            <td className="py-2.5 px-3.5 font-mono text-[11px] text-[var(--ink-primary)] tabular-nums whitespace-nowrap">
                              {v.chrom}:{v.pos.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-3 font-medium text-[var(--ink-primary)]">
                              <div className="flex items-center gap-1.5">
                                <span>{v.gene}</span>
                                {typeof v.alphaMissense === 'number' && (
                                  <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                                    AM {v.alphaMissense.toFixed(2)}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--accent-cobalt)]">
                              {v.ref}&gt;{v.alt}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[11px] tabular-nums">
                              <div className="flex items-center gap-2">
                                <span className="w-10 text-[var(--ink-primary)]">{(v.vaf * 100).toFixed(0)}%</span>
                                <div className="w-14 h-1.5 rounded-full bg-[var(--hairline)] overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-[var(--accent-cobalt)]"
                                    style={{ width: `${Math.min(100, v.vaf * 100)}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
                              {v.depth}x
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--ink-primary)] tabular-nums">
                              {v.qual.toFixed(1)}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--ink-secondary)]">
                              {formatConsequence(v.consequence)}
                            </td>
                            <td className="py-2.5 px-3.5">
                              <span
                                className="inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-0.5 font-mono text-[10px] whitespace-nowrap"
                                style={{
                                  borderColor: `${cColor}55`,
                                  backgroundColor: `${cColor}16`,
                                  color: cColor,
                                }}
                              >
                                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: cColor }} />
                                {formatClinvarLabel(v.clinvar)}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </LiquidGlassCard>
          </motion.div>
        ) : (
          <motion.div
            key="tab-literature"
            initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: prefersReducedMotion ? 0 : -8 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.32, ease: EASE_EXPO }}
            className="space-y-6"
          >
            {/* Literature Search Bar & Quick Topic Pills */}
            <LiquidGlassCard padding="md">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runLitSearch(litQuery);
                }}
                className="flex flex-col gap-3 md:flex-row md:items-center"
              >
                <div className="relative flex-1">
                  <MagnifyingGlass
                    size={16}
                    weight="regular"
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]"
                  />
                  <input
                    type="text"
                    value={litQuery}
                    onChange={(e) => setLitQuery(e.target.value)}
                    placeholder="Search Europe PMC (e.g., AlphaFold 3, AlphaGenome splicing, TxGemma ADMET)..."
                    className="w-full pl-11 pr-4 py-2.5 rounded-full text-sm bg-[var(--surface-glass-pill)] border border-[var(--hairline-strong)] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent-cobalt)]"
                  />
                </div>
                <SplitCurtainButton
                  type="submit"
                  variant="cobalt"
                  disabled={loadingLit}
                  label={loadingLit ? 'Searching...' : 'Search Europe PMC'}
                  icon={<BookOpenText size={13} weight="regular" />}
                />
              </form>

              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink-muted)] mr-1">
                    Curated Topics:
                  </span>
                  {LITERATURE_TOPICS.map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => {
                        soundEngine.playTick();
                        setLitQuery(topic);
                        void runLitSearch(topic);
                      }}
                      className={clsx(
                        'baseline-chip cursor-pointer transition-colors active:scale-[0.98]',
                        litQuery.toLowerCase() === topic.toLowerCase()
                          ? 'border-[var(--accent-cobalt)] text-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)]'
                          : 'hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)]'
                      )}
                    >
                      {topic}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playTick();
                      setOpenAccessOnly((prev) => !prev);
                    }}
                    className={clsx(
                      'baseline-chip cursor-pointer transition-colors active:scale-[0.98]',
                      openAccessOnly && 'border-[var(--accent-cobalt)] text-[var(--accent-cobalt)]'
                    )}
                  >
                    Open Access Only
                  </button>

                  <div className="inline-flex items-center p-0.5 rounded-full border border-[var(--hairline)] bg-[var(--surface-canvas)]/40">
                    {(
                      [
                        { id: 'cited', label: 'Most Cited' },
                        { id: 'year', label: 'Newest' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playTick();
                          setLitSort(opt.id);
                        }}
                        className={clsx(
                          'px-2.5 py-1 rounded-full font-mono text-[10px] cursor-pointer transition-colors active:scale-[0.98]',
                          litSort === opt.id
                            ? 'bg-[var(--accent-cobalt)] text-white'
                            : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <span className="baseline-chip">
                    {litSource === 'live' ? 'Europe PMC Live' : 'Curated Snapshot'}
                  </span>
                </div>
              </div>

              {litError && (
                <div className="mt-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 flex items-center justify-between text-xs text-rose-400">
                  <span className="flex items-center gap-2">
                    <WarningCircle size={15} weight="regular" />
                    {litError}
                  </span>
                  <button
                    type="button"
                    onClick={() => void runLitSearch(litQuery)}
                    className="font-mono underline cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              )}
            </LiquidGlassCard>

            {/* Papers Editorial Grid */}
            {loadingLit ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {[0, 1, 2, 3].map((i) => (
                  <LiquidGlassCard key={i} padding="md">
                    <div className="space-y-3 animate-pulse">
                      <div className="flex justify-between">
                        <div className="h-4 w-28 rounded bg-[var(--hairline-strong)]" />
                        <div className="h-4 w-20 rounded bg-[var(--hairline)]" />
                      </div>
                      <div className="h-5 w-4/5 rounded bg-[var(--hairline-strong)]" />
                      <div className="h-4 w-3/5 rounded bg-[var(--hairline)]" />
                      <div className="h-12 w-full rounded bg-[var(--hairline)]/60" />
                    </div>
                  </LiquidGlassCard>
                ))}
              </div>
            ) : sortedPapers.length === 0 ? (
              <LiquidGlassCard padding="lg">
                <div className="text-center py-6 space-y-2">
                  <p className="text-sm text-[var(--ink-primary)]">
                    No matching publications under the active filters.
                  </p>
                  <p className="text-xs text-[var(--ink-secondary)]">
                    Try disabling Open Access Only or broadening your Europe PMC search query.
                  </p>
                </div>
              </LiquidGlassCard>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {sortedPapers.map((paper, idx) => {
                  const isExpanded = Boolean(expandedPaperIds[paper.id]);
                  const isCopied = copiedBibtexId === paper.id;
                  return (
                    <LiquidGlassCard key={`${paper.id}-${idx}`} padding="md">
                      <div className="flex flex-col h-full justify-between gap-4">
                        <div className="space-y-2.5">
                          {/* Top metadata row */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-[10px] text-[var(--ink-muted)] mr-1">
                                {String(idx + 1).padStart(2, '0')}
                              </span>
                              <span className="baseline-chip border-[var(--accent-cobalt)]/40 text-[var(--accent-cobalt)] tabular-nums">
                                <Quotes size={11} weight="regular" />
                                {paper.citedByCount.toLocaleString()} citations
                              </span>
                              {paper.isOpenAccess && (
                                <span className="baseline-chip border-emerald-500/40 text-emerald-500">
                                  Open Access
                                </span>
                              )}
                            </div>
                            <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
                              {paper.journal} / {paper.year || 'n.d.'}
                            </span>
                          </div>

                          {/* Title */}
                          <h3 className="text-[15px] font-medium leading-snug tracking-[-0.015em] text-[var(--ink-primary)]">
                            {paper.title}
                          </h3>

                          {/* Authors */}
                          <p className="text-xs text-[var(--ink-secondary)] line-clamp-2 leading-relaxed">
                            {paper.authors}
                          </p>

                          {/* Expandable Abstract */}
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                soundEngine.playTick();
                                setExpandedPaperIds((prev) => ({ ...prev, [paper.id]: !prev[paper.id] }));
                              }}
                              className="font-mono text-[11px] text-[var(--accent-cobalt)] hover:underline underline-offset-4 cursor-pointer active:scale-[0.98]"
                            >
                              {isExpanded ? 'Hide Abstract' : 'Read Abstract'}
                            </button>

                            <AnimatePresence initial={false}>
                              {isExpanded && (
                                <motion.div
                                  initial={{ opacity: 0, y: prefersReducedMotion ? 0 : -4 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  exit={{ opacity: 0, y: prefersReducedMotion ? 0 : -4 }}
                                  transition={{ duration: prefersReducedMotion ? 0 : 0.22, ease: EASE_QUINT }}
                                  className="mt-2.5 rounded-xl border border-[var(--hairline)] bg-[var(--surface-canvas)]/50 p-3 text-xs leading-relaxed text-[var(--ink-secondary)]"
                                >
                                  {paper.abstractText || 'Abstract unavailable for this record.'}
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        </div>

                        {/* Footer Actions */}
                        <div className="pt-3 border-t border-[var(--hairline)] flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                            {paper.source} / ID {paper.id}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleCopyBibtex(paper)}
                              className={clsx(
                                'baseline-chip cursor-pointer transition-colors active:scale-[0.98]',
                                isCopied
                                  ? 'border-emerald-500/50 text-emerald-500'
                                  : 'hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)]'
                              )}
                            >
                              {isCopied ? <Check size={11} weight="regular" /> : <Copy size={11} weight="regular" />}
                              {isCopied ? 'BibTeX Copied' : 'Copy BibTeX'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenExternal(paper.url)}
                              className="baseline-chip cursor-pointer hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)] transition-colors active:scale-[0.98]"
                            >
                              Open Paper
                              <ArrowSquareOut size={11} weight="regular" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </LiquidGlassCard>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default DeepVariantModule;

import React, { useEffect, useState } from 'react';
import {
  X,
  ArrowUpRight,
  CheckCircle,
  WarningCircle,
  Eye,
  EyeSlash,
  ShieldCheck,
  PlugsConnected,
  Key,
  Globe,
  Cpu,
  CircleNotch,
  Check,
  Trash,
} from '@phosphor-icons/react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { clsx } from 'clsx';
import { saveCredentialsConfig, type ProvidersResponse } from '../lib/apiClient';
import { isDesktopApp } from '../lib/edition';
import { soundEngine } from '../lib/sound';
import type { ConnectionState, CredentialsConfig, ProviderStatus } from '../lib/types';
import { SplitCurtainButton } from './SplitCurtainButton';

const EASE_CUBIC = [0.22, 1, 0.36, 1] as const;

type CredentialFieldKey =
  | 'ALPHAGENOME_API_KEY'
  | 'GEMINI_API_KEY'
  | 'HF_TOKEN'
  | 'GCP_PROJECT_ID'
  | 'GCP_BUCKET'
  | 'OLLAMA_URL';

interface CredentialFieldMeta {
  key: CredentialFieldKey;
  label: string;
  placeholder: string;
  hint: string;
  docsUrl: string;
}

const CREDENTIAL_FIELDS: CredentialFieldMeta[] = [
  {
    key: 'ALPHAGENOME_API_KEY',
    label: 'ALPHAGENOME_API_KEY',
    placeholder: 'ag_live_...',
    hint: 'Enables live 1Mb regulatory tracks and AVI scoring via AlphaGenome v2 API.',
    docsUrl: 'https://alphagenome.google/api',
  },
  {
    key: 'GEMINI_API_KEY',
    label: 'GEMINI_API_KEY',
    placeholder: 'AIza...',
    hint: 'Powers Gemini Bio / TxGemma reasoning and therapeutic property synthesis.',
    docsUrl: 'https://ai.google.dev/',
  },
  {
    key: 'HF_TOKEN',
    label: 'HF_TOKEN',
    placeholder: 'hf_...',
    hint: 'Connects Hugging Face Inference for TxGemma and MedGemma endpoints.',
    docsUrl: 'https://huggingface.co/settings/tokens',
  },
  {
    key: 'GCP_PROJECT_ID',
    label: 'GCP_PROJECT_ID',
    placeholder: 'my-biotech-gcp-project',
    hint: 'Links Google Cloud Batch / NVIDIA L4 or A100 workflows for AlphaFold 3.',
    docsUrl: 'https://console.cloud.google.com/',
  },
  {
    key: 'GCP_BUCKET',
    label: 'GCP_BUCKET',
    placeholder: 'gs://my-af3-bucket',
    hint: 'Cloud Storage bucket used for AlphaFold 3 input JSON and output CIF bundles.',
    docsUrl: 'https://cloud.google.com/storage',
  },
  {
    key: 'OLLAMA_URL',
    label: 'OLLAMA_URL',
    placeholder: 'http://127.0.0.1:11434',
    hint: 'Optional local Ollama server for air-gapped TxGemma / MedGemma inference.',
    docsUrl: 'https://ollama.com/',
  },
];

export interface ConnectionsDrawerProps {
  open: boolean;
  onClose: () => void;
  providersStatus: ProvidersResponse | null;
  onUpdated: (next: ProvidersResponse) => void;
}

function getStatePresentation(state: ConnectionState): {
  label: string;
  dotClass: string;
  chipClass: string;
} {
  switch (state) {
    case 'connected':
      return {
        label: 'Live',
        dotClass: 'bg-emerald-600 [.dark_&]:bg-emerald-400',
        chipClass:
          'border-emerald-600/35 bg-emerald-500/12 text-emerald-700 [.dark_&]:border-emerald-400/35 [.dark_&]:text-emerald-300',
      };
    case 'ready':
      return {
        label: 'Ready',
        dotClass: 'bg-[var(--accent-cobalt)]',
        chipClass:
          'border-[var(--accent-cobalt)]/40 bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)] [.dark_&]:text-sky-300',
      };
    case 'needs_key':
      return {
        label: 'Needs Key',
        dotClass: 'bg-amber-600 [.dark_&]:bg-amber-400',
        chipClass:
          'border-amber-600/35 bg-amber-500/12 text-amber-800 [.dark_&]:border-amber-400/35 [.dark_&]:text-amber-300',
      };
    case 'error':
      return {
        label: 'Error',
        dotClass: 'bg-rose-600 [.dark_&]:bg-rose-400',
        chipClass:
          'border-rose-600/35 bg-rose-500/12 text-rose-700 [.dark_&]:border-rose-400/35 [.dark_&]:text-rose-300',
      };
    default:
      return {
        label: 'Standby',
        dotClass: 'bg-[var(--ink-muted)]',
        chipClass: 'border-[var(--hairline-strong)] text-[var(--ink-secondary)]',
      };
  }
}

export function ConnectionsDrawer({
  open,
  onClose,
  providersStatus,
  onUpdated,
}: ConnectionsDrawerProps) {
  const reducedMotion = useReducedMotion();
  const [openApisEnabled, setOpenApisEnabled] = useState<boolean>(
    Boolean(providersStatus?.openApisEnabled)
  );
  const [formValues, setFormValues] = useState<Record<CredentialFieldKey, string>>({
    ALPHAGENOME_API_KEY: '',
    GEMINI_API_KEY: '',
    HF_TOKEN: '',
    GCP_PROJECT_ID: '',
    GCP_BUCKET: '',
    OLLAMA_URL: '',
  });
  const [revealed, setRevealed] = useState<Record<CredentialFieldKey, boolean>>({
    ALPHAGENOME_API_KEY: false,
    GEMINI_API_KEY: false,
    HF_TOKEN: false,
    GCP_PROJECT_ID: false,
    GCP_BUCKET: false,
    OLLAMA_URL: false,
  });
  const [saving, setSaving] = useState(false);
  const [togglingOpen, setTogglingOpen] = useState(false);
  const [clearingKey, setClearingKey] = useState<CredentialFieldKey | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(
    null
  );

  useEffect(() => {
    if (providersStatus) {
      setOpenApisEnabled(Boolean(providersStatus.openApisEnabled));
    }
  }, [providersStatus]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleOpenExternal = (url: string) => {
    soundEngine.playTick();
    if (isDesktopApp() && window.biotechDesktop?.openExternal) {
      window.biotechDesktop.openExternal(url).catch(() => {
        window.open(url, '_blank', 'noopener,noreferrer');
      });
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleToggleOpenApis = async () => {
    const nextVal = !openApisEnabled;
    setOpenApisEnabled(nextVal);
    setTogglingOpen(true);
    setFeedback(null);
    soundEngine.playTick(nextVal ? 680 : 480, 0.025);
    try {
      const updated = await saveCredentialsConfig({ ENABLE_OPEN_APIS: nextVal });
      onUpdated(updated);
      soundEngine.playSuccess();
      setFeedback({
        kind: 'success',
        message: nextVal
          ? 'Open Scientific APIs enabled and connected.'
          : 'Open Scientific APIs switched to offline preview mode.',
      });
    } catch (err) {
      setOpenApisEnabled(!nextVal);
      setFeedback({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Failed to update Open API toggle.',
      });
    } finally {
      setTogglingOpen(false);
    }
  };

  const handleClearSingleKey = async (key: CredentialFieldKey) => {
    setClearingKey(key);
    setFeedback(null);
    soundEngine.playTick(440, 0.024);
    try {
      const updated = await saveCredentialsConfig({ [key]: '' });
      onUpdated(updated);
      setFormValues((prev) => ({ ...prev, [key]: '' }));
      setFeedback({ kind: 'success', message: `Cleared ${key} from local vault.` });
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: err instanceof Error ? err.message : `Failed to clear ${key}.`,
      });
    } finally {
      setClearingKey(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);

    const patch: CredentialsConfig = {
      ENABLE_OPEN_APIS: openApisEnabled,
    };

    (Object.keys(formValues) as CredentialFieldKey[]).forEach((key) => {
      const trimmed = formValues[key].trim();
      if (trimmed.length > 0) {
        patch[key] = trimmed;
      }
    });

    try {
      const updated = await saveCredentialsConfig(patch);
      onUpdated(updated);
      setFormValues({
        ALPHAGENOME_API_KEY: '',
        GEMINI_API_KEY: '',
        HF_TOKEN: '',
        GCP_PROJECT_ID: '',
        GCP_BUCKET: '',
        OLLAMA_URL: '',
      });
      soundEngine.playSuccess();
      setFeedback({
        kind: 'success',
        message: 'Credentials saved locally and providers reconnected.',
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Unable to save credentials.',
      });
    } finally {
      setSaving(false);
    }
  };

  const providers: ProviderStatus[] = providersStatus?.providers ?? [];
  const configuredMap = providersStatus?.credentialsConfigured ?? {};
  const pythonInfo = providersStatus?.python;
  const pythonPackages = Object.entries(pythonInfo?.packages ?? {});
  const liveCount = providers.filter(
    (p) => p.state === 'connected' || p.state === 'ready'
  ).length;

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Biotech Lab Connections and Credentials Hub"
        >
          {/* Backdrop Scrim */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={reducedMotion ? { duration: 0.01 } : { duration: 0.24, ease: EASE_CUBIC }}
            onClick={onClose}
            className="absolute inset-0 bg-black/45 backdrop-blur-[4px]"
          />

          {/* Slide-Over Machined Liquid Glass Drawer */}
          <motion.div
            initial={reducedMotion ? { opacity: 0 } : { x: '100%', opacity: 0.85 }}
            animate={{ x: 0, opacity: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { x: '100%', opacity: 0.85 }}
            transition={reducedMotion ? { duration: 0.01 } : { duration: 0.38, ease: EASE_CUBIC }}
            className="liquid-glass-chrome relative z-10 flex h-full w-full max-w-[540px] flex-col overflow-hidden border-y-0 border-r-0 border-l border-[var(--hairline-strong)]"
          >
            {/* Header with Architectural '+' Registration Crosshairs */}
            <div className="relative shrink-0 px-6 pt-5 pb-4">
              <span
                aria-hidden="true"
                className="pointer-events-none select-none absolute top-1.5 left-2 z-20 font-mono text-[9px] leading-none text-[var(--ink-muted)]/70"
              >
                +
              </span>
              <span
                aria-hidden="true"
                className="pointer-events-none select-none absolute top-1.5 right-2 z-20 font-mono text-[9px] leading-none text-[var(--ink-muted)]/70"
              >
                +
              </span>

              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="baseline-chip border-[var(--accent-cobalt)]/40 bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)] [.dark_&]:text-sky-300">
                      <PlugsConnected size={12} weight="regular" />
                      CONNECTORS
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[var(--ink-muted)]">
                      {liveCount}/{providers.length || 7} ACTIVE
                    </span>
                  </div>
                  <h2 className="mt-2.5 text-[20px] font-semibold tracking-[-0.025em] text-[var(--ink-primary)]">
                    <span className="font-normal text-[var(--ink-secondary)]">
                      Biotech Lab /{' '}
                    </span>
                    Connections Hub
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playTick();
                    onClose();
                  }}
                  aria-label="Close connections drawer"
                  className="glass-btn h-7 w-7 rounded-full! p-0! text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                >
                  <X size={15} weight="regular" />
                </button>
              </div>
              <div className="baseline-dashed-rule mt-4" />
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 space-y-6 overflow-y-auto px-6 pb-6">
              {/* One-Click Toggle for Open Scientific APIs */}
              <div className="apple-liquid-glass rounded-[10px] border border-[var(--hairline-strong)] p-4">
                <div className="relative z-10 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Globe
                        size={16}
                        weight="regular"
                        className="shrink-0 text-[var(--accent-cobalt)]"
                      />
                      <span className="text-[13.5px] font-medium tracking-[-0.01em] text-[var(--ink-primary)]">
                        Open Scientific APIs (No Key Required)
                      </span>
                    </div>
                    <p className="mt-1 text-[12px] leading-relaxed text-[var(--ink-secondary)]">
                      AFDB EBI, AlphaMissense, Foldseek 3Di, STRING PPI, Open Targets, PubChem, ChEMBL, Ensembl, and Europe PMC.
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={openApisEnabled}
                    disabled={togglingOpen}
                    onClick={handleToggleOpenApis}
                    className={clsx(
                      'glass-btn shrink-0 px-3 py-1.5 font-mono text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-cobalt)]',
                      openApisEnabled
                        ? 'border-[var(--accent-cobalt)]! bg-none! bg-[var(--accent-cobalt)]! text-white! shadow-[0_4px_14px_var(--accent-cobalt-glow)]'
                        : 'text-[var(--ink-secondary)]',
                      togglingOpen && 'opacity-65'
                    )}
                  >
                    {togglingOpen ? (
                      <CircleNotch size={12} weight="regular" className="animate-spin" />
                    ) : (
                      <span
                        className={clsx(
                          'h-2 w-2 rounded-full',
                          openApisEnabled ? 'bg-white' : 'bg-[var(--ink-muted)]'
                        )}
                      />
                    )}
                    <span>{openApisEnabled ? 'Live On' : 'Preview'}</span>
                  </button>
                </div>
              </div>

              {/* Feedback Toast Banner */}
              {feedback && (
                <div
                  className={clsx(
                    'flex items-center gap-2 rounded-[10px] border px-3.5 py-2.5 text-[12px]',
                    feedback.kind === 'success'
                      ? 'border-emerald-600/35 bg-emerald-500/12 text-emerald-800 [.dark_&]:border-emerald-400/35 [.dark_&]:text-emerald-200'
                      : 'border-rose-600/35 bg-rose-500/12 text-rose-800 [.dark_&]:border-rose-400/35 [.dark_&]:text-rose-200'
                  )}
                >
                  {feedback.kind === 'success' ? (
                    <CheckCircle
                      size={15}
                      weight="regular"
                      className="shrink-0 text-emerald-700 [.dark_&]:text-emerald-300"
                    />
                  ) : (
                    <WarningCircle
                      size={15}
                      weight="regular"
                      className="shrink-0 text-rose-700 [.dark_&]:text-rose-300"
                    />
                  )}
                  <span>{feedback.message}</span>
                </div>
              )}

              {/* Provider Status Directory */}
              <section aria-label="Provider Status List">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-mono text-[11px] uppercase tracking-[0.05em] text-[var(--ink-muted)]">
                    01 / Provider Endpoints
                  </h3>
                  <span className="font-mono text-[10.5px] tabular-nums text-[var(--ink-muted)]">
                    {providers.length} REGISTERED
                  </span>
                </div>

                <div className="space-y-2.5">
                  {providers.map((provider) => {
                    const badge = getStatePresentation(provider.state);
                    return (
                      <div
                        key={provider.id}
                        className="rounded-[10px] border border-[var(--hairline)] bg-[var(--surface-glass-outer)] p-3.5 transition-colors hover:border-[var(--hairline-strong)]"
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[13px] font-medium tracking-[-0.015em] text-[var(--ink-primary)]">
                                {provider.name}
                              </span>
                              <span className="baseline-chip px-[6px] py-[2px] text-[10px]">
                                {provider.category}
                              </span>
                            </div>
                            <p className="mt-1 text-[11.5px] leading-snug text-[var(--ink-secondary)]">
                              {provider.description}
                            </p>
                          </div>

                          <span
                            className={clsx(
                              'baseline-chip shrink-0 px-[7px] py-[3px] text-[10.5px]',
                              badge.chipClass
                            )}
                          >
                            <span className={clsx('h-1.5 w-1.5 rounded-full', badge.dotClass)} />
                            {badge.label}
                          </span>
                        </div>

                        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[var(--hairline)] pt-2">
                          <span className="truncate font-mono text-[10.5px] text-[var(--ink-muted)]">
                            {provider.detail}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleOpenExternal(provider.docsUrl)}
                            className="glass-btn shrink-0 px-2 py-1 font-mono text-[10.5px]"
                          >
                            Docs
                            <ArrowUpRight size={11} weight="regular" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <div className="baseline-dashed-rule" />

              {/* Credentials Form */}
              <form id="biotech-lab-credentials-form" onSubmit={handleSave} className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.05em] text-[var(--ink-muted)]">
                    <Key size={13} weight="light" />
                    02 / API Keys & Cloud Bridge
                  </h3>
                  <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                    MASKED INPUT
                  </span>
                </div>

                <div className="space-y-3">
                  {CREDENTIAL_FIELDS.map((field) => {
                    const isConfigured = Boolean(configuredMap[field.key]);
                    const isShown = revealed[field.key];
                    const val = formValues[field.key];
                    const isClearing = clearingKey === field.key;

                    return (
                      <div
                        key={field.key}
                        className="rounded-[10px] border border-[var(--hairline)] bg-[var(--surface-glass-outer)] p-3"
                      >
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <label
                            htmlFor={`cred-${field.key}`}
                            className="font-mono text-[11px] font-medium text-[var(--ink-primary)]"
                          >
                            {field.label}
                          </label>

                          <div className="flex items-center gap-1.5">
                            {isConfigured && (
                              <span className="baseline-chip border-emerald-600/35 bg-emerald-500/12 text-[10px] text-emerald-700 [.dark_&]:border-emerald-400/35 [.dark_&]:text-emerald-300">
                                <Check size={10} weight="regular" />
                                Saved
                              </span>
                            )}
                            {isConfigured && (
                              <button
                                type="button"
                                disabled={isClearing}
                                onClick={() => handleClearSingleKey(field.key)}
                                title={`Remove saved ${field.key}`}
                                className="glass-btn px-2 py-0.5 font-mono text-[10px] text-rose-700 hover:border-rose-500/60 [.dark_&]:text-rose-300"
                              >
                                <Trash size={10} weight="light" />
                                Clear
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenExternal(field.docsUrl)}
                              className="glass-btn px-2 py-0.5 font-mono text-[10px]"
                            >
                              Get Key
                              <ArrowUpRight size={10} weight="regular" />
                            </button>
                          </div>
                        </div>

                        <div className="relative flex items-center">
                          <input
                            id={`cred-${field.key}`}
                            type={isShown ? 'text' : 'password'}
                            value={val}
                            autoComplete="off"
                            spellCheck={false}
                            onChange={(e) =>
                              setFormValues((prev) => ({
                                ...prev,
                                [field.key]: e.target.value,
                              }))
                            }
                            placeholder={
                              isConfigured
                                ? 'Configured locally (enter new value to replace)'
                                : field.placeholder
                            }
                            className="h-9 w-full rounded-[8px] border border-[var(--hairline-strong)] bg-[var(--surface-glass-core)] pr-10 pl-3 font-mono text-[12px] text-[var(--ink-primary)] transition-colors placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-cobalt)] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playTick(560, 0.018);
                              setRevealed((prev) => ({
                                ...prev,
                                [field.key]: !prev[field.key],
                              }));
                            }}
                            aria-label={isShown ? `Hide ${field.label}` : `Reveal ${field.label}`}
                            className="glass-btn absolute right-1.5 h-6 w-6 p-0! text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                          >
                            {isShown ? (
                              <EyeSlash size={13} weight="light" />
                            ) : (
                              <Eye size={13} weight="light" />
                            )}
                          </button>
                        </div>

                        <p className="mt-1.5 text-[11px] leading-snug text-[var(--ink-muted)]">
                          {field.hint}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </form>

              {/* Python SDK Diagnostics */}
              <section aria-label="Python SDK Diagnostics">
                <div className="baseline-dashed-rule mb-5" />
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.05em] text-[var(--ink-muted)]">
                    <Cpu size={13} weight="light" />
                    03 / Local Python Scientific Runtime
                  </h3>
                  <span
                    className={clsx(
                      'baseline-chip text-[10px]',
                      pythonInfo?.ok
                        ? 'border-emerald-600/35 bg-emerald-500/12 text-emerald-700 [.dark_&]:border-emerald-400/35 [.dark_&]:text-emerald-300'
                        : 'text-[var(--ink-muted)]'
                    )}
                  >
                    {pythonInfo?.ok ? 'SDK Bridge Active' : 'Browser / REST Mode'}
                  </span>
                </div>

                <div className="rounded-[10px] border border-[var(--hairline)] bg-[var(--surface-glass-outer)] p-3.5">
                  {pythonInfo?.python && (
                    <div className="mb-2.5 truncate font-mono text-[10.5px] text-[var(--ink-muted)]">
                      Runtime: {pythonInfo.python}
                    </div>
                  )}

                  {pythonPackages.length > 0 ? (
                    <div className="grid grid-cols-2 gap-2">
                      {pythonPackages.map(([pkgName, installed]) => (
                        <div
                          key={pkgName}
                          className="flex items-center justify-between gap-2 rounded-[8px] border border-[var(--hairline)] bg-[var(--surface-glass-core)] px-2.5 py-1.5"
                        >
                          <span className="truncate font-mono text-[11px] text-[var(--ink-primary)]">
                            {pkgName}
                          </span>
                          {installed ? (
                            <CheckCircle
                              size={14}
                              weight="regular"
                              className="shrink-0 text-emerald-700 [.dark_&]:text-emerald-300"
                            />
                          ) : (
                            <WarningCircle
                              size={14}
                              weight="light"
                              className="shrink-0 text-[var(--ink-muted)]"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11.5px] text-[var(--ink-secondary)]">
                      No local Python virtualenv detected in this web session. Direct REST bridges handle AFDB, Ensembl, Open Targets, PubChem, and Foldseek queries automatically.
                    </p>
                  )}
                </div>
              </section>

              {/* Local Privacy Notice */}
              <div className="relative rounded-[10px] border border-[var(--hairline)] bg-[var(--surface-glass-outer)] p-4">
                <span
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute top-1.5 left-2 font-mono text-[9px] leading-none text-[var(--ink-muted)]/70"
                >
                  +
                </span>
                <span
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute top-1.5 right-2 font-mono text-[9px] leading-none text-[var(--ink-muted)]/70"
                >
                  +
                </span>
                <span
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute bottom-1.5 left-2 font-mono text-[9px] leading-none text-[var(--ink-muted)]/70"
                >
                  +
                </span>
                <span
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute bottom-1.5 right-2 font-mono text-[9px] leading-none text-[var(--ink-muted)]/70"
                >
                  +
                </span>

                <div className="flex items-start gap-2.5 px-1">
                  <ShieldCheck
                    size={18}
                    weight="regular"
                    className="mt-0.5 shrink-0 text-[var(--accent-cobalt)]"
                  />
                  <div className="text-[11.5px] leading-relaxed text-[var(--ink-secondary)]">
                    <span className="font-medium text-[var(--ink-primary)]">
                      Local Vault Guarantee:{' '}
                    </span>
                    All API keys and cloud settings are stored exclusively on your device inside macOS Application Support (<code className="text-[10.5px]">credentials.json</code>, mode 0600) or local browser storage, and are never committed to Git or shared with external telemetry servers.
                  </div>
                </div>
              </div>
            </div>

            {/* Sticky Footer Action Bar */}
            <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[var(--hairline)] bg-[var(--surface-glass-core)] px-6 py-4">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playTick();
                  onClose();
                }}
                className="glass-btn px-4 py-2 text-[12.5px] font-medium"
              >
                Close
              </button>

              <SplitCurtainButton
                type="button"
                variant="cobalt"
                shape="machined"
                disabled={saving}
                label={saving ? 'Reconnecting...' : 'Save & Reconnect'}
                onClick={() => {
                  const form = document.getElementById(
                    'biotech-lab-credentials-form'
                  ) as HTMLFormElement | null;
                  form?.requestSubmit();
                }}
                icon={
                  saving ? (
                    <CircleNotch size={13} weight="regular" className="animate-spin" />
                  ) : (
                    <PlugsConnected size={13} weight="regular" />
                  )
                }
              />
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export default ConnectionsDrawer;

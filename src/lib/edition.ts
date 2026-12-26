import type { AppEdition } from './types';

declare global {
  interface Window {
    biotechDesktop?: {
      edition: AppEdition;
      platform: string;
      apiBaseUrl: string;
      getCredentialsStatus: () => Promise<Record<string, boolean | string>>;
      saveCredentials: (payload: Record<string, string | boolean>) => Promise<{ ok: boolean }>;
      openExternal: (url: string) => Promise<void>;
      saveFileDialog: (defaultName: string, content: string) => Promise<{ saved: boolean; path?: string }>;
    };
  }
}

export function getAppEdition(): AppEdition {
  if (typeof window !== 'undefined' && window.biotechDesktop?.edition) {
    return window.biotechDesktop.edition;
  }
  const envEd = import.meta.env.VITE_APP_EDITION;
  return envEd === 'personal' ? 'personal' : 'public';
}

export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined' && window.biotechDesktop?.apiBaseUrl) {
    return window.biotechDesktop.apiBaseUrl;
  }
  if (import.meta.env.VITE_API_BASE_URL) {
    return import.meta.env.VITE_API_BASE_URL;
  }
  return '';
}

export function isDesktopApp(): boolean {
  return typeof window !== 'undefined' && Boolean(window.biotechDesktop);
}

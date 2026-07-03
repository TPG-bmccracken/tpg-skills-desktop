/// <reference types="vite/client" />
import type { TpgApi } from '@shared/api';

declare global {
  interface Window {
    tpg: TpgApi;
  }
}

export {};

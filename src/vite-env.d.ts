/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_POLL_INTERVAL_MS?: string;
  readonly VITE_BIQUOTE_BASE_URL?: string;
  readonly VITE_MOCK_BACKTEST_BARS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

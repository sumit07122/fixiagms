import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { initClientObservability } from './lib/observability';
import { getOptionalAppCheckToken } from './lib/firebase';
import { installApiFetchInterceptor } from './utils/networkRetry';

if (typeof window !== 'undefined') {
  initClientObservability();
  installApiFetchInterceptor(getOptionalAppCheckToken);

  if ('serviceWorker' in navigator) {
    registerSW({ immediate: true });
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

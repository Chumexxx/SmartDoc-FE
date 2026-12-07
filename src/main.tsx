import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'react-toastify/dist/ReactToastify.css';
import './index.css';
import './i18n';
import { SpeedInsights } from '@vercel/speed-insights/react';
import { initMonitoring } from './monitoring/sentry';
import { Root, createQueryClient } from './Root';

initMonitoring();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root queryClient={createQueryClient()} extra={<SpeedInsights />} />
  </StrictMode>,
);

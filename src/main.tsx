import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { lazy, Suspense } from 'react';
const params = new URLSearchParams(location.search);
const App = params.has('lab')
  ? lazy(() => import('./RequestLab'))
  : params.has('brief')
    ? lazy(() => import('./Brief'))
    : params.has('globe') || params.has('s')
      ? lazy(() => import('./GlobeApp'))
      : lazy(() => import('./Life'));

const root = document.getElementById('root');
if (!root) throw new Error('#root missing');
createRoot(root).render(
  <StrictMode>
    <Suspense>
      <App />
    </Suspense>
  </StrictMode>,
);

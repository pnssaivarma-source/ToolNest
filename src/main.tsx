import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { preloadRouteChunks } from './seo/preloadRoute';
import { normalizePathname, resolveLegacyHashToPath } from './seo/routeCatalog';
import './styles/index.css';

async function mountApp() {
  const container = document.getElementById('root')!;
  if (window.location.hash) {
    const legacyTarget = resolveLegacyHashToPath(window.location.hash);
    if (legacyTarget) {
      window.history.replaceState(null, '', legacyTarget);
    }
  }
  const currentPath = normalizePathname(window.location.pathname);
  const prerenderedPath = container.getAttribute('data-prerender-path');
  const matchesPrerenderedRoute =
    prerenderedPath !== null && normalizePathname(prerenderedPath) === currentPath;

  if (!matchesPrerenderedRoute && prerenderedPath !== null) {
    container.replaceChildren();
    container.removeAttribute('data-prerender-path');
  }

  await preloadRouteChunks(currentPath);

  const tree = (
    <StrictMode>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </StrictMode>
  );

  const hasPrerenderedDom = Array.from(container.childNodes).some(
    (node) => node.nodeType === Node.ELEMENT_NODE,
  );

  if (hasPrerenderedDom && matchesPrerenderedRoute) {
    hydrateRoot(container, tree);
  } else {
    createRoot(container).render(tree);
  }
}

void mountApp();

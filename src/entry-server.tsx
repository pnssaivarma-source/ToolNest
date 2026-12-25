import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import App from './App';
import { preloadRouteChunks } from './seo/preloadRoute';
import { resolveRouteMetaForPath, type ResolvedRouteMeta } from './seo/routeMetadata';

export async function renderPrerenderedRoute(url: string): Promise<{
  html: string;
  meta: ResolvedRouteMeta;
}> {
  await preloadRouteChunks(url);
  const html = renderToString(
    <StrictMode>
      <StaticRouter location={url}>
        <App />
      </StaticRouter>
    </StrictMode>,
  );
  const meta = resolveRouteMetaForPath(url);
  return { html, meta };
}

import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolveDeploymentSiteUrl } from './scripts/generate-seo-files.mjs';
import { buildSecurityHeaders, LEGACY_REDIRECT_MAP } from './scripts/hosting-config.mjs';

export { buildSecurityHeaders };

function staticPrerender404Plugin(securityHeaders: Record<string, string>): Plugin {
  return {
    name: 'toolspear-preview-404',
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = req.url ?? '/';
        const pathname = rawUrl.split('?')[0].split('#')[0] || '/';
        const normalized =
          pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;

        if (LEGACY_REDIRECT_MAP[normalized]) {
          res.statusCode = 301;
          res.setHeader('Location', LEGACY_REDIRECT_MAP[normalized]);
          res.end();
          return;
        }

        // Vercel Edge injects /_vercel/insights/* in deployed environments; serve local preview stubs cleanly.
        if (normalized === '/_vercel/insights/script.js') {
          for (const [key, value] of Object.entries(securityHeaders)) {
            res.setHeader(key, value);
          }
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.end('/* Vercel Web Analytics local preview stub */\n');
          return;
        }
        if (normalized.startsWith('/_vercel/insights/')) {
          res.statusCode = 204;
          res.end();
          return;
        }

        const distDir = path.resolve(process.cwd(), 'dist');
        if (normalized === '/') {
          next();
          return;
        }

        const rel = normalized.replace(/^\/+/, '');
        const directFile = path.join(distDir, rel);
        const htmlFile = path.join(distDir, `${rel}.html`);
        const dirIndexFile = path.join(distDir, rel, 'index.html');

        const existsAsFile = (candidate: string) => {
          try {
            return existsSync(candidate) && statSync(candidate).isFile();
          } catch {
            return false;
          }
        };

        if (existsAsFile(directFile) || existsAsFile(htmlFile) || existsAsFile(dirIndexFile)) {
          next();
          return;
        }

        const notFoundFile = path.join(distDir, '404.html');
        if (existsAsFile(notFoundFile)) {
          for (const [key, value] of Object.entries(securityHeaders)) {
            res.setHeader(key, value);
          }
          res.statusCode = 404;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(readFileSync(notFoundFile, 'utf8'));
          return;
        }

        next();
      });
    },
  };
}

function resolveManualChunk(id: string): string | undefined {
  const normalized = id.replace(/\\/g, '/');
  if (!normalized.includes('/node_modules/')) {
    return undefined;
  }
  if (
    normalized.includes('/node_modules/react/') ||
    normalized.includes('/node_modules/react-dom/') ||
    normalized.includes('/node_modules/react-router/') ||
    normalized.includes('/node_modules/react-router-dom/') ||
    normalized.includes('/node_modules/scheduler/')
  ) {
    return 'react-vendor';
  }
  if (normalized.includes('/node_modules/lucide-react/')) {
    return 'vendor-icons';
  }
  if (
    normalized.includes('/node_modules/@pdf-lib/fontkit') ||
    normalized.includes('/node_modules/fontkit') ||
    normalized.includes('/node_modules/regenerator-runtime')
  ) {
    return 'vendor-fontkit';
  }
  if (normalized.includes('/node_modules/pdf-lib')) {
    return 'vendor-pdf-lib';
  }
  if (normalized.includes('/node_modules/pdfjs-dist')) {
    return 'vendor-pdfjs';
  }
  if (normalized.includes('/node_modules/onnxruntime-web')) {
    return 'vendor-onnx';
  }
  if (normalized.includes('/node_modules/tesseract.js')) {
    return 'vendor-tesseract';
  }
  if (normalized.includes('/node_modules/@neslinesli93/qpdf-wasm')) {
    return 'vendor-qpdf';
  }
  if (normalized.includes('/node_modules/heic2any')) {
    return 'vendor-heic';
  }
  if (normalized.includes('/node_modules/mammoth')) {
    return 'vendor-mammoth';
  }
  if (normalized.includes('/node_modules/docx/')) {
    return 'vendor-docx';
  }
  if (normalized.includes('/node_modules/jszip')) {
    return 'vendor-jszip';
  }
  return undefined;
}

export default defineConfig(({ mode, isSsrBuild }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const securityHeaders = buildSecurityHeaders(env, { isProductionHttps: false });
  const configuredSiteUrl = resolveDeploymentSiteUrl(env);

  return {
    plugins: [react(), staticPrerender404Plugin(securityHeaders)],
    ...(configuredSiteUrl && !env.VITE_SITE_URL
      ? {
          define: {
            'import.meta.env.VITE_SITE_URL': JSON.stringify(configuredSiteUrl),
          },
        }
      : {}),
    preview: {
      headers: securityHeaders,
    },
    build: isSsrBuild
      ? undefined
      : {
          manifest: true,
          rollupOptions: {
            output: {
              manualChunks: resolveManualChunk,
            },
          },
        },
  };
});

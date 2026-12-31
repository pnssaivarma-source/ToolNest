import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  Clock,
  Code2,
  FileImage,
  FileText,
  FolderOpen,
  Layers,
  Minimize2,
  RefreshCw,
  Scissors,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { Analytics } from '@vercel/analytics/react';
import {
  resolveCurrentAnalyticsToolContext,
  trackPageView,
  trackToolOpened,
} from './analytics/analyticsTracker';
import { sanitizeVercelAnalyticsEvent } from './analytics/privacyFilter';
import { CookiePreferencesDialog } from './components/CookieConsentBanner';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout, type ActiveStudioNav } from './components/Layout';
import { SeoHead } from './components/SeoHead';
import { StaggerGroup, StaggerItem } from './components/StaggerReveal';
import { SITE_CONFIG } from './config/siteConfig';
import { ConsentProvider, useConsent } from './consent/ConsentContext';
import {
  CANONICAL_ROUTES,
  findManifestRoute,
  getCanonicalToolPath,
  LEGACY_PATH_ALIASES,
  normalizePathname,
  resolveLegacyHashToPath,
  type ManifestRouteEntry,
} from './seo/routeCatalog';
import { CATEGORY_SEO, HOME_SEO } from './seo/homeSeoData';
import {
  AboutPageLazy,
  ContactPageLazy,
  CookiePolicyPageLazy,
  InternalTelemetryDashboardLazy,
  NotFoundPageLazy,
  PrivacyPolicyPageLazy,
  ProPlanPageLazy,
  StandaloneToolSeoFooterLazy,
  TermsPageLazy,
} from './tools/lazyComponents';
import {
  filterTools,
  findToolById,
  PUBLISHED_TOOLS,
  searchPlatformItems,
} from './tools/registry';
import { CATEGORY_ORDER } from './tools/types';

function getInitialTheme(): 'light' | 'dark' {
  try {
    const saved = window.localStorage.getItem('toolspear-theme');
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
  } catch {
    // Ignore storage access errors in restricted environments.
  }
  return 'light';
}

const RECENT_TOOLS_KEY = 'toolspear-recent-tools-v1';

interface RecentToolEntry {
  path: string;
  title: string;
  category: string;
}

const POPULAR_TOOLS: Array<{
  path: string;
  title: string;
  category: string;
  description: string;
  kind: 'convert' | 'compress' | 'cutout' | 'pdf' | 'word' | 'doc' | 'code';
}> = [
  {
    path: '/image-converter',
    title: 'Image Converter',
    category: 'Image Studio',
    description: 'Convert PNG, JPG, and WebP images locally with quality & resize controls.',
    kind: 'convert',
  },
  {
    path: '/image-compressor',
    title: 'Image Compressor',
    category: 'Image Studio',
    description: 'Shrink photo file sizes with instant before/after byte savings.',
    kind: 'compress',
  },
  {
    path: '/background-remover',
    title: 'Background Remover',
    category: 'Image Studio',
    description: 'Remove image backgrounds locally in your browser with ONNX segmentation.',
    kind: 'cutout',
  },
  {
    path: '/pdf-merge',
    title: 'PDF Merge',
    category: 'PDF Studio',
    description: 'Combine multiple PDF documents in custom order into one file.',
    kind: 'pdf',
  },
  {
    path: '/pdf-to-word',
    title: 'PDF to Word',
    category: 'PDF Studio',
    description: 'Extract text and tables from PDFs into editable .docx files.',
    kind: 'word',
  },
  {
    path: '/pdf-compressor',
    title: 'PDF Compressor',
    category: 'PDF Studio',
    description: 'Optimize PDF streams and resample embedded pages locally.',
    kind: 'compress',
  },
  {
    path: '/resume-builder',
    title: 'Resume Builder',
    category: 'Document Studio',
    description: 'Build ATS-friendly multi-page resumes with live preview and PDF export.',
    kind: 'doc',
  },
  {
    path: '/json-csv-converter',
    title: 'JSON & CSV Converter',
    category: 'Developer & Data',
    description: 'Format, validate, and convert cleanly between JSON and CSV.',
    kind: 'code',
  },
];

function getCardIconTone(
  key: string,
): 'coral' | 'emerald' | 'amber' | 'blue' | 'magenta' | 'violet' {
  switch (key) {
    case 'image-studio':
    case '/image-converter':
    case '/pdf-merge':
      return 'coral';
    case 'pdf-studio':
    case '/pdf-compressor':
    case 'universal-file-converter':
      return 'violet';
    case 'document-studio':
    case '/pdf-to-word':
      return 'blue';
    case 'json-csv-converter':
    case '/json-csv-converter':
    case '/image-compressor':
      return 'emerald';
    case 'percentage-calculator':
    case '/background-remover':
      return 'amber';
    case 'unit-converter':
    case '/resume-builder':
      return 'magenta';
    default:
      return 'coral';
  }
}

function renderHomeCardIcon(kind: string) {
  const props = { size: 18, 'aria-hidden': true as const };
  switch (kind) {
    case 'convert':
      return <RefreshCw {...props} />;
    case 'compress':
      return <Layers {...props} />;
    case 'cutout':
      return <Scissors {...props} />;
    case 'pdf':
      return <FileText {...props} />;
    case 'word':
      return <FolderOpen {...props} />;
    case 'doc':
      return <Sparkles {...props} />;
    case 'code':
      return <Code2 {...props} />;
    case 'Image Studio':
      return <FileImage {...props} />;
    case 'PDF Studio':
      return <FileText {...props} />;
    case 'Document Studio':
      return <Sparkles {...props} />;
    case 'Developer & Data':
      return <Code2 {...props} />;
    case 'Calculators':
      return <Calculator {...props} />;
    default:
      return <Minimize2 {...props} />;
  }
}

interface DirectoryHomeProps {
  selectedCategory: string;
  onSelectCategory: (category: string) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onSearchSubmit: () => void;
  onClearSearch: () => void;
  recentTools: RecentToolEntry[];
  onClearRecentTools: () => void;
}

function DirectoryHome({
  selectedCategory,
  onSelectCategory,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  onClearSearch,
  recentTools,
  onClearRecentTools,
}: DirectoryHomeProps) {
  const [touchedCard, setTouchedCard] = useState<'pdf' | 'jpg' | 'docx' | null>(null);
  const categories = useMemo(() => {
    const present = new Set(PUBLISHED_TOOLS.map((t) => t.category));
    const ordered = CATEGORY_ORDER.filter((cat) => present.has(cat));
    return ['All', ...ordered];
  }, []);

  const searchHits = useMemo(
    () => searchPlatformItems(searchQuery, selectedCategory),
    [searchQuery, selectedCategory],
  );

  const filteredTools = useMemo(
    () => filterTools(PUBLISHED_TOOLS, searchQuery, selectedCategory),
    [searchQuery, selectedCategory],
  );

  const isSearching = searchQuery.trim().length > 0;

  return (
    <section aria-label="Workspaces directory" className="home-directory">
      <SeoHead
        title={HOME_SEO.metaTitle}
        description={HOME_SEO.metaDescription}
        ogTitle={HOME_SEO.ogTitle}
        ogDescription={HOME_SEO.ogDescription}
        canonicalPath="/"
      />

      <div className="home-hero-card">
        <div className="home-hero-grid">
          <div className="home-hero-content">
            <div className="home-hero-badge">
              <ShieldCheck size={15} aria-hidden="true" />
              <span>100% Client-Side &bull; Private &bull; Free Browser Tools</span>
            </div>

            <h1 className="page-title home-hero-title">ToolSpear Platform</h1>
            <p className="page-subtitle home-hero-subtitle">
              Unified, client-side workspaces for Images, PDFs, Documents, Data, and Calculators.
            </p>

            <div className="home-hero-search-wrap">
              <Search size={18} className="home-hero-search-icon" aria-hidden="true" />
              <input
                type="search"
                className="home-hero-search-input"
                placeholder="Find a tool or operation (e.g. compress image, merge PDF, JSON to CSV)..."
                aria-label="Find a tool or operation"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchQuery.trim()) {
                    e.preventDefault();
                    onSearchSubmit();
                  }
                }}
              />
              {searchQuery.length > 0 && (
                <button
                  type="button"
                  className="search-clear home-hero-search-clear"
                  onClick={onClearSearch}
                  aria-label="Clear tool search"
                >
                  <X size={16} />
                </button>
              )}
              <button
                type="button"
                className="home-hero-search-btn"
                onClick={() => {
                  if (searchQuery.trim()) onSearchSubmit();
                }}
              >
                Search
              </button>
            </div>

            <div className="home-hero-shortcuts" aria-label="Workspace categories">
              <Link to="/image-studio" className="home-hero-shortcut-link">
                <FileImage size={15} aria-hidden="true" />
                <span>Image Studio</span>
              </Link>
              <Link to="/pdf-studio" className="home-hero-shortcut-link">
                <FileText size={15} aria-hidden="true" />
                <span>PDF Studio</span>
              </Link>
              <Link to="/document-studio" className="home-hero-shortcut-link">
                <Sparkles size={15} aria-hidden="true" />
                <span>Document Studio</span>
              </Link>
              <Link to="/developer-data" className="home-hero-shortcut-link">
                <Code2 size={15} aria-hidden="true" />
                <span>Developer &amp; Data</span>
              </Link>
              <Link to="/calculators" className="home-hero-shortcut-link">
                <Calculator size={15} aria-hidden="true" />
                <span>Calculators</span>
              </Link>
            </div>
          </div>

          <div className="home-hero-illustration">
            <div
              className={`hero-file-card hero-file-card--pdf${touchedCard === 'pdf' ? ' hero-file-card--touched' : ''}`}
              tabIndex={0}
              role="img"
              aria-label="PDF document illustration"
              onTouchStart={() => setTouchedCard('pdf')}
              onTouchEnd={() => setTouchedCard(null)}
              onTouchCancel={() => setTouchedCard(null)}
            >
              <span className="hero-file-badge hero-file-badge--pdf" aria-hidden="true">PDF</span>
              <div className="hero-file-lines" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
            </div>
            <div
              className={`hero-file-card hero-file-card--jpg${touchedCard === 'jpg' ? ' hero-file-card--touched' : ''}`}
              tabIndex={0}
              role="img"
              aria-label="JPG image illustration"
              onTouchStart={() => setTouchedCard('jpg')}
              onTouchEnd={() => setTouchedCard(null)}
              onTouchCancel={() => setTouchedCard(null)}
            >
              <span className="hero-file-badge hero-file-badge--jpg" aria-hidden="true">JPG</span>
              <div className="hero-file-thumb" aria-hidden="true">
                <FileImage size={26} />
              </div>
            </div>
            <div
              className={`hero-file-card hero-file-card--docx${touchedCard === 'docx' ? ' hero-file-card--touched' : ''}`}
              tabIndex={0}
              role="img"
              aria-label="DOCX document illustration"
              onTouchStart={() => setTouchedCard('docx')}
              onTouchEnd={() => setTouchedCard(null)}
              onTouchCancel={() => setTouchedCard(null)}
            >
              <span className="hero-file-badge hero-file-badge--docx" aria-hidden="true">DOCX</span>
              <div className="hero-file-lines" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
            </div>
            <div className="hero-privacy-pill">
              Never uploaded. Stays on your device.
            </div>
          </div>
        </div>
      </div>

      {!isSearching && recentTools.length > 0 && (
        <div className="recent-tools-strip" aria-label="Recently used tools">
          <span className="recent-strip-label">
            <Clock size={14} aria-hidden="true" />
            <span>Recently Used</span>
          </span>
          <div className="recent-chips">
            {recentTools.map((item) => (
              <Link
                key={item.path}
                to={item.path}
                className="recent-chip"
                style={{ textDecoration: 'none' }}
              >
                {item.title}
              </Link>
            ))}
          </div>
          <button
            type="button"
            className="recent-clear-btn"
            onClick={onClearRecentTools}
            aria-label="Clear recently used tools"
          >
            Clear
          </button>
        </div>
      )}

      <div className="category-pills" role="group" aria-label="Filter by category">
        {categories.map((category) => (
          <button
            key={category}
            type="button"
            className={`pill-btn ${selectedCategory === category ? 'active' : ''}`}
            onClick={() => onSelectCategory(category)}
          >
            {category}
          </button>
        ))}
      </div>

      {isSearching ? (
        searchHits.length === 0 ? (
          <div className="empty-state">
            No operations or tools matched &ldquo;{searchQuery}&rdquo;.
          </div>
        ) : (
          <StaggerGroup
            animateKey={`search:${selectedCategory}:${searchQuery.trim()}`}
            className="tools-grid"
            testId="search-results-grid"
            staggerMs={70}
            durationMs={460}
          >
            {searchHits.map((hit, idx) => {
              const targetPath = getCanonicalToolPath(hit.toolId, hit.opId);
              return (
                <StaggerItem key={hit.id} index={idx}>
                  <Link
                    to={targetPath}
                    className="tool-card"
                    style={{ textDecoration: 'none' }}
                    onClick={onClearSearch}
                  >
                    <div className="tool-card-top">
                      <span className="tool-card-category">{hit.categoryLabel}</span>
                      <span className="nav-badge">{hit.badge}</span>
                    </div>
                    <h2 className="tool-card-title">{hit.title}</h2>
                    <p className="tool-card-desc">{hit.description}</p>
                    <span className="workspace-open-link">
                      Open {hit.kind === 'operation' ? 'in Studio' : 'Tool'}{' '}
                      <ArrowRight size={14} aria-hidden="true" />
                    </span>
                  </Link>
                </StaggerItem>
              );
            })}
          </StaggerGroup>
        )
      ) : (
        <>
          <StaggerGroup
            animateKey={selectedCategory}
            className="tools-grid"
            testId="workspaces-grid"
            staggerMs={115}
            durationMs={540}
          >
            {filteredTools.map((tool, idx) => {
              const targetPath =
                tool.operations && tool.operations.length > 0
                  ? `/${tool.id}`
                  : getCanonicalToolPath(tool.id);
              return (
                <StaggerItem key={tool.id} index={idx}>
                  <Link
                    to={targetPath}
                    className={`tool-card ${tool.operationCount ? 'workspace-featured-card' : ''}`}
                    style={{ textDecoration: 'none' }}
                  >
                    <div className="tool-card-top">
                      <span className="tool-card-title-row">
                        <span
                          className="tool-card-icon-badge"
                          data-tone={getCardIconTone(tool.id)}
                          aria-hidden="true"
                        >
                          {renderHomeCardIcon(tool.category)}
                        </span>
                        <span className="tool-card-category">{tool.category}</span>
                      </span>
                      <span className="nav-badge">
                        {tool.operationCount ? `${tool.operationCount} operations` : tool.badge}
                      </span>
                    </div>
                    <h2 className="tool-card-title">{tool.name}</h2>
                    <p className="tool-card-desc">{tool.shortDescription}</p>
                    {tool.operations && tool.operations.length > 0 && (
                      <div className="workspace-op-summary">
                        {tool.operations
                          .slice(0, 4)
                          .map((o) => o.name)
                          .join(' • ')}{' '}
                        + {tool.operations.length - 4} more
                      </div>
                    )}
                  </Link>
                </StaggerItem>
              );
            })}
          </StaggerGroup>

          <section className="popular-tools-section" aria-label="Popular tools">
            <div className="popular-tools-header">
              <h2 className="seo-heading">Popular Tools</h2>
              <span className="field-hint">Jump straight into frequently used tools</span>
            </div>
            <StaggerGroup
              className="popular-tools-grid"
              staggerMs={115}
              durationMs={560}
              baseDelayMs={110}
            >
              {POPULAR_TOOLS.map((item, idx) => (
                <StaggerItem key={item.path} index={idx}>
                  <Link
                    to={item.path}
                    className="popular-tool-card"
                    style={{ textDecoration: 'none' }}
                  >
                    <div className="popular-tool-card-top">
                      <span
                        className="tool-card-icon-badge"
                        data-tone={getCardIconTone(item.path)}
                        aria-hidden="true"
                      >
                        {renderHomeCardIcon(item.kind)}
                      </span>
                      <span className="tool-card-category">{item.category}</span>
                    </div>
                    <h3 className="popular-tool-title">{item.title}</h3>
                    <p className="popular-tool-desc">{item.description}</p>
                  </Link>
                </StaggerItem>
              ))}
            </StaggerGroup>
          </section>
        </>
      )}
    </section>
  );
}

interface CategoryDirectoryPageProps {
  path:
    | '/image-studio'
    | '/pdf-studio'
    | '/document-studio'
    | '/developer-data'
    | '/calculators';
  category: 'Images' | 'PDF & Docs' | 'Developer & Data' | 'Calculators';
}

function CategoryDirectoryPage({ path, category }: CategoryDirectoryPageProps) {
  const seo = CATEGORY_SEO[path];
  const isStudioCategory =
    path === '/image-studio' || path === '/pdf-studio' || path === '/document-studio';
  const studioId = isStudioCategory ? (path.slice(1) as string) : null;
  const studioTool = studioId ? findToolById(studioId) : undefined;

  const cards = studioTool?.operations
    ? studioTool.operations.map((op) => ({
        id: op.id,
        to: getCanonicalToolPath(op.studioId, op.id),
        title: op.name,
        description: op.shortDescription,
        categoryLabel: op.group,
        badge: op.badge,
        tone: getCardIconTone(studioTool.id),
        icon: renderHomeCardIcon(studioTool.category),
      }))
    : PUBLISHED_TOOLS.filter((t) => t.category === category).map((tool) => ({
        id: tool.id,
        to: getCanonicalToolPath(tool.id),
        title: tool.name,
        description: tool.shortDescription,
        categoryLabel: tool.category,
        badge: tool.badge,
        tone: getCardIconTone(tool.id),
        icon: renderHomeCardIcon(tool.category),
      }));

  return (
    <section aria-label={seo.name} data-testid={studioId ? `studio-${studioId}` : undefined}>
      <SeoHead
        title={seo.metaTitle}
        description={seo.metaDescription}
        canonicalPath={seo.path}
      />
      <Link to="/" className="breadcrumb-btn" style={{ textDecoration: 'none' }}>
        <ArrowLeft size={16} aria-hidden="true" />
        <span>Back to All Workspaces</span>
      </Link>
      <div className="page-header">
        <h1 className="page-title">{seo.name}</h1>
        <p className="page-subtitle">{seo.intro}</p>
      </div>
      <StaggerGroup animateKey={path} className="tools-grid" staggerMs={70} durationMs={520}>
        {cards.map((card, idx) => (
          <StaggerItem key={card.id} index={idx} maxIndex={10}>
            <Link
              to={card.to}
              className="tool-card"
              style={{ textDecoration: 'none' }}
            >
              <div className="tool-card-top">
                <span className="tool-card-title-row">
                  <span
                    className="tool-card-icon-badge"
                    data-tone={card.tone}
                    aria-hidden="true"
                  >
                    {card.icon}
                  </span>
                  <span className="tool-card-category">{card.categoryLabel}</span>
                </span>
                <span className="nav-badge">{card.badge}</span>
              </div>
              <h2 className="tool-card-title">{card.title}</h2>
              <p className="tool-card-desc">{card.description}</p>
            </Link>
          </StaggerItem>
        ))}
      </StaggerGroup>
    </section>
  );
}

interface ToolRouteViewProps {
  routeEntry: ManifestRouteEntry;
}

function ToolRouteView({ routeEntry }: ToolRouteViewProps) {
  const navigate = useNavigate();

  const resolvedToolId = routeEntry.studioId ?? routeEntry.toolId ?? null;
  const activeTool = findToolById(resolvedToolId);

  if (!activeTool) {
    return (
      <Suspense fallback={<div className="field-hint">Loading page...</div>}>
        <NotFoundPageLazy />
      </Suspense>
    );
  }

  const ActiveComponent = activeTool.component;
  const isStudio = Boolean(activeTool.operations && activeTool.operations.length > 0);
  const resolvedOpId = isStudio
    ? routeEntry.opId ?? activeTool.operations![0].id
    : undefined;

  const isStudioRoot = routeEntry.kind === 'category' && isStudio;
  const catSeo = isStudioRoot ? CATEGORY_SEO[routeEntry.path] : undefined;

  return (
    <section
      className={activeTool.id === 'image-studio' ? 'studio-shell-unboxed' : 'tool-panel'}
      aria-label={activeTool.name}
    >
      {catSeo && (
        <SeoHead
          title={catSeo.metaTitle}
          description={catSeo.metaDescription}
          canonicalPath={routeEntry.path}
        />
      )}

      {activeTool.id !== 'image-studio' && (
        <Link to="/" className="breadcrumb-btn" style={{ textDecoration: 'none' }}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Back to All Workspaces</span>
        </Link>
      )}

      {!isStudio && (
        <div className="tool-header-row">
          <div>
            <h1 className="page-title">{activeTool.name}</h1>
            <p className="page-subtitle">{activeTool.shortDescription}</p>
            {activeTool.supportedFormats && (
              <div className="field-hint" style={{ marginTop: '6px' }}>
                Supported: {activeTool.supportedFormats}
              </div>
            )}
          </div>
          <span className="tool-card-category">{activeTool.category}</span>
        </div>
      )}

      {!isStudio ? (
        <StaggerItem key={routeEntry.path} index={0} variant="panel" isCell={false}>
          <Suspense fallback={<div className="field-hint">Loading workspace...</div>}>
            <ActiveComponent
              activeOpId={resolvedOpId}
              onSelectOp={(nextOpId) => navigate(getCanonicalToolPath(activeTool.id, nextOpId))}
            />
          </Suspense>
        </StaggerItem>
      ) : (
        <Suspense fallback={<div className="field-hint">Loading workspace...</div>}>
          <ActiveComponent
            activeOpId={resolvedOpId}
            onSelectOp={(nextOpId) => navigate(getCanonicalToolPath(activeTool.id, nextOpId))}
          />
        </Suspense>
      )}

      {!isStudio && (
        <Suspense fallback={null}>
          <StandaloneToolSeoFooterLazy
            routePath={routeEntry.path}
            fallbackTitle={`${activeTool.name} | ToolSpear`}
            fallbackDescription={activeTool.shortDescription}
          />
        </Suspense>
      )}
    </section>
  );
}

function AnalyticsRouteObserver() {
  const location = useLocation();
  const { preferences } = useConsent();
  const lastTrackedRef = useRef<string>('');

  useEffect(() => {
    if (!preferences.analytics) {
      lastTrackedRef.current = '';
      return;
    }
    const cleanPath = normalizePathname(location.pathname);
    if (lastTrackedRef.current === cleanPath) {
      return;
    }
    lastTrackedRef.current = cleanPath;

    const entry = findManifestRoute(cleanPath);
    const ctx = resolveCurrentAnalyticsToolContext();
    trackPageView(cleanPath, ctx.category);

    if (entry?.kind === 'tool' || cleanPath === '/image-studio' || cleanPath === '/pdf-studio' || cleanPath === '/document-studio') {
      trackToolOpened(ctx.toolId, ctx.category, cleanPath);
    }
  }, [location.pathname, preferences.analytics]);

  return null;
}

function VercelAnalyticsConsentGate() {
  const { preferences } = useConsent();
  if (!preferences.analytics) {
    return null;
  }
  return <Analytics beforeSend={sanitizeVercelAnalyticsEvent} />;
}

export function App() {
  const location = useLocation();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [recentTools, setRecentTools] = useState<RecentToolEntry[]>([]);
  const themeInitializedRef = useRef(false);
  const prevPathnameRef = useRef<string | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-app-ready', 'true');
    themeInitializedRef.current = true;
    const saved = getInitialTheme();
    if (document.documentElement.getAttribute('data-theme') !== saved) {
      document.documentElement.setAttribute('data-theme', saved);
    }
    let parsedRecent: RecentToolEntry[] | null = null;
    try {
      const rawRecent = window.localStorage.getItem(RECENT_TOOLS_KEY);
      if (rawRecent) {
        const parsed = JSON.parse(rawRecent);
        if (Array.isArray(parsed)) {
          parsedRecent = parsed
            .filter(
              (item): item is RecentToolEntry =>
                Boolean(item && typeof item.path === 'string' && typeof item.title === 'string'),
            )
            .slice(0, 6);
        }
      }
    } catch {
      // Ignore storage access errors.
    }
    if (saved !== 'light') {
      setTheme(saved);
    }
    if (parsedRecent && parsedRecent.length > 0) {
      setRecentTools(parsedRecent);
    }
  }, []);

  useEffect(() => {
    if (!themeInitializedRef.current) {
      return;
    }
    if (document.documentElement.getAttribute('data-theme') !== theme) {
      document.documentElement.setAttribute('data-theme', theme);
    }
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', theme === 'dark' ? '#08080B' : '#FFFFFF');
    }
    try {
      window.localStorage.setItem('toolspear-theme', theme);
    } catch {
      // Ignore storage access errors.
    }
  }, [theme]);

  // Normal scroll-to-top behavior when navigating to a genuinely new route
  useEffect(() => {
    const clean = normalizePathname(location.pathname);
    if (prevPathnameRef.current !== null && prevPathnameRef.current !== clean) {
      if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
        window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      }
    }
    prevPathnameRef.current = clean;
  }, [location.pathname]);

  // Glossy 3D magnetic cursor tracking for primary buttons in Night Mode
  useEffect(() => {
    if (theme !== 'dark' || typeof window === 'undefined') {
      return;
    }
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const finePointer = window.matchMedia?.('(pointer: fine)').matches;
    if (reducedMotion || !finePointer) {
      return;
    }

    const selector = '.btn-primary, .home-hero-search-btn, .studio-btn, .morph-btn.btn-primary';
    let activeBtn: HTMLElement | null = null;

    const resetButton = (btn: HTMLElement) => {
      btn.style.removeProperty('--mag-x');
      btn.style.removeProperty('--mag-y');
      btn.style.removeProperty('--tilt-x');
      btn.style.removeProperty('--tilt-y');
      btn.style.removeProperty('--glow-x');
      btn.style.removeProperty('--glow-y');
    };

    const handlePointerMove = (e: PointerEvent) => {
      const target = (e.target as HTMLElement | null)?.closest<HTMLElement>(selector);
      if (activeBtn && activeBtn !== target) {
        resetButton(activeBtn);
        activeBtn = null;
      }
      if (!target || (target as HTMLButtonElement).disabled) {
        return;
      }
      activeBtn = target;
      const rect = target.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const relX = (e.clientX - rect.left) / rect.width - 0.5;
      const relY = (e.clientY - rect.top) / rect.height - 0.5;
      target.style.setProperty('--mag-x', `${(relX * 8).toFixed(2)}px`);
      target.style.setProperty('--mag-y', `${(relY * 6).toFixed(2)}px`);
      target.style.setProperty('--tilt-x', `${(-relY * 9).toFixed(2)}deg`);
      target.style.setProperty('--tilt-y', `${(relX * 9).toFixed(2)}deg`);
      target.style.setProperty('--glow-x', `${((relX + 0.5) * 100).toFixed(1)}%`);
      target.style.setProperty('--glow-y', `${((relY + 0.5) * 100).toFixed(1)}%`);
    };

    const handlePointerOut = (e: PointerEvent) => {
      if (!activeBtn) return;
      const related = e.relatedTarget as HTMLElement | null;
      if (!related || !activeBtn.contains(related)) {
        resetButton(activeBtn);
        activeBtn = null;
      }
    };

    document.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('pointerout', handlePointerOut, { passive: true });
    return () => {
      document.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('pointerout', handlePointerOut);
      if (activeBtn) resetButton(activeBtn);
    };
  }, [theme]);

  // Transparently migrate legacy hash routes (/#tool=...&op=...) to real URLs
  useEffect(() => {
    if (location.hash) {
      const target = resolveLegacyHashToPath(location.hash);
      if (target) {
        navigate(target, { replace: true });
      }
    }
  }, [location.hash, navigate]);

  const currentManifestEntry = useMemo(
    () => findManifestRoute(normalizePathname(location.pathname)),
    [location.pathname],
  );

  useEffect(() => {
    if (!currentManifestEntry || currentManifestEntry.kind !== 'tool') {
      return;
    }
    const path = currentManifestEntry.path;
    const tool = findToolById(currentManifestEntry.studioId ?? currentManifestEntry.toolId ?? null);
    const op = currentManifestEntry.opId
      ? tool?.operations?.find((o) => o.id === currentManifestEntry.opId)
      : undefined;
    const title = op?.name ?? tool?.name;
    const category = tool?.category ?? 'Tool';
    if (!title) return;

    setRecentTools((prev) => {
      const next = [{ path, title, category }, ...prev.filter((r) => r.path !== path)].slice(0, 6);
      try {
        window.localStorage.setItem(RECENT_TOOLS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  }, [currentManifestEntry]);

  const activeToolId = currentManifestEntry
    ? currentManifestEntry.studioId ??
      currentManifestEntry.toolId ??
      (currentManifestEntry.path === '/image-studio'
        ? 'image-studio'
        : currentManifestEntry.path === '/pdf-studio'
          ? 'pdf-studio'
          : currentManifestEntry.path === '/document-studio'
            ? 'document-studio'
            : null)
    : null;

  const activeStudioNav: ActiveStudioNav | null = useMemo(() => {
    const tool = findToolById(activeToolId);
    if (!tool?.operations || tool.operations.length === 0) {
      return null;
    }
    const opId =
      currentManifestEntry?.kind === 'category'
        ? ''
        : (currentManifestEntry?.opId ?? tool.operations[0].id);
    return {
      id: tool.id,
      name: tool.name,
      operations: tool.operations,
      activeOpId: opId,
    };
  }, [activeToolId, currentManifestEntry]);

  function handleSearchChange(value: string) {
    setSearchQuery(value);
    if (normalizePathname(location.pathname) !== '/' && value.trim().length > 0) {
      navigate('/');
    }
  }

  function handleSearchSubmit() {
    const hits = searchPlatformItems(searchQuery, selectedCategory);
    if (hits.length > 0) {
      const top = hits[0];
      navigate(getCanonicalToolPath(top.toolId, top.opId));
      setSearchQuery('');
    }
  }

  function handleClearRecentTools() {
    setRecentTools([]);
    try {
      window.localStorage.removeItem(RECENT_TOOLS_KEY);
    } catch {
      // Ignore storage errors.
    }
  }

  const allowInternalDashboard =
    import.meta.env.DEV || SITE_CONFIG.internalDashboardEnabled;

  return (
    <ConsentProvider>
      <AnalyticsRouteObserver />
      <VercelAnalyticsConsentGate />
      <Layout
        tools={PUBLISHED_TOOLS}
        activeToolId={activeToolId}
        activeStudio={activeStudioNav}
        searchQuery={searchQuery}
        onSearchChange={handleSearchChange}
        onSearchSubmit={handleSearchSubmit}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
        mobileMenuOpen={mobileMenuOpen}
        onSetMobileMenuOpen={setMobileMenuOpen}
      >
        <ErrorBoundary resetKey={`${location.pathname}${location.hash}`}>
          <Routes>
          <Route
            path="/"
            element={
              <DirectoryHome
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
                searchQuery={searchQuery}
                onSearchChange={handleSearchChange}
                onSearchSubmit={handleSearchSubmit}
                onClearSearch={() => setSearchQuery('')}
                recentTools={recentTools}
                onClearRecentTools={handleClearRecentTools}
              />
            }
          />

          <Route
            path="/image-studio"
            element={<CategoryDirectoryPage path="/image-studio" category="Images" />}
          />
          <Route
            path="/pdf-studio"
            element={<CategoryDirectoryPage path="/pdf-studio" category="PDF & Docs" />}
          />
          <Route
            path="/document-studio"
            element={<CategoryDirectoryPage path="/document-studio" category="PDF & Docs" />}
          />
          <Route
            path="/developer-data"
            element={<CategoryDirectoryPage path="/developer-data" category="Developer & Data" />}
          />
          <Route
            path="/calculators"
            element={<CategoryDirectoryPage path="/calculators" category="Calculators" />}
          />

          {CANONICAL_ROUTES.filter((r) => r.kind === 'tool').map((entry) => (
            <Route
              key={entry.path}
              path={entry.path}
              element={<ToolRouteView routeEntry={entry} />}
            />
          ))}

          <Route
            path="/about"
            element={
              <Suspense fallback={<div className="field-hint">Loading page...</div>}>
                <AboutPageLazy />
              </Suspense>
            }
          />
          <Route
            path="/contact"
            element={
              <Suspense fallback={<div className="field-hint">Loading page...</div>}>
                <ContactPageLazy />
              </Suspense>
            }
          />
          <Route
            path="/privacy-policy"
            element={
              <Suspense fallback={<div className="field-hint">Loading page...</div>}>
                <PrivacyPolicyPageLazy />
              </Suspense>
            }
          />
          <Route
            path="/terms"
            element={
              <Suspense fallback={<div className="field-hint">Loading page...</div>}>
                <TermsPageLazy />
              </Suspense>
            }
          />
          <Route
            path="/cookie-policy"
            element={
              <Suspense fallback={<div className="field-hint">Loading page...</div>}>
                <CookiePolicyPageLazy />
              </Suspense>
            }
          />
          <Route
            path="/pro"
            element={
              <Suspense fallback={<div className="field-hint">Loading page...</div>}>
                <ProPlanPageLazy />
              </Suspense>
            }
          />
          {allowInternalDashboard && (
            <Route
              path="/__internal/analytics"
              element={
                <Suspense fallback={<div className="field-hint">Loading page...</div>}>
                  <InternalTelemetryDashboardLazy />
                </Suspense>
              }
            />
          )}

          {Object.entries(LEGACY_PATH_ALIASES).map(([aliasPath, canonicalPath]) => (
            <Route
              key={aliasPath}
              path={aliasPath}
              element={<Navigate to={canonicalPath} replace />}
            />
          ))}

          <Route
            path="*"
            element={
              <Suspense fallback={<div className="field-hint">Loading page...</div>}>
                <NotFoundPageLazy />
              </Suspense>
            }
          />
          </Routes>
        </ErrorBoundary>
      </Layout>
      <CookiePreferencesDialog />
    </ConsentProvider>
  );
}

export default App;

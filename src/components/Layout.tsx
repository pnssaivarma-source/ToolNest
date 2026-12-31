import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CookieConsentBannerBar } from './CookieConsentBanner';
import { Footer } from './Footer';
import { StaggerGroup, StaggerItem } from './StaggerReveal';
import {
  ArrowLeft,
  BookOpen,
  Calculator,
  ChevronDown,
  Code2,
  EyeOff,
  FileDiff,
  FileImage,
  FileLock2,
  FileOutput,
  FileSpreadsheet,
  FileText,
  Files,
  Hash,
  Home,
  Info,
  Layers,
  Menu,
  Minimize2,
  Moon,
  NotebookPen,
  PenTool,
  ScanText,
  Scissors,
  Search,
  ShieldCheck,
  Sparkles,
  Stamp,
  Sun,
  Unlock,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { useOpenConsentPreferences } from '../consent/ConsentContext';
import { getCanonicalToolPath, normalizePathname } from '../seo/routeCatalog';
import { renderImageStudioIcon } from '../tools/image-studio/ImageStudioContext';
import { DOCUMENT_STUDIO_OPS, IMAGE_STUDIO_OPS, PDF_STUDIO_OPS } from '../tools/studioOperations';
import type { StudioOperationMeta, ToolDefinition } from '../tools/types';

export interface ActiveStudioNav {
  id: string;
  name: string;
  operations: StudioOperationMeta[];
  activeOpId: string;
}

interface LayoutProps {
  tools: ToolDefinition[];
  activeToolId: string | null;
  activeStudio: ActiveStudioNav | null;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onSearchSubmit?: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  mobileMenuOpen: boolean;
  onSetMobileMenuOpen: (open: boolean) => void;
  children: ReactNode;
}

const PRIMARY_IMAGE_STUDIO_IDS = [
  'image-converter',
  'image-compressor',
  'image-resizer',
  'heic-converter',
  'image-cropper',
  'background-remover',
  'image-watermark',
  'contact-sheet',
];

function renderOperationIcon(opId: string) {
  const props = { size: 16, 'aria-hidden': true as const, style: { flexShrink: 0 } };
  switch (opId) {
    case 'image-converter':
    case 'image-compressor':
    case 'image-resizer':
    case 'heic-converter':
    case 'image-cropper':
    case 'background-remover':
    case 'image-watermark':
    case 'image-metadata':
    case 'image-dpi':
    case 'color-palette':
    case 'contact-sheet':
      return renderImageStudioIcon(opId, 16);
    case 'pdf-merge':
      return <Files {...props} />;
    case 'pdf-split':
      return <Scissors {...props} />;
    case 'pdf-page-organizer':
      return <Layers {...props} />;
    case 'pdf-compressor':
      return <Minimize2 {...props} />;
    case 'pdf-booklet':
      return <BookOpen {...props} />;
    case 'pdf-to-image':
      return <FileImage {...props} />;
    case 'image-to-pdf':
      return <FileOutput {...props} />;
    case 'pdf-to-word':
    case 'word-to-pdf':
      return <FileText {...props} />;
    case 'pdf-ocr':
      return <ScanText {...props} />;
    case 'pdf-watermark':
      return <Stamp {...props} />;
    case 'pdf-page-numbers':
      return <Hash {...props} />;
    case 'pdf-metadata':
      return <Info {...props} />;
    case 'pdf-redaction':
      return <EyeOff {...props} />;
    case 'pdf-signature':
      return <PenTool {...props} />;
    case 'pdf-form-filler':
      return <FileSpreadsheet {...props} />;
    case 'pdf-protect':
      return <FileLock2 {...props} />;
    case 'pdf-unlock':
      return <Unlock {...props} />;
    case 'certificate-generator':
      return <Sparkles {...props} />;
    case 'document-comparison':
      return <FileDiff {...props} />;
    case 'meeting-minutes':
      return <NotebookPen {...props} />;
    default:
      return <Wrench {...props} />;
  }
}

type TopMenuKey = 'image' | 'pdf' | 'doc' | 'dev' | 'calc' | 'profile' | null;

export function Layout({
  tools,
  activeToolId,
  activeStudio,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  theme,
  onToggleTheme,
  mobileMenuOpen,
  onSetMobileMenuOpen,
  children,
}: LayoutProps) {
  const location = useLocation();
  const openPreferences = useOpenConsentPreferences();
  const [openMenu, setOpenMenu] = useState<TopMenuKey>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const sidebarScrollRef = useRef<HTMLDivElement | null>(null);
  const activeMenuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const prevSidebarContextRef = useRef<string>(
    activeStudio ? `studio:${activeStudio.id}:${Boolean(activeStudio.activeOpId)}` : 'default',
  );

  const cleanPath = normalizePathname(location.pathname);

  useEffect(() => {
    setOpenMenu(null);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setOpenMenu(null);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpenMenu((prev) => {
          if (prev !== null) {
            const trigger = activeMenuTriggerRef.current;
            if (trigger) {
              requestAnimationFrame(() => trigger.focus());
            }
          }
          return null;
        });
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  function closeDrawer() {
    onSetMobileMenuOpen(false);
    activeMenuTriggerRef.current = null;
    setOpenMenu(null);
  }

  function toggleMenu(key: Exclude<TopMenuKey, null>, trigger?: HTMLButtonElement | null) {
    setOpenMenu((prev) => {
      if (prev === key) {
        activeMenuTriggerRef.current = null;
        return null;
      }
      activeMenuTriggerRef.current = trigger ?? null;
      return key;
    });
  }

  const studios = tools.filter((t) => (t.operationCount ?? 0) > 0);
  const utilities = tools.filter((t) => !(t.operationCount && t.operationCount > 0));
  const studioGroups = activeStudio
    ? Array.from(new Set(activeStudio.operations.map((op) => op.group)))
    : [];
  const isImageStudio = activeStudio?.id === 'image-studio' && Boolean(activeStudio.activeOpId);
  const sidebarContextKey = activeStudio
    ? `studio:${activeStudio.id}:${Boolean(activeStudio.activeOpId)}`
    : 'default';

  useEffect(() => {
    const container = sidebarScrollRef.current;
    if (!container) return;

    const prevKey = prevSidebarContextRef.current;
    prevSidebarContextRef.current = sidebarContextKey;

    // Reset sidebar scroll only when switching between distinct sidebar navigation layouts.
    if (prevKey !== sidebarContextKey) {
      container.scrollTop = 0;
      return;
    }

    // Preserve sidebar scroll position within the same layout; reveal active item only if offscreen.
    const activeEl = container.querySelector('.nav-item.active, .nav-item[aria-current="page"]') as HTMLElement | null;
    if (!activeEl || container.clientHeight === 0) return;

    const containerRect = container.getBoundingClientRect();
    const itemRect = activeEl.getBoundingClientRect();
    const isVisible =
      itemRect.top >= containerRect.top && itemRect.bottom <= containerRect.bottom;
    if (!isVisible && typeof activeEl.scrollIntoView === 'function') {
      activeEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [sidebarContextKey, activeStudio?.activeOpId, activeToolId]);

  const imageStudioSourceOps =
    activeStudio?.id === 'image-studio' ? activeStudio.operations : IMAGE_STUDIO_OPS;

  const primaryImageOps = PRIMARY_IMAGE_STUDIO_IDS.map((id) =>
    imageStudioSourceOps.find((op) => op.id === id),
  ).filter((op): op is StudioOperationMeta => Boolean(op));

  const extraImageOps = imageStudioSourceOps.filter(
    (op) => !PRIMARY_IMAGE_STUDIO_IDS.includes(op.id),
  );

  const isHomeActive = cleanPath === '/';
  const isImageNavActive = activeToolId === 'image-studio' || cleanPath === '/image-studio';
  const isPdfNavActive = activeToolId === 'pdf-studio' || cleanPath === '/pdf-studio';
  const isDocNavActive = activeToolId === 'document-studio' || cleanPath === '/document-studio';
  const isDevNavActive =
    cleanPath === '/developer-data' ||
    activeToolId === 'json-csv-converter' ||
    activeToolId === 'universal-file-converter';
  const isCalcNavActive =
    cleanPath === '/calculators' ||
    activeToolId === 'percentage-calculator' ||
    activeToolId === 'unit-converter';

  const devTools = tools.filter((t) => t.category === 'Developer & Data');
  const calcTools = tools.filter((t) => t.category === 'Calculators');

  const topCategories: Array<{
    key: Exclude<TopMenuKey, 'profile' | null>;
    label: string;
    path: string;
    isActive: boolean;
    icon: ReactNode;
    footerLabel: string;
    getItems: () => Array<{
      id: string;
      label: string;
      path: string;
      isCurrent: boolean;
      icon: ReactNode;
    }>;
  }> = [
    {
      key: 'image',
      label: 'Image Studio',
      path: '/image-studio',
      isActive: isImageNavActive,
      icon: <FileImage size={15} aria-hidden="true" />,
      footerLabel: `All Image Studio Tools (${IMAGE_STUDIO_OPS.length})`,
      getItems: () =>
        IMAGE_STUDIO_OPS.map((op) => ({
          id: op.id,
          label: op.name,
          path: getCanonicalToolPath(op.studioId, op.id),
          isCurrent: activeStudio?.activeOpId === op.id,
          icon: renderImageStudioIcon(op.id, 15),
        })),
    },
    {
      key: 'pdf',
      label: 'PDF Studio',
      path: '/pdf-studio',
      isActive: isPdfNavActive,
      icon: <FileText size={15} aria-hidden="true" />,
      footerLabel: `All PDF Studio Tools (${PDF_STUDIO_OPS.length})`,
      getItems: () =>
        PDF_STUDIO_OPS.map((op) => ({
          id: op.id,
          label: op.name,
          path: getCanonicalToolPath(op.studioId, op.id),
          isCurrent: activeStudio?.activeOpId === op.id,
          icon: renderOperationIcon(op.id),
        })),
    },
    {
      key: 'doc',
      label: 'Document Studio',
      path: '/document-studio',
      isActive: isDocNavActive,
      icon: <BookOpen size={15} aria-hidden="true" />,
      footerLabel: `All Document Studio Tools (${DOCUMENT_STUDIO_OPS.length})`,
      getItems: () =>
        DOCUMENT_STUDIO_OPS.map((op) => ({
          id: op.id,
          label: op.name,
          path: getCanonicalToolPath(op.studioId, op.id),
          isCurrent: activeStudio?.activeOpId === op.id,
          icon: renderOperationIcon(op.id),
        })),
    },
    {
      key: 'dev',
      label: 'Developer & Data',
      path: '/developer-data',
      isActive: isDevNavActive,
      icon: <Code2 size={15} aria-hidden="true" />,
      footerLabel: `All Developer & Data (${devTools.length})`,
      getItems: () =>
        devTools.map((tool) => ({
          id: tool.id,
          label: tool.name,
          path: getCanonicalToolPath(tool.id),
          isCurrent: activeToolId === tool.id,
          icon:
            tool.id === 'json-csv-converter' ? (
              <Code2 size={15} aria-hidden="true" />
            ) : (
              <Wrench size={15} aria-hidden="true" />
            ),
        })),
    },
    {
      key: 'calc',
      label: 'Calculators',
      path: '/calculators',
      isActive: isCalcNavActive,
      icon: <Calculator size={15} aria-hidden="true" />,
      footerLabel: `All Calculators (${calcTools.length})`,
      getItems: () =>
        calcTools.map((tool) => ({
          id: tool.id,
          label: tool.name,
          path: getCanonicalToolPath(tool.id),
          isCurrent: activeToolId === tool.id,
          icon: <Calculator size={15} aria-hidden="true" />,
        })),
    },
  ];

  return (
    <div className="app-shell">
      <header ref={headerRef} className="topbar">
        <button
          type="button"
          className="icon-btn mobile-menu-btn"
          onClick={() => onSetMobileMenuOpen(!mobileMenuOpen)}
          aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileMenuOpen}
        >
          {mobileMenuOpen ? <X size={19} /> : <Menu size={19} />}
        </button>

        <Link
          to="/"
          className="brand-btn"
          onClick={closeDrawer}
          title="ToolSpear Home"
          style={{ textDecoration: 'none' }}
        >
          <img
            src="/favicon-32.png?v=2026-12-17"
            alt=""
            width={32}
            height={32}
            aria-hidden="true"
            style={{ borderRadius: '8px', objectFit: 'cover', display: 'block', flexShrink: 0 }}
          />
          <span className="brand-wordmark">
            Tool<span className="brand-wordmark-accent">Spear</span>
          </span>
        </Link>

        <nav className="header-nav" aria-label="Primary navigation">
          <Link
            to="/"
            className={`header-nav-link ${isHomeActive ? 'active' : ''}`}
            aria-current={isHomeActive ? 'page' : undefined}
            onClick={closeDrawer}
          >
            <Home size={15} aria-hidden="true" />
            <span>Home</span>
          </Link>

          {topCategories.map((cat) => (
            <div className="header-dropdown-wrap" key={cat.key}>
              <div
                className={`header-nav-split ${cat.isActive ? 'active' : ''} ${
                  openMenu === cat.key ? 'menu-open' : ''
                }`}
              >
                <Link
                  to={cat.path}
                  className="header-nav-cat-link"
                  aria-current={cleanPath === cat.path ? 'page' : undefined}
                  onClick={closeDrawer}
                >
                  {cat.icon}
                  <span>{cat.label}</span>
                </Link>
                <button
                  type="button"
                  className="header-nav-arrow-btn"
                  aria-label={`Open ${cat.label} menu`}
                  aria-expanded={openMenu === cat.key}
                  onClick={(e) => toggleMenu(cat.key, e.currentTarget)}
                >
                  <ChevronDown size={14} aria-hidden="true" />
                </button>
              </div>
              {openMenu === cat.key && (
                <div
                  className="header-dropdown-menu"
                  role="region"
                  aria-label={`${cat.label} tools`}
                >
                  {cat.getItems().map((item) => (
                    <Link
                      key={item.id}
                      to={item.path}
                      className={`header-dropdown-item ${item.isCurrent ? 'active' : ''}`}
                      onClick={closeDrawer}
                    >
                      <span className="header-dropdown-icon">{item.icon}</span>
                      <span>{item.label}</span>
                    </Link>
                  ))}
                  <div className="header-dropdown-divider" />
                  <Link
                    to={cat.path}
                    className="header-dropdown-item header-dropdown-footer-link"
                    onClick={closeDrawer}
                  >
                    <span>{cat.footerLabel}</span>
                  </Link>
                </div>
              )}
            </div>
          ))}
        </nav>

        <div className="header-right-actions">
          <div className="search-wrap">
            <Search size={15} className="search-icon" aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="search"
              className="search-input"
              placeholder="Search tools..."
              aria-label="Search tools"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchQuery.trim()) {
                  e.preventDefault();
                  onSearchSubmit?.();
                }
              }}
            />
            {searchQuery.length === 0 ? (
              <kbd className="search-kbd" aria-hidden="true">
                Ctrl+K
              </kbd>
            ) : (
              <button
                type="button"
                className="search-clear"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <button
            type="button"
            className="icon-btn icon-btn-circle"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
          >
            {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
          </button>

          <div className="header-dropdown-wrap">
            <button
              type="button"
              className="icon-btn icon-btn-circle"
              aria-label="Workspace privacy and preferences"
              aria-expanded={openMenu === 'profile'}
              title="Local Workspace Info"
              onClick={(e) => toggleMenu('profile', e.currentTarget)}
            >
              <User size={17} />
            </button>
            {openMenu === 'profile' && (
              <div
                className="header-dropdown-menu header-profile-popover"
                role="region"
                aria-label="Workspace information"
              >
                <div className="profile-popover-status">
                  <ShieldCheck size={16} className="profile-popover-shield" aria-hidden="true" />
                  <div>
                    <div className="profile-popover-title">Local Browser Workspace</div>
                    <div className="profile-popover-sub">
                      Core file processing runs privately on your device with no account required.
                    </div>
                  </div>
                </div>
                <div className="header-dropdown-divider" />
                <Link
                  to="/pro"
                  className="header-dropdown-item"
                  onClick={closeDrawer}
                >
                  <span>Free vs Pro (Planned)</span>
                </Link>
                <Link
                  to="/privacy-policy"
                  className="header-dropdown-item"
                  onClick={closeDrawer}
                >
                  <span>Privacy Policy</span>
                </Link>
                <button
                  type="button"
                  className="header-dropdown-item"
                  onClick={() => {
                    setOpenMenu(null);
                    openPreferences();
                  }}
                >
                  <span>Cookie Settings</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <CookieConsentBannerBar />

      <div
        className={`mobile-drawer-backdrop ${mobileMenuOpen ? 'open' : ''}`}
        onClick={closeDrawer}
        aria-hidden="true"
      />

      <div
        className={`workspace-body ${activeStudio ? 'studio-body' : ''} ${
          isImageStudio ? 'image-studio-body' : ''
        }`}
      >
        <aside
          className={`sidebar ${activeStudio ? 'studio-sidebar' : ''} ${
            isImageStudio ? 'image-studio-sidebar' : ''
          } ${mobileMenuOpen ? 'open' : ''}`}
          aria-label={activeStudio ? `${activeStudio.name} operations` : 'Workspaces navigation'}
        >
          <div ref={sidebarScrollRef} className="sidebar-scroll-inner">
          {isImageStudio && activeStudio ? (
            <>
              <div className="image-sidebar-brand-card">
                <div className="image-sidebar-brand-icon" aria-hidden="true">
                  <FileImage size={20} />
                </div>
                <div className="image-sidebar-brand-copy">
                  <div className="image-sidebar-title">Image Studio</div>
                  <p className="image-sidebar-desc">
                    Edit, convert and enhance your images effortlessly
                  </p>
                </div>
              </div>

              <Link
                to="/"
                className="nav-item"
                style={{ textDecoration: 'none' }}
                onClick={closeDrawer}
              >
                <span className="nav-item-label">
                  <ArrowLeft size={16} aria-hidden="true" />
                  <span>All Workspaces</span>
                </span>
              </Link>

              <StaggerGroup
                as="nav"
                animateKey={activeStudio.id}
                className="nav-list image-sidebar-nav"
                ariaLabel="Image Studio tools"
                staggerMs={70}
                durationMs={480}
              >
                {primaryImageOps.map((op, idx) => {
                  const targetPath = getCanonicalToolPath(op.studioId, op.id);
                  const isActive = activeStudio.activeOpId === op.id;
                  return (
                    <StaggerItem
                      key={op.id}
                      index={idx}
                      maxIndex={10}
                      direction="side"
                      isCell={false}
                    >
                      <Link
                        to={targetPath}
                        className={`nav-item ${isActive ? 'active' : ''}`}
                        aria-current={isActive ? 'page' : undefined}
                        style={{ textDecoration: 'none' }}
                        onClick={closeDrawer}
                      >
                        <span className="nav-item-label">
                          <span className="image-sidebar-item-icon">
                            {renderImageStudioIcon(op.id, 17)}
                          </span>
                          <span>{op.name}</span>
                        </span>
                      </Link>
                    </StaggerItem>
                  );
                })}
              </StaggerGroup>

              {extraImageOps.length > 0 && (
                <div className="image-sidebar-extra">
                  <div className="sidebar-section-title">Inspect &amp; Color</div>
                  <StaggerGroup
                    as="nav"
                    animateKey={activeStudio.id}
                    className="nav-list image-sidebar-nav"
                    ariaLabel="Additional Image Studio tools"
                    staggerMs={75}
                    durationMs={480}
                    baseDelayMs={240}
                  >
                    {extraImageOps.map((op, idx) => {
                      const targetPath = getCanonicalToolPath(op.studioId, op.id);
                      const isActive = activeStudio.activeOpId === op.id;
                      return (
                        <StaggerItem
                          key={op.id}
                          index={idx}
                          maxIndex={8}
                          direction="side"
                          isCell={false}
                        >
                          <Link
                            to={targetPath}
                            className={`nav-item ${isActive ? 'active' : ''}`}
                            aria-current={isActive ? 'page' : undefined}
                            style={{ textDecoration: 'none' }}
                            onClick={closeDrawer}
                          >
                            <span className="nav-item-label">
                              <span className="image-sidebar-item-icon">
                                {renderImageStudioIcon(op.id, 17)}
                              </span>
                              <span>{op.name}</span>
                            </span>
                          </Link>
                        </StaggerItem>
                      );
                    })}
                  </StaggerGroup>
                </div>
              )}

              <div className="image-sidebar-promo-card">
                <div className="image-sidebar-promo-icon" aria-hidden="true">
                  <FileImage size={22} />
                </div>
                <div className="image-sidebar-promo-title">
                  Powerful Image Tools
                  <br />
                  All in One Place
                </div>
                <div className="image-sidebar-promo-sub">Fast &bull; Secure &bull; Free</div>
              </div>

              <div className="mobile-only-nav-links">
                <div className="sidebar-section-title">Workspaces</div>
                <nav className="nav-list">
                  <Link to="/" className="nav-item" style={{ textDecoration: 'none' }} onClick={closeDrawer}>
                    <span className="nav-item-label">
                      <Home size={15} aria-hidden="true" />
                      <span>Home</span>
                    </span>
                  </Link>
                  {topCategories.map((cat) => (
                    <Link
                      key={`mob-img-${cat.key}`}
                      to={cat.path}
                      className={`nav-item ${cleanPath === cat.path ? 'active' : ''}`}
                      style={{ textDecoration: 'none' }}
                      onClick={closeDrawer}
                    >
                      <span className="nav-item-label">
                        {cat.icon}
                        <span>{cat.label}</span>
                      </span>
                    </Link>
                  ))}
                </nav>
              </div>
            </>
          ) : activeStudio ? (
            <>
              <div>
                <div className="sidebar-section-title">{activeStudio.name}</div>
                <nav className="nav-list">
                  <Link
                    to="/"
                    className="nav-item"
                    style={{ textDecoration: 'none' }}
                    onClick={closeDrawer}
                  >
                    <span className="nav-item-label">
                      <ArrowLeft size={15} aria-hidden="true" />
                      <span>All Workspaces</span>
                    </span>
                  </Link>
                </nav>
              </div>

              {studioGroups.map((group, groupIdx) => (
                <div key={`${activeStudio.id}:${group}`}>
                  <div className="sidebar-section-title">{group}</div>
                  <StaggerGroup
                    as="nav"
                    animateKey={`${activeStudio.id}:${group}`}
                    className="nav-list"
                    staggerMs={65}
                    durationMs={460}
                    baseDelayMs={groupIdx * 80}
                  >
                    {activeStudio.operations
                      .filter((op) => op.group === group)
                      .map((op, idx) => {
                        const targetPath = getCanonicalToolPath(op.studioId, op.id);
                        return (
                          <StaggerItem
                            key={op.id}
                            index={idx}
                            maxIndex={8}
                            direction="side"
                            isCell={false}
                          >
                            <Link
                              to={targetPath}
                              className={`nav-item ${activeStudio.activeOpId === op.id ? 'active' : ''}`}
                              aria-current={activeStudio.activeOpId === op.id ? 'page' : undefined}
                              style={{ textDecoration: 'none' }}
                              onClick={closeDrawer}
                            >
                              <span className="nav-item-label">
                                {renderOperationIcon(op.id)}
                                <span>{op.name}</span>
                              </span>
                              <span className="nav-badge">{op.badge}</span>
                            </Link>
                          </StaggerItem>
                        );
                      })}
                  </StaggerGroup>
                </div>
              ))}

              <div className="mobile-only-nav-links">
                <div className="sidebar-section-title">Workspaces</div>
                <nav className="nav-list">
                  {topCategories.map((cat) => (
                    <Link
                      key={`mob-studio-${cat.key}`}
                      to={cat.path}
                      className={`nav-item ${cleanPath === cat.path ? 'active' : ''}`}
                      style={{ textDecoration: 'none' }}
                      onClick={closeDrawer}
                    >
                      <span className="nav-item-label">
                        {cat.icon}
                        <span>{cat.label}</span>
                      </span>
                    </Link>
                  ))}
                </nav>
              </div>
            </>
          ) : (
            <>
              <div>
                <div className="sidebar-section-title">Platform</div>
                <nav className="nav-list">
                  <Link
                    to="/"
                    className={`nav-item ${activeToolId === null ? 'active' : ''}`}
                    style={{ textDecoration: 'none' }}
                    onClick={closeDrawer}
                  >
                    <span>All Workspaces</span>
                    <span className="nav-badge">{tools.length}</span>
                  </Link>
                </nav>
              </div>

              <div>
                <div className="sidebar-section-title">Studios</div>
                <nav className="nav-list">
                  {studios.map((tool) => (
                    <Link
                      key={tool.id}
                      to={`/${tool.id}`}
                      className={`nav-item ${activeToolId === tool.id ? 'active' : ''}`}
                      style={{ textDecoration: 'none' }}
                      onClick={closeDrawer}
                    >
                      <span>{tool.name}</span>
                      <span className="nav-badge">{tool.operationCount}</span>
                    </Link>
                  ))}
                </nav>
              </div>

              <div>
                <div className="sidebar-section-title">Data &amp; Calculators</div>
                <nav className="nav-list">
                  {utilities.map((tool) => (
                    <Link
                      key={tool.id}
                      to={getCanonicalToolPath(tool.id)}
                      className={`nav-item ${activeToolId === tool.id ? 'active' : ''}`}
                      style={{ textDecoration: 'none' }}
                      onClick={closeDrawer}
                    >
                      <span>{tool.name}</span>
                      <span className="nav-badge">{tool.badge}</span>
                    </Link>
                  ))}
                </nav>
              </div>

              <div className="mobile-only-nav-links">
                <div className="sidebar-section-title">Categories</div>
                <nav className="nav-list">
                  {topCategories.map((cat) => (
                    <Link
                      key={`mob-default-${cat.key}`}
                      to={cat.path}
                      className={`nav-item ${cleanPath === cat.path ? 'active' : ''}`}
                      style={{ textDecoration: 'none' }}
                      onClick={closeDrawer}
                    >
                      <span className="nav-item-label">
                        {cat.icon}
                        <span>{cat.label}</span>
                      </span>
                    </Link>
                  ))}
                </nav>
              </div>
            </>
          )}
          </div>
        </aside>

        <main
          className={`main-content ${activeStudio ? 'studio-main-content' : ''} ${
            isImageStudio ? 'image-studio-main-content' : ''
          }`}
        >
          {children}
        </main>
      </div>

      <Footer />
    </div>
  );
}

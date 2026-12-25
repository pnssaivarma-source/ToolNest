import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SeoHead } from './SeoHead';

interface InfoPageShellProps {
  title: string;
  subtitle: string;
  metaTitle: string;
  metaDescription: string;
  canonicalPath: string;
  badgeText: string;
  lastReviewed?: string;
  children: ReactNode;
}

export function InfoPageShell({
  title,
  subtitle,
  metaTitle,
  metaDescription,
  canonicalPath,
  badgeText,
  lastReviewed,
  children,
}: InfoPageShellProps) {
  return (
    <article className="tool-panel info-page" aria-label={title} data-testid={`page-${canonicalPath.slice(1)}`}>
      <SeoHead
        title={metaTitle}
        description={metaDescription}
        canonicalPath={canonicalPath}
      />

      <Link to="/" className="breadcrumb-btn" style={{ textDecoration: 'none' }}>
        <ArrowLeft size={16} aria-hidden="true" />
        <span>Back to All Workspaces</span>
      </Link>

      <header className="info-page-header">
        <div className="tool-card-top" style={{ justifyContent: 'flex-start', gap: '10px', marginBottom: '10px' }}>
          <span className="tool-card-category">{badgeText}</span>
          {lastReviewed && <span className="nav-badge">Last reviewed: {lastReviewed}</span>}
        </div>
        <h1 className="page-title">{title}</h1>
        <p className="page-subtitle info-page-subtitle">{subtitle}</p>
      </header>

      <div className="info-prose">{children}</div>
    </article>
  );
}

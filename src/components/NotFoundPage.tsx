import { Link, useLocation } from 'react-router-dom';
import { NOT_FOUND_SEO } from '../seo/homeSeoData';
import { SeoHead } from './SeoHead';

export function NotFoundPage() {
  const location = useLocation();

  return (
    <section className="tool-panel" aria-label="Page not found" data-testid="not-found-page">
      <SeoHead
        title={NOT_FOUND_SEO.metaTitle}
        description={NOT_FOUND_SEO.metaDescription}
        canonicalPath={NOT_FOUND_SEO.path}
        robots="noindex, nofollow"
      />

      <div className="empty-state" style={{ padding: '48px 24px' }}>
        <div className="tool-card-category" style={{ display: 'inline-block', marginBottom: '12px' }}>
          Error 404
        </div>
        <h1 className="page-title">404 — Page Not Found</h1>
        <p className="page-subtitle" style={{ maxWidth: '540px', margin: '8px auto 20px' }}>
          The URL <code>{location.pathname}</code> does not match any active ToolSpear workspace or utility.
        </p>

        <div className="actions-row" style={{ justifyContent: 'center' }}>
          <Link to="/" className="btn btn-primary" style={{ textDecoration: 'none' }}>
            Back to ToolSpear Home
          </Link>
          <Link to="/image-studio" className="btn btn-secondary" style={{ textDecoration: 'none' }}>
            Image Studio
          </Link>
          <Link to="/pdf-studio" className="btn btn-secondary" style={{ textDecoration: 'none' }}>
            PDF Studio
          </Link>
          <Link to="/document-studio" className="btn btn-secondary" style={{ textDecoration: 'none' }}>
            Document Studio
          </Link>
        </div>
      </div>
    </section>
  );
}

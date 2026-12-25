import { Link } from 'react-router-dom';
import { TOOL_LINK_META, type ToolSeoArticle } from '../seo/seoTypes';

interface ToolSeoContentProps {
  article: ToolSeoArticle;
}

export function ToolSeoContent({ article }: ToolSeoContentProps) {
  const relatedItems = article.relatedPaths
    .map((p) => {
      if (TOOL_LINK_META[p]) {
        return { path: p, label: TOOL_LINK_META[p].name, category: TOOL_LINK_META[p].categoryLabel };
      }
      if (p === '/image-studio') return { path: p, label: 'All Image Studio Tools', category: 'Workspace' };
      if (p === '/pdf-studio') return { path: p, label: 'All PDF Studio Tools', category: 'Workspace' };
      if (p === '/document-studio') return { path: p, label: 'All Document Studio Tools', category: 'Workspace' };
      return null;
    })
    .filter((item): item is { path: string; label: string; category: string } => item !== null);

  return (
    <article className="seo-article" aria-label={`About ${article.name}`} data-testid="tool-seo-content">
      <section className="seo-section">
        <h2 className="seo-heading">About {article.name}</h2>
        <p className="seo-paragraph">{article.intro}</p>
      </section>

      <div className="seo-two-col">
        <section className="seo-card">
          <h3 className="seo-subheading">How to Use {article.name}</h3>
          <ol className="seo-list">
            {article.steps.map((step, idx) => (
              <li key={idx}>{step}</li>
            ))}
          </ol>
        </section>

        <section className="seo-card">
          <h3 className="seo-subheading">Key Features</h3>
          <ul className="seo-list">
            {article.features.map((feat, idx) => (
              <li key={idx}>{feat}</li>
            ))}
          </ul>
        </section>
      </div>

      <div className="seo-two-col">
        <section className="seo-card">
          <h3 className="seo-subheading">Supported File Formats</h3>
          <p className="seo-paragraph" style={{ marginBottom: 0 }}>
            {article.supportedFormats}
          </p>
        </section>

        <section className="seo-card">
          <h3 className="seo-subheading">Privacy &amp; Security</h3>
          <p className="seo-paragraph" style={{ marginBottom: 0 }}>
            {article.privacyExplanation}
          </p>
        </section>
      </div>

      <section className="seo-section">
        <h2 className="seo-heading">Frequently Asked Questions</h2>
        <div className="seo-faq-list">
          {article.faqs.map((faq, idx) => (
            <div key={idx} className="seo-card">
              <h3 className="seo-faq-q">{faq.question}</h3>
              <p className="seo-paragraph" style={{ marginBottom: 0 }}>
                {faq.answer}
              </p>
            </div>
          ))}
        </div>
      </section>

      {relatedItems.length > 0 && (
        <section className="seo-section" aria-label="Related tools">
          <h2 className="seo-heading">Related Tools</h2>
          <nav className="related-tools-links">
            {relatedItems.map((rel) => (
              <Link key={rel.path} to={rel.path} className="related-tool-link">
                <span>{rel.label}</span>
                <span className="nav-badge">{rel.category}</span>
              </Link>
            ))}
          </nav>
        </section>
      )}
    </article>
  );
}

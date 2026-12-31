import { Link } from 'react-router-dom';
import { useConsent } from '../consent/ConsentContext';

export function Footer() {
  const { bannerVisible, preferencesOpen, openPreferences } = useConsent();
  const currentYear = new Date().getFullYear();
  const hasCookieBanner = bannerVisible && !preferencesOpen;

  return (
    <footer
      className={hasCookieBanner ? 'site-footer has-cookie-banner' : 'site-footer'}
      aria-label="Site footer"
      data-testid="site-footer"
    >
      <div className="footer-inner">
        <div className="footer-brand-col">
          <Link to="/" className="footer-brand-link" style={{ textDecoration: 'none' }}>
            <span className="brand-mark" aria-hidden="true">
              T
            </span>
            <span>ToolSpear</span>
          </Link>
          <p className="footer-brand-desc">
            Unified browser-based studios for Image, PDF, Document, Data, and Calculator
            workflows. Core file processing runs locally on your device.
          </p>
        </div>

        <div className="footer-links-col">
          <h2 className="footer-heading">Workspaces</h2>
          <ul className="footer-link-list">
            <li>
              <Link to="/image-studio">Image Studio</Link>
            </li>
            <li>
              <Link to="/pdf-studio">PDF Studio</Link>
            </li>
            <li>
              <Link to="/document-studio">Document Studio</Link>
            </li>
            <li>
              <Link to="/developer-data">Developer &amp; Data</Link>
            </li>
            <li>
              <Link to="/calculators">Calculators</Link>
            </li>
          </ul>
        </div>

        <div className="footer-links-col">
          <h2 className="footer-heading">Company &amp; Trust</h2>
          <ul className="footer-link-list">
            <li>
              <Link to="/about">About Us</Link>
            </li>
            <li>
              <Link to="/pro">Free vs Pro (Planned)</Link>
            </li>
            <li>
              <Link to="/contact">Contact Us</Link>
            </li>
            <li>
              <Link to="/privacy-policy">Privacy Policy</Link>
            </li>
            <li>
              <Link to="/terms">Terms and Conditions</Link>
            </li>
            <li>
              <Link to="/cookie-policy">Cookie Policy</Link>
            </li>
            <li>
              <button
                type="button"
                className="footer-text-btn"
                onClick={openPreferences}
                data-testid="footer-cookie-settings-btn"
              >
                Cookie Settings
              </button>
            </li>
          </ul>
        </div>
      </div>

      <div className="footer-bottom">
        <span>
          &copy; <span suppressHydrationWarning>{currentYear}</span> ToolSpear. Client-side file
          utilities.
        </span>
        <span className="footer-bottom-note">
          Keep original backups of important files. Review Privacy &amp; Cookie policies for external
          model disclosures.
        </span>
      </div>
    </footer>
  );
}

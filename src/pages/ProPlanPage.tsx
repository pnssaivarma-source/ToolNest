import { CheckCircle2, Info, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { InfoPageShell } from '../components/InfoPageShell';
import { FREE_VS_PRO_COMPARISON } from '../monetization/proArchitecture';

export function ProPlanPage() {
  return (
    <InfoPageShell
      title="ToolNest Free & Pro Architecture"
      subtitle="Transparent comparison between currently free browser tools and planned future ToolNest Pro capabilities."
      metaTitle="ToolNest Free vs Pro Plans (Planned Architecture) | ToolNest"
      metaDescription="Compare ToolNest Free client-side tools with the planned ToolNest Pro tier architecture covering batch workflows, expanded limits, and an ad-free workspace."
      canonicalPath="/pro"
      badgeText="Plan Architecture"
      lastReviewed="2026-12-06"
    >
      <div className="info-callout info-callout-warning" data-testid="pro-roadmap-notice">
        <Info size={18} aria-hidden="true" />
        <div>
          <strong>No Payments or Subscriptions Are Active Yet:</strong> All 40 existing ToolNest
          utilities remain free to use locally in your browser today. This page outlines the planned
          Free vs Pro feature matrix only — no checkout, billing, or paid upgrade is enabled.
        </div>
      </div>

      <section className="info-section">
        <h2>Why a Sustainable Tier Structure Matters</h2>
        <p>
          Today&apos;s ToolNest tools run inside your browser without user accounts or server uploads.
          As ToolNest prepares for future hosting, support, and optional high-volume features, a dual
          model — keeping core local tools free alongside an optional future Pro tier — keeps the
          platform sustainable without degrading tool reliability or adding deceptive paywalls.
        </p>
      </section>

      <section className="info-section">
        <h2>Free vs Planned ToolNest Pro Comparison</h2>
        <div className="info-table-wrap">
          <table className="info-table" data-testid="pro-comparison-table">
            <thead>
              <tr>
                <th>Capability</th>
                <th>ToolNest Free (Current)</th>
                <th>ToolNest Pro (Planned)</th>
                <th>Technical Basis</th>
              </tr>
            </thead>
            <tbody>
              {FREE_VS_PRO_COMPARISON.map((row) => (
                <tr key={row.capability}>
                  <td>
                    <strong>{row.capability}</strong>
                  </td>
                  <td>{row.freeTier}</td>
                  <td>{row.proTierPlanned}</td>
                  <td>{row.technicalBasis}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="info-section">
        <h2>Engineering Safeguards Before Activation</h2>
        <ul className="info-list">
          <li>
            <CheckCircle2
              size={15}
              aria-hidden="true"
              style={{ display: 'inline', verticalAlign: '-2px', marginRight: '6px' }}
            />
            <strong>Zero Fake Locks:</strong> Existing tools and operations will not be degraded or
            locked behind mock &ldquo;Upgrade to Unlock&rdquo; dialogs.
          </li>
          <li>
            <CheckCircle2
              size={15}
              aria-hidden="true"
              style={{ display: 'inline', verticalAlign: '-2px', marginRight: '6px' }}
            />
            <strong>Server-Verified Entitlements:</strong> Paid plans will only launch after a
            verified payment processor (such as Stripe or Lemon Squeezy), signed license verification,
            and customer billing portal are implemented and tested.
          </li>
          <li>
            <CheckCircle2
              size={15}
              aria-hidden="true"
              style={{ display: 'inline', verticalAlign: '-2px', marginRight: '6px' }}
            />
            <strong>Honest Priority Processing Scope:</strong> Client-side WebAssembly operations run
            at native browser CPU speed today; priority processing queues only apply to optional
            server-assisted workers if introduced later.
          </li>
        </ul>
      </section>

      <section className="info-section">
        <div className="info-callout info-callout-success">
          <Sparkles size={18} aria-hidden="true" />
          <div>
            Questions or enterprise workflow feedback? Review our{' '}
            <Link to="/privacy-policy">Privacy Policy</Link> or check{' '}
            <Link to="/contact">Contact ToolNest</Link> for partnership guidelines.
          </div>
        </div>
      </section>
    </InfoPageShell>
  );
}

import { useState } from 'react';
import { BarChart3, Lock, RefreshCw, Trash2 } from 'lucide-react';
import {
  clearLocalTelemetryStore,
  computeDashboardSummary,
  readLocalTelemetryStore,
  type TelemetryDashboardSummary,
} from '../analytics/telemetryStore';
import { SeoHead } from '../components/SeoHead';
import { SITE_CONFIG } from '../config/siteConfig';
import { useConsent } from '../consent/ConsentContext';

interface InternalTelemetryDashboardProps {
  /** Overrides internal reporting summary for maintainer previews or unit verification. */
  injectedSummary?: TelemetryDashboardSummary;
}

export function InternalTelemetryDashboard({
  injectedSummary,
}: InternalTelemetryDashboardProps) {
  const { preferences } = useConsent();
  const [summary, setSummary] = useState<TelemetryDashboardSummary>(
    () => injectedSummary ?? computeDashboardSummary(readLocalTelemetryStore()),
  );

  function handleRefresh() {
    setSummary(computeDashboardSummary(readLocalTelemetryStore()));
  }

  function handleClearLocal() {
    clearLocalTelemetryStore();
    setSummary(computeDashboardSummary(readLocalTelemetryStore()));
  }

  return (
    <section
      className="info-page"
      aria-label="Internal tool performance reporting"
      data-testid="internal-telemetry-dashboard"
    >
      <SeoHead
        title="Internal Tool Analytics Reporting | ToolSpear"
        description="Internal-only analytics reporting structure for consented ToolSpear tool telemetry."
        canonicalPath="/__internal/analytics"
        robots="noindex, nofollow"
      />

      <div className="info-callout info-callout-warning">
        <Lock size={18} aria-hidden="true" />
        <div>
          <strong>Internal Reporting View (Not Publicly Indexed):</strong> This maintainer-only
          reporting panel displays real consent-gated telemetry aggregates recorded locally or from
          a connected {SITE_CONFIG.analyticsProvider === 'none' ? 'Umami / Plausible' : SITE_CONFIG.analyticsProvider} feed.
          Zero uploaded filenames or file contents are stored or displayed.
        </div>
      </div>

      <div className="tool-header-row" style={{ marginBottom: '12px' }}>
        <div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <BarChart3 size={24} aria-hidden="true" />
            <span>Tool Performance Dashboard (Internal)</span>
          </h1>
          <p className="page-subtitle">
            Consent status: <strong>{preferences.analytics ? 'Analytics Granted' : 'Analytics Disabled'}</strong>
            {' • '}
            Provider config: <strong>{SITE_CONFIG.analyticsProvider}</strong>
          </p>
        </div>

        {!injectedSummary && (
          <div className="actions-row" style={{ margin: 0 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleRefresh}>
              <RefreshCw size={14} aria-hidden="true" />
              <span>Refresh</span>
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleClearLocal}>
              <Trash2 size={14} aria-hidden="true" />
              <span>Clear Session Data</span>
            </button>
          </div>
        )}
      </div>

      {!summary.hasData ? (
        <div className="empty-state" data-testid="internal-dashboard-empty-state">
          <strong>No analytics data available yet.</strong>{' '}
          {preferences.analytics
            ? 'No consented tool events have been recorded in this browser session yet, and no external Umami/Plausible API backend is attached in client-only mode.'
            : 'Analytics consent is currently disabled, so optional telemetry collection and local event aggregation are paused.'}{' '}
          No synthetic or placeholder numbers are shown.
        </div>
      ) : (
        <div className="info-prose">
          <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
            <div className="stat-box">
              <div className="stat-label">Page Views</div>
              <div className="stat-val">{summary.totals.pageViews}</div>
            </div>
            <div className="stat-box">
              <div className="stat-label">Tools Opened</div>
              <div className="stat-val">{summary.totals.toolOpened}</div>
            </div>
            <div className="stat-box">
              <div className="stat-label">Processing Runs</div>
              <div className="stat-val">{summary.totals.processingStarted}</div>
            </div>
            <div className="stat-box">
              <div className="stat-label">Success Rate</div>
              <div className="stat-val">
                {summary.overallSuccessRatePct !== null ? `${summary.overallSuccessRatePct}%` : '—'}
              </div>
            </div>
            <div className="stat-box">
              <div className="stat-label">Failure Rate</div>
              <div className="stat-val">
                {summary.overallFailureRatePct !== null ? `${summary.overallFailureRatePct}%` : '—'}
              </div>
            </div>
            <div className="stat-box">
              <div className="stat-label">Downloads Completed</div>
              <div className="stat-val">{summary.totals.downloadsCompleted}</div>
            </div>
          </div>

          <section className="info-section">
            <h2>Most Frequently Opened Tools</h2>
            {summary.topOpenedTools.length === 0 ? (
              <p className="field-hint">No tool open events recorded yet.</p>
            ) : (
              <div className="info-table-wrap">
                <table className="info-table">
                  <thead>
                    <tr>
                      <th>Tool ID</th>
                      <th>Category</th>
                      <th>Opened</th>
                      <th>Started</th>
                      <th>Success Rate</th>
                      <th>Failure Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.topOpenedTools.map((row) => (
                      <tr key={row.toolId}>
                        <td><code>{row.toolId}</code></td>
                        <td>{row.category}</td>
                        <td>{row.opened}</td>
                        <td>{row.started}</td>
                        <td>{row.successRatePct !== null ? `${row.successRatePct}%` : '—'}</td>
                        <td>{row.failureRatePct !== null ? `${row.failureRatePct}%` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="info-section">
            <h2>Most Downloaded Tool Outputs</h2>
            {summary.topDownloadedTools.length === 0 ? (
              <p className="field-hint">No download completions recorded yet.</p>
            ) : (
              <div className="info-table-wrap">
                <table className="info-table">
                  <thead>
                    <tr>
                      <th>Tool ID</th>
                      <th>Category</th>
                      <th>Downloads</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.topDownloadedTools.map((row) => (
                      <tr key={row.toolId}>
                        <td><code>{row.toolId}</code></td>
                        <td>{row.category}</td>
                        <td>{row.downloads}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="info-section">
            <h2>Popular Categories</h2>
            {summary.popularCategories.length === 0 ? (
              <p className="field-hint">No category usage recorded yet.</p>
            ) : (
              <div className="info-table-wrap">
                <table className="info-table">
                  <thead>
                    <tr>
                      <th>Category</th>
                      <th>Opened</th>
                      <th>Succeeded</th>
                      <th>Failed</th>
                      <th>Downloads</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.popularCategories.map((cat) => (
                      <tr key={cat.category}>
                        <td>{cat.category}</td>
                        <td>{cat.opened}</td>
                        <td>{cat.succeeded}</td>
                        <td>{cat.failed}</td>
                        <td>{cat.downloads}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="info-section">
            <h2>Common Errors (Categorized Enum Only)</h2>
            {summary.commonErrors.length === 0 ? (
              <p className="field-hint">No tool errors recorded.</p>
            ) : (
              <div className="info-table-wrap">
                <table className="info-table">
                  <thead>
                    <tr>
                      <th>Error Category</th>
                      <th>Occurrences</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.commonErrors.map((err) => (
                      <tr key={err.errorCode}>
                        <td><code>{err.errorCode}</code></td>
                        <td>{err.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </section>
  );
}

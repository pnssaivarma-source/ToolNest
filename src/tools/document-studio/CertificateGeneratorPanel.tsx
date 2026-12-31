import { useState } from 'react';
import { Download } from 'lucide-react';
import { ErrorBanner } from '../../components/ErrorBanner';
import { MorphButton } from '../../components/MorphButton';
import { useMorphStatus } from '../../components/useMorphStatus';
import {
  trackToolProcessingFailed,
  trackToolProcessingStarted,
  trackToolProcessingSucceeded,
} from '../../analytics/analyticsTracker';
import { downloadBlob } from '../../utils/download';
import {
  generateCertificatePdf,
  validateCertificateData,
  type CertificateData,
  type CertificateTemplate,
} from './documentStudioLogic';

const INITIAL_CERTIFICATE: CertificateData = {
  recipientName: 'Alex Morgan',
  achievementTitle: 'Full-Stack Web Engineering Excellence',
  subtitle: 'For completing 120 hours of applied system design, security, and frontend architecture.',
  issuerOrganization: 'ToolSpear Academy',
  issueDate: 'December 2026',
  signatoryName: 'Dr. Elena Rostova',
  signatoryRole: 'Program Director',
  certificateId: 'TN-2026-0842',
  accentHex: '#2563eb',
  template: 'classic',
};

export function CertificateGeneratorPanel() {
  const [data, setData] = useState<CertificateData>(INITIAL_CERTIFICATE);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exportedOnce, setExportedOnce] = useState(false);
  const certMorphState = useMorphStatus({
    isProcessing: isExporting,
    hasResult: exportedOnce,
    error,
  });

  function updateField<K extends keyof CertificateData>(key: K, value: CertificateData[K]) {
    setError(null);
    setExportedOnce(false);
    setData((prev) => ({ ...prev, [key]: value }));
  }

  async function handleExportPdf() {
    if (isExporting) return;
    trackToolProcessingStarted();
    const err = validateCertificateData(data);
    if (err) {
      setError(err);
      trackToolProcessingFailed(err);
      return;
    }
    setError(null);
    setIsExporting(true);
    try {
      const pdfBytes = await generateCertificatePdf(data);
      setExportedOnce(true);
      const safeName =
        data.recipientName
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-') || 'certificate';
      trackToolProcessingSucceeded('pdf');
      downloadBlob(new Blob([pdfBytes], { type: 'application/pdf' }), `${safeName}-certificate.pdf`);
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : 'Failed to generate certificate PDF.';
      setError(errMsg);
      trackToolProcessingFailed(errMsg);
    } finally {
      setIsExporting(false);
    }
  }

  function handleReset() {
    setData({
      recipientName: '',
      achievementTitle: '',
      subtitle: '',
      issuerOrganization: '',
      issueDate: '',
      signatoryName: '',
      signatoryRole: '',
      certificateId: '',
      accentHex: '#2563eb',
      template: 'classic',
    });
    setError(null);
    setExportedOnce(false);
  }

  return (
    <div className="builder-split">
      <div className="builder-form-col">
        <div className="panel-card">
          <div className="section-toolbar">
            <strong>Certificate Details</strong>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setError(null);
                setData(INITIAL_CERTIFICATE);
              }}
            >
              Load Sample
            </button>
          </div>

          <div className="form-grid">
            <div className="field-group">
              <label className="field-label" htmlFor="cert-recipient">
                Recipient Name *
              </label>
              <input
                id="cert-recipient"
                type="text"
                className="input-field"
                value={data.recipientName}
                onChange={(e) => updateField('recipientName', e.target.value)}
              />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="cert-issuer">
                Issuing Organization *
              </label>
              <input
                id="cert-issuer"
                type="text"
                className="input-field"
                value={data.issuerOrganization}
                onChange={(e) => updateField('issuerOrganization', e.target.value)}
              />
            </div>
          </div>

          <div className="field-group" style={{ marginTop: '10px' }}>
            <label className="field-label" htmlFor="cert-achievement">
              Course / Achievement Title *
            </label>
            <input
              id="cert-achievement"
              type="text"
              className="input-field"
              value={data.achievementTitle}
              onChange={(e) => updateField('achievementTitle', e.target.value)}
            />
          </div>

          <div className="field-group" style={{ marginTop: '10px' }}>
            <label className="field-label" htmlFor="cert-subtitle">
              Citation / Description
            </label>
            <textarea
              id="cert-subtitle"
              rows={2}
              className="textarea-field"
              style={{ minHeight: '64px' }}
              value={data.subtitle}
              onChange={(e) => updateField('subtitle', e.target.value)}
            />
          </div>

          <div className="form-grid" style={{ marginTop: '10px' }}>
            <div className="field-group">
              <label className="field-label" htmlFor="cert-signatory">
                Signatory Name
              </label>
              <input
                id="cert-signatory"
                type="text"
                className="input-field"
                value={data.signatoryName}
                onChange={(e) => updateField('signatoryName', e.target.value)}
              />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="cert-role">
                Signatory Role
              </label>
              <input
                id="cert-role"
                type="text"
                className="input-field"
                value={data.signatoryRole}
                onChange={(e) => updateField('signatoryRole', e.target.value)}
              />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="cert-date">
                Issue Date
              </label>
              <input
                id="cert-date"
                type="text"
                className="input-field"
                value={data.issueDate}
                onChange={(e) => updateField('issueDate', e.target.value)}
              />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="cert-id">
                Certificate ID
              </label>
              <input
                id="cert-id"
                type="text"
                className="input-field"
                value={data.certificateId}
                onChange={(e) => updateField('certificateId', e.target.value)}
              />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="cert-template">
                Template Style
              </label>
              <select
                id="cert-template"
                className="select-field"
                value={data.template}
                onChange={(e) => updateField('template', e.target.value as CertificateTemplate)}
              >
                <option value="classic">Classic Double Border</option>
                <option value="modern">Modern Top Header</option>
                <option value="academic">Academic Serif</option>
              </select>
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="cert-accent">
                Accent Color
              </label>
              <input
                id="cert-accent"
                type="color"
                className="input-field"
                style={{ padding: '4px', height: '40px' }}
                value={data.accentHex}
                onChange={(e) => updateField('accentHex', e.target.value)}
              />
            </div>
          </div>

          <div className="actions-row" style={{ marginTop: '14px' }}>
            <MorphButton
              idleLabel="Download Certificate PDF"
              loadingLabel="Generating"
              successLabel="Downloaded"
              errorLabel="Check Fields"
              state={certMorphState}
              icon={<Download size={16} aria-hidden="true" />}
              onClick={() => void handleExportPdf()}
            />
            <button type="button" className="btn btn-secondary" onClick={handleReset}>
              Reset
            </button>
          </div>

          {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}
        </div>
      </div>

      <div className="builder-preview-col">
        <div
          className="document-preview-paper"
          data-testid="certificate-preview"
          style={{
            border: `4px solid ${data.accentHex}`,
            padding: '26px',
            textAlign: 'center',
            minHeight: '340px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div style={{ color: data.accentHex, fontWeight: 700, letterSpacing: '0.1em', fontSize: '0.82rem' }}>
              {(data.issuerOrganization || 'ISSUING ORGANIZATION').toUpperCase()}
            </div>
            <h2 style={{ margin: '10px 0 8px', fontSize: '1.35rem', letterSpacing: '0.04em' }}>
              CERTIFICATE OF ACHIEVEMENT
            </h2>
            <p style={{ margin: '4px 0', fontStyle: 'italic', color: '#475569', fontSize: '0.9rem' }}>
              This certificate is proudly presented to
            </p>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: data.accentHex, margin: '8px 0' }}>
              {data.recipientName || 'Recipient Name'}
            </div>
            <hr style={{ border: 'none', borderTop: '1px solid #cbd5e1', width: '70%', margin: '8px auto 12px' }} />
            <div style={{ fontWeight: 700, fontSize: '1.05rem', marginBottom: '6px' }}>
              {data.achievementTitle || 'Achievement Title'}
            </div>
            {data.subtitle && (
              <p style={{ margin: 0, color: '#475569', fontSize: '0.85rem' }}>{data.subtitle}</p>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
              marginTop: '24px',
              paddingTop: '12px',
              borderTop: '1px solid #e2e8f0',
              fontSize: '0.8rem',
              textAlign: 'left',
            }}
          >
            <div>
              <strong>{data.signatoryName || 'Authorized Signatory'}</strong>
              <div style={{ color: '#64748b' }}>{data.signatoryRole || 'Director'}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <strong>Issued: {data.issueDate || 'Date'}</strong>
              {data.certificateId && <div style={{ color: '#64748b' }}>ID: {data.certificateId}</div>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  FileText,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ErrorBanner } from '../../components/ErrorBanner';
import { MorphButton, MorphDownloadButton } from '../../components/MorphButton';
import { useMorphStatus } from '../../components/useMorphStatus';
import {
  trackToolProcessingFailed,
  trackToolProcessingStarted,
  trackToolProcessingSucceeded,
} from '../../analytics/analyticsTracker';
import { downloadBlob } from '../../utils/download';
import { formatFileSize } from '../../utils/fileValidation';
import { reorderPages } from '../pdf-page-organizer/pdfOrganizerLogic';
import {
  createEmptyResumeData,
  createSampleResumeData,
  DEFAULT_SECTION_ORDER,
  exportResumeToPdf,
  parseSkillsList,
  RESUME_SECTION_LABELS,
  validateResumeData,
  type ResumeData,
  type ResumeSectionId,
  type ResumeTemplateId,
} from './resumeLogic';

interface ResumePdfOutput {
  blob: Blob;
  filename: string;
  pageCount: number;
}

export function ResumeBuilder() {
  const [data, setData] = useState<ResumeData>(() => createEmptyResumeData());
  const [template, setTemplate] = useState<ResumeTemplateId>('classic-ats');
  const [sectionOrder, setSectionOrder] = useState<ResumeSectionId[]>(DEFAULT_SECTION_ORDER);
  const [output, setOutput] = useState<ResumePdfOutput | null>(null);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const resumeMorphState = useMorphStatus({
    isProcessing: isExporting,
    hasResult: Boolean(output),
    error,
  });

  function updateField<K extends keyof ResumeData>(key: K, value: ResumeData[K]) {
    setData((prev) => ({ ...prev, [key]: value }));
    setOutput(null);
  }

  function moveSection(index: number, delta: -1 | 1) {
    setSectionOrder((prev) => reorderPages(prev, index, index + delta));
    setOutput(null);
  }

  function addExperience() {
    updateField('experience', [
      ...data.experience,
      {
        id: `exp-${Date.now()}-${Math.random()}`,
        company: '',
        role: '',
        location: '',
        dates: '',
        description: '',
      },
    ]);
  }

  function addEducation() {
    updateField('education', [
      ...data.education,
      {
        id: `edu-${Date.now()}-${Math.random()}`,
        institution: '',
        degree: '',
        field: '',
        dates: '',
        details: '',
      },
    ]);
  }

  function addProject() {
    updateField('projects', [
      ...data.projects,
      {
        id: `proj-${Date.now()}-${Math.random()}`,
        name: '',
        techStack: '',
        description: '',
      },
    ]);
  }

  function addCertification() {
    updateField('certifications', [
      ...data.certifications,
      {
        id: `cert-${Date.now()}-${Math.random()}`,
        name: '',
        issuer: '',
        date: '',
      },
    ]);
  }

  function addLanguage() {
    updateField('languages', [
      ...data.languages,
      {
        id: `lang-${Date.now()}-${Math.random()}`,
        language: '',
        proficiency: '',
      },
    ]);
  }

  async function handleExportPdf() {
    if (isExporting) return;
    setError(null);
    trackToolProcessingStarted();
    const check = validateResumeData(data);
    if (!check.ok) {
      setError(check.error);
      trackToolProcessingFailed(check.error);
      return;
    }

    setIsExporting(true);
    try {
      const res = await exportResumeToPdf(data, sectionOrder, template);
      setOutput(res);
      trackToolProcessingSucceeded('pdf');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Failed to export resume PDF.';
      setError(errMsg);
      trackToolProcessingFailed(errMsg);
    } finally {
      setIsExporting(false);
    }
  }

  function handleReset() {
    setData(createEmptyResumeData());
    setTemplate('classic-ats');
    setSectionOrder(DEFAULT_SECTION_ORDER);
    setOutput(null);
    setError(null);
  }

  const skills = parseSkillsList(data.skillsText);

  return (
    <div>
      <div className="section-toolbar">
        <div className="field" style={{ minWidth: '220px' }}>
          <label htmlFor="resume-template-select" className="field-label">
            ATS Resume Template
          </label>
          <select
            id="resume-template-select"
            className="select"
            value={template}
            onChange={(e) => {
              setTemplate(e.target.value as ResumeTemplateId);
              setOutput(null);
            }}
          >
            <option value="classic-ats">Classic ATS (Clean Sans)</option>
            <option value="executive-serif">Executive Serif (Traditional)</option>
            <option value="modern-accent">Modern Accent (Structured Cobalt)</option>
          </select>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setData(createSampleResumeData());
              setOutput(null);
              setError(null);
            }}
          >
            <Sparkles size={14} aria-hidden="true" />
            <span>Load Sample Resume</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleReset}
          >
            <RotateCcw size={14} aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      <div className="builder-split">
        {/* Left: Form Editor */}
        <div className="builder-form-col">
          <div className="builder-card">
            <h2 className="builder-card-title">Personal Information</h2>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="res-name" className="field-label">
                  Full Name *
                </label>
                <input
                  id="res-name"
                  type="text"
                  className="input"
                  placeholder="e.g. Jordan Taylor"
                  value={data.fullName}
                  onChange={(e) => updateField('fullName', e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="res-title" className="field-label">
                  Target Job Title
                </label>
                <input
                  id="res-title"
                  type="text"
                  className="input"
                  placeholder="e.g. Software Engineer"
                  value={data.jobTitle}
                  onChange={(e) => updateField('jobTitle', e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="res-email" className="field-label">
                  Email *
                </label>
                <input
                  id="res-email"
                  type="email"
                  className="input"
                  placeholder="you@example.com"
                  value={data.email}
                  onChange={(e) => updateField('email', e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="res-phone" className="field-label">
                  Phone
                </label>
                <input
                  id="res-phone"
                  type="text"
                  className="input"
                  placeholder="+1 (555) 000-0000"
                  value={data.phone}
                  onChange={(e) => updateField('phone', e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="res-location" className="field-label">
                  Location
                </label>
                <input
                  id="res-location"
                  type="text"
                  className="input"
                  placeholder="City, Country"
                  value={data.location}
                  onChange={(e) => updateField('location', e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="res-website" className="field-label">
                  Portfolio / LinkedIn
                </label>
                <input
                  id="res-website"
                  type="text"
                  className="input"
                  placeholder="linkedin.com/in/username"
                  value={data.website}
                  onChange={(e) => updateField('website', e.target.value)}
                />
              </div>
            </div>
            <div className="field" style={{ marginTop: '12px' }}>
              <label htmlFor="res-summary" className="field-label">
                Professional Summary
              </label>
              <textarea
                id="res-summary"
                className="textarea"
                style={{ minHeight: '86px', fontFamily: 'var(--font-sans)' }}
                placeholder="Brief 2-3 sentence summary of your experience and strengths..."
                value={data.summary}
                onChange={(e) => updateField('summary', e.target.value)}
              />
            </div>
          </div>

          {/* Section Order */}
          <div className="builder-card">
            <h2 className="builder-card-title">Section Order</h2>
            <div className="file-list" style={{ marginTop: 0 }}>
              {sectionOrder.map((secId, idx) => (
                <div key={secId} className="file-row" style={{ padding: '7px 12px' }}>
                  <span style={{ fontSize: '0.9rem', fontWeight: 500 }}>
                    {idx + 1}. {RESUME_SECTION_LABELS[secId]}
                  </span>
                  <div style={{ display: 'flex', gap: '4px' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={idx === 0}
                      onClick={() => moveSection(idx, -1)}
                      aria-label={`Move ${RESUME_SECTION_LABELS[secId]} up`}
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={idx === sectionOrder.length - 1}
                      onClick={() => moveSection(idx, 1)}
                      aria-label={`Move ${RESUME_SECTION_LABELS[secId]} down`}
                    >
                      <ArrowDown size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Work Experience */}
          <div className="builder-card">
            <div className="section-toolbar" style={{ marginBottom: '10px' }}>
              <h2 className="builder-card-title" style={{ margin: 0 }}>Work Experience</h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={addExperience}>
                <Plus size={14} />
                <span>Add Experience</span>
              </button>
            </div>
            {data.experience.map((exp, idx) => (
              <div key={exp.id} className="builder-subitem">
                <div className="form-grid">
                  <input
                    type="text"
                    className="input"
                    aria-label={`Experience ${idx + 1} Role`}
                    placeholder="Role / Title"
                    value={exp.role}
                    onChange={(e) => {
                      const next = [...data.experience];
                      next[idx] = { ...exp, role: e.target.value };
                      updateField('experience', next);
                    }}
                  />
                  <input
                    type="text"
                    className="input"
                    aria-label={`Experience ${idx + 1} Company`}
                    placeholder="Company"
                    value={exp.company}
                    onChange={(e) => {
                      const next = [...data.experience];
                      next[idx] = { ...exp, company: e.target.value };
                      updateField('experience', next);
                    }}
                  />
                  <input
                    type="text"
                    className="input"
                    aria-label={`Experience ${idx + 1} Dates`}
                    placeholder="Dates (e.g. 2022 - Present)"
                    value={exp.dates}
                    onChange={(e) => {
                      const next = [...data.experience];
                      next[idx] = { ...exp, dates: e.target.value };
                      updateField('experience', next);
                    }}
                  />
                  <input
                    type="text"
                    className="input"
                    aria-label={`Experience ${idx + 1} Location`}
                    placeholder="Location"
                    value={exp.location}
                    onChange={(e) => {
                      const next = [...data.experience];
                      next[idx] = { ...exp, location: e.target.value };
                      updateField('experience', next);
                    }}
                  />
                </div>
                <textarea
                  className="textarea"
                  aria-label={`Experience ${idx + 1} Description`}
                  style={{ minHeight: '78px', marginTop: '8px', fontFamily: 'var(--font-sans)' }}
                  placeholder="Key achievements and responsibilities..."
                  value={exp.description}
                  onChange={(e) => {
                    const next = [...data.experience];
                    next[idx] = { ...exp, description: e.target.value };
                    updateField('experience', next);
                  }}
                />
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  style={{ marginTop: '8px' }}
                  onClick={() =>
                    updateField(
                      'experience',
                      data.experience.filter((x) => x.id !== exp.id),
                    )
                  }
                >
                  <Trash2 size={13} />
                  <span>Remove</span>
                </button>
              </div>
            ))}
          </div>

          {/* Education */}
          <div className="builder-card">
            <div className="section-toolbar" style={{ marginBottom: '10px' }}>
              <h2 className="builder-card-title" style={{ margin: 0 }}>Education</h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={addEducation}>
                <Plus size={14} />
                <span>Add Education</span>
              </button>
            </div>
            {data.education.map((edu, idx) => (
              <div key={edu.id} className="builder-subitem">
                <div className="form-grid">
                  <input
                    type="text"
                    className="input"
                    aria-label={`Education ${idx + 1} Institution`}
                    placeholder="University / School"
                    value={edu.institution}
                    onChange={(e) => {
                      const next = [...data.education];
                      next[idx] = { ...edu, institution: e.target.value };
                      updateField('education', next);
                    }}
                  />
                  <input
                    type="text"
                    className="input"
                    aria-label={`Education ${idx + 1} Degree`}
                    placeholder="Degree (e.g. B.S.)"
                    value={edu.degree}
                    onChange={(e) => {
                      const next = [...data.education];
                      next[idx] = { ...edu, degree: e.target.value };
                      updateField('education', next);
                    }}
                  />
                  <input
                    type="text"
                    className="input"
                    aria-label={`Education ${idx + 1} Field`}
                    placeholder="Field of Study"
                    value={edu.field}
                    onChange={(e) => {
                      const next = [...data.education];
                      next[idx] = { ...edu, field: e.target.value };
                      updateField('education', next);
                    }}
                  />
                  <input
                    type="text"
                    className="input"
                    aria-label={`Education ${idx + 1} Dates`}
                    placeholder="Dates (e.g. 2016 - 2020)"
                    value={edu.dates}
                    onChange={(e) => {
                      const next = [...data.education];
                      next[idx] = { ...edu, dates: e.target.value };
                      updateField('education', next);
                    }}
                  />
                </div>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  style={{ marginTop: '8px' }}
                  onClick={() =>
                    updateField(
                      'education',
                      data.education.filter((x) => x.id !== edu.id),
                    )
                  }
                >
                  <Trash2 size={13} />
                  <span>Remove</span>
                </button>
              </div>
            ))}
          </div>

          {/* Skills */}
          <div className="builder-card">
            <h2 className="builder-card-title">Skills</h2>
            <input
              id="res-skills"
              type="text"
              aria-label="Skills (comma-separated)"
              className="input"
              placeholder="TypeScript, React, SQL, Project Management..."
              value={data.skillsText}
              onChange={(e) => updateField('skillsText', e.target.value)}
            />
          </div>

          {/* Projects, Certifications, Languages */}
          <div className="builder-card">
            <div className="section-toolbar" style={{ marginBottom: '10px' }}>
              <h2 className="builder-card-title" style={{ margin: 0 }}>Projects</h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={addProject}>
                <Plus size={14} />
                <span>Add Project</span>
              </button>
            </div>
            {data.projects.map((proj, idx) => (
              <div key={proj.id} className="builder-subitem">
                <div className="form-grid">
                  <input
                    type="text"
                    className="input"
                    aria-label={`Project ${idx + 1} Name`}
                    placeholder="Project Name"
                    value={proj.name}
                    onChange={(e) => {
                      const next = [...data.projects];
                      next[idx] = { ...proj, name: e.target.value };
                      updateField('projects', next);
                    }}
                  />
                  <input
                    type="text"
                    className="input"
                    aria-label={`Project ${idx + 1} Tech`}
                    placeholder="Tools / Stack"
                    value={proj.techStack}
                    onChange={(e) => {
                      const next = [...data.projects];
                      next[idx] = { ...proj, techStack: e.target.value };
                      updateField('projects', next);
                    }}
                  />
                </div>
                <textarea
                  className="textarea"
                  aria-label={`Project ${idx + 1} Description`}
                  style={{ minHeight: '64px', marginTop: '8px', fontFamily: 'var(--font-sans)' }}
                  placeholder="Short project outcome..."
                  value={proj.description}
                  onChange={(e) => {
                    const next = [...data.projects];
                    next[idx] = { ...proj, description: e.target.value };
                    updateField('projects', next);
                  }}
                />
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  style={{ marginTop: '8px' }}
                  onClick={() =>
                    updateField(
                      'projects',
                      data.projects.filter((x) => x.id !== proj.id),
                    )
                  }
                >
                  <Trash2 size={13} />
                  <span>Remove</span>
                </button>
              </div>
            ))}
          </div>

          <div className="builder-card">
            <div className="section-toolbar" style={{ marginBottom: '10px' }}>
              <h2 className="builder-card-title" style={{ margin: 0 }}>Certifications</h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={addCertification}>
                <Plus size={14} />
                <span>Add Certification</span>
              </button>
            </div>
            {data.certifications.map((cert, idx) => (
              <div key={cert.id} className="builder-subitem">
                <div className="form-grid">
                  <input
                    type="text"
                    className="input"
                    placeholder="Certification Name"
                    value={cert.name}
                    onChange={(e) => {
                      const next = [...data.certifications];
                      next[idx] = { ...cert, name: e.target.value };
                      updateField('certifications', next);
                    }}
                  />
                  <input
                    type="text"
                    className="input"
                    placeholder="Issuer"
                    value={cert.issuer}
                    onChange={(e) => {
                      const next = [...data.certifications];
                      next[idx] = { ...cert, issuer: e.target.value };
                      updateField('certifications', next);
                    }}
                  />
                  <input
                    type="text"
                    className="input"
                    placeholder="Year"
                    value={cert.date}
                    onChange={(e) => {
                      const next = [...data.certifications];
                      next[idx] = { ...cert, date: e.target.value };
                      updateField('certifications', next);
                    }}
                  />
                </div>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  style={{ marginTop: '8px' }}
                  onClick={() =>
                    updateField(
                      'certifications',
                      data.certifications.filter((x) => x.id !== cert.id),
                    )
                  }
                >
                  <Trash2 size={13} />
                  <span>Remove</span>
                </button>
              </div>
            ))}
          </div>

          <div className="builder-card">
            <div className="section-toolbar" style={{ marginBottom: '10px' }}>
              <h2 className="builder-card-title" style={{ margin: 0 }}>Languages</h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={addLanguage}>
                <Plus size={14} />
                <span>Add Language</span>
              </button>
            </div>
            {data.languages.map((lang, idx) => (
              <div key={lang.id} className="builder-subitem">
                <div className="form-grid">
                  <input
                    type="text"
                    className="input"
                    placeholder="Language"
                    value={lang.language}
                    onChange={(e) => {
                      const next = [...data.languages];
                      next[idx] = { ...lang, language: e.target.value };
                      updateField('languages', next);
                    }}
                  />
                  <input
                    type="text"
                    className="input"
                    placeholder="Proficiency (e.g. Native, Fluent)"
                    value={lang.proficiency}
                    onChange={(e) => {
                      const next = [...data.languages];
                      next[idx] = { ...lang, proficiency: e.target.value };
                      updateField('languages', next);
                    }}
                  />
                </div>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  style={{ marginTop: '8px' }}
                  onClick={() =>
                    updateField(
                      'languages',
                      data.languages.filter((x) => x.id !== lang.id),
                    )
                  }
                >
                  <Trash2 size={13} />
                  <span>Remove</span>
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Live ATS Preview */}
        <div className="builder-preview-col">
          <div
            className={`paper-preview resume-template-${template}`}
            data-testid="resume-live-preview"
          >
            <h2 className="paper-title">
              {data.fullName.trim() || 'Your Full Name'}
            </h2>
            {data.jobTitle.trim() && (
              <div className="paper-subtitle">{data.jobTitle.trim()}</div>
            )}
            <div className="paper-meta">
              {[data.email.trim(), data.phone.trim(), data.location.trim(), data.website.trim()]
                .filter(Boolean)
                .join(' • ') || 'email@example.com • Location'}
            </div>

            {sectionOrder.map((sec) => {
              if (sec === 'summary' && data.summary.trim()) {
                return (
                  <div key={sec} className="paper-section">
                    <div className="paper-section-title">{RESUME_SECTION_LABELS.summary}</div>
                    <p className="paper-p">{data.summary}</p>
                  </div>
                );
              }
              if (sec === 'experience' && data.experience.some((e) => e.role || e.company)) {
                return (
                  <div key={sec} className="paper-section">
                    <div className="paper-section-title">{RESUME_SECTION_LABELS.experience}</div>
                    {data.experience.map((exp) => (
                      <div key={exp.id} style={{ marginBottom: '8px' }}>
                        <div style={{ fontWeight: 700 }}>
                          {[exp.role, exp.company].filter(Boolean).join(' — ')}
                        </div>
                        <div className="paper-meta">
                          {[exp.dates, exp.location].filter(Boolean).join(' • ')}
                        </div>
                        {exp.description && (
                          <div style={{ whiteSpace: 'pre-line', fontSize: '0.84rem' }}>
                            {exp.description}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                );
              }
              if (sec === 'education' && data.education.some((e) => e.institution || e.degree)) {
                return (
                  <div key={sec} className="paper-section">
                    <div className="paper-section-title">{RESUME_SECTION_LABELS.education}</div>
                    {data.education.map((edu) => (
                      <div key={edu.id} style={{ marginBottom: '6px' }}>
                        <div style={{ fontWeight: 700 }}>
                          {[
                            [edu.degree, edu.field].filter(Boolean).join(' in '),
                            edu.institution,
                          ]
                            .filter(Boolean)
                            .join(' — ')}
                        </div>
                        <div className="paper-meta">
                          {[edu.dates, edu.details].filter(Boolean).join(' • ')}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              }
              if (sec === 'skills' && skills.length > 0) {
                return (
                  <div key={sec} className="paper-section">
                    <div className="paper-section-title">{RESUME_SECTION_LABELS.skills}</div>
                    <p className="paper-p">{skills.join(' • ')}</p>
                  </div>
                );
              }
              if (sec === 'projects' && data.projects.some((p) => p.name)) {
                return (
                  <div key={sec} className="paper-section">
                    <div className="paper-section-title">{RESUME_SECTION_LABELS.projects}</div>
                    {data.projects.map((p) => (
                      <div key={p.id} style={{ marginBottom: '6px' }}>
                        <div style={{ fontWeight: 700 }}>
                          {p.name}
                          {p.techStack ? ` (${p.techStack})` : ''}
                        </div>
                        {p.description && <p className="paper-p">{p.description}</p>}
                      </div>
                    ))}
                  </div>
                );
              }
              if (sec === 'certifications' && data.certifications.some((c) => c.name)) {
                return (
                  <div key={sec} className="paper-section">
                    <div className="paper-section-title">{RESUME_SECTION_LABELS.certifications}</div>
                    {data.certifications.map((c) => (
                      <div key={c.id} className="paper-p">
                        • {[c.name, c.issuer, c.date].filter(Boolean).join(' — ')}
                      </div>
                    ))}
                  </div>
                );
              }
              if (sec === 'languages' && data.languages.some((l) => l.language)) {
                return (
                  <div key={sec} className="paper-section">
                    <div className="paper-section-title">{RESUME_SECTION_LABELS.languages}</div>
                    <p className="paper-p">
                      {data.languages
                        .filter((l) => l.language)
                        .map((l) => (l.proficiency ? `${l.language} (${l.proficiency})` : l.language))
                        .join(' • ')}
                    </p>
                  </div>
                );
              }
              return null;
            })}
          </div>
        </div>
      </div>

      <div className="actions-row">
        <MorphButton
          idleLabel="Export Resume PDF"
          loadingLabel="Generating"
          successLabel="Resume Ready"
          errorLabel="Check Fields"
          state={resumeMorphState}
          icon={<FileText size={16} aria-hidden="true" />}
          onClick={() => void handleExportPdf()}
        />
      </div>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {output && (
        <div className="result-box" aria-live="polite">
          <div className="result-header">
            <div>
              <span className="result-label">Resume PDF Ready</span>
              <div style={{ fontWeight: 700, marginTop: '4px' }} data-testid="resume-output-summary">
                {output.filename} • {output.pageCount} page(s) • {formatFileSize(output.blob.size)}
              </div>
            </div>
            <MorphDownloadButton
              label="Download Resume PDF"
              downloadedLabel="Downloaded"
              onDownload={() => downloadBlob(output.blob, output.filename)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

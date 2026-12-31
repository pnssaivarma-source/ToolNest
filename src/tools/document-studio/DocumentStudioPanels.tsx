import { useRef, useState } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
import { CopyButton } from '../../components/CopyButton';
import { ErrorBanner } from '../../components/ErrorBanner';
import { MorphButton, MorphDownloadButton } from '../../components/MorphButton';
import { useMorphStatus } from '../../components/useMorphStatus';
import {
  trackToolProcessingFailed,
  trackToolProcessingStarted,
  trackToolProcessingSucceeded,
} from '../../analytics/analyticsTracker';
import { downloadBlob } from '../../utils/download';
import { MAX_TEXT_FILE_BYTES } from '../../utils/fileValidation';
import {
  markdownToHtmlBody,
  markdownToHtmlDocument,
} from '../universal-converter/universalConverterLogic';
import {
  analyzeDocumentStatistics,
  buildMeetingMinutesDocx,
  buildMeetingMinutesPdf,
  computeDocumentDiff,
  formatMeetingMinutesMarkdown,
  type MeetingMinutesData,
} from './documentStudioLogic';

export type DocPanelOpId =
  | 'document-comparison'
  | 'meeting-minutes'
  | 'document-statistics'
  | 'markdown-to-html';

interface DocumentStudioPanelsProps {
  operationId: DocPanelOpId;
}

const DEFAULT_MEETING: MeetingMinutesData = {
  title: 'Q4 Product Launch Sync',
  dateTime: '2026-12-06 10:00 AM',
  location: 'Conference Room B / Video Call',
  facilitator: 'Jordan Lee',
  attendeesRaw: 'Jordan Lee, Priya Patel, Marcus Chen',
  agendaNotes: 'Reviewed final release checklist and QA benchmark coverage across desktop and mobile.',
  decisionsRaw: 'Approved release window for Friday.\nStandardized automated regression suite before deployment.',
  actionItems: [
    { id: 'act-1', task: 'Publish release notes', owner: 'Jordan Lee', dueDate: '2026-12-08' },
    { id: 'act-2', task: 'Verify production checksums', owner: 'Priya Patel', dueDate: '2026-12-09' },
  ],
};

export function DocumentStudioPanels({ operationId }: DocumentStudioPanelsProps) {
  const [error, setError] = useState<string | null>(null);

  // Document Comparison
  const [textA, setTextA] = useState('Line 1: Project Scope\nLine 2: Initial timeline is 4 weeks.\nLine 3: Budget is $5,000.');
  const [textB, setTextB] = useState('Line 1: Project Scope\nLine 2: Updated timeline is 6 weeks.\nLine 3: Budget is $5,000.\nLine 4: Added QA sign-off milestone.');
  const fileARef = useRef<HTMLInputElement>(null);
  const fileBRef = useRef<HTMLInputElement>(null);

  // Meeting Minutes
  const [meeting, setMeeting] = useState<MeetingMinutesData>(DEFAULT_MEETING);
  const [isExportingMeeting, setIsExportingMeeting] = useState(false);
  const [meetingExported, setMeetingExported] = useState(false);
  const meetingMorphState = useMorphStatus({
    isProcessing: isExportingMeeting,
    hasResult: meetingExported,
    error,
  });

  // Document Statistics
  const [statsText, setStatsText] = useState(
    'ToolSpear runs fast document and productivity utilities locally in your browser. Clear writing improves readability for students, engineers, and product teams.\n\nPaste or upload a document to view live metrics.',
  );
  const statsFileRef = useRef<HTMLInputElement>(null);

  // Markdown to HTML
  const [mdSource, setMdSource] = useState(
    '# Welcome to ToolSpear\n\nWrite **clean** *Markdown* with headings, lists, and code:\n\n- Client-side preview\n- Instant HTML export\n\n> Built for speed and privacy.',
  );
  const mdFileRef = useRef<HTMLInputElement>(null);

  async function readUtf8TextFile(file: File): Promise<string> {
    if (file.size === 0) throw new Error(`${file.name} is empty (0 bytes).`);
    if (file.size > MAX_TEXT_FILE_BYTES) throw new Error(`${file.name} exceeds the 5 MB text limit.`);
    return file.text();
  }

  // ---- DOCUMENT COMPARISON ----
  if (operationId === 'document-comparison') {
    const diff = computeDocumentDiff(textA, textB);
    return (
      <div className="tool-section">
        <div className="split-panes">
          <div className="panel-card">
            <div className="section-toolbar">
              <label className="field-label" htmlFor="compare-text-a">
                Original Document (A)
              </label>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => fileARef.current?.click()}
              >
                Upload .txt / .md
              </button>
              <input
                ref={fileARef}
                type="file"
                accept=".txt,.md,text/plain,text/markdown"
                hidden
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  try {
                    setError(null);
                    setTextA(await readUtf8TextFile(f));
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Unable to read file A.');
                  }
                }}
              />
            </div>
            <textarea
              id="compare-text-a"
              className="textarea-field"
              rows={8}
              value={textA}
              onChange={(e) => setTextA(e.target.value)}
            />
          </div>

          <div className="panel-card">
            <div className="section-toolbar">
              <label className="field-label" htmlFor="compare-text-b">
                Revised Document (B)
              </label>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => fileBRef.current?.click()}
              >
                Upload .txt / .md
              </button>
              <input
                ref={fileBRef}
                type="file"
                accept=".txt,.md,text/plain,text/markdown"
                hidden
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  try {
                    setError(null);
                    setTextB(await readUtf8TextFile(f));
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Unable to read file B.');
                  }
                }}
              />
            </div>
            <textarea
              id="compare-text-b"
              className="textarea-field"
              rows={8}
              value={textB}
              onChange={(e) => setTextB(e.target.value)}
            />
          </div>
        </div>

        <div className="actions-row" style={{ marginTop: '12px' }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              const prevA = textA;
              setTextA(textB);
              setTextB(prevA);
            }}
          >
            Swap A / B
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              const unified = diff.entries
                .map((entry) =>
                  entry.kind === 'added'
                    ? `+ ${entry.text}`
                    : entry.kind === 'removed'
                      ? `- ${entry.text}`
                      : `  ${entry.text}`,
                )
                .join('\n');
              downloadBlob(new Blob([unified], { type: 'text/plain;charset=utf-8' }), 'document-diff.txt');
            }}
          >
            <Download size={15} aria-hidden="true" />
            <span>Download Diff Report</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setTextA('');
              setTextB('');
              setError(null);
            }}
          >
            Reset
          </button>
        </div>

        {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

        <div className="panel-card" style={{ marginTop: '16px' }} data-testid="doc-diff-output">
          <div className="stats-row" style={{ marginBottom: '12px' }}>
            <div className="stat-pill">Similarity: {diff.similarityPercent}%</div>
            <div className="stat-pill" style={{ color: 'var(--success)' }}>
              Added Lines: +{diff.addedCount}
            </div>
            <div className="stat-pill" style={{ color: 'var(--error)' }}>
              Removed Lines: -{diff.removedCount}
            </div>
            <div className="stat-pill">Unchanged: {diff.unchangedCount}</div>
          </div>

          <div className="diff-viewer">
            {diff.entries.map((entry, idx) => (
              <div
                key={idx}
                className={`diff-line diff-${entry.kind}`}
              >
                <span className="diff-gutter">
                  {entry.leftLineNumber ?? ''} | {entry.rightLineNumber ?? ''}
                </span>
                <span className="diff-marker">
                  {entry.kind === 'added' ? '+' : entry.kind === 'removed' ? '-' : ' '}
                </span>
                <span className="diff-text">{entry.text || ' '}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ---- MEETING MINUTES MAKER ----
  if (operationId === 'meeting-minutes') {
    const markdownPreview = formatMeetingMinutesMarkdown(meeting);
    return (
      <div className="builder-split">
        <div className="builder-form-col">
          <div className="panel-card">
            <div className="section-toolbar">
              <strong>Meeting Details</strong>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setMeeting(DEFAULT_MEETING);
                  setError(null);
                }}
              >
                Load Sample
              </button>
            </div>
            <div className="form-grid">
              <div className="field-group">
                <label className="field-label" htmlFor="mm-title">
                  Meeting Title *
                </label>
                <input
                  id="mm-title"
                  type="text"
                  className="input-field"
                  value={meeting.title}
                  onChange={(e) => setMeeting((p) => ({ ...p, title: e.target.value }))}
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="mm-datetime">
                  Date &amp; Time
                </label>
                <input
                  id="mm-datetime"
                  type="text"
                  className="input-field"
                  value={meeting.dateTime}
                  onChange={(e) => setMeeting((p) => ({ ...p, dateTime: e.target.value }))}
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="mm-location">
                  Location / Video Link
                </label>
                <input
                  id="mm-location"
                  type="text"
                  className="input-field"
                  value={meeting.location}
                  onChange={(e) => setMeeting((p) => ({ ...p, location: e.target.value }))}
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="mm-facilitator">
                  Facilitator
                </label>
                <input
                  id="mm-facilitator"
                  type="text"
                  className="input-field"
                  value={meeting.facilitator}
                  onChange={(e) => setMeeting((p) => ({ ...p, facilitator: e.target.value }))}
                />
              </div>
            </div>

            <div className="field-group" style={{ marginTop: '10px' }}>
              <label className="field-label" htmlFor="mm-attendees">
                Attendees (comma or line-separated)
              </label>
              <input
                id="mm-attendees"
                type="text"
                className="input-field"
                value={meeting.attendeesRaw}
                onChange={(e) => setMeeting((p) => ({ ...p, attendeesRaw: e.target.value }))}
              />
            </div>

            <div className="field-group" style={{ marginTop: '10px' }}>
              <label className="field-label" htmlFor="mm-agenda">
                Agenda &amp; Discussion Notes
              </label>
              <textarea
                id="mm-agenda"
                rows={3}
                className="textarea-field"
                style={{ minHeight: '90px' }}
                value={meeting.agendaNotes}
                onChange={(e) => setMeeting((p) => ({ ...p, agendaNotes: e.target.value }))}
              />
            </div>

            <div className="field-group" style={{ marginTop: '10px' }}>
              <label className="field-label" htmlFor="mm-decisions">
                Key Decisions (one per line)
              </label>
              <textarea
                id="mm-decisions"
                rows={3}
                className="textarea-field"
                style={{ minHeight: '74px' }}
                value={meeting.decisionsRaw}
                onChange={(e) => setMeeting((p) => ({ ...p, decisionsRaw: e.target.value }))}
              />
            </div>

            <div style={{ marginTop: '12px' }}>
              <div className="section-toolbar">
                <strong>Action Items</strong>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    setMeeting((p) => ({
                      ...p,
                      actionItems: [
                        ...p.actionItems,
                        { id: `act-${Date.now()}`, task: '', owner: '', dueDate: '' },
                      ],
                    }))
                  }
                >
                  <Plus size={14} aria-hidden="true" />
                  <span>Add Action</span>
                </button>
              </div>
              {meeting.actionItems.map((act, idx) => (
                <div key={act.id} className="form-grid-3" style={{ marginBottom: '8px', alignItems: 'end' }}>
                  <input
                    type="text"
                    className="input-field"
                    aria-label={`Action task ${idx + 1}`}
                    placeholder="Task"
                    value={act.task}
                    onChange={(e) =>
                      setMeeting((p) => ({
                        ...p,
                        actionItems: p.actionItems.map((a, i) =>
                          i === idx ? { ...a, task: e.target.value } : a,
                        ),
                      }))
                    }
                  />
                  <input
                    type="text"
                    className="input-field"
                    aria-label={`Action owner ${idx + 1}`}
                    placeholder="Owner"
                    value={act.owner}
                    onChange={(e) =>
                      setMeeting((p) => ({
                        ...p,
                        actionItems: p.actionItems.map((a, i) =>
                          i === idx ? { ...a, owner: e.target.value } : a,
                        ),
                      }))
                    }
                  />
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <input
                      type="text"
                      className="input-field"
                      aria-label={`Action due date ${idx + 1}`}
                      placeholder="Due"
                      value={act.dueDate}
                      onChange={(e) =>
                        setMeeting((p) => ({
                          ...p,
                          actionItems: p.actionItems.map((a, i) =>
                            i === idx ? { ...a, dueDate: e.target.value } : a,
                          ),
                        }))
                      }
                    />
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() =>
                        setMeeting((p) => ({
                          ...p,
                          actionItems: p.actionItems.filter((_, i) => i !== idx),
                        }))
                      }
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="actions-row" style={{ marginTop: '14px' }}>
              <MorphButton
                idleLabel="Download PDF"
                loadingLabel="Exporting"
                successLabel="PDF Downloaded"
                errorLabel="Check Title"
                state={meetingMorphState}
                icon={<Download size={16} aria-hidden="true" />}
                onClick={async () => {
                  trackToolProcessingStarted();
                  if (!meeting.title.trim()) {
                    const err = 'Meeting Title is required.';
                    setError(err);
                    trackToolProcessingFailed(err);
                    return;
                  }
                  setError(null);
                  setIsExportingMeeting(true);
                  try {
                    const bytes = await buildMeetingMinutesPdf(meeting);
                    setMeetingExported(true);
                    trackToolProcessingSucceeded('pdf');
                    downloadBlob(new Blob([bytes], { type: 'application/pdf' }), 'meeting-minutes.pdf');
                  } catch (e) {
                    const errMsg = e instanceof Error ? e.message : 'PDF export failed.';
                    setError(errMsg);
                    trackToolProcessingFailed(errMsg);
                  } finally {
                    setIsExportingMeeting(false);
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-secondary"
                disabled={isExportingMeeting}
                onClick={async () => {
                  trackToolProcessingStarted();
                  if (!meeting.title.trim()) {
                    const err = 'Meeting Title is required.';
                    setError(err);
                    trackToolProcessingFailed(err);
                    return;
                  }
                  setError(null);
                  setIsExportingMeeting(true);
                  try {
                    const blob = await buildMeetingMinutesDocx(meeting);
                    trackToolProcessingSucceeded('docx');
                    downloadBlob(blob, 'meeting-minutes.docx');
                  } catch (e) {
                    const errMsg = e instanceof Error ? e.message : 'DOCX export failed.';
                    setError(errMsg);
                    trackToolProcessingFailed(errMsg);
                  } finally {
                    setIsExportingMeeting(false);
                  }
                }}
              >
                Download DOCX
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() =>
                  downloadBlob(
                    new Blob([markdownPreview], { type: 'text/markdown;charset=utf-8' }),
                    'meeting-minutes.md',
                  )
                }
              >
                Download Markdown
              </button>
              <CopyButton value={markdownPreview} label="Copy Markdown" />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setMeeting({
                    title: '',
                    dateTime: '',
                    location: '',
                    facilitator: '',
                    attendeesRaw: '',
                    agendaNotes: '',
                    decisionsRaw: '',
                    actionItems: [],
                  });
                  setError(null);
                }}
              >
                Reset
              </button>
            </div>

            {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}
          </div>
        </div>

        <div className="builder-preview-col">
          <div className="panel-card" data-testid="meeting-minutes-preview">
            <div className="field-label" style={{ marginBottom: '8px' }}>
              Live Formatted Preview
            </div>
            <div
              className="markdown-preview-box"
              dangerouslySetInnerHTML={{ __html: markdownToHtmlBody(markdownPreview) }}
            />
          </div>
        </div>
      </div>
    );
  }

  // ---- DOCUMENT STATISTICS ----
  if (operationId === 'document-statistics') {
    const stats = analyzeDocumentStatistics(statsText);
    return (
      <div className="tool-section">
        <div className="panel-card">
          <div className="section-toolbar">
            <label className="field-label" htmlFor="doc-stats-input">
              Document Text
            </label>
            <div className="actions-row">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => statsFileRef.current?.click()}
              >
                Upload .txt / .md
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setStatsText('');
                  setError(null);
                }}
              >
                Clear Text
              </button>
              <input
                ref={statsFileRef}
                type="file"
                accept=".txt,.md,text/plain,text/markdown"
                hidden
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  try {
                    setError(null);
                    setStatsText(await readUtf8TextFile(f));
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Unable to read file.');
                  }
                }}
              />
            </div>
          </div>

          <textarea
            id="doc-stats-input"
            className="textarea-field"
            rows={8}
            placeholder="Paste or upload text to compute live statistics..."
            value={statsText}
            onChange={(e) => setStatsText(e.target.value)}
          />
        </div>

        {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

        <div className="panel-card" style={{ marginTop: '16px' }} data-testid="doc-stats-report">
          <div className="stats-row" style={{ marginBottom: '12px' }}>
            <div className="stat-pill">Words: {stats.words}</div>
            <div className="stat-pill">Characters: {stats.charactersWithSpaces}</div>
            <div className="stat-pill">No Spaces: {stats.charactersWithoutSpaces}</div>
            <div className="stat-pill">Sentences: {stats.sentences}</div>
            <div className="stat-pill">Paragraphs: {stats.paragraphs}</div>
            <div className="stat-pill">Read Time: ~{stats.readingTimeMinutes} min</div>
            <div className="stat-pill">Speak Time: ~{stats.speakingTimeMinutes} min</div>
            <div className="stat-pill">
              Flesch Score: {stats.fleschReadingEase ?? '—'} ({stats.readabilityLabel})
            </div>
          </div>

          {stats.topKeywords.length > 0 && (
            <div>
              <div className="field-label" style={{ marginBottom: '6px' }}>
                Top Keywords
              </div>
              <div className="stats-row">
                {stats.topKeywords.map((kw) => (
                  <span key={kw.word} className="stat-pill">
                    {kw.word} ({kw.count})
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ---- MARKDOWN TO HTML ----
  const htmlBody = markdownToHtmlBody(mdSource);
  const fullHtmlDoc = markdownToHtmlDocument(mdSource, 'ToolSpear Markdown Export');

  return (
    <div className="tool-section">
      <div className="section-toolbar">
        <div className="actions-row">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => mdFileRef.current?.click()}
          >
            Upload Markdown (.md)
          </button>
          <input
            ref={mdFileRef}
            type="file"
            accept=".md,.markdown,text/markdown,text/plain"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              try {
                setError(null);
                setMdSource(await readUtf8TextFile(f));
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Unable to read Markdown file.');
              }
            }}
          />
          <MorphDownloadButton
            label="Download Standalone HTML"
            downloadedLabel="HTML Downloaded"
            onDownload={() => {
              if (!mdSource.trim()) {
                setError('Enter or upload Markdown text first.');
                throw new Error('Markdown content required');
              }
              downloadBlob(new Blob([fullHtmlDoc], { type: 'text/html;charset=utf-8' }), 'document.html');
            }}
          />
          <CopyButton value={fullHtmlDoc} label="Copy Full HTML" />
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setMdSource('');
              setError(null);
            }}
          >
            Reset
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      <div className="split-panes">
        <div className="panel-card">
          <label className="field-label" htmlFor="md-editor-input" style={{ display: 'block', marginBottom: '6px' }}>
            Markdown Source
          </label>
          <textarea
            id="md-editor-input"
            className="textarea-field"
            rows={12}
            value={mdSource}
            onChange={(e) => {
              setError(null);
              setMdSource(e.target.value);
            }}
          />
        </div>

        <div className="panel-card">
          <div className="field-label" style={{ marginBottom: '6px' }}>
            Live Rendered HTML Preview
          </div>
          <div
            className="markdown-preview-box"
            data-testid="md-html-preview"
            dangerouslySetInnerHTML={{ __html: htmlBody }}
          />
        </div>
      </div>
    </div>
  );
}

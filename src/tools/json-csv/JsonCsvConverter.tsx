import { useRef, useState, type ChangeEvent } from 'react';
import { Download, FileUp, Play, RotateCcw } from 'lucide-react';
import { CopyButton } from '../../components/CopyButton';
import { ErrorBanner } from '../../components/ErrorBanner';
import { MorphButton } from '../../components/MorphButton';
import { NextStepSuggestions } from '../../components/NextStepSuggestions';
import { useMorphStatus } from '../../components/useMorphStatus';
import {
  trackToolProcessingFailed,
  trackToolProcessingStarted,
  trackToolProcessingSucceeded,
} from '../../analytics/analyticsTracker';
import { downloadTextFile } from '../../utils/download';
import { MAX_TEXT_FILE_BYTES, stripFileExtension } from '../../utils/fileValidation';
import {
  convertCsvToJson,
  convertJsonToCsv,
  formatJsonText,
  type CsvDelimiter,
  type JsonCsvMode,
} from './jsonCsvLogic';

export function JsonCsvConverter() {
  const [mode, setMode] = useState<JsonCsvMode>('format-json');
  const [inputText, setInputText] = useState('');
  const [outputText, setOutputText] = useState('');
  const [outputExt, setOutputExt] = useState<'json' | 'csv'>('json');
  const [outputMime, setOutputMime] = useState('application/json;charset=utf-8');
  const [summary, setSummary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [jsonIndent, setJsonIndent] = useState<2 | 4 | 0>(2);
  const [delimiter, setDelimiter] = useState<CsvDelimiter>(',');
  const [inferTypes, setInferTypes] = useState(false);
  const [sourceFilename, setSourceFilename] = useState('toolspear-output');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const jsonMorphState = useMorphStatus({
    isProcessing: false,
    hasResult: Boolean(summary && !error),
    error,
  });

  function handleModeChange(nextMode: JsonCsvMode) {
    setMode(nextMode);
    setError(null);
    setSummary(null);
    setOutputText('');
    setOutputExt(nextMode === 'json-to-csv' ? 'csv' : 'json');
  }

  function handleConvert() {
    trackToolProcessingStarted();
    let outcome;
    if (mode === 'format-json') {
      outcome = formatJsonText(inputText, jsonIndent);
    } else if (mode === 'json-to-csv') {
      outcome = convertJsonToCsv(inputText, delimiter);
    } else {
      outcome = convertCsvToJson(inputText, delimiter, inferTypes);
    }

    if (!outcome.ok) {
      setError(outcome.error);
      setOutputText('');
      setSummary(null);
      trackToolProcessingFailed(outcome.error);
      return;
    }

    setError(null);
    setOutputText(outcome.output);
    setOutputExt(outcome.outputExt);
    setOutputMime(outcome.mimeType);
    setSummary(outcome.summary);
    trackToolProcessingSucceeded(outcome.outputExt);
  }

  async function handleFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    if (file.size === 0) {
      setError('Uploaded file is empty.');
      return;
    }

    if (file.size > MAX_TEXT_FILE_BYTES) {
      setError('File exceeds the 5 MB limit for text processing.');
      return;
    }

    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.json') && !lower.endsWith('.csv') && !lower.endsWith('.txt')) {
      setError('Unsupported file format. Please upload a .json, .csv, or .txt file.');
      return;
    }

    try {
      const content = await file.text();
      if (content.includes('\u0000')) {
        setError('File appears to contain binary or corrupted data rather than UTF-8 text.');
        return;
      }
      setInputText(content);
      setSourceFilename(stripFileExtension(file.name) || 'toolspear-output');
      setError(null);
      setOutputText('');
      setSummary(null);
    } catch {
      setError('Unable to read the selected file.');
    }
  }

  function handleDownload() {
    if (!outputText) {
      return;
    }
    downloadTextFile(outputText, `${sourceFilename}.${outputExt}`, outputMime);
  }

  function handleReset() {
    setInputText('');
    setOutputText('');
    setSummary(null);
    setError(null);
    setSourceFilename('toolspear-output');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  return (
    <div>
      <div className="tabs" role="tablist" aria-label="JSON and CSV modes">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'format-json'}
          className={`tab-btn ${mode === 'format-json' ? 'active' : ''}`}
          onClick={() => handleModeChange('format-json')}
        >
          Format / Validate JSON
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'json-to-csv'}
          className={`tab-btn ${mode === 'json-to-csv' ? 'active' : ''}`}
          onClick={() => handleModeChange('json-to-csv')}
        >
          JSON to CSV
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'csv-to-json'}
          className={`tab-btn ${mode === 'csv-to-json' ? 'active' : ''}`}
          onClick={() => handleModeChange('csv-to-json')}
        >
          CSV to JSON
        </button>
      </div>

      <div className="form-grid" style={{ marginBottom: '16px' }}>
        {mode === 'format-json' ? (
          <div className="field">
            <label htmlFor="json-indent-select" className="field-label">
              Formatting Style
            </label>
            <select
              id="json-indent-select"
              className="select"
              value={String(jsonIndent)}
              onChange={(e) => setJsonIndent(Number(e.target.value) as 2 | 4 | 0)}
            >
              <option value="2">Pretty Print (2 spaces)</option>
              <option value="4">Pretty Print (4 spaces)</option>
              <option value="0">Minify (single line)</option>
            </select>
          </div>
        ) : (
          <div className="field">
            <label htmlFor="csv-delimiter-select" className="field-label">
              CSV Delimiter
            </label>
            <select
              id="csv-delimiter-select"
              className="select"
              value={delimiter}
              onChange={(e) => setDelimiter(e.target.value as CsvDelimiter)}
            >
              <option value=",">Comma (,)</option>
              <option value=";">Semicolon (;)</option>
              <option value={'\t'}>Tab (\t)</option>
            </select>
          </div>
        )}

        {mode === 'csv-to-json' && (
          <div className="field" style={{ justifyContent: 'flex-end' }}>
            <label
              htmlFor="csv-infer-types"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}
            >
              <input
                id="csv-infer-types"
                type="checkbox"
                checked={inferTypes}
                onChange={(e) => setInferTypes(e.target.checked)}
              />
              <span className="field-label">Infer numbers and booleans</span>
            </label>
          </div>
        )}

        <div className="field" style={{ justifyContent: 'flex-end' }}>
          <input
            ref={fileInputRef}
            id="json-csv-file-input"
            type="file"
            accept=".json,.csv,.txt,application/json,text/csv,text/plain"
            onChange={handleFileUpload}
            style={{ display: 'none' }}
          />
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => fileInputRef.current?.click()}
          >
            <FileUp size={16} aria-hidden="true" />
            <span>Load .json / .csv File</span>
          </button>
        </div>
      </div>

      <div className="split-panes">
        <div className="field">
          <label htmlFor="json-csv-input" className="field-label">
            {mode === 'csv-to-json' ? 'CSV Input' : 'JSON Input'}
          </label>
          <textarea
            id="json-csv-input"
            className="textarea"
            placeholder={
              mode === 'csv-to-json'
                ? 'name,role,active\nAlice,Engineer,true'
                : '[{"name":"Alice","role":"Engineer"}]'
            }
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
          />
        </div>

        <div className="field">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
            }}
          >
            <label htmlFor="json-csv-output" className="field-label">
              Output ({outputExt.toUpperCase()})
            </label>
            <div style={{ display: 'flex', gap: '8px' }}>
              <CopyButton value={outputText} label="Copy Output" />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleDownload}
                disabled={outputText.length === 0}
              >
                <Download size={15} aria-hidden="true" />
                <span>Download</span>
              </button>
            </div>
          </div>
          <textarea
            id="json-csv-output"
            className="textarea"
            readOnly
            placeholder="Processed output will appear here..."
            value={outputText}
          />
        </div>
      </div>

      <div className="actions-row">
        <MorphButton
          idleLabel={mode === 'format-json' ? 'Format JSON' : 'Convert'}
          successLabel="Done"
          errorLabel="Invalid Input"
          state={jsonMorphState}
          icon={<Play size={16} aria-hidden="true" />}
          onClick={handleConvert}
        />
        <button type="button" className="btn btn-secondary" onClick={handleReset}>
          <RotateCcw size={16} aria-hidden="true" />
          <span>Reset</span>
        </button>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {summary && !error && (
        <div className="alert alert-success" role="status">
          <div className="alert-content">
            {summary}
            <NextStepSuggestions
              links={[
                { to: '/universal-file-converter', label: 'Universal File Converter' },
                { to: '/document-statistics', label: 'Document Statistics' },
              ]}
            />
          </div>
        </div>
      )}
    </div>
  );
}

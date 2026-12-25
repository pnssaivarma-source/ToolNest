import { useState, type FormEvent } from 'react';
import { Calculator, RotateCcw } from 'lucide-react';
import { CopyButton } from '../../components/CopyButton';
import { ErrorBanner } from '../../components/ErrorBanner';
import { MorphButton } from '../../components/MorphButton';
import { useMorphStatus } from '../../components/useMorphStatus';
import {
  trackToolProcessingFailed,
  trackToolProcessingStarted,
  trackToolProcessingSucceeded,
} from '../../analytics/analyticsTracker';
import {
  calculatePercentage,
  type AdjustDirection,
  type PercentageCalculationSuccess,
  type PercentageMode,
} from './percentageLogic';

interface ModeMetadata {
  id: PercentageMode;
  tabLabel: string;
  firstLabel: string;
  firstPlaceholder: string;
  secondLabel: string;
  secondPlaceholder: string;
}

const MODES: ModeMetadata[] = [
  {
    id: 'percent-of',
    tabLabel: 'X% of Y',
    firstLabel: 'Percentage (%)',
    firstPlaceholder: 'e.g. 15',
    secondLabel: 'Base value (Y)',
    secondPlaceholder: 'e.g. 200',
  },
  {
    id: 'what-percent',
    tabLabel: 'X is what % of Y',
    firstLabel: 'Part value (X)',
    firstPlaceholder: 'e.g. 45',
    secondLabel: 'Total value (Y)',
    secondPlaceholder: 'e.g. 180',
  },
  {
    id: 'percent-change',
    tabLabel: '% Change',
    firstLabel: 'Initial value',
    firstPlaceholder: 'e.g. 80',
    secondLabel: 'Final value',
    secondPlaceholder: 'e.g. 100',
  },
  {
    id: 'adjust-by-percent',
    tabLabel: 'Add / Subtract %',
    firstLabel: 'Original value',
    firstPlaceholder: 'e.g. 250',
    secondLabel: 'Percentage (%)',
    secondPlaceholder: 'e.g. 20',
  },
];

export function PercentageCalculator() {
  const [mode, setMode] = useState<PercentageMode>('percent-of');
  const [firstValue, setFirstValue] = useState('');
  const [secondValue, setSecondValue] = useState('');
  const [direction, setDirection] = useState<AdjustDirection>('increase');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PercentageCalculationSuccess | null>(null);
  const calcMorphState = useMorphStatus({
    isProcessing: false,
    hasResult: Boolean(result),
    error,
  });

  const activeMeta = MODES.find((m) => m.id === mode) ?? MODES[0];

  function handleModeChange(nextMode: PercentageMode) {
    setMode(nextMode);
    setError(null);
    setResult(null);
  }

  function handleCalculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    trackToolProcessingStarted();
    const outcome = calculatePercentage({
      mode,
      firstValue,
      secondValue,
      direction,
    });

    if (!outcome.ok) {
      setError(outcome.error);
      setResult(null);
      trackToolProcessingFailed(outcome.error);
      return;
    }

    setError(null);
    setResult(outcome);
    trackToolProcessingSucceeded();
  }

  function handleReset() {
    setFirstValue('');
    setSecondValue('');
    setDirection('increase');
    setError(null);
    setResult(null);
  }

  return (
    <div>
      <div className="tabs" role="tablist" aria-label="Percentage calculation modes">
        {MODES.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={mode === item.id}
            className={`tab-btn ${mode === item.id ? 'active' : ''}`}
            onClick={() => handleModeChange(item.id)}
          >
            {item.tabLabel}
          </button>
        ))}
      </div>

      <form onSubmit={handleCalculate} noValidate>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="pct-first-input" className="field-label">
              {activeMeta.firstLabel}
            </label>
            <input
              id="pct-first-input"
              type="text"
              inputMode="decimal"
              className="input"
              placeholder={activeMeta.firstPlaceholder}
              value={firstValue}
              onChange={(e) => setFirstValue(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="pct-second-input" className="field-label">
              {activeMeta.secondLabel}
            </label>
            <input
              id="pct-second-input"
              type="text"
              inputMode="decimal"
              className="input"
              placeholder={activeMeta.secondPlaceholder}
              value={secondValue}
              onChange={(e) => setSecondValue(e.target.value)}
            />
          </div>

          {mode === 'adjust-by-percent' && (
            <div className="field">
              <label htmlFor="pct-direction-select" className="field-label">
                Operation
              </label>
              <select
                id="pct-direction-select"
                className="select"
                value={direction}
                onChange={(e) => setDirection(e.target.value as AdjustDirection)}
              >
                <option value="increase">Increase (+)</option>
                <option value="decrease">Decrease (-)</option>
              </select>
            </div>
          )}
        </div>

        <div className="actions-row">
          <MorphButton
            type="submit"
            idleLabel="Calculate"
            successLabel="Calculated"
            errorLabel="Invalid Input"
            state={calcMorphState}
            icon={<Calculator size={16} aria-hidden="true" />}
          />
          <button type="button" className="btn btn-secondary" onClick={handleReset}>
            <RotateCcw size={16} aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </form>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {result && (
        <div className="result-box" aria-live="polite">
          <div className="result-header">
            <span className="result-label">Calculated Result</span>
            <CopyButton value={result.summaryText} label="Copy Result" />
          </div>
          <div className="result-value" data-testid="percentage-result-value">
            {result.formattedValue}
          </div>
          <div className="result-formula" data-testid="percentage-formula">
            {result.formulaText}
          </div>
        </div>
      )}
    </div>
  );
}

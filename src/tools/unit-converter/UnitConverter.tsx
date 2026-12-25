import { useState, type FormEvent } from 'react';
import { ArrowLeftRight, Calculator, RotateCcw } from 'lucide-react';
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
  convertUnits,
  UNIT_CATEGORIES,
  type UnitCategoryId,
  type UnitConversionSuccess,
} from './unitLogic';

export function UnitConverter() {
  const [categoryId, setCategoryId] = useState<UnitCategoryId>('length');
  const activeCategory =
    UNIT_CATEGORIES.find((c) => c.id === categoryId) ?? UNIT_CATEGORIES[0];

  const [fromUnitId, setFromUnitId] = useState<string>(activeCategory.defaultFrom);
  const [toUnitId, setToUnitId] = useState<string>(activeCategory.defaultTo);
  const [inputValue, setInputValue] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<UnitConversionSuccess | null>(null);
  const unitMorphState = useMorphStatus({
    isProcessing: false,
    hasResult: Boolean(result),
    error,
  });

  function runConversion(
    nextCategoryId: UnitCategoryId,
    nextValue: string,
    nextFrom: string,
    nextTo: string,
  ) {
    trackToolProcessingStarted();
    const outcome = convertUnits(nextCategoryId, nextValue, nextFrom, nextTo);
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

  function handleCategoryChange(nextCategoryId: UnitCategoryId) {
    const nextCat =
      UNIT_CATEGORIES.find((c) => c.id === nextCategoryId) ?? UNIT_CATEGORIES[0];
    setCategoryId(nextCat.id);
    setFromUnitId(nextCat.defaultFrom);
    setToUnitId(nextCat.defaultTo);
    setError(null);
    setResult(null);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    runConversion(categoryId, inputValue, fromUnitId, toUnitId);
  }

  function handleSwapUnits() {
    const nextFrom = toUnitId;
    const nextTo = fromUnitId;
    setFromUnitId(nextFrom);
    setToUnitId(nextTo);

    if (inputValue.trim().length > 0) {
      runConversion(categoryId, inputValue, nextFrom, nextTo);
    } else {
      setError(null);
      setResult(null);
    }
  }

  function handleFromUnitChange(nextFrom: string) {
    setFromUnitId(nextFrom);
    if (result && inputValue.trim().length > 0) {
      runConversion(categoryId, inputValue, nextFrom, toUnitId);
    }
  }

  function handleToUnitChange(nextTo: string) {
    setToUnitId(nextTo);
    if (result && inputValue.trim().length > 0) {
      runConversion(categoryId, inputValue, fromUnitId, nextTo);
    }
  }

  function handleReset() {
    setInputValue('');
    setFromUnitId(activeCategory.defaultFrom);
    setToUnitId(activeCategory.defaultTo);
    setError(null);
    setResult(null);
  }

  return (
    <div>
      <div className="tabs" role="tablist" aria-label="Unit categories">
        {UNIT_CATEGORIES.map((category) => (
          <button
            key={category.id}
            type="button"
            role="tab"
            aria-selected={categoryId === category.id}
            className={`tab-btn ${categoryId === category.id ? 'active' : ''}`}
            onClick={() => handleCategoryChange(category.id)}
          >
            {category.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="unit-value-input" className="field-label">
              Value to Convert
            </label>
            <input
              id="unit-value-input"
              type="text"
              inputMode="decimal"
              className="input"
              placeholder="e.g. 100"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="unit-from-select" className="field-label">
              From Unit
            </label>
            <select
              id="unit-from-select"
              className="select"
              value={fromUnitId}
              onChange={(e) => handleFromUnitChange(e.target.value)}
            >
              {activeCategory.units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.label} ({unit.symbol})
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="unit-to-select" className="field-label">
              To Unit
            </label>
            <select
              id="unit-to-select"
              className="select"
              value={toUnitId}
              onChange={(e) => handleToUnitChange(e.target.value)}
            >
              {activeCategory.units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.label} ({unit.symbol})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="actions-row">
          <MorphButton
            type="submit"
            idleLabel="Convert"
            successLabel="Converted"
            errorLabel="Invalid Value"
            state={unitMorphState}
            icon={<Calculator size={16} aria-hidden="true" />}
          />
          <button type="button" className="btn btn-secondary" onClick={handleSwapUnits}>
            <ArrowLeftRight size={16} aria-hidden="true" />
            <span>Swap Units</span>
          </button>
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
            <span className="result-label">Converted Value</span>
            <CopyButton value={result.formattedWithUnit} label="Copy Result" />
          </div>
          <div className="result-value" data-testid="unit-result-value">
            {result.formattedWithUnit}
          </div>
          <div className="result-formula" data-testid="unit-formula">
            {result.formulaText}
          </div>
        </div>
      )}
    </div>
  );
}

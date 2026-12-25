import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ConsentProvider } from '../consent/ConsentContext';
import {
  computeDashboardSummary,
  createEmptyTelemetryState,
} from '../analytics/telemetryStore';
import { InternalTelemetryDashboard } from './InternalTelemetryDashboard';

describe('InternalTelemetryDashboard (non-public reporting component)', () => {
  it('renders an honest empty state when zero consented analytics events exist', () => {
    const emptySummary = computeDashboardSummary(createEmptyTelemetryState());
    render(
      <MemoryRouter>
        <ConsentProvider>
          <InternalTelemetryDashboard injectedSummary={emptySummary} />
        </ConsentProvider>
      </MemoryRouter>,
    );

    expect(screen.getByTestId('internal-dashboard-empty-state')).toBeTruthy();
    expect(screen.getByText(/No synthetic or placeholder numbers are shown/i)).toBeTruthy();
  });

  it('renders genuine aggregated metrics cleanly when real events exist', () => {
    const summary = computeDashboardSummary({
      version: 1,
      updatedAt: '2026-12-06T12:00:00.000Z',
      totals: {
        pageViews: 5,
        toolOpened: 4,
        processingStarted: 4,
        processingSucceeded: 3,
        processingFailed: 1,
        downloadsCompleted: 2,
      },
      byTool: {
        'pdf-merge': {
          opened: 3,
          started: 3,
          succeeded: 3,
          failed: 0,
          downloads: 2,
          category: 'PDF Studio',
        },
        'image-compressor': {
          opened: 1,
          started: 1,
          succeeded: 0,
          failed: 1,
          downloads: 0,
          category: 'Image Studio',
        },
      },
      byCategory: {
        'PDF Studio': {
          pageViews: 3,
          opened: 3,
          started: 3,
          succeeded: 3,
          failed: 0,
          downloads: 2,
        },
        'Image Studio': {
          pageViews: 1,
          opened: 1,
          started: 1,
          succeeded: 0,
          failed: 1,
          downloads: 0,
        },
      },
      downloadsByFormat: { pdf: 2 },
      errorsByCode: { size_limit: 1 },
    });

    render(
      <MemoryRouter>
        <ConsentProvider>
          <InternalTelemetryDashboard injectedSummary={summary} />
        </ConsentProvider>
      </MemoryRouter>,
    );

    expect(screen.queryByTestId('internal-dashboard-empty-state')).toBeNull();
    expect(screen.getByText('75%')).toBeTruthy();
    expect(screen.getByText('25%')).toBeTruthy();
    expect(screen.getAllByText('pdf-merge').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('size_limit')).toBeTruthy();
  });
});

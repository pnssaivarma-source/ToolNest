import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StaggerGroup, StaggerItem } from './StaggerReveal';

describe('StaggerReveal components', () => {
  it('applies timing variables, clamped indices, and direction attributes without wrapping glitches', () => {
    render(
      <StaggerGroup
        as="nav"
        animateKey="image-studio"
        className="nav-list"
        staggerMs={120}
        durationMs={540}
        baseDelayMs={60}
        ariaLabel="Studio nav"
      >
        <StaggerItem index={0} direction="side" isCell={false}>
          <a href="/image-converter">Image Converter</a>
        </StaggerItem>
        <StaggerItem index={2} maxIndex={10}>
          <span>Card Two</span>
        </StaggerItem>
        <StaggerItem index={25} maxIndex={8} variant="panel" isCell={false}>
          <span>Panel Capped</span>
        </StaggerItem>
      </StaggerGroup>,
    );

    const nav = screen.getByRole('navigation', { name: 'Studio nav' });
    expect(nav.style.getPropertyValue('--stagger-step')).toBe('120ms');
    expect(nav.style.getPropertyValue('--stagger-duration')).toBe('540ms');
    expect(nav.style.getPropertyValue('--stagger-base-delay')).toBe('60ms');

    const items = nav.querySelectorAll('[data-stagger-index]');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveAttribute('data-stagger-index', '0');
    expect(items[0]).toHaveAttribute('data-direction', 'side');
    expect(items[0]).toHaveClass('stagger-item');
    expect(items[0]).not.toHaveClass('stagger-cell');

    expect(items[1]).toHaveAttribute('data-stagger-index', '2');
    expect(items[1]).toHaveClass('stagger-item', 'stagger-cell');

    expect(items[2]).toHaveAttribute('data-stagger-index', '8');
    expect(items[2]).toHaveClass('stagger-panel');
  });
});

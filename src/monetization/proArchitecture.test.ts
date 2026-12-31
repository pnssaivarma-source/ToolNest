import { describe, expect, it } from 'vitest';
import { AD_SLOT_SPECS, isRouteEligibleForAdSlot } from './adPlacementSpec';
import {
  FREE_VS_PRO_COMPARISON,
  resolveUserEntitlements,
  shouldRenderAdContainersForPlan,
} from './proArchitecture';

describe('Phase 4 Advertisement Readiness & ToolSpear Pro Architecture', () => {
  it('excludes ad containers from legal, error, internal, and Pro pages', () => {
    expect(isRouteEligibleForAdSlot('/')).toBe(true);
    expect(isRouteEligibleForAdSlot('/pdf-merge')).toBe(true);
    expect(isRouteEligibleForAdSlot('/image-compressor')).toBe(true);

    expect(isRouteEligibleForAdSlot('/privacy-policy')).toBe(false);
    expect(isRouteEligibleForAdSlot('/terms')).toBe(false);
    expect(isRouteEligibleForAdSlot('/cookie-policy')).toBe(false);
    expect(isRouteEligibleForAdSlot('/contact')).toBe(false);
    expect(isRouteEligibleForAdSlot('/about')).toBe(false);
    expect(isRouteEligibleForAdSlot('/pro')).toBe(false);
    expect(isRouteEligibleForAdSlot('/404')).toBe(false);
    expect(isRouteEligibleForAdSlot('/__internal/analytics')).toBe(false);
  });

  it('reserves non-zero CLS-safe minimum dimensions for all ad placement specs', () => {
    for (const spec of Object.values(AD_SLOT_SPECS)) {
      expect(spec.desktopMinHeightPx).toBeGreaterThanOrEqual(90);
      expect(spec.mobileMinHeightPx).toBeGreaterThanOrEqual(50);
      expect(spec.maxWidthPx).toBeGreaterThanOrEqual(320);
    }
  });

  it('keeps payments inactive and resolves Pro vs Free entitlements cleanly', () => {
    const free = resolveUserEntitlements();
    expect(free.tier).toBe('free');
    expect(free.paymentsActive).toBe(false);
    expect(free.adFree).toBe(false);
    expect(shouldRenderAdContainersForPlan(free)).toBe(true);

    const pro = resolveUserEntitlements('pro');
    expect(pro.tier).toBe('pro');
    expect(pro.paymentsActive).toBe(false);
    expect(pro.adFree).toBe(true);
    expect(shouldRenderAdContainersForPlan(pro)).toBe(false);

    expect(FREE_VS_PRO_COMPARISON.length).toBeGreaterThanOrEqual(6);
    expect(FREE_VS_PRO_COMPARISON.some((r) => r.capability.includes('Advertisement'))).toBe(true);
  });
});

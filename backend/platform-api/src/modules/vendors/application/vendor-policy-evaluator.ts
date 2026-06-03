import type { VendorPolicyBundle } from '../contracts/vendor-policy.contract.js';

const COUNTRY_DEFAULT_CURRENCY: Record<string, string> = {
  IN: 'INR',
  US: 'USD',
  GB: 'GBP',
  DE: 'EUR',
  FR: 'EUR'
};

export class VendorPolicyEvaluator {
  evaluateInitialStatus(
    policy: VendorPolicyBundle,
    requested: 'draft' | 'pending_review' | 'active',
    input: { countryCode: string | null }
  ): 'draft' | 'pending_review' | 'active' {
    if (policy.autoApproveEnabled && requested !== 'draft') {
      return 'active';
    }

    if (requested === 'active' && !policy.autoApproveEnabled) {
      throw new Error('Active requires auto-approval or prior review stages');
    }

    if (input.countryCode) {
      const cur = COUNTRY_DEFAULT_CURRENCY[input.countryCode] ?? null;
      if (cur && !policy.allowedCurrencies.includes(cur) && !policy.allowedCurrencies.includes('*')) {
        throw new Error(`Currency for country ${input.countryCode} is not allowed for vendors`);
      }
    }

    return requested;
  }

  assertCanEnterPendingReview(policy: VendorPolicyBundle, pendingCount: number): void {
    if (pendingCount >= policy.maxPendingChanges) {
      throw new Error('Maximum pending vendor changes exceeded for tenant');
    }
  }
}

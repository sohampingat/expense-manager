import type { Prisma } from '@prisma/client';
import type { VendorPolicyBundle } from '../contracts/vendor-policy.contract.js';
import { VendorPolicyEvaluator } from './vendor-policy-evaluator.js';
import { VendorPolicyRejectedError } from '../domain/vendor-domain-errors.js';
import { SettingsRepository } from '../../settings/infrastructure/settings.repository.js';

const DEFAULTS: VendorPolicyBundle = {
  autoApproveEnabled: false,
  allowedCurrencies: ['INR', 'USD', 'EUR', 'GBP'],
  requireTaxId: false,
  maxPendingChanges: 50
};

function coerceBundle(rows: { key: string; value: unknown }[]): VendorPolicyBundle {
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const readBool = (k: string, d: boolean) => {
    const v = map.get(k);
    if (typeof v === 'boolean') return v;
    if (v && typeof v === 'object' && 'value' in v && typeof (v as { value: unknown }).value === 'boolean') {
      return (v as { value: boolean }).value;
    }
    return d;
  };
  const readStringArr = (k: string, d: string[]) => {
    const v = map.get(k);
    if (Array.isArray(v)) return v as string[];
    if (v && typeof v === 'object' && 'value' in v && Array.isArray((v as { value: unknown }).value)) {
      return (v as { value: string[] }).value;
    }
    return d;
  };
  const readNumber = (k: string, d: number) => {
    const v = map.get(k);
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (v && typeof v === 'object' && 'value' in v && typeof (v as { value: unknown }).value === 'number') {
      return (v as { value: number }).value;
    }
    return d;
  };

  return {
    autoApproveEnabled: readBool('autoApprove.enabled', DEFAULTS.autoApproveEnabled),
    allowedCurrencies: readStringArr('allowedCurrencies', DEFAULTS.allowedCurrencies),
    requireTaxId: readBool('requireTaxId', DEFAULTS.requireTaxId),
    maxPendingChanges: readNumber('maxPendingChanges', DEFAULTS.maxPendingChanges)
  };
}

export class VendorPolicyService {
  private readonly evaluator = new VendorPolicyEvaluator();

  constructor(private readonly settingsRepo: SettingsRepository) {}

  async getBundleInTx(tx: Prisma.TransactionClient, tenantId: string): Promise<VendorPolicyBundle> {
    const rows = await this.settingsRepo.listVendorSettings(tx, tenantId);
    return coerceBundle(rows);
  }

  async resolveInitialCreateStatus(
    tx: Prisma.TransactionClient,
    tenantId: string,
    requested: 'draft' | 'pending_review' | 'active',
    input: { countryCode: string | null }
  ): Promise<'draft' | 'pending_review' | 'active'> {
    const bundle = await this.getBundleInTx(tx, tenantId);

    if (requested === 'pending_review' || requested === 'draft') {
      const pending = await tx.vendor.count({
        where: { tenantId, status: 'pending_review', deletedAt: null }
      });
      try {
        this.evaluator.assertCanEnterPendingReview(bundle, pending);
      } catch (e) {
        throw new VendorPolicyRejectedError('VENDOR_POLICY_MAX_PENDING', (e as Error).message);
      }
    }

    try {
      return this.evaluator.evaluateInitialStatus(bundle, requested, input);
    } catch (e) {
      throw new VendorPolicyRejectedError('VENDOR_POLICY_REJECTED', (e as Error).message);
    }
  }

  async assertStatusChangeAllowed(
    tx: Prisma.TransactionClient,
    tenantId: string,
    to: string
  ): Promise<void> {
    if (to !== 'pending_review') {
      return;
    }
    const bundle = await this.getBundleInTx(tx, tenantId);
    const pending = await tx.vendor.count({
      where: { tenantId, status: 'pending_review', deletedAt: null }
    });
    try {
      this.evaluator.assertCanEnterPendingReview(bundle, pending);
    } catch (e) {
      throw new VendorPolicyRejectedError('VENDOR_POLICY_MAX_PENDING', (e as Error).message);
    }
  }
}

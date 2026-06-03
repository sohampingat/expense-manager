import type { VendorPolicyBundle } from '../../vendors/contracts/vendor-policy.contract.js';
import type { VendorSettingKey } from '../domain/settings.keys.js';

export interface VendorSettingsPatch {
  autoApproveEnabled?: boolean;
  allowedCurrencies?: string[];
  requireTaxId?: boolean;
  maxPendingChanges?: number;
}

export interface SettingsContract {
  getVendorPolicyBundle(tenantId: string): Promise<VendorPolicyBundle>;
  updateVendorSettings(input: {
    tenantId: string;
    patch: VendorSettingsPatch;
    updatedBy: string | null;
  }): Promise<VendorPolicyBundle>;
}

export type { VendorPolicyBundle };

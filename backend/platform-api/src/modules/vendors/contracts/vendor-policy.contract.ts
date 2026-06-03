/** Effective vendor policy after defaults + tenant settings merge. */
export interface VendorPolicyBundle {
  autoApproveEnabled: boolean;
  allowedCurrencies: string[];
  requireTaxId: boolean;
  maxPendingChanges: number;
}

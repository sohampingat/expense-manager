/** TenantSetting.category for vendor-scoped policy keys. */
export const SETTINGS_VENDOR_CATEGORY = 'vendor';

/** Keys under category `vendor` map to product paths like `vendor.autoApprove.enabled`. */
export type VendorSettingKey =
  | 'autoApprove.enabled'
  | 'allowedCurrencies'
  | 'requireTaxId'
  | 'maxPendingChanges';

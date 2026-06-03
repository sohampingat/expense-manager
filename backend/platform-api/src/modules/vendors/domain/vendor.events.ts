export const VENDOR_EVENT = {
  CREATED: 'vendor.created',
  UPDATED: 'vendor.updated',
  STATUS_CHANGED: 'vendor.status.changed',
  DELETED: 'vendor.deleted',
  REACTIVATED: 'vendor.reactivated'
} as const;

export type VendorDomainEventType = (typeof VENDOR_EVENT)[keyof typeof VENDOR_EVENT];

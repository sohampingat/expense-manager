import { VendorIllegalTransitionError } from './vendor-domain-errors.js';

export type VendorLifecycleStatus =
  | 'draft'
  | 'pending_review'
  | 'active'
  | 'suspended'
  | 'archived';

const ALLOWED: Record<VendorLifecycleStatus, VendorLifecycleStatus[]> = {
  draft: ['pending_review', 'active'],
  pending_review: ['active', 'draft'],
  active: ['suspended', 'archived', 'pending_review'],
  suspended: ['active', 'archived'],
  archived: ['active', 'pending_review']
};

export function assertVendorStatusTransition(from: string, to: string): void {
  const allowed = ALLOWED[from as VendorLifecycleStatus];
  if (!allowed || !allowed.includes(to as VendorLifecycleStatus)) {
    throw new VendorIllegalTransitionError(`Illegal vendor status transition ${from} → ${to}`);
  }
}

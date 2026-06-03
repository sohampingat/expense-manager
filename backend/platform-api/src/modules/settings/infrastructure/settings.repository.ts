import type { Prisma } from '@prisma/client';
import type { VendorPolicyBundle } from '../contracts/vendor-policy.contract.js';
import { SETTINGS_VENDOR_CATEGORY, type VendorSettingKey } from '../../settings/domain/settings.keys.js';

export interface TenantSettingRow {
  key: string;
  value: unknown;
}

export class SettingsRepository {
  async listVendorSettings(tx: Prisma.TransactionClient, tenantId: string): Promise<TenantSettingRow[]> {
    const rows = await tx.tenantSetting.findMany({
      where: {
        tenantId,
        category: SETTINGS_VENDOR_CATEGORY,
        deletedAt: null
      },
      select: {
        key: true,
        value: true
      }
    });

    return rows;
  }

  async upsertVendorSetting(
    tx: Prisma.TransactionClient,
    input: {
      tenantId: string;
      key: VendorSettingKey;
      value: unknown;
      updatedBy: string | null;
    }
  ): Promise<void> {
    const existing = await tx.tenantSetting.findFirst({
      where: {
        tenantId: input.tenantId,
        category: SETTINGS_VENDOR_CATEGORY,
        key: input.key,
        deletedAt: null
      },
      select: { id: true, version: true }
    });

    if (existing) {
      await tx.tenantSetting.updateMany({
        where: { id: existing.id, version: existing.version },
        data: {
          value: input.value as object,
          updatedBy: input.updatedBy ?? undefined,
          version: { increment: 1 }
        }
      });
      return;
    }

    await tx.tenantSetting.create({
      data: {
        tenantId: input.tenantId,
        category: SETTINGS_VENDOR_CATEGORY,
        key: input.key,
        value: input.value as object,
        createdBy: input.updatedBy ?? undefined,
        updatedBy: input.updatedBy ?? undefined
      }
    });
  }
}

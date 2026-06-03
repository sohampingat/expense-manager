import type { Prisma } from '@prisma/client';
import { AppError } from '../../../../shared/errors/app-error.js';
import type { VendorSummary } from '../../contracts/vendors.contract.js';

export interface VendorRepository {
  list(
    tx: Prisma.TransactionClient,
    input: { search?: string }
  ): Promise<VendorSummary[]>;
  findById(
    tx: Prisma.TransactionClient,
    input: { id: string }
  ): Promise<VendorSummary | null>;
  create(
    tx: Prisma.TransactionClient,
    input: {
      tenantId: string;
      canonicalName: string;
      displayName: string;
      vendorCode?: string | null;
      status: string;
      countryCode?: string | null;
      createdBy: string | null;
    }
  ): Promise<VendorSummary>;
  update(
    tx: Prisma.TransactionClient,
    input: {
      id: string;
      version: number;
      displayName: string;
      countryCode?: string | null;
      updatedBy: string | null;
    }
  ): Promise<VendorSummary>;
  changeStatus(
    tx: Prisma.TransactionClient,
    input: {
      id: string;
      version: number;
      status: string;
      updatedBy: string | null;
    }
  ): Promise<VendorSummary>;
  appendStatusHistory(
    tx: Prisma.TransactionClient,
    input: {
      tenantId: string;
      vendorId: string;
      status: string;
      reason?: string | null;
      changedBy: string | null;
    }
  ): Promise<void>;
}

export class PrismaVendorRepository implements VendorRepository {
  async list(tx: Prisma.TransactionClient, input: { search?: string }) {
    return tx.vendor.findMany({
      where: {
        deletedAt: null,
        ...(input.search
          ? {
              OR: [
                { displayName: { contains: input.search, mode: 'insensitive' } },
                { canonicalName: { contains: input.search, mode: 'insensitive' } }
              ]
            }
          : {})
      },
      select: {
        id: true,
        tenantId: true,
        canonicalName: true,
        displayName: true,
        vendorCode: true,
        status: true,
        countryCode: true,
        version: true
      },
      orderBy: {
        displayName: 'asc'
      }
    });
  }

  async findById(tx: Prisma.TransactionClient, input: { id: string }) {
    return tx.vendor.findFirst({
      where: {
        id: input.id,
        deletedAt: null
      },
      select: {
        id: true,
        tenantId: true,
        canonicalName: true,
        displayName: true,
        vendorCode: true,
        status: true,
        countryCode: true,
        version: true
      }
    });
  }

  async create(tx: Prisma.TransactionClient, input: {
    tenantId: string;
    canonicalName: string;
    displayName: string;
    vendorCode?: string | null;
    status: string;
    countryCode?: string | null;
    createdBy: string | null;
  }) {
    return tx.vendor.create({
      data: {
        tenantId: input.tenantId,
        canonicalName: input.canonicalName,
        displayName: input.displayName,
        vendorCode: input.vendorCode ?? undefined,
        status: input.status,
        countryCode: input.countryCode ?? undefined,
        createdBy: input.createdBy ?? undefined,
        updatedBy: input.createdBy ?? undefined
      },
      select: {
        id: true,
        tenantId: true,
        canonicalName: true,
        displayName: true,
        vendorCode: true,
        status: true,
        countryCode: true,
        version: true
      }
    });
  }

  async update(tx: Prisma.TransactionClient, input: {
    id: string;
    version: number;
    displayName: string;
    countryCode?: string | null;
    updatedBy: string | null;
  }) {
    const updated = await tx.vendor.updateMany({
      where: {
        id: input.id,
        version: input.version,
        deletedAt: null
      },
      data: {
        displayName: input.displayName,
        countryCode: input.countryCode ?? null,
        updatedBy: input.updatedBy ?? undefined,
        version: { increment: 1 }
      }
    });

    if (updated.count !== 1) {
      throw new AppError('VENDOR_UPDATE_CONFLICT', 409, 'Vendor update conflict: stale version');
    }

    return tx.vendor.findUniqueOrThrow({
      where: { id: input.id },
      select: {
        id: true,
        tenantId: true,
        canonicalName: true,
        displayName: true,
        vendorCode: true,
        status: true,
        countryCode: true,
        version: true
      }
    });
  }

  async changeStatus(tx: Prisma.TransactionClient, input: {
    id: string;
    version: number;
    status: string;
    updatedBy: string | null;
  }) {
    const updated = await tx.vendor.updateMany({
      where: {
        id: input.id,
        version: input.version,
        deletedAt: null
      },
      data: {
        status: input.status,
        updatedBy: input.updatedBy ?? undefined,
        version: { increment: 1 }
      }
    });

    if (updated.count !== 1) {
      throw new AppError('VENDOR_STATUS_CONFLICT', 409, 'Vendor status update conflict: stale version');
    }

    return tx.vendor.findUniqueOrThrow({
      where: { id: input.id },
      select: {
        id: true,
        tenantId: true,
        canonicalName: true,
        displayName: true,
        vendorCode: true,
        status: true,
        countryCode: true,
        version: true
      }
    });
  }

  async appendStatusHistory(tx: Prisma.TransactionClient, input: {
    tenantId: string;
    vendorId: string;
    status: string;
    reason?: string | null;
    changedBy: string | null;
  }) {
    await tx.vendorStatusHistory.create({
      data: {
        tenantId: input.tenantId,
        vendorId: input.vendorId,
        status: input.status,
        reason: input.reason ?? undefined,
        changedBy: input.changedBy ?? undefined
      }
    });
  }
}

import { compare } from 'bcryptjs';
import type { PrismaClient } from '@prisma/client';
import { AppError } from '../../../shared/errors/app-error.js';
import { withTenantScopeTransaction } from '../../../shared/database/transaction-helpers.js';
import type { AuditRepository } from '../../../shared/audit/audit.repository.js';
import type { LoginRepository } from '../infrastructure/repositories/login.repository.js';
import type { TenancyContract } from '../../tenancy/contracts/tenancy.contract.js';

/** Session TTL: 24 hours */
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

export class LoginError extends AppError {
  constructor() {
    // Deliberate: do not distinguish between invalid email vs bad password (credential enumeration).
    super('INVALID_CREDENTIALS', 401, 'Invalid email or password');
  }
}

export interface LoginResult {
  userId: string;
  sessionId: string;
  tenantId: string;
  tenantSlug: string;
  expiresAt: Date;
}

export class LoginService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly loginRepo: LoginRepository,
    private readonly tenancy: TenancyContract,
    private readonly audit: AuditRepository
  ) {}

  /**
   * Authenticates a user with email + password within a specific tenant.
   * Creates a new UserSession row and returns the session metadata needed
   * for the caller to sign and issue a JWT.
   *
   * Security: constant-time compare via bcrypt regardless of user existence
   * to prevent timing-based credential enumeration.
   */
  async login(input: {
    email: string;
    password: string;
    tenantSlug: string;
    correlationId: string;
  }): Promise<LoginResult> {
    // Resolve tenant first (public operation — no RLS context yet)
    const tenant = await this.tenancy.resolveBySlugOrThrow(input.tenantSlug);

    if (tenant.status !== 'active') {
      throw new AppError('TENANT_INACTIVE', 403, 'Tenant is not active');
    }

    return withTenantScopeTransaction(
      this.prisma,
      { tenantId: tenant.tenantId, userId: null, isPlatformAdmin: false },
      async (tx) => {
        const credential = await this.loginRepo.findByEmailAndTenant(tx, {
          email: input.email.toLowerCase().trim(),
          tenantId: tenant.tenantId
        });

        // Always perform a compare to prevent timing attacks.
        // If no credential record, compare against a dummy hash so timing is consistent.
        const DUMMY_HASH = '$2a$10$dummyhashfortimingnormalization/dummyvalue0000000000';
        const passwordMatch = await compare(
          input.password,
          credential?.passwordHash ?? DUMMY_HASH
        );

        if (!credential || !passwordMatch) {
          throw new LoginError();
        }

        if (credential.status !== 'active') {
          // Distinct error only AFTER verifying password (not a credential enumeration risk
          // because the password was already correct at this point).
          throw new AppError('USER_INACTIVE', 403, 'User account is not active');
        }

        const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

        const session = await this.loginRepo.createSession(tx, {
          tenantId: tenant.tenantId,
          userId: credential.userId,
          expiresAt,
          createdBy: credential.userId
        });

        await this.audit.insert(tx, {
          tenantId: tenant.tenantId,
          entityType: 'user_session',
          entityId: session.id,
          actionType: 'identity.login.success',
          actorUserId: credential.userId,
          actorContext: {
            tenantSlug: input.tenantSlug,
            email: input.email
          },
          sourceChannel: 'http',
          evidence: { sessionId: session.id, expiresAt: expiresAt.toISOString() },
          correlationId: input.correlationId
        });

        return {
          userId: credential.userId,
          sessionId: session.id,
          tenantId: tenant.tenantId,
          tenantSlug: tenant.slug,
          expiresAt
        };
      }
    );
  }
}

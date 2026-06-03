# Repository Guidelines

This repository is an Expense Manager project, structured as a monorepo containing a backend authentication service, a Java-based demo module, and database configuration.

## Project Structure & Module Organization

- **backend/auth-service**: A Node.js/TypeScript Express application handling authentication. It uses `pg` for PostgreSQL interaction and `jsonwebtoken` for security.
- **demo**: A Java 17 Maven-based project located in the `demo/` directory.
- **db**: Reserved for database-related scripts and configurations.
- **frontend**: Reserved for the user interface components (currently empty).
- **docker-compose.yml / startup.yml**: Root configuration for a PostgreSQL 15 database service.

## Build, Test, and Development Commands

### Backend (auth-service)
Commands are run from `backend/auth-service/`:
- `npm run dev`: Start development server using `ts-node-dev`.
- `npm run build`: Compile TypeScript code to `dist/`.
- `npm run start`: Run the compiled production server.

### Demo (Java)
Commands are run from `demo/`:
- `mvn clean install`: Build the Java project.

### Database
Commands are run from the project root:
- `docker-compose up`: Start the PostgreSQL container (`expense_manager_db` on port 5432).

## Coding Style & Naming Conventions

- **TypeScript**: The `auth-service` follows strict TypeScript rules as defined in `tsconfig.json` (`"strict": true`).
- **Java**: Standard Maven/Java 17 conventions are expected for the `demo` module.

## Testing Guidelines

- No test suite is currently configured for the backend. `npm test` is a placeholder that exits with an error.

## Database Configuration

The system uses PostgreSQL 15.
- **Database Name**: `expense_manager`
- **User**: `expense_admin`
- **Password**: `secretpassword`
- **Port**: `5432`

## `backend/platform-api` (Phase 4+)

Monolithic API with **tenant-scoped RLS**, **JWT session binding**, and **no shadow RBAC**: effective permissions always come from `user_roles` → `roles` → `role_permissions` → `permissions` (plus optional active **delegation** intersected with delegator grants). The `authzVersion` string hashes catalog codes, deploy-time `AUTHZ_POLICY_VERSION`, and role/delegation row versions so clients can detect stale authz after permission changes.

**Ordering (non-negotiable):** `buildAuthenticatedTenantGuard` runs **authenticate → resolve tenant → permission check** before route handlers; handlers open `withRequestTransaction` so **RLS applies during mutations**; **audit/outbox/events** record **after** successful writes.

**Support mode (break-glass):** platform admins only; `x-support-mode: true`; optional `x-support-mode-expires-at` (ISO) capped by `SUPPORT_MODE_MAX_TTL_SECONDS` (default 900s); optional `x-support-mode-reason` (audit). Read-only routes may set `allowSupportModeReadOnly`; mutations use `forbidSupportModeMutation` (RLS stays on; actor is the real session user).

**Vendor mutations** require `Idempotency-Key` and store responses for safe replay.

**Migrations:** apply Prisma schema + SQL under `prisma/sql/` (RLS). **Ops:** bump `AUTHZ_POLICY_VERSION` when shipping permission catalog changes if you need immediate client-visible `authzVersion` shifts beyond DB-driven catalog fingerprints.

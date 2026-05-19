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

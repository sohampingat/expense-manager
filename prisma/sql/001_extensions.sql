CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

-- uuid-ossp is intentionally omitted.
-- We generate UUIDv7 in the application by default and provide a DB fallback function.

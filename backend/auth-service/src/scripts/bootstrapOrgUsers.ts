import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import { Pool } from 'pg';

dotenv.config();

type BootstrapUserInput = {
  name: string;
  email: string;
  password: string;
  role: 'manager' | 'accountant' | 'employee';
};

const orgId = Number(process.env.ORG_ID);

if (Number.isNaN(orgId)) {
  console.error('ORG_ID is required');
  process.exit(1);
}

const candidateInputs = [
  {
    name: process.env.MANAGER_NAME || 'Finance Manager',
    email: process.env.MANAGER_EMAIL || '',
    password: process.env.MANAGER_PASSWORD || '',
    role: 'manager',
  },
  {
    name: process.env.ACCOUNTANT_NAME || 'Lead Accountant',
    email: process.env.ACCOUNTANT_EMAIL || '',
    password: process.env.ACCOUNTANT_PASSWORD || '',
    role: 'accountant',
  },
  {
    name: process.env.EMPLOYEE_NAME || 'Demo Employee',
    email: process.env.EMPLOYEE_EMAIL || '',
    password: process.env.EMPLOYEE_PASSWORD || '',
    role: 'employee',
  },
];

const candidates: BootstrapUserInput[] = candidateInputs.filter(
  (user): user is BootstrapUserInput => Boolean(user.email && user.password)
);

if (candidates.length === 0) {
  console.error('At least one bootstrap user email/password pair is required');
  process.exit(1);
}

const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: 5432,
});

const ensureUser = async (client: Pool, user: BootstrapUserInput) => {
  const existing = await client.query(
    `SELECT id, role, org_id
     FROM users
     WHERE email = $1
     LIMIT 1`,
    [user.email]
  );

  if (existing.rows.length > 0) {
    const existingUser = existing.rows[0];

    await client.query(
      `UPDATE users
       SET org_id = $2, role = $3, is_active = TRUE
       WHERE id = $1`,
      [existingUser.id, orgId, user.role]
    );

    await client.query(
      `INSERT INTO organization_users (org_id, user_id, role)
       VALUES ($1, $2, $3)
       ON CONFLICT (org_id, user_id)
       DO UPDATE SET role = EXCLUDED.role`,
      [orgId, existingUser.id, user.role]
    );

    return { id: existingUser.id, email: user.email, role: user.role, mode: 'updated' };
  }

  const passwordHash = await bcrypt.hash(user.password, 10);
  const inserted = await client.query(
    `INSERT INTO users (org_id, name, email, password_hash, role)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [orgId, user.name, user.email, passwordHash, user.role]
  );

  await client.query(
    `INSERT INTO organization_users (org_id, user_id, role)
     VALUES ($1, $2, $3)
     ON CONFLICT (org_id, user_id)
     DO UPDATE SET role = EXCLUDED.role`,
    [orgId, inserted.rows[0].id, user.role]
  );

  return { id: inserted.rows[0].id, email: user.email, role: user.role, mode: 'created' };
};

const main = async () => {
  try {
    const orgResult = await pool.query('SELECT id FROM organizations WHERE id = $1', [orgId]);
    if (orgResult.rows.length === 0) {
      throw new Error(`Organization ${orgId} does not exist`);
    }

    const createdUsers = [];
    for (const candidate of candidates) {
      const result = await ensureUser(pool, candidate);
      createdUsers.push(result);
    }

    console.log(JSON.stringify({ orgId, users: createdUsers }, null, 2));
  } catch (error: any) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
};

void main();

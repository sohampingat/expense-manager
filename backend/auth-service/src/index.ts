import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import dotenv from 'dotenv';
import { Pool } from 'pg';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { requireAuth, requireOrgAccess } from './middleware/auth';
import type { AuthenticatedRequest } from './middleware/auth';

dotenv.config();

// Fail fast: JWT_SECRET must be explicitly configured. No fallback to a known string.
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.error('FATAL: JWT_SECRET environment variable is not set. Refusing to start.');
  process.exit(1);
}

const app = express();
app.use(express.json());
app.use(cors());
app.use(morgan('dev'));

const PORT = process.env.PORT || 4001;

const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: 5432,
});

const ensureAuthSchema = async () => {
    await pool.query(`
        ALTER TABLE users
        ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS organization_users (
            id SERIAL PRIMARY KEY,
            org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            role VARCHAR(50) NOT NULL,
            manager_user_id INTEGER REFERENCES users(id),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (org_id, user_id)
        );
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS audit_log (
            id SERIAL PRIMARY KEY,
            org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
            entity_type VARCHAR(50) NOT NULL,
            entity_id INTEGER NOT NULL,
            actor_id INTEGER REFERENCES users(id),
            action VARCHAR(100) NOT NULL,
            before_json JSONB,
            after_json JSONB,
            comment TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    `);

    await pool.query(`
        INSERT INTO organization_users (org_id, user_id, role)
        SELECT u.org_id, u.id, u.role
        FROM users u
        WHERE u.org_id IS NOT NULL
        ON CONFLICT (org_id, user_id) DO NOTHING;
    `);
};

app.get('/health', (req, res) => {
    res.json({ status: 'OK', service: 'auth-service' });
});

// Register
app.post('/api/auth/register', async (req, res) => {
    const { name, email, password, orgName, gstin, stateCode } = req.body;
    
    try {
        // Start transaction
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            
            // 1. Create Organization
            const orgRes = await client.query(
                'INSERT INTO organizations (name, gstin, state_code) VALUES ($1, $2, $3) RETURNING id',
                [orgName, gstin, stateCode]
            );
            const orgId = orgRes.rows[0].id;
            
            // 2. Hash Password
            const hashedPassword = await bcrypt.hash(password, 10);
            
            // 3. Create User (as admin of the org)
            const userRes = await client.query(
                'INSERT INTO users (org_id, name, email, password_hash, role) VALUES ($1, $2, $3, $4, $5) RETURNING id, name, email, role, org_id',
                [orgId, name, email, hashedPassword, 'admin']
            );

            await client.query(
                'INSERT INTO organization_users (org_id, user_id, role) VALUES ($1, $2, $3)',
                [orgId, userRes.rows[0].id, 'admin']
            );

            await client.query(
                `INSERT INTO audit_log (org_id, entity_type, entity_id, actor_id, action, after_json, comment)
                 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
                [
                    orgId,
                    'organization',
                    orgId,
                    userRes.rows[0].id,
                    'organization_registered',
                    JSON.stringify({
                        organization: { id: orgId, name: orgName, gstin, stateCode },
                        adminUser: userRes.rows[0]
                    }),
                    'Initial organization registration'
                ]
            );
            
            await client.query('COMMIT');
            res.status(201).json({ user: userRes.rows[0] });
        } catch (e) {
            await client.query('ROLLBACK');
            throw e;
        } finally {
            client.release();
        }
    } catch (err: any) {
        console.error(err);
        res.status(500).json({ error: err.message });
    }
});

// Login
app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body;
    
    try {
        const userRes = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
        if (userRes.rows.length === 0) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        
        const user = userRes.rows[0];
        const isMatch = await bcrypt.compare(password, user.password_hash);
        if (!isMatch) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        
        const token = jwt.sign(
            { id: user.id, orgId: user.org_id, role: user.role },
            JWT_SECRET,
            { expiresIn: '24h' }
        );
        
        res.json({ 
            token, 
            user: { id: user.id, name: user.name, email: user.email, role: user.role, orgId: user.org_id } 
        });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/auth/users', requireAuth, async (req, res) => {
    const authReq = req as AuthenticatedRequest;
    const orgId = Number(req.query.orgId);

    if (Number.isNaN(orgId)) {
        return res.status(400).json({ error: 'orgId is required' });
    }

    // Enforce: authenticated user may only list users within their own org.
    if (!requireOrgAccess(authReq, res, orgId)) return;

    try {
        const result = await pool.query(
            `SELECT id, org_id, name, email, role, is_active, created_at
             FROM users
             WHERE org_id = $1
             ORDER BY created_at ASC`,
            [orgId]
        );

        res.json({ users: result.rows });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/auth/users', requireAuth, async (req, res) => {
    const authReq = req as AuthenticatedRequest;

    // orgId must come from the verified JWT — never trust the request body for this.
    const orgId = authReq.user.orgId;
    const { name, email, password, role } = req.body;

    // Only admins may create users within the org.
    if (authReq.user.role !== 'admin') {
        return res.status(403).json({ error: 'Only org admins can create users' });
    }

    if (!name || !email || !password || !role) {
        return res.status(400).json({ error: 'name, email, password, and role are required' });
    }

    try {
        const client = await pool.connect();

        try {
            await client.query('BEGIN');

            const orgResult = await client.query(
                'SELECT id FROM organizations WHERE id = $1',
                [orgId]
            );

            if (orgResult.rows.length === 0) {
                await client.query('ROLLBACK');
                return res.status(404).json({ error: 'Organization not found' });
            }

            const existingUser = await client.query(
                'SELECT id FROM users WHERE email = $1',
                [email]
            );

            if (existingUser.rows.length > 0) {
                await client.query('ROLLBACK');
                return res.status(409).json({ error: 'User with this email already exists' });
            }

            const hashedPassword = await bcrypt.hash(password, 10);
            const userRes = await client.query(
                `INSERT INTO users (org_id, name, email, password_hash, role)
                 VALUES ($1, $2, $3, $4, $5)
                 RETURNING id, org_id, name, email, role, is_active, created_at`,
                [orgId, name, email, hashedPassword, role]
            );

            await client.query(
                'INSERT INTO organization_users (org_id, user_id, role) VALUES ($1, $2, $3)',
                [orgId, userRes.rows[0].id, role]
            );

            await client.query(
                `INSERT INTO audit_log (org_id, entity_type, entity_id, actor_id, action, after_json, comment)
                 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
                [
                    orgId,
                    'user',
                    userRes.rows[0].id,
                    userRes.rows[0].id,
                    'organization_user_created',
                    JSON.stringify(userRes.rows[0]),
                    `User created with role ${role}`,
                ]
            );

            await client.query('COMMIT');
            res.status(201).json({ user: userRes.rows[0] });
        } catch (e) {
            await client.query('ROLLBACK');
            throw e;
        } finally {
            client.release();
        }
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// Verify Token (internal)
app.get('/api/auth/verify', async (req, res) => {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'No token' });
    
    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        res.json(decoded);
    } catch (err) {
        res.status(401).json({ error: 'Invalid token' });
    }
});

const start = async () => {
    try {
        await ensureAuthSchema();
        app.listen(PORT, () => {
            console.log(`Auth service running on port ${PORT}`);
        });
    } catch (error) {
        console.error('Failed to initialize auth-service schema', error);
        process.exit(1);
    }
};

void start();

import pg from 'pg';
const { Client } = pg;

async function test() {
  const adminClient = new Client({
    connectionString: 'postgresql://expense_admin:secretpassword@localhost:5432/expense_manager'
  });
  const pgClient = new Client({
    connectionString: 'postgresql://postgres:secretpassword@localhost:5432/expense_manager'
  });

  try {
    await adminClient.connect();
    console.log('Connected as expense_admin');
    const adminRes = await adminClient.query('SELECT * FROM tenants;');
    console.log('expense_admin query result:', adminRes.rows);
  } catch (err) {
    console.error('expense_admin failed:', err.message);
  } finally {
    await adminClient.end();
  }

  try {
    await pgClient.connect();
    console.log('Connected as postgres');
    const pgRes = await pgClient.query('SELECT * FROM tenants;');
    console.log('postgres query result:', pgRes.rows);
  } catch (err) {
    console.error('postgres failed:', err.message);
  } finally {
    await pgClient.end();
  }
}

test();

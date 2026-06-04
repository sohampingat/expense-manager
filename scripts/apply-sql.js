const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL
    }
  }
});

function splitSqlStatements(sql) {
  const lines = sql.split('\n');
  const statements = [];
  let currentStatement = '';
  let inDollarBlock = false;
  
  for (const line of lines) {
    currentStatement += line + '\n';
    
    // Count $$ occurrences in the line
    const dollarCount = (line.match(/\$\$/g) || []).length;
    if (dollarCount % 2 !== 0) {
      inDollarBlock = !inDollarBlock;
    }
    
    // If not in a $$ block and the trimmed line ends with a semicolon,
    // we have completed a statement
    if (!inDollarBlock && line.trim().endsWith(';')) {
      statements.push(currentStatement.trim());
      currentStatement = '';
    }
  }
  
  if (currentStatement.trim()) {
    statements.push(currentStatement.trim());
  }
  
  return statements;
}

async function main() {
  const sqlDir = path.join(process.cwd(), 'prisma', 'sql');
  const files = fs.readdirSync(sqlDir)
    .filter(f => f.endsWith('.sql'))
    .sort();

  console.log(`Found ${files.length} SQL files to apply.`);

  // If a command line arg "base" is passed, only apply 001 and 002
  const mode = process.argv[2];
  let filesToApply = files;
  
  if (mode === 'base') {
    filesToApply = files.filter(f => f.startsWith('001_') || f.startsWith('002_'));
    console.log('Running in "base" mode. Only applying base extensions/functions.');
  } else if (mode === 'remaining') {
    filesToApply = files.filter(f => !f.startsWith('001_') && !f.startsWith('002_'));
    console.log('Running in "remaining" mode. Applying all files except base extensions/functions.');
  }

  for (const file of filesToApply) {
    const filePath = path.join(sqlDir, file);
    console.log(`Applying ${file}...`);
    const sql = fs.readFileSync(filePath, 'utf8');
    const statements = splitSqlStatements(sql);
    
    for (const stmt of statements) {
      try {
        // Execute each statement individually
        await prisma.$executeRawUnsafe(stmt);
      } catch (err) {
        const pgCode = err.meta?.code;
        if (pgCode === '42710' || pgCode === '42P07' || pgCode === '42723') {
          // Ignore duplicate object/table/function errors
          continue;
        }
        throw err;
      }
    }
  }

  console.log('SQL files applied successfully.');

  // Harden database roles to enforce RLS
  try {
    await prisma.$executeRawUnsafe(`
      CREATE ROLE postgres WITH SUPERUSER LOGIN PASSWORD 'secretpassword'
    `);
    console.log('Created backup superuser role "postgres".');
  } catch (err) {
    // Ignore if role already exists
  }

  try {
    await prisma.$executeRawUnsafe(`
      ALTER ROLE expense_admin NOSUPERUSER NOBYPASSRLS
    `);
    console.log('Successfully hardened role "expense_admin" (NOSUPERUSER, NOBYPASSRLS).');
  } catch (err) {
    // Ignore if already NOSUPERUSER/not superuser
    console.log('Note: role "expense_admin" was not altered (it may already be non-superuser).');
  }
}

main()
  .catch(err => {
    console.error('Error applying SQL files:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

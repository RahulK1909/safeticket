require('dotenv').config();
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');

async function runSeed() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true
  });

  try {
    const schemaPath = path.join(__dirname, '../../../database/schema.sql');
    const seedPath = path.join(__dirname, '../../../database/seed.sql');

    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    let seedSql = fs.readFileSync(seedPath, 'utf8');

    const freshHash = await bcrypt.hash('Password@123', 10);
    // Replace any placeholder bcrypt hash with freshly generated bcryptjs hash for Password@123
    seedSql = seedSql.replace(/\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}/g, freshHash);

    console.log('Executing database/schema.sql ...');
    await conn.query(schemaSql);
    console.log('Executing database/seed.sql ...');
    await conn.query(seedSql);
    console.log('Database initialized and seeded successfully!');
    console.log('Demo Accounts (Password: Password@123):');
    console.log('  Admin:  admin@safeticket.in');
    console.log('  Seller: seller@safeticket.in');
    console.log('  Buyer:  buyer@safeticket.in');
  } finally {
    await conn.end();
  }
}

runSeed().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});

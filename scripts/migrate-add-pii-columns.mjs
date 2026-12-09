import { neon } from '@neondatabase/serverless';
import * as fs from 'fs';
import * as path from 'path';

// Read .env.local
const envPath = path.resolve('d:/seven-rocks/dashboard/.env.local');
const envContent = fs.readFileSync(envPath, 'utf8');
const match = envContent.match(/DATABASE_URL=["']?([^"'\r\n]+)/);

if (!match) {
  console.error('DATABASE_URL not found in .env.local');
  process.exit(1);
}

const sql = neon(match[1]);

async function main() {
  console.log('Adding PII review, upload, and wipe tracking columns to tenants table...');
  await sql`
    ALTER TABLE tenants
    ADD COLUMN IF NOT EXISTS id_uploaded_at timestamp,
    ADD COLUMN IF NOT EXISTS pii_reviewed_at timestamp,
    ADD COLUMN IF NOT EXISTS pii_wiped_at timestamp;
  `;
  console.log('✅ Columns id_uploaded_at, pii_reviewed_at, and pii_wiped_at added successfully.');
}

main().catch(err => {
  console.error('Migration failed:', err);
  process.exit(1);
});

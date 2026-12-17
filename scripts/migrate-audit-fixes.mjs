import { neon } from '@neondatabase/serverless';
import * as fs from 'fs';
import * as path from 'path';

const envPath = path.resolve('d:/seven-rocks/dashboard/.env.local');
const envContent = fs.readFileSync(envPath, 'utf8');
const match = envContent.match(/DATABASE_URL=["']?([^"'\r\n]+)/);

if (!match) {
  console.error('DATABASE_URL not found in .env.local');
  process.exit(1);
}

const sql = neon(match[1]);

async function main() {
  console.log('Applying additive schema migration for audit fixes...');

  await sql`
    ALTER TABLE tenants
    ADD COLUMN IF NOT EXISTS id_rejection_reason text,
    ADD COLUMN IF NOT EXISTS contract_rejection_reason text,
    ADD COLUMN IF NOT EXISTS stay_history json DEFAULT '[]'::json;
  `;

  await sql`
    ALTER TABLE maintenance_tickets
    ADD COLUMN IF NOT EXISTS category text DEFAULT 'Other';
  `;

  await sql`
    ALTER TABLE housekeeping_requests
    ADD COLUMN IF NOT EXISTS cleaning_type text,
    ADD COLUMN IF NOT EXISTS parent_request_id uuid;
  `;

  await sql`
    ALTER TABLE add_on_services
    ADD COLUMN IF NOT EXISTS is_active boolean DEFAULT true;
  `;

  await sql`
    ALTER TABLE invoices
    ADD COLUMN IF NOT EXISTS invoice_number text;
  `;

  await sql`
    ALTER TABLE policies
    ADD COLUMN IF NOT EXISTS audience text DEFAULT 'resident';
  `;

  await sql`
    ALTER TABLE contract_extension_requests
    ADD COLUMN IF NOT EXISTS reviewed_by text,
    ADD COLUMN IF NOT EXISTS reviewed_at timestamp,
    ADD COLUMN IF NOT EXISTS review_notes text;
  `;

  console.log('✅ Additive audit migration completed successfully.');
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});

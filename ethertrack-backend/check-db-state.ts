import { Client } from 'pg';

const client = new Client({ 
  connectionString: 'postgresql://postgres.pnszmtgodypwadkuecch:4g9Ea0QWIoOyeqBt@aws-1-ap-south-1.pooler.supabase.com:6543/postgres' 
});

async function main() {
  try {
    await client.connect();
    console.log('Connected to database');
    
    // Check applied migrations
    const migrations = await client.query('SELECT version, name, applied_at FROM schema_migrations ORDER BY version');
    console.log('\nApplied migrations:');
    migrations.rows.forEach(m => console.log(`  ${m.version}: ${m.name} (${m.applied_at})`));
    
    // Check for AI-related tables
    const tables = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND (table_name LIKE '%ingestion%' OR table_name LIKE '%review%' OR table_name LIKE '%semantic%' OR table_name LIKE '%provenance%' OR table_name LIKE '%ai%')
      ORDER BY table_name
    `);
    console.log('\nAI/Ingestion related tables:');
    tables.rows.forEach(t => console.log(`  ${t.table_name}`));
    
    await client.end();
  } catch (e) {
    console.error('Error:', e.message);
    await client.end();
  }
}

main().catch(console.error);
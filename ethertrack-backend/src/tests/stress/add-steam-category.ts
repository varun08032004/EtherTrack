import 'dotenv/config';
import { pool } from '../../db/pool.js';
import { v4 as uuidv4 } from 'uuid';

async function main() {
  console.log('=== Adding PURCHASED_STEAM activity category ===\n');
  
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Get the IN-STEAM-PURCHASED-2024 factor
    const factorResult = await client.query(`
      SELECT factor_id FROM emission_factors WHERE factor_code = 'IN-STEAM-PURCHASED-2024'
    `);
    const factorId = factorResult.rows[0]?.factor_id;
    
    if (!factorId) {
      throw new Error('IN-STEAM-PURCHASED-2024 factor not found');
    }
    
    console.log('Found factor IN-STEAM-PURCHASED-2024:', factorId);
    
    // Get GHG_PROTOCOL_CORPORATE template_id
    const templateResult = await client.query(`
      SELECT template_id FROM methodology_templates WHERE template_code = 'GHG_PROTOCOL_CORPORATE'
    `);
    const templateId = templateResult.rows[0]?.template_id;
    
    if (!templateId) {
      throw new Error('GHG_PROTOCOL_CORPORATE template not found');
    }
    
    console.log('GHG_PROTOCOL_CORPORATE template_id:', templateId);
    
    // Add PURCHASED_STEAM activity category
    console.log('Adding PURCHASED_STEAM category...');
    await client.query(`
      INSERT INTO activity_categories (category_id, category_code, name, suggested_factor_id, template_id, ghg_scope)
      VALUES ($1, 'PURCHASED_STEAM', 'Purchased Steam', $2, $3, 2)
      ON CONFLICT (category_code) DO UPDATE SET suggested_factor_id = EXCLUDED.suggested_factor_id
    `, [uuidv4(), factorId, templateId]);
    
    await client.query('COMMIT');
    console.log('\n✅ PURCHASED_STEAM category added successfully!');
    
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error:', error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch(console.error);
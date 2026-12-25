const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres', max: 5 });

async function cleanup() {
  const client = await pool.connect();
  try {
    // Match all test prefixes used by different workflows
    const TEST_PREFIXES = ['e2e_test_', 'e2e_kyc_', 'e2e_auth_', 'e2e_admin_'];
    
    // Get test user IDs first
    const userRows = [];
    for (const prefix of TEST_PREFIXES) {
      const { rows } = await client.query(`SELECT id FROM users WHERE email LIKE $1`, [`%${prefix}%`]);
      userRows.push(...rows);
    }
    
    const userIds = [...new Set(userRows.map(r => r.id))];
    if (userIds.length === 0) {
      console.log('[Cleanup] No test users found');
      return;
    }
    const userIdParams = userIds.map((_, i) => `$${i + 1}`).join(',');
    
    // Delete in reverse dependency order
    await client.query(`DELETE FROM wallet_transactions WHERE notes LIKE ANY($1)`, [TEST_PREFIXES.map(p => `%${p}%`)]);
    await client.query(`DELETE FROM trades WHERE idempotency_key LIKE ANY($1)`, [TEST_PREFIXES.map(p => `%${p}%`)]);
    await client.query(`DELETE FROM ledger_listings WHERE seller_id IN (${userIdParams})`, userIds);
    await client.query(`DELETE FROM credit_ledger_balances WHERE user_id IN (${userIdParams})`, userIds);
    await client.query(`DELETE FROM credit_ledger_entries WHERE user_id IN (${userIdParams})`, userIds);
    await client.query(`DELETE FROM carbon_batches WHERE developer_id IN (${userIdParams})`, userIds);
    await client.query(`DELETE FROM projects WHERE developer_id IN (${userIdParams})`, userIds);
    await client.query(`DELETE FROM kyc_submissions WHERE user_id IN (${userIdParams})`, userIds);
    await client.query(`DELETE FROM kyc_events WHERE actor_id IN (${userIdParams})`, userIds);
    await client.query(`DELETE FROM admin_audit_log WHERE admin_id IN (${userIdParams}) OR target_user_id IN (${userIdParams})`, userIds);
    await client.query(`DELETE FROM org_members WHERE user_id IN (${userIdParams})`, userIds);
    await client.query(`DELETE FROM organisations WHERE owner_id IN (${userIdParams})`, userIds);
    await client.query(`DELETE FROM refresh_tokens WHERE user_id IN (${userIdParams})`, userIds);
    await client.query(`DELETE FROM user_sessions WHERE user_id IN (${userIdParams})`, userIds);
    await client.query(`DELETE FROM profile_activity_log WHERE user_id IN (${userIdParams})`, userIds);
    await client.query(`DELETE FROM user_bank_accounts WHERE user_id IN (${userIdParams})`, userIds);
    await client.query(`DELETE FROM users WHERE id IN (${userIdParams})`, userIds);
    
    console.log('[Cleanup] Test data cleaned up');
  } catch (e) {
    console.error('[Cleanup] Error:', e.message);
  } finally {
    client.release();
    await pool.end();
  }
}

cleanup();
require('dotenv').config({path: '.env.test'});
const {safeQuery, pool} = require('../../../db/pool.js');

async function main() {
    const r = await safeQuery('SELECT * FROM ghg_ledger LIMIT 0');
    console.log('Columns:', JSON.stringify(r.fields.map(f => f.name)));
    await pool.end();
}

main();
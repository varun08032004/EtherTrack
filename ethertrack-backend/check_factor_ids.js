const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function main() {
  const result = await pool.query("SELECT factor_id, factor_code FROM emission_factors WHERE factor_code IN ('IN-DIESEL-HSD-STATIONARY-2024', 'FUEL_PETROL_IPCC_2006', 'IN-LPG-COMMERCIAL-2024', 'IN-PNG-STATIONARY-2024', 'IN-GRID-AVG-2024', 'ELEC_GRID_IN_CEA_2024', 'ELEC_GRID_IN_CEA_2024', 'IN-STEAM-PURCHASED-2024', 'ELEC_TD_LOSSES_IN_CEA_2024', 'TRANSPORT_ROAD_FREIGHT_IPCC_2006', 'IN-ROAD-FREIGHT-HGV-2024', 'TRAVEL_AIR_IPCC_2006', 'IN-AIR-DOM-ECONOMY-2024', 'IN-HAZ-WASTE-LANDFILL-2024')");
  result.rows.forEach(c => console.log(c.factor_code, '|', c.factor_id));
  await pool.end();
}

main().catch(e => { console.error(e); pool.end(); });
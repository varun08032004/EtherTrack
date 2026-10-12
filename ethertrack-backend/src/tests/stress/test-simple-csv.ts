import 'dotenv/config';
import { getFileImportAdapter } from '../../services/ingestion/file/fileImportAdapter';
import { FileImportOptions } from '../../services/ingestion/file/types';
import { pool } from '../../db/pool.js';

async function testSimpleCsv() {
  console.log('Testing simple CSV ingestion...');
  
  // Add timestamp to make content unique for each test run
  const timestamp = Date.now();
  const csvContent = `activity,quantity,unit,date,facility,scope,category
electricity,12500,kWh,2024-01-15,Pune Plant,2,Purchased Electricity
diesel,2400,L,2024-01-15,Chennai Plant,1,Stationary Combustion
electricity,50000,kWh,2024-02-15,Mumbai HQ,2,Purchased Electricity
lpg,1900,kg,2024-01-25,Chennai Kitchen,1,Stationary Combustion
freight,1,shipment,2024-01-15,Pune Plant,3,Upstream Transportation
air travel,1150,km,2024-01-10,Mumbai to Delhi,3,Business Travel
waste,500,L,2024-01-05,Pune,3,Waste Treatment
# test_run_${timestamp}`;

  const fileBuffer = Buffer.from(csvContent, 'utf8');
  
  const options: FileImportOptions = {
    organizationId: '00000000-0000-0000-0000-000000000001',
    userId: '00000000-0000-0000-0000-000000000002',
  };
  
  const adapter = await getFileImportAdapter();
  
  console.log('Adapter obtained, calling processFile...');
  
  try {
    const result = await adapter.processFile({
      fileName: `test-simple-${Date.now()}.csv`,
      fileBuffer,
      mimeType: 'text/csv',
      options,
    });
    
    console.log('Result:', JSON.stringify({
      totalRows: result.totalRows,
      calculatedRows: result.calculatedRows,
      reviewRequiredRows: result.reviewRequiredRows,
      rejectedRows: result.rejectedRows,
      failedRows: result.failedRows,
      warningRows: result.warningRows,
      rowResults: result.rowResults.map(r => ({
        rowNumber: r.rowNumber,
        status: r.status,
        errors: r.errors,
        warnings: r.warnings,
      }))
    }, null, 2));
  } catch (error) {
    console.error('Error in processFile:', error);
  }
}

testSimpleCsv().catch(console.error).finally(() => process.exit(0));
const fs = require('fs');

const totalLines = 800;
const header = `import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';
import { TwoPassExtractor, createTwoPassExtractor } from '../../services/ingestion/ai/twoPassExtractor';
import { classifyDocumentML } from '../../services/ingestion/ai/mlDocumentClassifier';
import { ActivityNormalizationEngine } from '../../services/activityNormalizationService';
import { FactorResolutionService } from '../../services/factorResolutionService';
import { CalculationEngine } from '../../services/calculationEngine/CalculationEngine';
import { EXAMPLES_BY_SPLIT } from '../../services/ai/benchmark/data/gold/gold-dataset-v3';
import { validateEvidenceGrounding } from '../../services/ingestion/ai/validators';
import { discoverActivitiesPass1 } from '../../services/ingestion/ai/pass1Extractor';

process.env.AI_MOCK_PROVIDER = 'false';

const SELECTED_EXAMPLES = [
  'gold-electricity-005', 'gold-electricity-017', 'gold-diesel-069',
  'gold-petrol-117', 'gold-lpg-171', 'gold-png-249',
  'gold-freight-287', 'gold-travel-337', 'gold-waste-401', 'gold-refrigerant-457'
];

const UNIT_FACTORS = { kWh:1, MWh:1000, GWh:1000000, L:1, kL:1000, KL:1000, mL:0.001, kg:1, tonne:1000, t:1000, km:1, m:0.001, shipment:1, SCM:1, Nm3:1, units:1, unit:1 };
function norm(q, u){ const f=UNIT_FACTORS[u]||UNIT_FACTORS[u.toLowerCase()]||1; return {qty:q*f,unit:'base'}; }
async function buildText(ex){ const p=[]; if(ex.document.supplier)p.push('Supplier: '+ex.document.supplier); if(ex.document.invoiceNumber)p.push('Invoice: '+ex.document.invoiceNumber); if(ex.document.documentDate)p.push('Date: '+ex.document.documentDate); if(ex.document.facility)p.push('Facility: '+ex.document.facility); if(ex.document.billingPeriodStart&&ex.document.billingPeriodEnd){p.push('Billing Period: '+ex.document.billingPeriodStart+' - '+ex.document.billingPeriodEnd);} for(const a of ex.activities)p.push(a.rawText); if(ex.document.totalAmount)p.push('Total: '+ex.document.totalAmount); if(ex.document.hasGST)p.push('GST'); return p.join('\\n'); }
`;

const footer = `
async function main() {
  console.log('5.7T.1 Forensic Benchmark');
  await aiModelGateway.initialize();
  const testExamples = EXAMPLES_BY_SPLIT.test;
  const records = [];
  for(let i=0;i<SELECTED_EXAMPLES.length;i++) {
    const id = SELECTED_EXAMPLES[i];
    console.log(\`\\n[\${i+1}/10] \${id}...\`);
    const ex = testExamples.find(e=>e.id===id); if(!ex){console.log('  miss');continue;}
    const t = await buildText(ex);
    const ctx = {organizationId:'00000000-0000-0000-0000-000000000001',userId:'00000000-0000-0000-0000-000000000002'};
    const cls = await classifyDocumentML(t,'text/plain',{hasText:true});
    console.log('  Doc:',cls.documentType,cls.confidence.toFixed(2));
    const tp = createTwoPassExtractor({enablePass1Discovery:true,enablePass2Extraction:true,enableValidation:true,enableRetry:true,maxRetries:1,retryOnIncomplete:true});
    const r = await tp.extract(t,cls,ctx);
    console.log('  Pass1:',r.pass1.activities.length,'cands');
    console.log('  Pass2:',r.pass2.length,'exts');
    for(const a of r.finalActivities)console.log('   -',a.classification.activityType,a.reconstructedActivity.fields.quantity?.value,a.reconstructedActivity.fields.unit?.value);
    records.push({id:SELECTED_EXAMPLES[i],stage:'DONE',acts:r.finalActivities.length});
    await new Promise(r=>setTimeout(r,1500));
  }
  console.log('\\nDONE');
}
main().catch(e=>console.error(e));
`;

fs.writeFileSync('C:\\\\Users\\\\ASUS\\\\Desktop\\\\EtherTrack\\\\ethertrack-backend\\\\src\\\\tests\\\\manual\\\\forensic-short.ts', header + footer);
console.log('Written');
`;

// Execute this to create the short file
require('fs').writeFileSync('C:\\\\Users\\\\ASUS\\\\Desktop\\\\EtherTrack\\\\create_short.js', footer);
console.log('Created create_short.js');
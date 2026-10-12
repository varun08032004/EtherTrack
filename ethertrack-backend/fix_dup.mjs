import fs from 'fs';
const content = fs.readFileSync('src/services/ingestion/ai/twoPassExtractor.ts', 'utf8');

// Replace the duplicate lines
const fixed = content.replace(
  /const systemPrompt = `You are EtherTrack's Carbon Intelligence AI\. Extract DETAILED field values for ONE specific carbon activity\.\n\s*const systemPrompt = buildPass2SystemPrompt\(candidate\);/,
  'const systemPrompt = buildPass2SystemPrompt(candidate);'
);

fs.writeFileSync('src/services/ingestion/ai/twoPassExtractor.ts', fixed);
console.log('Fixed duplicate systemPrompt assignment');
import fs from 'fs';
const content = fs.readFileSync('src/services/ingestion/ai/twoPassExtractor.ts', 'utf8');
const lines = content.split('\n');

// Find the start of the template literal (line 518 - index 517)
// Find the end of the template literal by looking for the backtick before "const securityScan"
let endLine = -1;
for (let i = 517; i < lines.length; i++) {
  if (lines[i].includes('const securityScan = scanInput')) {
    endLine = i;
    break;
  }
}

if (endLine === -1) {
  console.error('Could not find end of template literal');
  process.exit(1);
}

console.log('Template literal ends before line:', endLine + 1);

// Replace lines 518 to endLine-1 (the template literal) with the new call
// Keep line 517 (empty line) and line 518 (systemPrompt assignment start)
const newLines = [
  ...lines.slice(0, 518), // up to "  const systemPrompt ="
  "  const systemPrompt = buildPass2SystemPrompt(candidate);",
  "", // empty line
  ...lines.slice(endLine) // from "const securityScan = scanInput" onwards
];

fs.writeFileSync('src/services/ingestion/ai/twoPassExtractor.ts', newLines.join('\n'));
console.log('Done. Replaced template literal with buildPass2SystemPrompt(candidate) call.');
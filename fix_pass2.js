const fs = require('fs');
const filePath = 'C:\\Users\\ASUS\\Desktop\\EtherTrack\\ethertrack-backend\\src\\services\\ingestion\\ai\\pass2Extractor.ts';
const content = fs.readFileSync(filePath, 'utf8');

const idx = content.indexOf('const securityScan = scanInput({');
if (idx >= 0) {
  // Find the end of just the scanInput call - look for the first '});' at indent level 2
  let endIdx = -1;
  for (let i = idx; i < content.length - 2; i++) {
    if (content[i] === '}' && content[i+1] === ')' && content[i+2] === ';') {
      // Check if this is at the right indentation (2 spaces before })
      if (i >= 2 && content[i-1] === ' ' && content[i-2] === ' ') {
        endIdx = i + 3; // include });
        break;
      }
    }
  }
  
  if (endIdx > 0) {
    const oldBlock = content.substring(idx, endIdx);
    console.log('Old block:', JSON.stringify(oldBlock));
    
    const newBlock = oldBlock.replace(
      'metadata: {}',
      "model: 'security-scan',\n    temperature: 0,\n    maxTokens: 100,\n    metadata: {}"
    );
    
    if (oldBlock !== newBlock) {
      const newContent = content.replace(oldBlock, newBlock);
      fs.writeFileSync(filePath, newContent);
      console.log('Fixed!');
    } else {
      console.log('No change made');
    }
  }
}
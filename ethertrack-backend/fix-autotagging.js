const fs = require('fs');
let content = fs.readFileSync('services/autoTagging.js', 'utf8');
const lines = content.split('\n');

// Directly replace lines 33-37 with a cleaner version
lines[33] = "// Compile patterns for faster matching";
lines[34] = "const COMPILED_PATTERNS = {};";
lines[35] = "const REGEX_SPECIAL_CHARS = /[\\\\^$.|?*+(){}[\\\\]\\\\]/g;";
lines[36] = "Object.entries(TAG_PATTERNS).forEach(([tag, keywords]) => {";
lines[37] = "  COMPILED_PATTERNS[tag] = keywords.map(k => new RegExp('\\\\b' + k.replace(REGEX_SPECIAL_CHARS, '\\\\$&') + '\\\\b', 'i'));";
lines[38] = "};";

fs.writeFileSync('services/autoTagging.js', lines.join('\n'));
console.log('Fixed lines 33-38');
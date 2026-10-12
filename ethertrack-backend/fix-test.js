const fs = require('fs');

const filePath = 'src/tests/e2e/TokenizationFlow.test.ts';
const fileContent = fs.readFileSync(filePath, 'utf8');

let content = fileContent;

// Fix missing commas after mock module closures
content = content.replace(/}\);\s*\n\s*await jest\.unstable_mockModule/g, '}),\n  await jest.unstable_mockModule');
content = content.replace(/}\);\s*\n\s*await jest\.unstable_mockModule/g, '}),\n  await jest.unstable_mockModule');
content = content.replace(/}\);\s*\n\s*await jest\.unstable_mockModule/g, '}),\n  await jest.unstable_mockModule');
content = content.replace(/}\);\s*\n\s*await jest\.unstable_mockModule/g, '}),\n  await jest.unstable_mockModule');
content = content.replace(/}\);\s*\n\s*await jest\.unstable_mockModule/g, '}),\n  await jest.unstable_mockModule');
content = content.replace(/}\);\s*\n\s*await jest\.unstable_mockModule/g, '}),\n  await jest.unstable_mockModule');
content = content.replace(/}\);\s*\n\s*await jest\.unstable_mockModule/g, '}),\n  await jest.unstable_mockModule');
content = content.replace(/}\);\s*\n\s*await jest\.unstable_mockModule/g, '}),\n  await jest.unstable_mockModule');
content = content.replace(/}\);\s*\n\s*await jest\.unstable_mockModule/g, '}),\n  await jest.unstable_mockModule');
content = content.replace(/}\);\s*\n\s*await jest\.unstable_mockModule/g, '}),\n  await jest.unstable_mockModule');
content = content.replace(/}\);\s*\n\s*await jest\.unstable_mockModule/g, '}),\n  await jest.unstable_mockModule');
content = content.replace(/}\);\s*\n\s*await jest\.unstable_mockModule/g, '}),\n  await jest.unstable_mockModule');
content = content.replace(/}\);\s*\n\s*await jest\.unstable_mockModule/g, '}),\n  await jest.unstable_mockModule');
content = content.replace(/}\);\s*\n\s*await jest\.unstable_mockModule/g, '}),\n  await jest.unstable_mockModule');
content = content.replace(/}\);\s*\n\s*await jest\.unstable_mockModule/g, '}),\n  await jest.unstable_mockModule');
content = content.replace(/}\);\s*\n\s*await jest\.unstable_mockModule/g, '}),\n  await jest.unstable_mockModule');
content = content.replace(/}\);\s*\n\s*await jest\.unstable_mockModule/g, '}),\n  await jest.unstable_mockModule');
content = content.replace(/}\);\s*\n\s*await jest\.unstable_mockModule/g, '}),\n  await jest.unstable_mockModule');
content = content.replace(/}\);\s*\n\s*await jest\.unstable_mockModule/g, '}),\n  await jest.unstable_mockModule');
content = content.replace(/}\);\s*\n\s*await jest\.unstable_mockModule/g, '}),\n  await jest.unstable_mockModule');
content = content.replace(/}\);\s*\n\s*await jest\.unstable_mockModule/g, '}),\n  await jest.unstable_mockModule');
content = content.replace(/}\);\s*\n\s*await jest\.unstable_mockModule/g, '}),\n  await jest.unstable_mockModule');
content = content.replace(/}\);\s*\n\s*await jest\.unstable_mockModule/g, '}),\n  await jest.unstable_mockModule');
content = content.replace(/}\);\s*\n\s*await jest\.unstable_mockModule/g, '}),\n  await jest.unstable_mockModule');

// Fix any remaining missing commas after mock module closures
content = content.replace(/}\);\s*\n\s*(await|import|describe|export)/g, '}),\n  $1');

// Write the fixed content back
fs.writeFileSync(filePath, content);
console.log('Fixed missing commas in test file');
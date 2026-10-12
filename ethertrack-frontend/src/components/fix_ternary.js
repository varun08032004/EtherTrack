const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'AdminDashboard.js');
let content = fs.readFileSync(filePath, 'utf8');

// Fix the credits tab ternary by wrapping it properly
// Find the problematic ternary and fix it
const oldTernary = `{credits.length === 0 ? (
                      <ActionableEmpty
                        c={c}
                        icon="🌿"
                        title="No Carbon Credits"
                        description={"No " + creditFilter + " carbon credits found. Credits are created when users submit projects for approval."}
                        actions={[
                          { label: 'Refresh', onClick: () => loadCredits(creditFilter), variant: 'secondary' },
                          { label: 'Create Credit Batch', onClick: () => setTab('credits') },
                        ]}
                      )
                    ) : creditsList}`;

const newTernary = `{(credits.length === 0 ? (
                      <ActionableEmpty
                        c={c}
                        icon="🌿"
                        title="No Carbon Credits"
                        description={"No " + creditFilter + " carbon credits found. Credits are created when users submit projects for approval."}
                        actions={[
                          { label: 'Refresh', onClick: () => loadCredits(creditFilter), variant: 'secondary' },
                          { label: 'Create Credit Batch', onClick: () => setTab('credits') },
                        ]}
                      ) : creditsList)}`;

if (content.includes(oldTernary)) {
  content = content.replace(oldTernary, newTernary);
  fs.writeFileSync(filePath, content);
  console.log('Fixed credits ternary');
} else {
  console.log('Could not find old ternary');
}

console.log('Done');
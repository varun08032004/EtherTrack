import re

with open('src/services/ingestion/ai/documentClassifier.ts', 'r') as f:
    content = f.read()

# Update REFRIGERANT_DOCUMENT weight to 0.5
content = content.replace('weight: 1.0,', 'weight: 0.5,', 1)  # Only first occurrence (REFRIGERANT_DOCUMENT)

# Update PURCHASE_INVOICE weight to 2.5
# Find the PURCHASE_INVOICE weight line
content = content.replace(
    'weight: 1.5,',  # PURCHASE_INVOICE weight (should be 1.2 currently)
    'weight: 2.5,',
    1)  # Only first occurrence after PURCHASE_INVOICE

with open('src/services/ingestion/ai/documentClassifier.ts', 'w') as f:
    f.write(content)

print('Done updating weights')
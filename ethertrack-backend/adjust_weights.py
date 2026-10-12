import re

with open('src/services/ingestion/ai/documentClassifier.ts', 'r') as f:
    content = f.read()

# Update REFRIGERANT_DOCUMENT weight to 0.5
content = content.replace('weight: 1.5,', 'weight: 0.5,', 1)  # Only first occurrence (REFRIGERANT_DOCUMENT)

# Update PURCHASE_INVOICE weight to 2.0
content = content.replace(
    'weight: 1.2,',  # PURCHASE_INVOICE weight
    'weight: 2.0,',  # Increase weight
    1)  # Only first occurrence (PURCHASE_INVOICE)

with open('src/services/ingestion/ai/documentClassifier.ts', 'w') as f:
    f.write(content)

print('Done updating weights')
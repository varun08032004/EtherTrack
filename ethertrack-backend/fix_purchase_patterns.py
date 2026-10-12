import re

with open('src/services/ingestion/ai/documentClassifier.ts', 'r') as f:
    content = f.read()

# Update PURCHASE_INVOICE patterns to add refrigerant purchase pattern
old_patterns = '''    patterns: [
      /\\b(?:purchase\\s+(?:invoice|order))\\b/i,
      /\\b(?:vendor|supplier)\\s+(?:invoice|bill)\\b/i,
      /\\b(?:po\\s+(?:no|number))\\b/i,
      /\\b(?:item\\s+(?:description|name))\\b/i,
      /\\b(?:goods\\s+receipt|grn|grn\\s+number)\\b/i,
      /\\b(?:material\\s+receipt|material\\s+receipt\\s+note)\\b/i,
      /\\b(?:purchase\\s+requisition|pr\\s+(?:no|number))\\b/i,
      /\\b(?:indent|requisition)\\b/i,
      /\\b(?:procure\\s+to\\s+pay|p2p)\\b/i,
      /\\b(?:accounts\\s+payable|ap\\s+(?:invoice|processing))\\b/i,
      /\\b(?:three\\s+way\\s+match|3.way\\s+match|2.way\\s+match)\\b/i,
    ],'''

new_patterns = '''    patterns: [
      /\\b(?:purchase\\s+(?:invoice|order))\\b/i,
      /\\b(?:vendor|supplier)\\s+(?:invoice|bill)\\b/i,
      /\\b(?:po\\s+(?:no|number))\\b/i,
      /\\b(?:item\\s+(?:description|name))\\b/i,
      /\\b(?:goods\\s+receipt|grn|grn\\s+number)\\b/i,
      /\\b(?:material\\s+receipt|material\\s+receipt\\s+note)\\b/i,
      /\\b(?:purchase\\s+requisition|pr\\s+(?:no|number))\\b/i,
      /\\b(?:indent|requisition)\\b/i,
      /\\b(?:procure\\s+to\\s+pay|p2p)\\b/i,
      /\\b(?:accounts\\s+payable|ap\\s+(?:invoice|processing))\\b/i,
      /\\b(?:three\\s+way\\s+match|3.way\\s+match|2.way\\s+match)\\b/i,
      /\\b(?:goods\\s+receipt|grn|grn\\s+number)\\b/i,
      /\\b(?:material\\s+receipt|material\\s+receipt\\s+note)\\b/i,
      /\\b(?:purchase\\s+requisition|pr\\s+(?:no|number))\\b/i,
      /\\b(?:indent|requisition)\\b/i,
      /\\b(?:procure\\s+to\\s+pay|p2p)\\b/i,
      /\\b(?:accounts\\s+payable|ap\\s+(?:invoice|processing))\\b/i,
      /\\b(?:three\\s+way\\s+match|3.way\\s+match|2.way\\s+match)\\b/i,
      /\\b(?:purchase|procurement)\\s+(?:of|for)\\s+(?:refrigerant|refrigerant\\s+gas|r-134a|r-410a|r-32|r-22|r-410a)\\b/i,
    ],'''

with open('src/services/ingestion/ai/documentClassifier.ts', 'r') as f:
    content = f.read()

if old_patterns in content:
    content = content.replace(old_patterns, new_patterns)
    print('Replaced PURCHASE_INVOICE patterns')
else:
    print('Could not find PURCHASE_INVOICE patterns')

with open('src/services/ingestion/ai/documentClassifier.ts', 'w') as f:
    f.write(content)

print('Done')
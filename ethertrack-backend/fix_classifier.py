import re

with open('src/services/ingestion/ai/documentClassifier.ts', 'r') as f:
    content = f.read()

# Update REFRIGERANT_DOCUMENT negativeKeywords
old_neg_kw = """negativeKeywords: [
      'electricity bill', 'power bill', 'energy bill', 'utility bill',
      'consumption', 'units consumed', 'kwh', 'discom', 'consumer number',
      'meter number', 'billing period', 'current reading', 'previous reading',
      'contract demand', 'maximum demand', 'energy charges', 'demand charges',
      'electricity duty', 'fuel surcharge', 'tneb', 'mseb', 'bseb', 'dgvcl',
      'mgvcl', 'pgvcl', 'uppcl', 'hpseb', 'kseb', 'apdiscom', 'tsdiscom',
      'cesc', 'bescom', 'mescom', 'hescom', 'gvp', 'tpddl', 'byd', 'ndpl',
      'mahadiscom', 'torrent power', 'adani electricity',
      'freight', 'transport', 'logistics', 'shipment', 'lorry receipt',
      'consignment', 'waybill', 'transporter', 'consignor', 'consignee',
      'lorry receipt', 'lr number', 'consignment note', 'waybill',
      'goods receipt', 'gr number', 'transporter', 'vehicle number',
      'loading', 'unloading', 'freight charges', 'transport charges',
      'waste', 'hazardous waste', 'landfill', 'incineration', 'recycling',
      'hotel', 'hotel stay', 'room nights', 'air ticket', 'air fare',
      'boarding pass', 'flight', 'passenger', 'pnr', 'boarding pass',
      'hotel invoice', 'hotel bill', 'room charges', 'accommodation',
      'purchase invoice', 'purchase order', 'po number', 'vendor invoice',
      'supplier invoice', 'bill of supply', 'credit note', 'debit note',
      'item description', 'quantity', 'rate', 'amount', 'total',
      'terms of payment', 'delivery date', 'dispatch through',
    ],"""

new_neg_kw = """negativeKeywords: [
      'electricity bill', 'power bill', 'energy bill', 'utility bill',
      'consumption', 'units consumed', 'kwh', 'discom', 'consumer number',
      'meter number', 'billing period', 'current reading', 'previous reading',
      'contract demand', 'maximum demand', 'energy charges', 'demand charges',
      'electricity duty', 'fuel surcharge', 'tneb', 'mseb', 'bseb', 'dgvcl',
      'mgvcl', 'pgvcl', 'uppcl', 'hpseb', 'kseb', 'apdiscom', 'tsdiscom',
      'cesc', 'bescom', 'mescom', 'hescom', 'gvp', 'tpddl', 'byd', 'ndpl',
      'mahadiscom', 'torrent power', 'adani electricity',
      'freight', 'transport', 'logistics', 'shipment', 'lorry receipt',
      'consignment', 'waybill', 'transporter', 'consignor', 'consignee',
      'lorry receipt', 'lr number', 'consignment note', 'waybill',
      'goods receipt', 'gr number', 'transporter', 'vehicle number',
      'loading', 'unloading', 'freight charges', 'transport charges',
      'waste', 'hazardous waste', 'landfill', 'incineration', 'recycling',
      'hotel', 'hotel stay', 'room nights', 'air ticket', 'air fare',
      'boarding pass', 'flight', 'passenger', 'pnr', 'boarding pass',
      'hotel invoice', 'hotel bill', 'room charges', 'accommodation',
      'purchase invoice', 'purchase order', 'po number', 'vendor invoice',
      'supplier invoice', 'bill of supply', 'credit note', 'debit note',
      'item description', 'quantity', 'rate', 'amount', 'total',
      'terms of payment', 'delivery date', 'dispatch through',
      'procurement', 'procurement invoice', 'supplier invoice', 'vendor invoice',
      'material receipt', 'goods receipt', 'grn', 'goods receipt note',
      'purchase requisition', 'pr number', 'indent', 'requisition',
      'procure to pay', 'p2p', 'vendor payment', 'supplier payment',
      'accounts payable', 'ap invoice', 'ap invoice processing',
      'three way matching', 'three way match', '2-way match', '3-way match',
    ],"""

with open('src/services/ingestion/ai/documentClassifier.ts', 'r') as f:
    content = f.read()

if 'procurement' in content and 'procure to pay' in content and 'p2p' in content:
    print('Already updated')
else:
    content = content.replace(
        """negativeKeywords: [
      'electricity bill', 'power bill', 'energy bill', 'utility bill',
      'consumption', 'units consumed', 'kwh', 'discom', 'consumer number',
      'meter number', 'billing period', 'current reading', 'previous reading',
      'contract demand', 'maximum demand', 'energy charges', 'demand charges',
      'electricity duty', 'fuel surcharge', 'tneb', 'mseb', 'bseb', 'dgvcl',
      'mgvcl', 'pgvcl', 'uppcl', 'hpseb', 'kseb', 'apdiscom', 'tsdiscom',
      'cesc', 'bescom', 'mescom', 'hescom', 'gvp', 'tpddl', 'byd', 'ndpl',
      'mahadiscom', 'torrent power', 'adani electricity',
      'freight', 'transport', 'logistics', 'shipment', 'lorry receipt',
      'consignment', 'waybill', 'transporter', 'consignor', 'consignee',
      'lorry receipt', 'lr number', 'consignment note', 'waybill',
      'goods receipt', 'gr number', 'transporter', 'vehicle number',
      'loading', 'unloading', 'freight charges', 'transport charges',
      'waste', 'hazardous waste', 'landfill', 'incineration', 'recycling',
      'hotel', 'hotel stay', 'room nights', 'air ticket', 'air fare',
      'boarding pass', 'flight', 'passenger', 'pnr', 'boarding pass',
      'hotel invoice', 'hotel bill', 'room charges', 'accommodation',
      'purchase invoice', 'purchase order', 'po number', 'vendor invoice',
      'supplier invoice', 'bill of supply', 'credit note', 'debit note',
      'item description', 'quantity', 'rate', 'amount', 'total',
      'terms of payment', 'delivery date', 'dispatch through',
    ],""",
    """negativeKeywords: [
      'electricity bill', 'power bill', 'energy bill', 'utility bill',
      'consumption', 'units consumed', 'kwh', 'discom', 'consumer number',
      'meter number', 'billing period', 'current reading', 'previous reading',
      'contract demand', 'maximum demand', 'energy charges', 'demand charges',
      'electricity duty', 'fuel surcharge', 'tneb', 'mseb', 'bseb', 'dgvcl',
      'mgvcl', 'pgvcl', 'uppcl', 'hpseb', 'kseb', 'apdiscom', 'tsdiscom',
      'cesc', 'bescom', 'mescom', 'hescom', 'gvp', 'tpddl', 'byd', 'ndpl',
      'mahadiscom', 'torrent power', 'adani electricity',
      'freight', 'transport', 'logistics', 'shipment', 'lorry receipt',
      'consignment', 'waybill', 'transporter', 'consignor', 'consignee',
      'lorry receipt', 'lr number', 'consignment note', 'waybill',
      'goods receipt', 'gr number', 'transporter', 'vehicle number',
      'loading', 'unloading', 'freight charges', 'transport charges',
      'waste', 'hazardous waste', 'landfill', 'incineration', 'recycling',
      'hotel', 'hotel stay', 'room nights', 'air ticket', 'air fare',
      'boarding pass', 'flight', 'passenger', 'pnr', 'boarding pass',
      'hotel invoice', 'hotel bill', 'room charges', 'accommodation',
      'purchase invoice', 'purchase order', 'po number', 'vendor invoice',
      'supplier invoice', 'bill of supply', 'credit note', 'debit note',
      'item description', 'quantity', 'rate', 'amount', 'total',
      'terms of payment', 'delivery date', 'dispatch through',
      'procurement', 'procurement invoice', 'supplier invoice', 'vendor invoice',
      'material receipt', 'goods receipt', 'grn', 'goods receipt note',
      'purchase requisition', 'pr number', 'indent', 'requisition',
      'procure to pay', 'p2p', 'vendor payment', 'supplier payment',
      'accounts payable', 'ap invoice', 'ap invoice processing',
      'three way matching', 'three way match', '2-way match', '3-way match',
    ],""")
    print('Replaced negativeKeywords')

with open('src/services/ingestion/ai/documentClassifier.ts', 'w') as f:
    f.write(content)

print('Done')
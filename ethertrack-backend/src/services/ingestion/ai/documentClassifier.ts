import {
  DocumentType,
  DocumentClassification,
  ExtractionStrategy,
  DocumentSource,
} from './types';

const DOCUMENT_TYPE_SIGNALS: Record<DocumentType, { keywords: string[]; patterns: RegExp[]; weight: number }> = {
  ELECTRICITY_BILL: {
    keywords: [
      'electricity bill', 'power bill', 'energy bill', 'utility bill',
      'consumption', 'units consumed', 'kwh', 'kwhr', 'kva', 'kvar',
      'discom', 'consumer number', 'meter number', 'billing period',
      'current reading', 'previous reading', 'contract demand', 'maximum demand',
      'energy charges', 'demand charges', 'electricity duty', 'fuel surcharge',
      'tneb', 'mseb', 'bseb', 'dgvcl', 'mgvcl', 'pgvcl', 'uppcl', 'hpseb',
      'kseb', 'apdiscom', 'tsdiscom', 'cesc', 'bescom', 'mescom', 'hescom',
      'gvp', 'tpddl', 'byd', 'ndpl', 'mahadiscom', 'torrent power', 'adani electricity',
    ],
    patterns: [
      /\b(?:consumer|consumer\s+(?:no|number|id))\b/i,
      /\b(?:meter|meter\s+(?:no|number|id))\b/i,
      /\b(?:billing|bill)\s+(?:period|month|cycle)\b/i,
      /\b(?:units?\s+consumed|consumption)\b/i,
      /\b(?:kwh|kva|kw|kvar|kva\s*h)\b/i,
      /\b(?:discom|distribution\s+company)\b/i,
    ],
    weight: 1.0,
  },
  FUEL_INVOICE: {
    keywords: [
      'diesel', 'petrol', 'gasoline', 'fuel', 'hsd', 'high speed diesel',
      'lpg', 'liquefied petroleum gas', 'cng', 'compressed natural gas',
      'png', 'piped natural gas', 'furnace oil', 'fuel oil', 'lshs',
      'low sulphur heavy stock', 'aviation turbine fuel', 'atf', 'jet fuel',
      'kerosene', 'sko', 'superior kerosene oil', 'biomass', 'briquettes',
      'bunker fuel', 'marine fuel', 'vlsfo', 'lsfo', 'mgo', 'ifo',
      'indian oil', 'bharat petroleum', 'hindustan petroleum', 'reliance',
      'essar', 'shell', 'bp', 'hpcl', 'bpcl', 'iocl',
    ],
    patterns: [
      /\b(?:quantity|qty|litres?|liters?|kl|mt|tonnes?)\b/i,
      /\b(?:density|calorific|gcv|ncv|specific\s+gravity)\b/i,
      /\b(?:rate|price)\s+(?:per|\/)\s*(?:litre|liter|kl|mt|kg)\b/i,
      /\b(?:hsd|ms|lpg|cng|png|furnace\s+oil)\b/i,
    ],
    weight: 1.0,
  },
  GST_INVOICE: {
    keywords: [
      'gst invoice', 'tax invoice', 'gstin', 'gst no', 'gst number',
      'cgst', 'sgst', 'igst', 'cess', 'hsn', 'sac', 'place of supply',
      'reverse charge', 'rcm', 'e-way bill', 'eway bill',
      'state code', 'state gst', 'central gst', 'integrated gst',
      'taxable value', 'tax amount', 'total invoice value',
    ],
    patterns: [
      /\b(?:gstin|gst\s+(?:in|no|number))\b/i,
      /\b(?:cgst|sgst|igst|cess)\b/i,
      /\b(?:hsn|sac)\s*(?:code)?\b/i,
      /\b(?:taxable\s+value|tax\s+amount)\b/i,
      /\b(?:e.?way\s+bill)\b/i,
      /\b(?:place\s+of\s+supply)\b/i,
    ],
    weight: 0.9,
  },
  PURCHASE_INVOICE: {
    keywords: [
      'purchase invoice', 'purchase order', 'po number', 'vendor invoice',
      'supplier invoice', 'bill of supply', 'credit note', 'debit note',
      'item description', 'quantity', 'rate', 'amount', 'total',
      'terms of payment', 'delivery date', 'dispatch through',
    ],
    patterns: [
      /\b(?:purchase\s+(?:invoice|order))\b/i,
      /\b(?:vendor|supplier)\s+(?:invoice|bill)\b/i,
      /\b(?:po\s+(?:no|number))\b/i,
      /\b(?:item\s+(?:description|name))\b/i,
    ],
    weight: 0.8,
  },
  TRANSPORT_DOCUMENT: {
    keywords: [
      'lorry receipt', 'lr number', 'consignment note', 'waybill',
      'goods receipt', 'gr number', 'transport document', 'freight bill',
      'transporter', 'vehicle number', 'from', 'to', 'origin', 'destination',
      'consignor', 'consignee', 'weight', 'packages', 'freight charges',
      'loading', 'unloading', 'delivery', 'dispatch',
    ],
    patterns: [
      /\b(?:lr\s+(?:no|number)|consignment\s+(?:no|number))\b/i,
      /\b(?:vehicle\s+(?:no|number|reg))\b/i,
      /\b(?:consignor|consignee)\b/i,
      /\b(?:freight|transport)\s+(?:charges|amount)\b/i,
    ],
    weight: 0.9,
  },
  FREIGHT_INVOICE: {
    keywords: [
      'freight invoice', 'transport invoice', 'logistics invoice',
      'shipping bill', 'bill of lading', 'air waybill', 'sea waybill',
      'freight forwarder', 'customs broker', 'import export', 'shipment',
      'container', 'teu', 'feu', 'lcl', 'fcl', 'weight', 'volume',
      'freight charges', 'handling charges', 'customs duty', 'insurance',
    ],
    patterns: [
      /\b(?:freight|logistics|shipping)\s+(?:invoice|bill|charges)\b/i,
      /\b(?:bill\s+of\s+lading|air\s+waybill)\b/i,
      /\b(?:container\s+(?:no|number))\b/i,
      /\b(?:import|export)\s+(?:shipment|documents)\b/i,
    ],
    weight: 0.9,
  },
  WASTE_MANIFEST: {
    keywords: [
      'waste manifest', 'hazardous waste', 'biomedical waste', 'e-waste',
      'plastic waste', 'construction waste', 'industrial waste',
      'waste generator', 'waste transporter', 'waste receiver',
      'manifest number', 'treatment facility', 'disposal facility',
      'landfill', 'incineration', 'recycling', 'recovery',
    ],
    patterns: [
      /\b(?:waste\s+manifest|hazardous\s+waste)\b/i,
      /\b(?:treatment|disposal)\s+facility\b/i,
      /\b(?:manifest\s+(?:no|number))\b/i,
    ],
    weight: 1.0,
  },
  WEIGHBRIDGE_SLIP: {
    keywords: [
      'weighbridge', 'weigh bridge', 'gross weight', 'tare weight', 'net weight',
      'vehicle number', 'driver name', 'material', 'product',
      'in time', 'out time', 'slip number', 'ticket number',
    ],
    patterns: [
      /\b(?:weighbridge|weigh\s+bridge)\b/i,
      /\b(?:gross|tare|net)\s+weight\b/i,
      /\b(?:slip|ticket)\s+(?:no|number)\b/i,
    ],
    weight: 1.0,
  },
  UTILITY_BILL: {
    keywords: [
      'water bill', 'gas bill', 'utility bill', 'municipal bill',
      'property tax', 'water consumption', 'sewage', 'drainage',
      'meter reading', 'billing cycle', 'due date',
    ],
    patterns: [
      /\b(?:water|gas|municipal)\s+(?:bill|charges)\b/i,
      /\b(?:meter\s+reading|consumption)\b/i,
    ],
    weight: 0.8,
  },
  PURCHASE_ORDER: {
    keywords: [
      'purchase order', 'po number', 'po date', 'buyer', 'seller',
      'delivery schedule', 'terms and conditions', 'warranty',
      'inspection', 'quality requirements',
    ],
    patterns: [
      /\b(?:purchase\s+order|po\s+(?:no|number|date))\b/i,
      /\b(?:delivery\s+(?:schedule|date))\b/i,
    ],
    weight: 0.8,
  },
  DELIVERY_CHALLAN: {
    keywords: [
      'delivery challan', 'challan number', 'dispatched', 'received',
      'goods dispatched', 'material dispatched', 'acknowledgement',
      'receiver signature', 'driver signature',
    ],
    patterns: [
      /\b(?:delivery\s+challan|challan\s+(?:no|number))\b/i,
      /\b(?:dispatched|received)\s+(?:by|on)\b/i,
    ],
    weight: 0.8,
  },
  ERP_EXPORT: {
    keywords: [
      'sap', 'oracle', 'tally', 'marg', 'busy', 'quickbooks',
      'zoho', 'freshbooks', 'xero', 'netsuite', 'dynamics',
      'erp', 'accounting software', 'export', 'data dump',
      'ledger', 'trial balance', 'journal', 'voucher',
    ],
    patterns: [
      /\b(?:sap|oracle|tally|marg|busy|zoho|quickbooks)\b/i,
      /\b(?:ledger|voucher|journal|trial\s+balance)\b/i,
    ],
    weight: 0.7,
  },
  ACCOUNTING_EXPORT: {
    keywords: [
      'chart of accounts', 'general ledger', 'sub-ledger',
      'accounts payable', 'accounts receivable', 'fixed assets',
      'depreciation', 'cost center', 'profit center',
    ],
    patterns: [
      /\b(?:chart\s+of\s+accounts|general\s+ledger)\b/i,
      /\b(?:accounts?\s+(?:payable|receivable))\b/i,
    ],
    weight: 0.7,
  },
  GENERAL_SPREADSHEET: {
    keywords: [],
    patterns: [],
    weight: 0.3,
  },
  GENERAL_DOCUMENT: {
    keywords: [],
    patterns: [],
    weight: 0.2,
  },
  UNKNOWN: {
    keywords: [],
    patterns: [],
    weight: 0.1,
  },
};

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[_\-\.\/\\\(\)\[\]\{\}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function calculateSignalScore(
  text: string,
  signals: { keywords: string[]; patterns: RegExp[]; weight: number }
): { score: number; detectedSignals: string[] } {
  const normalized = normalizeText(text);
  let score = 0;
  const detected: string[] = [];

  for (const keyword of signals.keywords) {
    if (normalized.includes(keyword.toLowerCase())) {
      score += signals.weight * 0.1;
      detected.push(`keyword:${keyword}`);
    }
  }

  for (const pattern of signals.patterns) {
    if (pattern.test(normalized)) {
      score += signals.weight * 0.15;
      detected.push(`pattern:${pattern.source}`);
    }
  }

  return { score: Math.min(1.0, score), detectedSignals: detected };
}

function detectExtractionStrategy(
  documentType: DocumentType,
  mimeType: string,
  hasText: boolean,
  hasTables: boolean,
  pageCount?: number
): ExtractionStrategy {
  if (mimeType === 'text/csv' || mimeType === 'application/vnd.ms-excel' ||
      mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
    return 'STRUCTURED_FILE';
  }

  if (documentType === 'ERP_EXPORT' || documentType === 'ACCOUNTING_EXPORT') {
    return 'STRUCTURED_FILE';
  }

  if (!hasText && (mimeType === 'application/pdf' || mimeType.startsWith('image/'))) {
    return 'OCR';
  }

  if (hasTables && hasText) {
    return 'HYBRID';
  }

  if (hasTables) {
    return 'TABLE';
  }

  if (hasText) {
    return 'TEXT';
  }

  return 'MULTIMODAL';
}

export function classifyDocument(
  textContent: string,
  mimeType: string,
  options: {
    hasText?: boolean;
    hasTables?: boolean;
    pageCount?: number;
    fileName?: string;
  } = {}
): DocumentClassification {
  const {
    hasText = textContent.length > 0,
    hasTables = false,
    pageCount,
    fileName = '',
  } = options;

  const fileNameNormalized = normalizeText(fileName);
  const combinedText = `${textContent} ${fileNameNormalized}`;

  const scores: { documentType: DocumentType; score: number; signals: string[] }[] = [];

  for (const [docType, signals] of Object.entries(DOCUMENT_TYPE_SIGNALS)) {
    const { score, detectedSignals } = calculateSignalScore(combinedText, signals);
    if (score > 0) {
      scores.push({ documentType: docType as DocumentType, score, signals: detectedSignals });
    }
  }

  scores.sort((a, b) => b.score - a.score);

  if (scores.length === 0 || scores[0].score < 0.15) {
    return {
      documentType: 'UNKNOWN',
      confidence: 0.1,
      alternativeTypes: [],
      reasoning: ['No strong signals detected for any document type'],
      detectedSignals: [],
      extractionStrategy: detectExtractionStrategy('UNKNOWN', mimeType, hasText, hasTables, pageCount),
    };
  }

  const primary = scores[0];
  const alternatives = scores.slice(1, 4).map(s => ({
    documentType: s.documentType,
    confidence: Math.round(s.score * 100) / 100,
  }));

  const confidence = Math.round(primary.score * 100) / 100;

  const reasoning: string[] = [];
  if (primary.signals.length > 0) {
    reasoning.push(`Detected ${primary.signals.length} signals for ${primary.documentType}`);
  }
  if (primary.score >= 0.8) {
    reasoning.push('High confidence classification');
  } else if (primary.score >= 0.5) {
    reasoning.push('Moderate confidence classification');
  } else {
    reasoning.push('Low confidence - ambiguous document type');
  }

  if (alternatives.length > 0) {
    reasoning.push(`Alternative types: ${alternatives.map(a => a.documentType).join(', ')}`);
  }

  return {
    documentType: primary.documentType,
    confidence,
    alternativeTypes: alternatives,
    reasoning,
    detectedSignals: primary.signals,
    extractionStrategy: detectExtractionStrategy(primary.documentType, mimeType, hasText, hasTables, pageCount),
  };
}

export function getDocumentTypeSignals(docType: DocumentType) {
  return DOCUMENT_TYPE_SIGNALS[docType] || { keywords: [], patterns: [], weight: 0 };
}

export function getAllDocumentTypes(): DocumentType[] {
  return Object.keys(DOCUMENT_TYPE_SIGNALS) as DocumentType[];
}

export function isCarbonRelevantDocument(docType: DocumentType): boolean {
  const carbonRelevant: DocumentType[] = [
    'ELECTRICITY_BILL',
    'FUEL_INVOICE',
    'GST_INVOICE',
    'PURCHASE_INVOICE',
    'TRANSPORT_DOCUMENT',
    'FREIGHT_INVOICE',
    'WASTE_MANIFEST',
    'WEIGHBRIDGE_SLIP',
    'UTILITY_BILL',
  ];
  return carbonRelevant.includes(docType);
}

export function getDefaultExtractionStrategy(docType: DocumentType, mimeType: string): ExtractionStrategy {
  if (mimeType === 'text/csv' || mimeType.includes('spreadsheet') || mimeType.includes('excel')) {
    return 'STRUCTURED_FILE';
  }
  if (docType === 'ERP_EXPORT' || docType === 'ACCOUNTING_EXPORT') {
    return 'STRUCTURED_FILE';
  }
  if (['ELECTRICITY_BILL', 'FUEL_INVOICE', 'GST_INVOICE', 'PURCHASE_INVOICE'].includes(docType)) {
    return 'HYBRID';
  }
  if (['WEIGHBRIDGE_SLIP', 'WASTE_MANIFEST'].includes(docType)) {
    return 'OCR';
  }
  return 'TEXT';
}
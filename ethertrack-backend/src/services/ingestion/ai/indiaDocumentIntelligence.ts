import { AIExtractionContext, DocumentType } from './types';

const DISCOMS: Record<string, { code: string; name: string; state: string; consumerNumberPattern?: RegExp }> = {
  'tneb': { code: 'TNEB', name: 'Tamil Nadu Electricity Board', state: 'Tamil Nadu', consumerNumberPattern: /^[0-9]{10,12}$/ },
  'mseb': { code: 'MSEB', name: 'Maharashtra State Electricity Board', state: 'Maharashtra', consumerNumberPattern: /^[0-9]{10,12}$/ },
  'bseb': { code: 'BSEB', name: 'Bihar State Electricity Board', state: 'Bihar' },
  'dgvcl': { code: 'DGVCL', name: 'Dakshin Gujarat Vij Company Ltd', state: 'Gujarat' },
  'mgvcl': { code: 'MGVCL', name: 'Madhya Gujarat Vij Company Ltd', state: 'Gujarat' },
  'pgvcl': { code: 'PGVCL', name: 'Paschim Gujarat Vij Company Ltd', state: 'Gujarat' },
  'uppcl': { code: 'UPPCL', name: 'Uttar Pradesh Power Corporation Ltd', state: 'Uttar Pradesh' },
  'hpseb': { code: 'HPSEB', name: 'Himachal Pradesh State Electricity Board', state: 'Himachal Pradesh' },
  'kseb': { code: 'KSEB', name: 'Kerala State Electricity Board', state: 'Kerala' },
  'apdiscom': { code: 'APDISCOM', name: 'Andhra Pradesh Distribution Companies', state: 'Andhra Pradesh' },
  'tsdiscom': { code: 'TSDISCOM', name: 'Telangana State Distribution Companies', state: 'Telangana' },
  'cesc': { code: 'CESC', name: 'Calcutta Electric Supply Corporation', state: 'West Bengal' },
  'bescom': { code: 'BESCOM', name: 'Bangalore Electricity Supply Company', state: 'Karnataka' },
  'mescom': { code: 'MESCOM', name: 'Mangalore Electricity Supply Company', state: 'Karnataka' },
  'hescom': { code: 'HESCOM', name: 'Hubli Electricity Supply Company', state: 'Karnataka' },
  'gvp': { code: 'GVP', name: 'Gujarat Urja Vikas Nigam', state: 'Gujarat' },
  'tpddl': { code: 'TPDDL', name: 'Tata Power Delhi Distribution Ltd', state: 'Delhi' },
  'byd': { code: 'BYD', name: 'BSES Yamuna Power Ltd', state: 'Delhi' },
  'ndpl': { code: 'NDPL', name: 'North Delhi Power Ltd', state: 'Delhi' },
  'mahadiscom': { code: 'MAHADISCOM', name: 'Maharashtra State Electricity Distribution Co', state: 'Maharashtra' },
  'torrent': { code: 'TORRENT', name: 'Torrent Power', state: 'Gujarat/Maharashtra/UP' },
  'adani electricity': { code: 'ADANI', name: 'Adani Electricity Mumbai Ltd', state: 'Maharashtra' },
  'tata power': { code: 'TATA_POWER', name: 'Tata Power', state: 'Maharashtra/Delhi' },
};

const FUEL_SUPPLIERS: Record<string, { code: string; name: string; fuelTypes: string[] }> = {
  'iocl': { code: 'IOCL', name: 'Indian Oil Corporation Ltd', fuelTypes: ['diesel', 'petrol', 'lpg', 'cng', 'png', 'atf', 'lubricants'] },
  'indian oil corporation': { code: 'IOCL', name: 'Indian Oil Corporation Ltd', fuelTypes: ['diesel', 'petrol', 'lpg', 'cng', 'png', 'atf', 'lubricants'] },
  'indian oil': { code: 'IOCL', name: 'Indian Oil Corporation Ltd', fuelTypes: ['diesel', 'petrol', 'lpg', 'cng', 'png', 'atf', 'lubricants'] },
  'bpcl': { code: 'BPCL', name: 'Bharat Petroleum Corporation Ltd', fuelTypes: ['diesel', 'petrol', 'lpg', 'cng', 'png', 'atf', 'lubricants'] },
  'hpcl': { code: 'HPCL', name: 'Hindustan Petroleum Corporation Ltd', fuelTypes: ['diesel', 'petrol', 'lpg', 'cng', 'png', 'atf', 'lubricants'] },
  'reliance': { code: 'RELIANCE', name: 'Reliance Industries Ltd', fuelTypes: ['diesel', 'petrol', 'cng', 'png', 'atf', 'lubricants', 'jet fuel'] },
  'essar': { code: 'ESSAR', name: 'Essar Oil (Nayara Energy)', fuelTypes: ['diesel', 'petrol', 'lpg', 'cng', 'atf'] },
  'shell': { code: 'SHELL', name: 'Shell India', fuelTypes: ['diesel', 'petrol', 'lpg', 'cng', 'lubricants', 'atf'] },
  'ongc': { code: 'ONGC', name: 'Oil and Natural Gas Corporation', fuelTypes: ['cng', 'png', 'natural gas', 'crude oil'] },
  'gail': { code: 'GAIL', name: 'GAIL (India) Ltd', fuelTypes: ['cng', 'png', 'natural gas', 'lng'] },
  'gujarat gas': { code: 'GUJARAT_GAS', name: 'Gujarat Gas Ltd', fuelTypes: ['cng', 'png'] },
  'mahanagar gas': { code: 'MAHANAGAR_GAS', name: 'Mahanagar Gas Ltd', fuelTypes: ['cng', 'png'] },
  'indraprastha gas': { code: 'IGL', name: 'Indraprastha Gas Ltd', fuelTypes: ['cng', 'png'] },
  'adani gas': { code: 'ADANI_GAS', name: 'Adani Total Gas Ltd', fuelTypes: ['cng', 'png'] },
  'tata power': { code: 'TATA_POWER', name: 'Tata Power', fuelTypes: ['electricity', 'solar', 'wind'] },
};

const GST_STATE_CODES: Record<string, string> = {
  '01': 'Jammu & Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh',
  '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan',
  '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim', '12': 'Arunachal Pradesh',
  '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya',
  '18': 'Assam', '19': 'West Bengal', '20': 'Jharkhand', '21': 'Odisha',
  '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat', '25': 'Daman & Diu',
  '26': 'Dadra & Nagar Haveli', '27': 'Maharashtra', '28': 'Andhra Pradesh (old)',
  '29': 'Karnataka', '30': 'Goa', '31': 'Lakshadweep', '32': 'Kerala',
  '33': 'Tamil Nadu', '34': 'Puducherry', '35': 'Andaman & Nicobar',
  '36': 'Telangana', '37': 'Andhra Pradesh (new)', '38': 'Ladakh',
  '97': 'Other Territory', '98': 'Center Jurisdiction',
};

const HSN_CODES: Record<string, string> = {
  '2710': 'Petroleum oils and oils obtained from bituminous minerals',
  '271012': 'Light oils and preparations (Petrol/Motor Spirit)',
  '271019': 'Other petroleum oils (Diesel/HSD/Fuel Oil)',
  '2711': 'Petroleum gases and other gaseous hydrocarbons',
  '271111': 'Natural gas (LNG)',
  '271112': 'Propane (LPG)',
  '271113': 'Butanes (LPG)',
  '271114': 'Ethylene, propylene, butylene, butadiene',
  '271119': 'Other petroleum gases (CNG)',
  '271121': 'Natural gas in gaseous state',
  '271129': 'Other gaseous hydrocarbons (CNG/PNG)',
  '2701': 'Coal; briquettes, ovoids and similar solid fuels manufactured from coal',
  '270111': 'Anthracite',
  '270112': 'Bituminous coal',
  '270119': 'Other coal',
  '2702': 'Lignite',
  '2703': 'Peat',
  '2704': 'Coke and semi-coke of coal, of lignite or of peat',
  '2709': 'Petroleum oils and oils obtained from bituminous minerals, crude',
  '2712': 'Petroleum jelly; paraffin wax, micro-crystalline petroleum wax',
  '2713': 'Petroleum coke, petroleum bitumen and other residues',
  '2714': 'Bitumen and asphalt, natural; bituminous or oil shale and tar sands',
  '2715': 'Bituminous mixtures based on natural asphalt, on natural bitumen, on petroleum bitumen, on mineral tar or on mineral tar pitch',
  '2804': 'Hydrogen, rare gases and other non-metals',
  '280410': 'Hydrogen',
  '280421': 'Argon',
  '280429': 'Other rare gases',
  '280430': 'Nitrogen',
  '280440': 'Oxygen',
  '281122': 'Silicon dioxide',
  '2818': 'Artificial corundum, whether or not chemically defined; aluminium oxide; aluminium hydroxide',
  '281820': 'Aluminium oxide, other than artificial corundum',
  '281830': 'Aluminium hydroxide',
  '3102': 'Mineral or chemical fertilizers, nitrogenous',
  '3103': 'Mineral or chemical fertilizers, phosphatic',
  '3104': 'Mineral or chemical fertilizers, potassic',
  '3105': 'Mineral or chemical fertilizers containing two or three of the fertilizing elements nitrogen, phosphorus and potassium',
  '3802': 'Activated carbon; activated natural mineral products; animal black',
  '380210': 'Activated carbon',
  '380290': 'Other activated natural mineral products',
  '38021010': 'Activated carbon for industrial use',
  '38029010': 'Activated natural mineral products for industrial use',
  '38029020': 'Animal black for industrial use',
  '3824': 'Prepared binders for foundry moulds or cores; chemical products and preparations of the chemical or allied industries',
  '382490': 'Other chemical products and preparations',
  '38249010': 'Other chemical products for industrial use',
  '3901': 'Polymers of ethylene, in primary forms',
  '3902': 'Polymers of propylene or of other olefins, in primary forms',
  '3903': 'Polymers of styrene, in primary forms',
  '3904': 'Polymers of vinyl chloride or of other halogenated olefins, in primary forms',
  '3905': 'Polymers of vinyl acetate or of other vinyl esters, in primary forms; polymers of other vinyl polymers, in primary forms',
  '3906': 'Acrylic polymers in primary forms',
  '3907': 'Polyacetals, other polyethers and epoxide resins, in primary forms; polycarbonates, alkyd resins, polyallyl esters and other polyesters, in primary forms',
  '390710': 'Polyacetals',
  '390720': 'Other polyethers',
  '390730': 'Epoxide resins',
  '390740': 'Polycarbonates',
  '390750': 'Alkyd resins',
  '390760': 'Poly(ethylene terephthalate)',
  '390791': 'Unsaturated polyesters',
  '390799': 'Other polyesters',
  '3908': 'Polyamides in primary forms',
  '3909': 'Amino-resins, phenolic resins and polyurethanes, in primary forms',
  '3910': 'Silicones in primary forms',
  '3911': 'Petroleum resins, coumarone-indene resins, polyterpenes, polysulphides, polysulphones and other polymers, in primary forms',
  '3912': 'Cellulose and its chemical derivatives, in primary forms',
  '3913': 'Natural polymers (for example, alginic acid) and modified natural polymers (for example, hardened proteins), in primary forms',
  '3914': 'Ion-exchangers based on polymers of headings 3901 to 3913, in primary forms',
  '3915': 'Waste, parings and scrap, of plastics',
  '3916': 'Monofilament of which any cross-sectional dimension exceeds 1 mm, rods, sticks and profile shapes, whether or not surface-worked, of plastics',
  '3917': 'Tubes, pipes and hoses, and fittings therefor, of plastics',
  '3918': 'Floor coverings of plastics, whether or not self-adhesive, in rolls or in the form of tiles; wall or ceiling coverings of plastics',
  '3919': 'Self-adhesive plates, sheets, film, foil, tape, strip and other flat shapes, of plastics, whether or not in rolls',
  '3920': 'Other plates, sheets, film, foil and strip, of plastics, non-cellular and not reinforced, laminated, supported or similarly combined with other materials',
  '3921': 'Other plates, sheets, film, foil and strip, of plastics, cellular, reinforced, laminated, supported or similarly combined with other materials',
  '3922': 'Baths, shower-baths, sinks, wash-basins, bidets, lavatory pans, seats and covers, flushing cisterns and similar sanitary ware, of plastics',
  '3923': 'Articles for the conveyance or packing of goods, of plastics; stoppers, lids, caps and other closures, of plastics',
  '3924': 'Tableware, kitchenware, other household articles and toilet articles, of plastics',
  '3925': 'Builders\' ware of plastics, not elsewhere specified or included',
  '3926': 'Other articles of plastics and articles of other materials of headings 3901 to 3914',
  '3927': 'Other articles of plastics and articles of other materials of headings 3901 to 3914',
  '4002': 'Synthetic rubber and factice derived from oils, in primary forms or in plates, sheets or strip; mixtures of any product of heading 4001 with any product of this heading, in primary forms or in plates, sheets or strip',
  '400210': 'Styrene-butadiene rubber (SBR); carboxylated styrene-butadiene rubber (XSBR)',
  '400220': 'Butadiene rubber (BR)',
  '400230': 'Isobutene-isoprene (butyl) rubber (IIR); halo-isobutene-isoprene rubber (CIIR or BIIR)',
  '400240': 'Chloroprene (chlorobutadiene) rubber (CR)',
  '400241': 'Latex',
  '400249': 'Other',
  '400250': 'Acrylonitrile-butadiene rubber (NBR)',
  '400260': 'Isoprene rubber (IR)',
  '400270': 'Ethylene-propylene-non-conjugated diene rubber (EPDM)',
  '400280': 'Mixtures of any product of heading 4001 with any product of heading 4002',
  '400291': 'Latex',
  '400299': 'Other',
  '4003': 'Reclaimed rubber in primary forms or in plates, sheets or strip',
  '4004': 'Waste, parings and scrap of rubber (other than hard rubber) and powders and granules obtained therefrom',
  '4005': 'Compounded rubber, unvulcanised, in primary forms or in plates, sheets or strip',
  '4006': 'Other forms (for example, rods, tubes and profile shapes) and articles (for example, discs and rings), of unvulcanised rubber',
  '4007': 'Vulcanised rubber thread and cord',
  '4008': 'Plates, sheets, strip, rods and profile shapes, of vulcanised rubber other than hard rubber',
  '4009': 'Tubes, pipes and hoses, of vulcanised rubber other than hard rubber, with or without their fittings',
  '4010': 'Conveyor or transmission belts or belting, of vulcanised rubber',
  '4011': 'New pneumatic tyres, of rubber',
  '4012': 'Retreaded or used pneumatic tyres, of rubber',
  '4013': 'Inner tubes, of rubber',
  '4014': 'Hygienic or pharmaceutical articles (including teats), of vulcanised rubber other than hard rubber',
  '4015': 'Articles of apparel and clothing accessories (including gloves, mittens and mitts), of vulcanised rubber other than hard rubber',
  '4016': 'Other articles of vulcanised rubber other than hard rubber',
  '4017': 'Hard rubber (for example, ebonite) in all forms, including waste and scrap',
};

const SAC_CODES: Record<string, string> = {
  '9954': 'Construction services',
  '995411': 'Construction services of single-dwelling residential buildings',
  '995412': 'Construction services of multi-dwelling residential buildings',
  '995413': 'Construction services of non-residential buildings',
  '995421': 'Construction services of highways, streets and roads',
  '995422': 'Construction services of bridges and tunnels',
  '995423': 'Construction services of railways and subways',
  '995424': 'Construction services of harbours and waterways',
  '995425': 'Construction services of pipelines and communication lines',
  '995426': 'Construction services of power plants and power lines',
  '995427': 'Construction services of other utility projects',
  '995431': 'Site preparation services',
  '995432': 'Excavation and earthmoving services',
  '995433': 'Foundation services',
  '995434': 'Piling services',
  '995435': 'Construction scaffolding services',
  '995441': 'Building completion and finishing services',
  '995442': 'Electrical installation services',
  '995443': 'Plumbing, heating and air-conditioning installation services',
  '995444': 'Other building installation services',
  '995451': 'Building repair and maintenance services',
  '995452': 'Construction demolition services',
  '995453': 'Other construction services',
  '9955': 'Rental services of real estate',
  '995511': 'Rental services of residential property',
  '995512': 'Rental services of non-residential property',
  '995521': 'Rental services of land',
  '9956': 'Architectural and engineering services',
  '995611': 'Architectural services',
  '995612': 'Engineering services',
  '995613': 'Integrated engineering services',
  '995614': 'Urban planning and landscape design services',
  '995615': 'Other architectural and engineering services',
  '9961': 'Transport services',
  '996111': 'Passenger railway transport services',
  '996112': 'Freight railway transport services',
  '996121': 'Passenger road transport services',
  '996122': 'Freight road transport services',
  '996131': 'Passenger water transport services',
  '996132': 'Freight water transport services',
  '996141': 'Passenger air transport services',
  '996142': 'Freight air transport services',
  '996151': 'Pipeline transport services',
  '996152': 'Other transport services',
  '9962': 'Warehousing and storage services',
  '996211': 'Warehousing services',
  '996212': 'Storage services',
  '9963': 'Support services for transport',
  '996311': 'Cargo handling services',
  '996312': 'Storage and warehousing services (transport)',
  '996313': 'Other supporting transport services',
  '9964': 'Postal and courier services',
  '996411': 'Postal services',
  '996412': 'Courier services',
  '9965': 'Travel agency, tour operator and reservation services',
  '996511': 'Travel agency services',
  '996512': 'Tour operator services',
  '996513': 'Reservation services',
  '9966': 'Waste management services, remediation services and other environmental protection services',
  '996611': 'Waste collection services',
  '996612': 'Waste treatment and disposal services',
  '996613': 'Remediation services',
  '996614': 'Other environmental protection services',
  '9967': 'Support services for agriculture, forestry, fishing and hunting',
  '996711': 'Support services for agriculture',
  '996712': 'Support services for forestry',
  '996713': 'Support services for fishing and hunting',
  '9968': 'Support services for mining',
  '996811': 'Support services for oil and gas extraction',
  '996812': 'Support services for mining of minerals',
  '996813': 'Other support services for mining',
  '9969': 'Other support services',
  '996911': 'Other support services',
  '9971': 'Financial services, except insurance and pension funding',
  '997111': 'Central banking services',
  '997112': 'Deposit taking services',
  '997113': 'Credit granting services',
  '997114': 'Financial leasing services',
  '997115': 'Other financial services',
  '997121': 'Investment banking services',
  '997122': 'Securities dealing services',
  '997123': 'Portfolio management services',
  '997124': 'Trust and custody services',
  '997125': 'Other financial services',
  '9972': 'Insurance and pension funding services, except compulsory social security',
  '997211': 'Life insurance services',
  '997212': 'Non-life insurance services',
  '997213': 'Reinsurance services',
  '997214': 'Pension funding services',
  '997215': 'Other insurance and pension funding services',
  '9973': 'Services auxiliary to financial services',
  '997311': 'Payment processing services',
  '997312': 'Other services auxiliary to financial services',
  '9974': 'Holding company services',
  '997411': 'Holding company services',
  '9981': 'Legal services',
  '998111': 'Legal advisory and representation services',
  '998112': 'Legal documentation and certification services',
  '998113': 'Other legal services',
  '9982': 'Accounting, auditing and bookkeeping services',
  '998211': 'Accounting and bookkeeping services',
  '998212': 'Auditing services',
  '998213': 'Tax consultancy and preparation services',
  '998214': 'Insolvency and receivership services',
  '998215': 'Other accounting, auditing and bookkeeping services',
  '9983': 'Tax consultancy and preparation services',
  '998311': 'Tax consultancy services',
  '998312': 'Tax preparation services',
  '998313': 'Other tax consultancy and preparation services',
  '9984': 'Insolvency and receivership services',
  '998411': 'Insolvency services',
  '998412': 'Receivership services',
  '998413': 'Other insolvency and receivership services',
  '9985': 'Management consulting and management services',
  '998511': 'Management consulting services',
  '998512': 'Management services',
  '998513': 'Business consulting services',
  '998514': 'Other management consulting and management services',
  '9986': 'Business support services',
  '998611': 'Office administrative services',
  '998612': 'Business support services',
  '998613': 'Other business support services',
  '9987': 'Services provided by employers to their employees',
  '998711': 'Pension fund management services',
  '998712': 'Employee benefit services',
  '998713': 'Other services provided by employers to their employees',
  '9988': 'Services provided by households and domestic staff',
  '998811': 'Domestic services',
  '998812': 'Child care services',
  '998813': 'Other services provided by households and domestic staff',
  '9989': 'Other services not elsewhere classified',
  '998911': 'Other services not elsewhere classified',
  '9991': 'Public administration services',
  '999111': 'Public administration services',
  '9992': 'Services provided by government to households',
  '999211': 'Services provided by government to households',
  '9993': 'Services provided by households',
  '999311': 'Services provided by households',
  '9994': 'Services provided by extraterritorial organizations and bodies',
  '999411': 'Services provided by extraterritorial organizations and bodies',
};

const ELECTRICITY_BILL_PATTERNS = {
  consumerNumber: /\b(?:consumer|consumer\s+(?:no|number|id))\s*[:\-]?\s*([A-Z0-9]{8,15})\b/i,
  meterNumber: /\b(?:meter|meter\s+(?:no|number|id))\s*[:\-]?\s*([A-Z0-9]{8,15})\b/i,
  billingPeriod: /\b(?:billing|bill)\s+(?:period|month|cycle)\s*[:\-]?\s*([A-Za-z]+\s+\d{4}|\d{1,2}\/\d{4}|\d{4}\-\d{2})\b/i,
  currentReading: /\b(?:current|present)\s+(?:reading|meter)\s*[:\-]?\s*([\d,]+\.?\d*)\b/i,
  previousReading: /\b(?:previous|last)\s+(?:reading|meter)\s*[:\-]?\s*([\d,]+\.?\d*)\b/i,
  consumption: /\b(?:units?\s+consumed|consumption|units?)\s*[:\-]?\s*([\d,]+\.?\d*)\b/i,
  contractDemand: /\b(?:contract\s+demand|sanctioned\s+load|connected\s+load)\s*[:\-]?\s*([\d,]+\.?\d*)\s*(?:kw|kva|hp)\b/i,
  maximumDemand: /\b(?:maximum\s+demand|recorded\s+demand|peak\s+demand)\s*[:\-]?\s*([\d,]+\.?\d*)\s*(?:kw|kva)\b/i,
  energyCharges: /\b(?:energy\s+charges|energy\s+charge)\s*[:\-]?\s*(?:rs\.?|₹)?\s*([\d,]+\.?\d*)\b/i,
  demandCharges: /\b(?:demand\s+charges|demand\s+charge)\s*[:\-]?\s*(?:rs\.?|₹)?\s*([\d,]+\.?\d*)\b/i,
  electricityDuty: /\b(?:electricity\s+duty|ed)\s*[:\-]?\s*(?:rs\.?|₹)?\s*([\d,]+\.?\d*)\b/i,
  fuelSurcharge: /\b(?:fuel\s+surcharge|fsa|fuel\s+cost\s+adjustment|fca)\s*[:\-]?\s*(?:rs\.?|₹)?\s*([\d,]+\.?\d*)\b/i,
  totalAmount: /\b(?:total\s+amount|amount\s+payable|net\s+amount|grand\s+total)\s*[:\-]?\s*(?:rs\.?|₹)?\s*([\d,]+\.?\d*)\b/i,
  kva: /\b(?:contract\s+demand|sanctioned\s+load|connected\s+load)\s*[:\-]?\s*([\d,]+\.?\d*)\s*(?:kva|kw)\b/i,
};

const GST_INVOICE_PATTERNS = {
  gstin: /\b([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1})\b/,
  invoiceNumber: /\b(?:invoice|bill)\s+(?:no|number)\s*[:\-]?\s*([A-Z0-9\-\/]{5,20})\b/i,
  invoiceDate: /\b(?:invoice|bill)\s+(?:date|dt)\s*[:\-]?\s*(\d{2}[\/\-]\d{2}[\/\-]\d{4})\b/i,
  placeOfSupply: /\b(?:place\s+of\s+supply|pos)\s*[:\-]?\s*([A-Za-z\s]+)\b/i,
  hsnCode: /\b(?:hsn|sac)\s+(?:code)?\s*[:\-]?\s*([0-9]{4,8})\b/i,
  taxableValue: /\b(?:taxable\s+value|assessable\s+value)\s*[:\-]?\s*(?:rs\.?|₹)?\s*([\d,]+\.?\d*)\b/i,
  cgst: /\b(?:cgst|central\s+gst)\s*[:\-]?\s*(?:rs\.?|₹)?\s*([\d,]+\.?\d*)\b/i,
  sgst: /\b(?:sgst|state\s+gst)\s*[:\-]?\s*(?:rs\.?|₹)?\s*([\d,]+\.?\d*)\b/i,
  igst: /\b(?:igst|integrated\s+gst)\s*[:\-]?\s*(?:rs\.?|₹)?\s*([\d,]+\.?\d*)\b/i,
  cess: /\b(?:cess)\s*[:\-]?\s*(?:rs\.?|₹)?\s*([\d,]+\.?\d*)\b/i,
  totalTax: /\b(?:total\s+(?:tax|gst))\s*[:\-]?\s*(?:rs\.?|₹)?\s*([\d,]+\.?\d*)\b/i,
  totalAmount: /\b(?:total\s+amount|amount\s+payable|grand\s+total|invoice\s+value)\s*[:\-]?\s*(?:rs\.?|₹)?\s*([\d,]+\.?\d*)\b/i,
  reverseCharge: /\b(?:reverse\s+charge|rcm)\b/i,
  ewayBill: /\b(?:e.?way\s+bill|eway\s+bill)\s*[:\-]?\s*([A-Z0-9]{12,15})\b/i,
};

const FUEL_INVOICE_PATTERNS = {
  productName: /\b(?:product|item|description)\s*[:\-]?\s*([A-Za-z\s]+(?:diesel|petrol|hsd|lpg|cng|png|fuel|oil|gas))\b/i,
  quantity: /\b(?:quantity|qty|litres?|kl|mt|kg)\s*[:\-]?\s*([\d,]+\.?\d*)\b/i,
  unit: /\b(?:unit|uom)\s*[:\-]?\s*(l|kl|ml|kg|t|mt|scm|nm3|m3)\b/i,
  rate: /\b(?:rate|price)\s+(?:per|\/)\s*(?:litre|liter|kl|kg|mt|scm|nm3)\s*[:\-]?\s*(?:rs\.?|Rs\.?|INR)?\s*([\d,]+\.?\d*)\b/i,
  amount: /\b(?:amount|value|total)\s*[:\-]?\s*(?:rs\.?|Rs\.?|INR)?\s*([\d,]+\.?\d*)\b/i,
  density: /\b(?:density|sp\.?\s*gr|specific\s+gravity)\s*[:\-]?\s*([\d.]+)\b/i,
  calorificValue: /\b(?:calorific|gcv|ncv|gross\s+calorific|net\s+calorific)\s*[:\-]?\s*([\d,]+\.?\d*)\b/i,
  invoiceNumber: /\b(?:invoice|bill|challan)\s+(?:no|number)\s*[:\-]?\s*([A-Z0-9\-\/]{5,20})\b/i,
  invoiceDate: /\b(?:invoice|bill|challan)\s+(?:date|dt)\s*[:\-]?\s*(\d{2}[\/\-]\d{2}[\/\-]\d{4})\b/i,
  supplierGstin: /\b(?:supplier|vendor)\s+gstin\s*[:\-]?\s*([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1})\b/i,
  vehicleNumber: /\b(?:vehicle|truck|lorry)\s+(?:no|number)\s*[:\-]?\s*([A-Z]{2}[0-9]{2}[A-Z]{1,2}[0-9]{4})\b/i,
};

function parseIndianNumber(str: string): number | null {
  if (!str) return null;
  const cleaned = str.replace(/[,\s]/g, '');
  const num = parseFloat(cleaned);
  return isNaN(num) ? null : num;
}

function parseDate(str: string): string | null {
  const formats = [
    /^(\d{2})[\/\-](\d{2})[\/\-](\d{4})$/,
    /^(\d{4})[\/\-](\d{2})[\/\-](\d{2})$/,
    /^(\d{2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{4})$/i,
  ];

  for (const fmt of formats) {
    const match = str.match(fmt);
    if (match) {
      if (fmt.source.includes('jan|feb')) {
        const day = parseInt(match[1], 10);
        const monthStr = match[2].toLowerCase().substring(0, 3);
        const year = parseInt(match[3], 10);
        const months = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
        const month = months[monthStr as keyof typeof months];
        if (month && day >= 1 && day <= 31) {
          return `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
        }
      } else {
        const day = parseInt(match[1], 10);
        const month = parseInt(match[2], 10);
        const year = parseInt(match[3], 10);
        if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
          return `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
        }
      }
    }
  }
  return null;
}

export function extractIndiaSpecificFields(
  text: string,
  documentType: import('./types').DocumentType
): Record<string, { value: unknown; confidence: number; source: string }> {
  const fields: Record<string, { value: unknown; confidence: number; source: string }> = {};
  const normalized = text.toLowerCase();

  // Common patterns
  const gstinMatch = text.match(/\b([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1})\b/);
  if (gstinMatch) {
    const gstin = gstinMatch[1];
    const stateCode = gstin.substring(0, 2);
    fields.gstin = { value: gstin, confidence: 0.95, source: 'GSTIN pattern' };
    fields.gstStateCode = { value: stateCode, confidence: 0.9, source: 'GSTIN state code' };
    fields.gstState = { value: GST_STATE_CODES[stateCode] || 'Unknown', confidence: 0.85, source: 'GST state mapping' };
  }

  const panMatch = text.match(/\b([A-Z]{5}[0-9]{4}[A-Z]{1})\b/);
  if (panMatch) {
    fields.pan = { value: panMatch[1], confidence: 0.9, source: 'PAN pattern' };
  }

  // Discom detection
  for (const [key, discom] of Object.entries(DISCOMS)) {
    if (normalized.includes(key)) {
      fields.discom = { value: discom.code, confidence: 0.9, source: `DISCOM keyword: ${key}` };
      fields.discomName = { value: discom.name, confidence: 0.85, source: 'DISCOM mapping' };
      fields.discomState = { value: discom.state, confidence: 0.9, source: 'DISCOM state mapping' };
      break;
    }
  }

  // Fuel supplier detection
  for (const [key, supplier] of Object.entries(FUEL_SUPPLIERS)) {
    if (normalized.includes(key)) {
      fields.fuelSupplier = { value: supplier.code, confidence: 0.9, source: `Supplier keyword: ${key}` };
      fields.fuelSupplierName = { value: supplier.name, confidence: 0.85, source: 'Supplier mapping' };
      fields.fuelTypesAvailable = { value: supplier.fuelTypes, confidence: 0.8, source: 'Supplier fuel type mapping' };
      break;
    }
  }

  // Document-type specific extraction
  if (documentType === 'ELECTRICITY_BILL') {
    extractElectricityBillFields(text, fields);
  } else if (documentType === 'GST_INVOICE') {
    extractGSTInvoiceFields(text, fields);
  } else if (documentType === 'FUEL_INVOICE') {
    extractFuelInvoiceFields(text, fields);
  }

  // HSN/SAC codes
  for (const [code, desc] of Object.entries(HSN_CODES)) {
    const pattern = new RegExp(`\\b(?:hsn|sac)\\s*(?:code)?\\s*[:\-]?\\s*${code}\\b`, 'i');
    if (pattern.test(text)) {
      fields.hsnCode = { value: code, confidence: 0.9, source: `HSN code: ${code}` };
      fields.hsnDescription = { value: desc, confidence: 0.8, source: 'HSN description mapping' };
      break;
    }
  }

  for (const [code, desc] of Object.entries(SAC_CODES)) {
    const pattern = new RegExp(`\\b(?:hsn|sac)\\s*(?:code)?\\s*[:\-]?\\s*${code}\\b`, 'i');
    if (pattern.test(text)) {
      fields.sacCode = { value: code, confidence: 0.9, source: `SAC code: ${code}` };
      fields.sacDescription = { value: desc, confidence: 0.8, source: 'SAC description mapping' };
      break;
    }
  }

  return fields;
}

function extractElectricityBillFields(text: string, fields: Record<string, { value: unknown; confidence: number; source: string }>) {
  for (const [field, pattern] of Object.entries(ELECTRICITY_BILL_PATTERNS)) {
    const match = text.match(pattern);
    if (match && match[1]) {
      let value: unknown = match[1].trim();
      let confidence = 0.85;

      // Parse numeric values
      if (['currentReading', 'previousReading', 'consumption', 'contractDemand', 'maximumDemand', 'energyCharges', 'demandCharges', 'electricityDuty', 'fuelSurcharge', 'totalAmount'].includes(field)) {
        value = parseIndianNumber(match[1]);
      }

      if (field === 'billingPeriod') {
        value = parseDate(match[1]) || match[1];
      }

      if (field === 'kva' || field === 'contractDemand') {
        const numMatch = match[1].match(/([\d,]+\.?\d*)/);
        if (numMatch) value = parseIndianNumber(numMatch[1]);
      }

      fields[field] = { value, confidence, source: `Electricity bill pattern: ${field}` };
    }
  }

  // Calculate derived fields
  if (fields.currentReading && fields.previousReading) {
    const current = fields.currentReading.value as number;
    const previous = fields.previousReading.value as number;
    if (current !== null && previous !== null && current >= previous) {
      fields.derivedConsumption = { value: current - previous, confidence: 0.9, source: 'Derived from current - previous reading' };
    }
  }
}

function extractGSTInvoiceFields(text: string, fields: Record<string, { value: unknown; confidence: number; source: string }>) {
  for (const [field, pattern] of Object.entries(GST_INVOICE_PATTERNS)) {
    const match = text.match(pattern);
    if (match && match[1]) {
      let value: unknown = match[1].trim();
      let confidence = 0.85;

      if (['taxableValue', 'cgst', 'sgst', 'igst', 'cess', 'totalTax', 'totalAmount'].includes(field)) {
        value = parseIndianNumber(match[1]);
      }

      if (field === 'invoiceDate') {
        value = parseDate(match[1]) || match[1];
      }

      if (field === 'hsnCode') {
        const code = match[1];
        value = code;
        fields.hsnDescription = { value: HSN_CODES[code] || 'Unknown', confidence: 0.8, source: 'HSN description' };
      }

      fields[field] = { value, confidence, source: `GST invoice pattern: ${field}` };
    }
  }

  // Detect reverse charge
  if (GST_INVOICE_PATTERNS.reverseCharge.test(text)) {
    fields.reverseCharge = { value: true, confidence: 0.9, source: 'Reverse charge keyword detected' };
  }

  // Verify tax calculation
  if (fields.taxableValue && fields.cgst && fields.sgst) {
    const taxable = fields.taxableValue.value as number;
    const cgst = fields.cgst.value as number;
    const sgst = fields.sgst.value as number;
    const expectedCGST = Math.round(taxable * 0.09 * 100) / 100;
    const expectedSGST = Math.round(taxable * 0.09 * 100) / 100;

    if (Math.abs(cgst - expectedCGST) <= 1 && Math.abs(sgst - expectedSGST) <= 1) {
      fields.taxCalculationVerified = { value: true, confidence: 0.95, source: 'Tax calculation verified' };
    } else {
      fields.taxCalculationVerified = { value: false, confidence: 0.9, source: 'Tax calculation mismatch' };
    }
  }

  // Check for IGST (inter-state)
  if (fields.igst && !fields.cgst && !fields.sgst) {
    fields.interStateSupply = { value: true, confidence: 0.9, source: 'IGST present without CGST/SGST' };
  }
}

function extractFuelInvoiceFields(text: string, fields: Record<string, { value: unknown; confidence: number; source: string }>) {
  for (const [field, pattern] of Object.entries(FUEL_INVOICE_PATTERNS)) {
    const match = text.match(pattern);
    if (match && match[1]) {
      let value: unknown = match[1].trim();
      let confidence = 0.85;

      if (['quantity', 'rate', 'amount', 'density', 'calorificValue'].includes(field)) {
        value = parseIndianNumber(match[1]);
      }

      if (field === 'invoiceDate') {
        value = parseDate(match[1]) || match[1];
      }

      fields[field] = { value, confidence, source: `Fuel invoice pattern: ${field}` };
    }
  }

  // Derive amount from quantity × rate
  if (fields.quantity && fields.rate && !fields.amount) {
    const qty = fields.quantity.value as number;
    const rate = fields.rate.value as number;
    if (qty !== null && rate !== null) {
      fields.derivedAmount = { value: Math.round(qty * rate * 100) / 100, confidence: 0.9, source: 'Derived: quantity × rate' };
    }
  }
}

export function identifyDISCOM(text: string): { code: string; name: string; state: string } | null {
  const normalized = text.toLowerCase();
  for (const [key, discom] of Object.entries(DISCOMS)) {
    if (normalized.includes(key)) {
      return discom;
    }
  }
  return null;
}

export function identifyFuelSupplier(text: string): { code: string; name: string; fuelTypes: string[] } | null {
  const normalized = text.toLowerCase();
  for (const [key, supplier] of Object.entries(FUEL_SUPPLIERS)) {
    if (normalized.includes(key)) {
      return supplier;
    }
  }
  return null;
}

export function getGSTState(stateCode: string): string {
  return GST_STATE_CODES[stateCode] || 'Unknown';
}

export function getHSNDescription(code: string): string {
  return HSN_CODES[code] || 'Unknown HSN code';
}

export function getSACDescription(code: string): string {
  return SAC_CODES[code] || 'Unknown SAC code';
}

export function validateGSTIN(gstin: string): { valid: boolean; stateCode?: string; state?: string; pan?: string } {
  const pattern = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
  if (!pattern.test(gstin)) {
    return { valid: false };
  }

  const stateCode = gstin.substring(0, 2);
  const pan = gstin.substring(2, 12);

  return {
    valid: true,
    stateCode,
    state: GST_STATE_CODES[stateCode],
    pan,
  };
}

export function getIndianStateFromGSTIN(gstin: string): string | null {
  if (!gstin || gstin.length < 2) return null;
  const stateCode = gstin.substring(0, 2);
  return GST_STATE_CODES[stateCode] || null;
}

export { parseIndianNumber, parseDate, DISCOMS, FUEL_SUPPLIERS, GST_STATE_CODES, HSN_CODES, SAC_CODES };
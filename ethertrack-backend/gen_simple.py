import json, random
from datetime import datetime, timedelta

random.seed(42)

def pick(arr): return random.choice(arr)
def pickW(arr, w):
    t = sum(w); r = random.random() * t
    for i, v in enumerate(w):
        r -= v
        if r <= 0: return arr[i]
    return arr[-1]
def fmt(n):
    s = str(n)
    return s if len(s) <= 3 else s[:-3] + ',' + s[-3:]
def iso(d): return d.isoformat().split('T')[0]
def addD(d, n): return d + timedelta(days=n)
def inv(p, y, s): return f"{p}/{y}-{y+1}/{s:06d}"

DISCOMS = [{'name':'TANGEDCO (TNEB)','code':'TNEB','state':'Tamil Nadu','cities':['Chennai','Coimbatore','Madurai','Salem','Trichy']},{'name':'MSEDCL','code':'MSEDCL','state':'Maharashtra','cities':['Pune','Mumbai','Nashik','Aurangabad','Nagpur']},{'name':'BESCOM','code':'BESCOM','state':'Karnataka','cities':['Bangalore','Mysore','Mangalore','Hubli']},{'name':'KSEB','code':'KSEB','state':'Kerala','cities':['Kochi','Trivandrum','Calicut','Thrissur']},{'name':'DGVCL','code':'DGVCL','state':'Gujarat','cities':['Surat','Ahmedabad','Vadodara','Rajkot']}]
SUPS = [{'name':'Indian Oil Corporation Ltd (IOCL)','code':'IOCL','types':['DIESEL','PETROL','LPG']},{'name':'Bharat Petroleum Corporation Ltd (BPCL)','code':'BPCL','types':['DIESEL','PETROL','LPG']},{'name':'Hindustan Petroleum Corporation Ltd (HPCL)','code':'HPCL','types':['DIESEL','PETROL','LPG']},{'name':'GAIL (India) Ltd','code':'GAIL','types':['PNG','CNG']}]
STATES = [{'code':'MH','name':'Maharashtra','cities':['Pune','Mumbai','Nashik','Aurangabad','Nagpur']},{'code':'TN','name':'Tamil Nadu','cities':['Chennai','Coimbatore','Madurai','Salem','Trichy']},{'code':'KA','name':'Karnataka','cities':['Bangalore','Mysore','Mangalore','Hubli']},{'code':'GJ','name':'Gujarat','cities':['Surat','Ahmedabad','Vadodara','Rajkot']}]
INDS = [{'name':'Manufacturing','types':['MANUFACTURING','WAREHOUSE']},{'name':'Automotive','types':['MANUFACTURING']},{'name':'Textile','types':['MANUFACTURING']},{'name':'Chemical','types':['MANUFACTURING']},{'name':'Food Processing','types':['MANUFACTURING']}]

def pick(a): return random.choice(a)
def pickW(a, w):
    t = sum(w); r = random.random() * t
    for i, v in enumerate(w):
        r -= v
        if r <= 0: return a[i]
    return a[-1]
def fmt(n):
    s = str(n)
    return s if len(s) <= 3 else s[:-3] + ',' + s[-3:]
def iso(d): return d.isoformat().split('T')[0]
def addD(d, n): return d + timedelta(days=n)
def inv(p, y, s): return f"{p}/{y}-{y+1}/{s:06d}"

random.seed(42)
examples = []
idx = 0
cats = ['ELECTRICITY','DIESEL','PETROL','LPG','PNG','FREIGHT','TRAVEL','WASTE','REFRIGERANT']
per_cat = 28

for cat in cats:
    for i in range(per_cat):
        idx += 1
        dis = pick(DISCOMS)
        state = pick(STATES)
        ind = pickW(INDS, [10,9,8,7,6])
        fac = f"{ind['name']} {pick(['Plant','Factory','Unit','Works'])} {pick(state['cities'])}"
        dt = addD(datetime(2024, random.randint(1,12), random.randint(1,28)), random.randint(-15, 15))
        ps = datetime(dt.year, dt.month, 1)
        pe = datetime(dt.year, dt.month+1, 1) - timedelta(days=1) if dt.month < 12 else datetime(dt.year+1, 1, 1) - timedelta(days=1)
        
        if cat == 'ELECTRICITY':
            q = random.randint(10000, 500000)
            u = pick(['kWh','units','MWh'])
            iq = fmt(q)
            raw = f"Consumption: {iq} {u}\nContract Demand: {q//2000 + 50} KVA"
            acts = [{'activityId':f'gold-elec-{idx:03d}-act-1','rawText':raw,'canonicalActivity':'GRID_ELECTRICITY','activitySubtype':'PURCHASED_ELECTRICITY','scope':2,'scopeCategory':'Purchased Electricity','rawQuantity':iq,'rawUnit':u,'canonicalQuantity':q,'canonicalUnit':u,'activityDate':iso(addD(dt,random.randint(-1,1))),'geography':'IN','region':state['name'],'city':pick(state['cities']),'supplier':dis['name'],'facility':fac,'evidenceSpan':{'startChar':0,'endChar':100,'snippet':raw[:100],'lineItemIndex':0},'expectedConfidence':0.95,'isAmbiguous':False,'hasContradiction':False,'isOCRNoise':False}]
            tp = 'ELECTRICITY_BILL'
        elif cat == 'DIESEL':
            q = random.randint(500, 50000)
            u = pick(['L','KL'])
            iq = fmt(q)
            raw = f"Product: Diesel HSD\nQuantity: {iq} {u}\nRate: Rs {85 + random.random()*10:.2f}/{u}"
            acts = [{'activityId':f'gold-diesel-{idx:03d}-act-1','rawText':raw,'canonicalActivity':'DIESEL_COMBUSTION','activitySubtype':'STATIONARY_DIESEL','scope':1,'scopeCategory':'Stationary Combustion','rawQuantity':iq,'rawUnit':u,'canonicalQuantity':q,'canonicalUnit':u,'activityDate':iso(addD(dt,random.randint(-1,1))),'geography':'IN','region':state['name'],'city':pick(state['cities']),'supplier':dis['name'],'facility':fac,'evidenceSpan':{'startChar':0,'endChar':100,'snippet':raw[:100],'lineItemIndex':0},'expectedConfidence':0.95,'isAmbiguous':False,'hasContradiction':False,'isOCRNoise':False}]
            tp = 'FUEL_INVOICE'
        elif cat == 'PETROL':
            q = random.randint(100, 10000)
            u = 'L'
            iq = fmt(q)
            raw = f"Product: Petrol\nQuantity: {iq} {u}\nRate: Rs {100 + random.random()*10:.2f}/{u}"
            acts = [{'activityId':f'gold-petrol-{idx:03d}-act-1','rawText':raw,'canonicalActivity':'PETROL_COMBUSTION','activitySubtype':'MOBILE_PETROL','scope':1,'scopeCategory':'Mobile Combustion','rawQuantity':iq,'rawUnit':u,'canonicalQuantity':q,'canonicalUnit':u,'activityDate':iso(addD(dt,random.randint(-1,1))),'geography':'IN','region':state['name'],'city':pick(state['cities']),'supplier':dis['name'],'facility':fac,'evidenceSpan':{'startChar':0,'endChar':100,'snippet':raw[:100],'lineItemIndex':0},'expectedConfidence':0.95,'isAmbiguous':False,'hasContradiction':False,'isOCRNoise':False}]
            tp = 'FUEL_INVOICE'
        elif cat == 'LPG':
            q = random.randint(50, 5000)
            u = pick(['kg','cylinder'])
            iq = fmt(q)
            raw = f"Product: LPG\nQuantity: {iq} {u}\nRate: Rs {60 + random.random()*30:.2f}/{u}"
            acts = [{'activityId':f'gold-lpg-{idx:03d}-act-1','rawText':raw,'canonicalActivity':'LPG_COMBUSTION','activitySubtype':'COMMERCIAL_LPG','scope':1,'scopeCategory':'Stationary Combustion','rawQuantity':iq,'rawUnit':u,'canonicalQuantity':q,'canonicalUnit':u,'activityDate':iso(addD(dt,random.randint(-1,1))),'geography':'IN','region':state['name'],'city':pick(state['cities']),'supplier':dis['name'],'facility':fac,'evidenceSpan':{'startChar':0,'endChar':100,'snippet':raw[:100],'lineItemIndex':0},'expectedConfidence':0.95,'isAmbiguous':False,'hasContradiction':False,'isOCRNoise':False}]
            tp = 'FUEL_INVOICE'
        elif cat == 'PNG':
            q = random.randint(1000, 100000)
            u = pick(['SCM','Nm3'])
            iq = fmt(q)
            raw = f"Product: PNG\nQuantity: {iq} {u}\nRate: Rs {35 + random.random()*10:.2f}/{u}"
            acts = [{'activityId':f'gold-png-{idx:03d}-act-1','rawText':raw,'canonicalActivity':'NATURAL_GAS_COMBUSTION','activitySubtype':'STATIONARY_NATURAL_GAS','scope':1,'scopeCategory':'Stationary Combustion','rawQuantity':iq,'rawUnit':u,'canonicalQuantity':q,'canonicalUnit':u,'activityDate':iso(addD(dt,random.randint(-1,1))),'geography':'IN','region':state['name'],'city':pick(state['cities']),'supplier':dis['name'],'facility':fac,'evidenceSpan':{'startChar':0,'endChar':100,'snippet':raw[:100],'lineItemIndex':0},'expectedConfidence':0.95,'isAmbiguous':False,'hasContradiction':False,'isOCRNoise':False}]
            tp = 'FUEL_INVOICE'
        elif cat == 'FREIGHT':
            q = random.randint(10000, 500000)
            u = pick(['tkm','shipment'])
            iq = fmt(q)
            raw = f"Shipments: {iq}\nWeight: {fmt(q*3)} kg\nRate: Rs {50 + random.random()*50:.2f}/shipment" if u=='shipment' else f"Route: {pick(state['cities'])} to {pick(state['cities'])}\nWeight: {fmt(q//100)} tonnes\nDistance: {fmt(q//50)} km"
            acts = [{'activityId':f'gold-freight-{idx:03d}-act-1','rawText':raw,'canonicalActivity':'UPSTREAM_TRANSPORT','activitySubtype':'ROAD_FREIGHT' if u=='tkm' else 'COURIER_SMALL_PARCEL','scope':3,'scopeCategory':'Category 4: Upstream Transportation and Distribution','rawQuantity':iq,'rawUnit':u,'canonicalQuantity':q,'canonicalUnit':u,'activityDate':iso(addD(dt,random.randint(-1,1))),'geography':'IN','region':state['name'],'city':pick(state['cities']),'supplier':dis['name'],'facility':fac,'evidenceSpan':{'startChar':0,'endChar':100,'snippet':raw[:100],'lineItemIndex':0},'expectedConfidence':0.9,'isAmbiguous':False,'hasContradiction':False,'isOCRNoise':False}]
            tp = 'FREIGHT_INVOICE'
        elif cat == 'TRAVEL':
            q = random.randint(500, 5000)
            u = pick(['km','pkm'])
            iq = fmt(q)
            raw = f"Sector: {pick(['BOM-DEL','BOM-BLR','DEL-BLR','MAA-BOM'])}\nDistance: {iq} {u}\nClass: {pick(['Economy','Business'])}\nPassenger: {random.randint(1,5)}"
            acts = [{'activityId':f'gold-travel-{idx:03d}-act-1','rawText':raw,'canonicalActivity':'BUSINESS_TRAVEL','activitySubtype':'AIR_TRAVEL_DOMESTIC_ECONOMY' if u=='km' else 'RAIL_TRAVEL','scope':3,'scopeCategory':'Category 6: Business Travel','rawQuantity':iq,'rawUnit':u,'canonicalQuantity':q,'canonicalUnit':u,'activityDate':iso(addD(dt,random.randint(-1,1))),'geography':'IN','region':state['name'],'city':pick(state['cities']),'supplier':dis['name'],'facility':fac,'evidenceSpan':{'startChar':0,'endChar':100,'snippet':raw[:100],'lineItemIndex':0},'expectedConfidence':0.95,'isAmbiguous':False,'hasContradiction':False,'isOCRNoise':False}]
            tp = 'TRAVEL_DOCUMENT'
        elif cat == 'WASTE':
            q = random.randint(1, 500)
            u = 'tonne'
            iq = fmt(q)
            raw = f"{pick(['Hazardous Waste - Landfill','Recyclable Waste - Metal Scrap','Plastic Waste - Recycling','E-Waste - Recycling'])}\nQuantity: {iq} {u}\nTreatment: {pick(['Secure Landfill','Recycling','Incineration'])}\nRate: Rs {int(5000 + random.random()*15000)}/{u}"
            acts = [{'activityId':f'gold-waste-{idx:03d}-act-1','rawText':raw,'canonicalActivity':'WASTE_OPERATIONS','activitySubtype':pick(['HAZARDOUS_WASTE_LANDFILL','METAL_RECYCLING','PLASTIC_RECYCLING','WASTE_INCINERATION']),'scope':3,'scopeCategory':'Category 5: Waste Generated in Operations','rawQuantity':iq,'rawUnit':u,'canonicalQuantity':q,'canonicalUnit':u,'activityDate':iso(addD(dt,random.randint(-1,1))),'geography':'IN','region':state['name'],'city':pick(state['cities']),'supplier':dis['name'],'facility':fac,'evidenceSpan':{'startChar':0,'endChar':100,'snippet':raw[:100],'lineItemIndex':0},'expectedConfidence':0.9,'isAmbiguous':False,'hasContradiction':False,'isOCRNoise':False}]
            tp = 'WASTE_MANIFEST'
        elif cat == 'REFRIGERANT':
            q = random.randint(1, 50)
            u = 'kg'
            raw = f"Service: AC Gas Top-up ({pick(['R-410A','R-32','R-22'])})\nQuantity: {q} {u}\nRate: Rs {int(3000 + random.random()*5000)}/{u}\nLeak Detection: {pick(['Yes','No'])}"
            acts = [{'activityId':f'gold-refrig-{idx:03d}-act-1','rawText':raw,'canonicalActivity':pick(['REFRIGERANT_R410A','REFRIGERANT_R32','REFRIGERANT_R22']),'activitySubtype':pick(['FUGITIVE_R410A','FUGITIVE_R32','FUGITIVE_R22']),'scope':1,'scopeCategory':'Fugitive Emissions','rawQuantity':str(q),'rawUnit':u,'canonicalQuantity':q,'canonicalUnit':u,'activityDate':iso(addD(dt,random.randint(-1,1))),'geography':'IN','region':state['name'],'city':pick(state['cities']),'supplier':dis['name'],'facility':fac,'evidenceSpan':{'startChar':0,'endChar':100,'snippet':raw[:100],'lineItemIndex':0},'expectedConfidence':0.95,'isAmbiguous':False,'hasContradiction':False,'isOCRNoise':False}]
            tp = 'PURCHASE_INVOICE'
        else:
            continue
        
        amt = sum(a['canonicalQuantity'] * pick([5,10,15,20,25,30,35,40,50,75,100]) for a in acts)
        ex = {'id':f'gold-{cat.lower()}-{idx:03d}','version':'2.1.0','split':pickW(['train','validation','test'],[6,1.5,2.5]),'source':'synthetic','templateId':f'{cat.lower()}-v{random.randint(1,3)}','difficulty':pickW(['easy','medium','hard','expert'],[4,3,2,1]),'tags':[cat.lower(),state['code'].lower(),ind['name'].lower().replace(' ','-'),'single-activity'],'document':{'documentType':tp,'carbonRelevant':True,'supplier':dis['name'],'organization':f"{ind['name']} {pick(['Pvt Ltd','Ltd','Corp'])}",'facility':fac,'invoiceNumber':inv(dis['code'],dt.year,idx),'documentDate':iso(dt),'billingPeriodStart':iso(ps),'billingPeriodEnd':iso(pe),'currency':'INR','totalAmount':round(amt),'language':'en-IN','numberFormat':'indian','hasGST':True,'hasHSN':tp in ['FUEL_INVOICE','FREIGHT_INVOICE'],'pageCount':1,'isMultiActivity':False},'activities':acts,'expectedFactorAttributes':[{'activity':a['canonicalActivity'],'fuelType':a['canonicalActivity'].lower().replace('_','-'),'geography':'IN','unit':a['canonicalUnit'],'technology':'india-specific','supplier':dis['code'],'date':a['activityDate'],'expectedFactorCode':f"IN-{'-'.join(w[0] for w in a['canonicalActivity'].split('_'))}-2024",'expectedFactorVersion':'2024.1'} for a in acts]}
        examples.append(ex)
        idx += 1

with open('new_examples.json', 'w') as f:
    json.dump(examples, f, indent=2)
print(f'Generated {len(examples)} examples, saved to new_examples.json')
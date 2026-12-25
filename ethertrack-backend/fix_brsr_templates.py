#!/usr/bin/env python3
"""
Fix BRSR template constants by converting them to factory functions.
This script modifies pdfGenerator.js to:
1. Convert sC_intro, sC_P2 through sC_P9 to factory functions
2. Update the stitch section to call the factory functions with proper params
"""

import re

def read_file(path):
    with open(path, 'r') as f:
        return f.read()

def write_file(path, content):
    with open(path, 'w') as f:
        f.write(content)

def fix_pdf_generator():
    file_path = 'ethertrack-backend/services/pdfGenerator.js'
    content = read_file(file_path)
    
    print(f"Read {len(content)} characters from pdfGenerator.js")
    
    # ============================================================================
    # STEP 1: Convert sC_intro to factory function
    # ============================================================================
    # Find the sC_intro constant definition
    intro_start = content.find('const sC_intro = `')
    if intro_start == -1:
        print("ERROR: Could not find sC_intro")
        return False
    
    intro_end = content.find('  </div>`;', intro_start)
    if intro_end == -1:
        print("ERROR: Could not find end of sC_intro")
        return False
    intro_end += len('  </div>`;')
    
    print(f"Found sC_intro at {intro_start}-{intro_end}")
    
    # Extract the template content
    intro_template = content[intro_start:intro_end]
    
    # Create factory function
    intro_factory = '''// ════════════════════════════════════════════════════════════════════════
// SECTION C — Factory Functions for Principle-wise Performance
// These are factory functions so they can access variables from buildBRSRHTML
// ════════════════════════════════════════════════════════════════════════

const makeSC_intro = (params) => {
  const { orgName, fy, fyNext, LOGO_IMG_SM, brsr, fyLabel, fyPrevLabel, ph, nils, kvBlock, esc2 } = params;
  return `''' + intro_template[len('const sC_intro = `'):-len('  </div>`;')] + '''`;
};
'''
    
    # Replace the constant with factory function
    content = content[:intro_start] + intro_factory + content[intro_end:]
    
    # ============================================================================
    # STEP 2: Convert sC_P2 through sC_P9 to factory functions
    # ============================================================================
    # Find all sC_P* constants
    principle_starts = []
    for i in range(2, 10):
        marker = f'const sC_P{i} = `'
        pos = content.find(marker)
        if pos != -1:
            principle_starts.append((i, pos))
            print(f"Found sC_P{i} at {pos}")
        else:
            print(f"WARNING: Could not find sC_P{i}")
    
    # For each principle, find its end and convert to factory
    # We need to be careful about the end markers
    for i, start_pos in reversed(principle_starts):
        marker = f'const sC_P{i} = `'
        # Find the end of this template - it ends with `  </div>`;` 
        end_marker = '  </div>`;'
        end_pos = content.find(end_marker, start_pos)
        if end_pos == -1:
            print(f"ERROR: Could not find end of sC_P{i}")
            continue
        end_pos += len(end_marker)
        
        # Extract template
        template_content = content[start_pos:end_pos]
        
        # Create factory function
        factory = f'''const makeSC_P{i} = (params) => {{
  const {{ orgName, fy, fyNext, LOGO_IMG_SM, brsr, fyLabel, fyPrevLabel, ph, nils, kvBlock, esc2, gv, fmt2, toArr2, p9, energyData, waterData, wasteData, waterDischargeRows, waterStressDischargeRows, verNote, verifier, gridEmissionFactor, gridEFVersion, pppRate, pppRateSource, scope1, scope2, scope3, s2Loc, prevS1, prevS2, revenueCr, revenuePPPM, totalGJ, renewableGJ, nonRenewGJ, prevGJ, withdrawKL, consumeKL, totalWasteKg, wc, profile }} = params;
  return `''' + template_content[len(f'const sC_P{i} = `'):-len(end_marker)] + '''`;
};

'''
        content = content[:start_pos] + factory + content[end_pos:]
    
    # ============================================================================
    # STEP 3: Update the stitch section to call factory functions
    # ============================================================================
    # Find the return statement with the stitch
    stitch_start = content.find('return `<!DOCTYPE html>')
    if stitch_start == -1:
        print("ERROR: Could not find return statement")
        return False
    
    # Find the end of the function (after the return)
    stitch_end = content.find('};', stitch_start)
    if stitch_end == -1:
        print("ERROR: Could not find end of buildBRSRHTML")
        return False
    stitch_end += 2  # include };
    
    print(f"Found stitch section at {stitch_start}-{stitch_end}")
    
    # Extract the stitch section
    stitch = content[stitch_start:stitch_end]
    
    # Replace the template references with factory function calls
    replacements = {
        '${sC_intro}': '${makeSC_intro({ orgName, fy, fyNext, LOGO_IMG_SM, brsr, fyLabel, fyPrevLabel, ph, nils, kvBlock, esc2 })}',
        '${sC_P2}': '${makeSC_P2({ orgName, fy, fyNext, LOGO_IMG_SM, brsr, fyLabel, fyPrevLabel, ph, nils, kvBlock, esc2, gv, fmt2, toArr2, p9, energyData, waterData, wasteData, waterDischargeRows, waterStressDischargeRows, verNote, verifier, gridEmissionFactor, gridEFVersion, pppRate, pppRateSource, scope1, scope2, scope3, s2Loc, prevS1, prevS2, revenueCr, revenuePPPM, totalGJ, renewableGJ, nonRenewGJ, prevGJ, withdrawKL, consumeKL, totalWasteKg, wc, profile })}',
        '${sC_P3}': '${makeSC_P3({ orgName, fy, fyNext, LOGO_IMG_SM, brsr, fyLabel, fyPrevLabel, ph, nils, kvBlock, esc2, gv, fmt2, toArr2, p9, energyData, waterData, wasteData, waterDischargeRows, waterStressDischargeRows, verNote, verifier, gridEmissionFactor, gridEFVersion, pppRate, pppRateSource, scope1, scope2, scope3, s2Loc, prevS1, prevS2, revenueCr, revenuePPPM, totalGJ, renewableGJ, nonRenewGJ, prevGJ, withdrawKL, consumeKL, totalWasteKg, wc, profile })}',
        '${sC_P4}': '${makeSC_P4({ orgName, fy, fyNext, LOGO_IMG_SM, brsr, fyLabel, fyPrevLabel, ph, nils, kvBlock, esc2, gv, fmt2, toArr2, p9, energyData, waterData, wasteData, waterDischargeRows, waterStressDischargeRows, verNote, verifier, gridEmissionFactor, gridEFVersion, pppRate, pppRateSource, scope1, scope2, scope3, s2Loc, prevS1, prevS2, revenueCr, revenuePPPM, totalGJ, renewableGJ, nonRenewGJ, prevGJ, withdrawKL, consumeKL, totalWasteKg, wc, profile })}',
        '${sC_P5}': '${makeSC_P5({ orgName, fy, fyNext, LOGO_IMG_SM, brsr, fyLabel, fyPrevLabel, ph, nils, kvBlock, esc2, gv, fmt2, toArr2, p9, energyData, waterData, wasteData, waterDischargeRows, waterStressDischargeRows, verNote, verifier, gridEmissionFactor, gridEFVersion, pppRate, pppRateSource, scope1, scope2, scope3, s2Loc, prevS1, prevS2, revenueCr, revenuePPPM, totalGJ, renewableGJ, nonRenewGJ, prevGJ, withdrawKL, consumeKL, totalWasteKg, wc, profile })}',
        '${sC_P6}': '${makeSC_P6({ orgName, fy, fyNext, LOGO_IMG_SM, brsr, fyLabel, fyPrevLabel, ph, nils, kvBlock, esc2, gv, fmt2, toArr2, p9, energyData, waterData, wasteData, waterDischargeRows, waterStressDischargeRows, verNote, verifier, gridEmissionFactor, gridEFVersion, pppRate, pppRateSource, scope1, scope2, scope3, s2Loc, prevS1, prevS2, revenueCr, revenuePPPM, totalGJ, renewableGJ, nonRenewGJ, prevGJ, withdrawKL, consumeKL, totalWasteKg, wc, profile })}',
        '${sC_P7}': '${makeSC_P7({ orgName, fy, fyNext, LOGO_IMG_SM, brsr, fyLabel, fyPrevLabel, ph, nils, kvBlock, esc2, gv, fmt2, toArr2, p9, energyData, waterData, wasteData, waterDischargeRows, waterStressDischargeRows, verNote, verifier, gridEmissionFactor, gridEFVersion, pppRate, pppRateSource, scope1, scope2, scope3, s2Loc, prevS1, prevS2, revenueCr, revenuePPPM, totalGJ, renewableGJ, nonRenewGJ, prevGJ, withdrawKL, consumeKL, totalWasteKg, wc, profile })}',
        '${sC_P8}': '${makeSC_P8({ orgName, fy, fyNext, LOGO_IMG_SM, brsr, fyLabel, fyPrevLabel, ph, nils, kvBlock, esc2, gv, fmt2, toArr2, p9, energyData, waterData, wasteData, waterDischargeRows, waterStressDischargeRows, verNote, verifier, gridEmissionFactor, gridEFVersion, pppRate, pppRateSource, scope1, scope2, scope3, s2Loc, prevS1, prevS2, revenueCr, revenuePPPM, totalGJ, renewableGJ, nonRenewGJ, prevGJ, withdrawKL, consumeKL, totalWasteKg, wc, profile })}',
        '${sC_P9}': '${makeSC_P9({ orgName, fy, fyNext, LOGO_IMG_SM, brsr, fyLabel, fyPrevLabel, ph, nils, kvBlock, esc2, gv, fmt2, toArr2, p9, energyData, waterData, wasteData, waterDischargeRows, waterStressDischargeRows, verNote, verifier, gridEmissionFactor, gridEFVersion, pppRate, pppRateSource, scope1, scope2, scope3, s2Loc, prevS1, prevS2, revenueCr, revenuePPPM, totalGJ, renewableGJ, nonRenewGJ, prevGJ, withdrawKL, consumeKL, totalWasteKg, wc, profile })}',
    }
    
    for old, new in replacements.items():
        stitch = stitch.replace(old, new)
    
    content = content[:stitch_start] + stitch + content[stitch_end:]
    
    # ============================================================================
    # STEP 4: Write the fixed file
    # ============================================================================
    write_file(file_path, content)
    print("Successfully wrote fixed pdfGenerator.js")
    return True

if __name__ == '__main__':
    fix_pdf_generator()
import fitz  # PyMuPDF
import os

artifacts_dir = r"C:\Users\ASUS\Desktop\EtherTrack\ethertrack-backend\artifacts\report-verification"
output_dir = os.path.join(artifacts_dir, "visual-inspection")
os.makedirs(output_dir, exist_ok=True)

files = [
    "ethertrack_ghg_protocol_FY2024_Test_Corporation_Ltd_DEMONSTRATION.pdf",
    "ethertrack_brsr_core_FY2024_Test_Corporation_Ltd_DEMONSTRATION.pdf",
    "ethertrack_cdp_climate_FY2024_Test_Corporation_Ltd_DEMONSTRATION.pdf",
    "ethertrack_tcfd_FY2024_Test_Corporation_Ltd_DEMONSTRATION.pdf",
    "ethertrack_gri_FY2024_Test_Corporation_Ltd_DEMONSTRATION.pdf",
]

for fname in files:
    fpath = os.path.join(artifacts_dir, fname)
    print(f"\n{'='*60}")
    print(f"Processing: {fname}")
    print(f"{'='*60}")
    
    doc = fitz.open(fpath)
    print(f"Pages: {doc.page_count}")
    
    # Extract metadata
    metadata = doc.metadata
    print(f"Title: {metadata.get('title', 'N/A')}")
    print(f"Author: {metadata.get('author', 'N/A')}")
    print(f"Subject: {metadata.get('subject', 'N/A')}")
    print(f"Keywords: {metadata.get('keywords', 'N/A')}")
    print(f"Creator: {metadata.get('creator', 'N/A')}")
    print(f"Producer: {metadata.get('producer', 'N/A')}")
    print(f"Creation Date: {metadata.get('creationDate', 'N/A')}")
    print(f"Mod Date: {metadata.get('modDate', 'N/A')}")
    
    # Extract text from each page
    full_text = []
    for page_num in range(doc.page_count):
        page = doc[page_num]
        text = page.get_text()
        full_text.append(f"\n--- PAGE {page_num + 1} ---\n{text}")
        
        # Render page to image
        pix = page.get_pixmap(dpi=150)
        img_path = os.path.join(output_dir, f"{fname.replace('.pdf', '')}_page{page_num+1}.png")
        pix.save(img_path)
        print(f"  Rendered page {page_num + 1} to {img_path}")
    
    # Save full text
    text_path = os.path.join(output_dir, fname.replace('.pdf', '_fulltext.txt'))
    with open(text_path, 'w', encoding='utf-8') as f:
        f.write('\n'.join(full_text))
    print(f"  Saved full text to {text_path}")
    
    # Check for watermark text
    all_text = '\n'.join(full_text)
    if 'DEMONSTRATION' in all_text:
        print("  ✓ DEMONSTRATION watermark text found in extracted text")
    else:
        print("  ✗ DEMONSTRATION watermark text NOT found in extracted text")
    
    if 'SYNTHETIC TEST DATA' in all_text:
        print("  ✓ 'SYNTHETIC TEST DATA' footer found in extracted text")
    else:
        print("  ✗ 'SYNTHETIC TEST DATA' footer NOT found in extracted text")
    
    doc.close()

print("\n\nDone! Visual inspection files saved to:", output_dir)
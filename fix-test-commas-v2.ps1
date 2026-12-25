# Fix trailing commas in test files for babel parser with allowTrailingCommas: true

$files = @(
    "C:\Users\ASUS\Desktop\EtherTrack\ethertrack-backend\src\tests\unit\ReconciliationService.test.js",
    "C:\Users\ASUS\Desktop\EtherTrack\ethertrack-backend\src\tests\unit\CreditTransferService.test.js",
    "C:\Users\ASUS\Desktop\EtherTrack\ethertrack-backend\src\tests\unit\InventoryService.test.js",
    "C:\Users\ASUS\Desktop\EtherTrack\ethertrack-backend\src\tests\unit\ListingService.test.js"
)

foreach ($file in $files) {
    if (Test-Path $file) {
        $content = Get-Content $file -Raw
        
        # Fix trailing commas in object literals
        # Pattern: }) followed by optional whitespace and semicolon, then newline
        # Replace with }), followed by semicolon
        $content = $content -replace '(?s)(\s+}\))\s*;(?=\s*[\r\n])', '$1,'
        
        # Also fix cases where }) is followed by comma (already has comma)
        # and cases where }) is followed by ) or } in nested structures
        
        Set-Content $file $content
        Write-Host "Fixed $file"
    } else {
        Write-Host "File not found: $file"
    }
}
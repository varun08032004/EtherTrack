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
        
        # Add trailing commas to object literals that are missing them
        # Pattern 1: }) followed by semicolon and newline -> add comma
        $content = $content -replace '(?s)(\s+\)\))(?=\s*;)', '$1,'
        
        # Pattern 2: }) followed by comma (already has comma) - do nothing
        # Pattern 3: }) followed by ) or } or ] - add comma if missing
        $content = $content -replace '(?s)(\s+\)\))(?=\s*[)}\]])\s*,?', '$1,'
        
        # Pattern 4: }) followed by , (already has comma) - do nothing
        # Pattern 5: }) followed by ) or } or ] and then comma - fix double comma
        
        Set-Content $file $content
        Write-Host "Fixed $file"
    } else {
        Write-Host "File not found: $file"
    }
}
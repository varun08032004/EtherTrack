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
        
        # Fix: }) followed by ; -> replace with }), (comma instead of semicolon)
        $content = $content -replace '(?s)(\s+\}\))(?=\s*;)', '$1,'
        
        # Fix 2: }}) followed by ; -> add comma (for }}) case)
        $content = $content -replace '(?s)(\s+\}\)\))(?=\s*;)', '$1,'
        
        # Fix 3: })} followed by ) or } or ] -> add comma if missing
        $content = $content -replace '(?s)(\s+\)\}\)(?=\s*[)}\]])\s*,?', '$1,'
        
        # Fix 4: Remove double commas if any
        $content = $content -replace '(,)\s*,', '$1'
        
        Set-Content $file $content
        Write-Host "Fixed $file"
    } else {
        Write-Host "File not found: $file"
    }
}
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
        
        # Add trailing commas after }) that are followed by:
        # - another property in an object (another key:value)
        # - closing brace of parent object }
        # - closing bracket of array ]
        # - another property in the same object
        
        # Pattern: }) followed by optional whitespace and semicolon, then:
        # - another property (word followed by colon)
        # - closing brace }
        # - closing bracket ]
        # But NOT followed by end of file or another statement
        
        $content = $content -replace '(?s)(\s+\}\)\s*);(?=\s*[\w}\]])\s*', '$1,' # Add comma after }) before another property/closing
        
        # Also fix cases where }) is followed by , (already has comma)
        # and cases where }) is followed by ) or } in nested structures
        
        Set-Content $file $content
        Write-Host "Fixed $file"
    } else {
        Write-Host "File not found: $file"
    }
}
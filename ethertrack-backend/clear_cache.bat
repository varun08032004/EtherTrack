@echo off
if exist node_modules\.cache rmdir /s /q node_modules\.cache
npx tsx src\tests\manual\test-ai-live.ts
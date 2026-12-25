module.exports = {
  process(src, filename) {
    console.log('noTransform.js called for:', filename);
    // Only transform test files and mock files - return original source for everything else
    if (filename.includes('/src/tests/') || filename.includes('\\src\\tests\\') || 
        filename.includes('/__mocks__/') || filename.includes('\\__mocks__\\')) {
      // Return the original source for test files and mock files
      return { code: src };
    }
    // For all other files (including SettlementEngine, routes, etc.), return original source
    return { code: src };
  }
};
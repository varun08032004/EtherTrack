(async () => {
  const { safeQuery } = require('./db/pool');
  const result = await safeQuery('SELECT * FROM legal_document_versions LIMIT 3');
  console.log(JSON.stringify(result.rows, null, 2));
})();
// backend/services/csvKnowledgeBase.js
// CSV-based Knowledge Base with keyword matching (no LLM required)

const fs = require('fs');
const path = require('path');

class CSVKnowledgeBase {
  constructor(csvPath) {
    this.csvPath = csvPath || path.join(__dirname, '..', 'data', 'knowledge_base.csv');
    this.articles = [];
    this.loaded = false;
  }

  load() {
    if (this.loaded) return this.articles;
    
    try {
      const content = fs.readFileSync(this.csvPath, 'utf8');
      this.articles = this.parseCSV(content);
      this.loaded = true;
      console.log(`[CSV KB] Loaded ${this.articles.length} articles`);
      return this.articles;
    } catch (err) {
      console.error('[CSV KB] Failed to load:', err.message);
      this.articles = [];
      return [];
    }
  }

  parseCSV(content) {
    const lines = content.trim().split('\n');
    if (lines.length < 2) return [];
    
    const headers = this.parseCSVLine(lines[0]);
    const articles = [];
    
    for (let i = 1; i < lines.length; i++) {
      const values = this.parseCSVLine(lines[i]);
      if (values.length !== headers.length) continue;
      
      const article = {};
      headers.forEach((header, idx) => {
        article[header] = values[idx] || '';
      });
      
      // Parse array fields
      article.keywords = article.keywords ? article.keywords.split(',').map(k => k.trim().toLowerCase()) : [];
      article.related_questions = article.related_questions ? article.related_questions.split(',').map(q => q.trim()) : [];
      article.tags = article.tags ? article.tags.split(',').map(t => t.trim().toLowerCase()) : [];
      article.priority = parseInt(article.priority) || 1;
      
      articles.push(article);
    }
    
    return articles;
  }

  parseCSVLine(line) {
    const result = [];
    let current = '';
    let inQuotes = false;
    
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      const nextChar = line[i + 1];
      
      if (char === '"') {
        if (inQuotes && nextChar === '"') {
          current += '"';
          i++; // skip next quote
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    
    result.push(current.trim());
    return result;
  }

  search(query, options = {}) {
    const { limit = 5, category, minScore = 0.3 } = options;
    if (!query || !query.trim()) return [];
    
    this.load();
    const q = query.toLowerCase().trim();
    const qTokens = q.split(/\s+/).filter(t => t.length > 1);
    
    const results = this.articles.map(article => {
      let score = 0;
      const matchedKeywords = [];
      
      // Exact question match
      if (article.question.toLowerCase().includes(q)) {
        score += 10;
      }
      
      // Keyword matching
      article.keywords.forEach(kw => {
        if (q.includes(kw) || kw.includes(q)) {
          score += 5;
          matchedKeywords.push(kw);
        } else {
          // Fuzzy token matching
          qTokens.forEach(qt => {
            if (kw.includes(qt) || qt.includes(kw)) {
              score += 2;
              matchedKeywords.push(kw);
            }
          });
        }
      });
      
      // Question token matching
      const questionTokens = article.question.toLowerCase().split(/\s+/);
      qTokens.forEach(qt => {
        questionTokens.forEach(qtk => {
          if (qtk.includes(qt) || qt.includes(qtk)) {
            score += 1;
          }
        });
      });
      
      // Tag matching
      article.tags.forEach(tag => {
        if (q.includes(tag)) {
          score += 3;
        }
      });
      
      // Category boost
      if (category && article.category === category) {
        score += 2;
      }
      
      // Priority boost
      score += article.priority * 0.5;
      
      // Normalize score
      const maxPossible = 10 + article.keywords.length * 5 + qTokens.length + article.tags.length * 3 + 2 + 5;
      const normalizedScore = maxPossible > 0 ? score / maxPossible : 0;
      
      return {
        ...article,
        score: normalizedScore,
        matchedKeywords: [...new Set(matchedKeywords)]
      };
    })
    .filter(r => r.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
    
    return results;
  }

  getByCategory(category) {
    this.load();
    return this.articles.filter(a => a.category === category);
  }

  getCategories() {
    this.load();
    const cats = [...new Set(this.articles.map(a => a.category))];
    return cats.sort();
  }

  getArticleById(id) {
    this.load();
    return this.articles.find(a => a.id === id) || null;
  }

  getRelatedQuestions(articleId, limit = 3) {
    const article = this.getArticleById(articleId);
    if (!article) return [];
    
    return article.related_questions
      .map(q => this.search(q, { limit: 1 })[0])
      .filter(Boolean)
      .slice(0, limit);
  }

  // For admin: get all articles
  getAll() {
    this.load();
    return this.articles;
  }

  // For admin: add/update article (writes back to CSV)
  saveArticle(article) {
    this.load();
    const idx = this.articles.findIndex(a => a.id === article.id);
    if (idx >= 0) {
      this.articles[idx] = article;
    } else {
      article.id = String(this.articles.length + 1);
      this.articles.push(article);
    }
    this.writeCSV();
    return article;
  }

  writeCSV() {
    const headers = ['id', 'category', 'question', 'answer', 'keywords', 'related_questions', 'tags', 'priority'];
    const lines = [headers.join(',')];
    
    this.articles.forEach(a => {
      const row = headers.map(h => {
        let val = a[h] || '';
        if (Array.isArray(val)) val = val.join(', ');
        // Escape quotes and wrap in quotes if contains comma/quote
        if (val.includes(',') || val.includes('"') || val.includes('\n')) {
          val = '"' + val.replace(/"/g, '""') + '"';
        }
        return val;
      });
      lines.push(row.join(','));
    });
    
    fs.writeFileSync(this.csvPath, lines.join('\n'), 'utf8');
  }
}

module.exports = new CSVKnowledgeBase();
module.exports.CSVKnowledgeBase = CSVKnowledgeBase;
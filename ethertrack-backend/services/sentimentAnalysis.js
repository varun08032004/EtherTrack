// services/sentimentAnalysis.js
// Lightweight sentiment analysis for support tickets (no heavy ML deps)

const AFINN = require('afinn-165'); // Lightweight sentiment lexicon (~2.4KB)
const natural = require('natural');

const tokenizer = new natural.WordTokenizer();
const stemmer = natural.PorterStemmer;

// Extended financial/support domain lexicon
const DOMAIN_LEXICON = {
  // Positive indicators
  'resolved': 2, 'fixed': 2, 'working': 1, 'works': 1, 'great': 2, 'excellent': 3,
  'perfect': 3, 'amazing': 3, 'love': 2, 'happy': 2, 'satisfied': 2, 'thank': 1,
  'thanks': 1, 'appreciate': 2, 'helpful': 2, 'fast': 1, 'quick': 1, 'prompt': 1,
  'professional': 2, 'courteous': 2, 'patient': 2, 'understanding': 1,
  
  // Negative indicators
  'broken': -2, 'failed': -2, 'fail': -2, 'error': -2, 'bug': -2, 'issue': -1,
  'problem': -1, 'frustrated': -3, 'angry': -3, 'upset': -2, 'disappointed': -2,
  'unacceptable': -3, 'terrible': -3, 'awful': -3, 'horrible': -3, 'worst': -3,
  'slow': -1, 'late': -1, 'delayed': -2, 'ignored': -2, 'useless': -2,
  'waste': -2, 'ridiculous': -3, 'furious': -3, 'livid': -3,
  
  // Urgency indicators (not sentiment but priority)
  'urgent': 0, 'critical': 0, 'emergency': 0, 'asap': 0, 'immediately': 0,
  'blocked': -1, 'stuck': -1, 'cannot': -1, 'unable': -1, 'down': -2,
  
  // Financial domain
  'refund': -1, 'charge': -1, 'billing': 0, 'invoice': 0, 'payment': 0,
  'kyc': 0, 'verification': 0, 'wallet': 0, 'transaction': 0, 'trade': 0,
};

function analyzeSentiment(text) {
  if (!text || typeof text !== 'string') {
    return { score: 0, comparative: 0, tokens: [], words: [], positive: [], negative: [] };
  }
  
  const tokens = tokenizer.tokenize(text.toLowerCase());
  const stemmed = tokens.map(t => stemmer.stem(t));
  
  let score = 0;
  const positive = [];
  const negative = [];
  const words = [];
  
  // Check domain lexicon first
  stemmed.forEach(token => {
    const domainScore = DOMAIN_LEXICON[token] || DOMAIN_LEXICON[tokens[stemmed.indexOf(token)]] || 0;
    if (domainScore !== 0) {
      score += domainScore;
      if (domainScore > 0) positive.push(token);
      else negative.push(token);
      words.push({ token, score: domainScore });
    }
  });
  
  // Check AFINN lexicon for remaining tokens
  stemmed.forEach((token, i) => {
    if (words.some(w => w.token === token)) return; // Already counted
    const afinnScore = AFINN[token] || 0;
    if (afinnScore !== 0) {
      score += afinnScore;
      if (afinnScore > 0) positive.push(token);
      else negative.push(token);
      words.push({ token, score: afinnScore });
    }
  });
  
  // Negation handling (simple)
  const negationWords = ['not', 'no', 'never', 'none', 'nothing', 'neither', 'nor', 'nowhere', 'hardly', 'scarcely', 'barely'];
  tokens.forEach((token, i) => {
    if (negationWords.includes(token)) {
      // Check next token for sentiment
      const nextStemmed = stemmer.stem(tokens[i + 1] || '');
      const nextToken = tokens[i + 1] || '';
      const wordEntry = words.find(w => w.token === nextStemmed || w.token === nextToken);
      if (wordEntry) {
        // Invert score
        score -= wordEntry.score * 2;
        wordEntry.score = -wordEntry.score;
        // Move between positive/negative
        if (wordEntry.score > 0) {
          negative.push(nextToken);
          positive.push(nextToken); // was negative, now positive
        } else {
          positive.push(nextToken);
          negative.push(nextToken); // was positive, now negative
        }
      }
    }
  });
  
  // Intensifiers
  const intensifiers = ['very', 'really', 'extremely', 'incredibly', 'absolutely', 'totally', 'completely', 'utterly'];
  tokens.forEach((token, i) => {
    if (intensifiers.includes(token)) {
      const nextStemmed = stemmer.stem(tokens[i + 1] || '');
      const nextToken = tokens[i + 1] || '';
      const wordEntry = words.find(w => w.token === nextStemmed || w.token === nextToken);
      if (wordEntry) {
        score += wordEntry.score * 0.5; // Boost by 50%
        wordEntry.score *= 1.5;
      }
    }
  });
  
  const comparative = tokens.length > 0 ? score / tokens.length : 0;
  
  // Classify sentiment
  let sentiment = 'neutral';
  if (score > 0.5) sentiment = 'positive';
  else if (score < -0.5) sentiment = 'negative';
  
  // Urgency detection
  let urgency = 'normal';
  const urgentKeywords = ['urgent', 'critical', 'emergency', 'asap', 'immediately', 'blocked', 'down', 'outage'];
  if (urgentKeywords.some(k => text.toLowerCase().includes(k))) {
    urgency = 'high';
  }
  
  return {
    score: Math.round(score * 100) / 100,
    comparative: Math.round(comparative * 1000) / 1000,
    sentiment,
    urgency,
    tokens: stemmed.length,
    words,
    positive: [...new Set(positive)],
    negative: [...new Set(negative)]
  };
}

function analyzeTicketSentiment(ticket) {
  const text = [
    ticket.subject || '',
    ticket.message || '',
    ...(ticket.replies || []).map(r => r.message || '')
  ].join(' ');
  
  return analyzeSentiment(text);
}

function getSentimentTrend(replies) {
  if (!replies || replies.length < 2) return 'stable';
  
  const recentScores = replies
    .slice(-5)
    .map(r => analyzeSentiment(r.message).score);
  
  if (recentScores.length < 2) return 'stable';
  
  const first = recentScores[0];
  const last = recentScores[recentScores.length - 1];
  const diff = last - first;
  
  if (diff > 1) return 'improving';
  if (diff < -1) return 'declining';
  return 'stable';
}

module.exports = {
  analyzeSentiment,
  analyzeTicketSentiment,
  getSentimentTrend,
  DOMAIN_LEXICON
};
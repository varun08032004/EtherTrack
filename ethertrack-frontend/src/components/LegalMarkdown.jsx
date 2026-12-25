import React, { useEffect, useState } from 'react';
import './LegalMarkdown.css';

const LegalMarkdown = ({ docId, title, preloadedContent }) => {
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (preloadedContent) {
      setContent(preloadedContent);
      setLoading(false);
      return;
    }
    fetch(`/legal/${docId}.md`)
      .then(res => {
        if (!res.ok) throw new Error('Document not found');
        return res.text();
      })
      .then(text => setContent(text))
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, [docId, preloadedContent]);

  const parseMarkdown = (md) => {
    if (!md) return '';
    
    const lines = md.split('\n');
    const htmlParts = [];
    let inList = false;
    let listType = null; // 'ul' or 'ol'
    let inBlockquote = false;
    let blockquoteLines = [];
    
    const closeList = () => {
      if (inList) {
        htmlParts.push(`</${listType}>`);
        inList = false;
        listType = null;
      }
    };
    
    const closeBlockquote = () => {
      if (inBlockquote && blockquoteLines.length > 0) {
        htmlParts.push(`<blockquote>${blockquoteLines.join('<br>')}</blockquote>`);
        blockquoteLines = [];
        inBlockquote = false;
      }
    };
    
    const processInline = (text) => {
      return text
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>')
        .replace(/`(.*?)`/g, '<code>$1</code>')
        .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    };
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();
      
      // Headers
      if (trimmed.startsWith('### ')) {
        closeList();
        closeBlockquote();
        htmlParts.push(`<h3>${processInline(trimmed.slice(4))}</h3>`);
        continue;
      }
      if (trimmed.startsWith('## ')) {
        closeList();
        closeBlockquote();
        htmlParts.push(`<h2>${processInline(trimmed.slice(3))}</h2>`);
        continue;
      }
      if (trimmed.startsWith('# ')) {
        closeList();
        closeBlockquote();
        htmlParts.push(`<h1>${processInline(trimmed.slice(2))}</h1>`);
        continue;
      }
      
      // Horizontal rule
      if (trimmed === '---') {
        closeList();
        closeBlockquote();
        htmlParts.push('<hr>');
        continue;
      }
      
      // Blockquote
      if (trimmed.startsWith('> ')) {
        closeList();
        inBlockquote = true;
        blockquoteLines.push(processInline(trimmed.slice(2)));
        continue;
      } else if (inBlockquote && trimmed === '') {
        blockquoteLines.push('<br>');
        continue;
      } else if (inBlockquote) {
        closeBlockquote();
      }
      
      // Unordered list
      if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
        closeBlockquote();
        if (!inList || listType !== 'ul') {
          closeList();
          htmlParts.push('<ul>');
          inList = true;
          listType = 'ul';
        }
        htmlParts.push(`<li>${processInline(trimmed.slice(2))}</li>`);
        continue;
      } else if (inList && listType === 'ul' && trimmed === '') {
        continue;
      } else if (inList && listType === 'ul') {
        closeList();
      }
      
      // Ordered list
      const olMatch = trimmed.match(/^(\d+)\.\s+(.*)/);
      if (olMatch) {
        closeBlockquote();
        if (!inList || listType !== 'ol') {
          closeList();
          htmlParts.push('<ol>');
          inList = true;
          listType = 'ol';
        }
        htmlParts.push(`<li>${processInline(olMatch[2])}</li>`);
        continue;
      } else if (inList && listType === 'ol' && trimmed === '') {
        continue;
      } else if (inList && listType === 'ol') {
        closeList();
      }
      
      // Table
      if (trimmed.includes('|') && trimmed.startsWith('|') && trimmed.endsWith('|')) {
        closeList();
        closeBlockquote();
        const cells = trimmed.slice(1, -1).split('|').map(c => c.trim());
        const isHeader = i + 1 < lines.length && lines[i + 1].trim().match(/^\|[\s\-:]+\|$/);
        if (isHeader) {
          htmlParts.push('<table><thead><tr>' + cells.map(c => `<th>${processInline(c)}</th>`).join('') + '</tr></thead><tbody>');
          i++;
        } else if (htmlParts[htmlParts.length - 1]?.includes('<tbody>')) {
          htmlParts.push('<tr>' + cells.map(c => `<td>${processInline(c)}</td>`).join('') + '</tr>');
        } else {
          htmlParts.push('<table><tbody><tr>' + cells.map(c => `<td>${processInline(c)}</td>`).join('') + '</tr></tbody></table>');
        }
        continue;
      } else if (htmlParts[htmlParts.length - 1]?.includes('<tbody>') && !trimmed.includes('|')) {
        htmlParts.push('</tbody></table>');
      }
      
      // Empty line - skip, paragraphs handle spacing via CSS margins
      if (!trimmed) {
        closeList();
        closeBlockquote();
        continue;
      }
      
      // Paragraph
      closeList();
      closeBlockquote();
      htmlParts.push(`<p>${processInline(trimmed)}</p>`);
    }
    
    closeList();
    closeBlockquote();
    
    return htmlParts.join('\n');
  };

  if (loading) return <div className="legal-loading">Loading document...</div>;
  if (error) return <div className="legal-error">Failed to load document: {error}</div>;

  const htmlContent = parseMarkdown(content);

  // When used in modal, skip the outer legal-page wrapper
  const inModal = !!preloadedContent;
  const rendered = (
    <div className={inModal ? 'legal-content-rendered' : 'legal-document'}>
      {!inModal && (
        <header className="legal-header">
          <h1>{title}</h1>
          <p className="legal-meta">EtherTrack Technologies Private Limited</p>
        </header>
      )}
      <div className="legal-content-rendered" dangerouslySetInnerHTML={{ __html: htmlContent }} />
    </div>
  );

  return inModal ? rendered : (
    <div className="legal-page">
      {rendered}
    </div>
  );
};

export default LegalMarkdown;
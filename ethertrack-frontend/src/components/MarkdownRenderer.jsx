/**
 * components/MarkdownRenderer.jsx — EtherTrack
 * Safe Markdown renderer with DOMPurify sanitization
 */

import React, { useEffect, useRef } from 'react';
import DOMPurify from 'dompurify';

const MarkdownRenderer = ({ content, className = '' }) => {
  const containerRef = useRef(null);
  const prevContentRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || content === prevContentRef.current) return;

    try {
      // Simple markdown parsing (basic subset - for full markdown use a library)
      let html = content
        // Escape HTML first
        .replace(/&/g, '&')
        .replace(/</g, '<')
        .replace(/>/g, '>')
        // Headers
        .replace(/^### (.*$)/gim, '<h3>$1</h3>')
        .replace(/^## (.*$)/gim, '<h2>$1</h2>')
        .replace(/^# (.*$)/gim, '<h1>$1</h1>')
        // Bold and italic
        .replace(/\*\*(.*?)\*\*/gim, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/gim, '<em>$1</em>')
        .replace(/__(.*?)__/gim, '<strong>$1</strong>')
        .replace(/_(.*?)_/gim, '<em>$1</em>')
        // Code
        .replace(/`([^`]+)`/gim, '<code>$1</code>')
        // Links
        .replace(/\[([^\]]+)\]\(([^)]+)\)/gim, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
        // Lists
        .replace(/^\- (.*$)/gim, '<li>$1</li>')
        .replace(/^\* (.*$)/gim, '<li>$1</li>')
        .replace(/(<li>.*<\/li>)/gim, '<ul>$1</ul>')
        // Paragraphs
        .replace(/\n\n/gim, '</p><p>')
        .replace(/^(.+)$/gim, '<p>$1</p>')
        // Clean up
        .replace(/<p><\/p>/gim, '')
        .replace(/<p><h([1-3])>/gim, '<h$1>')
        .replace(/<\/h([1-3])><\/p>/gim, '</h$1>')
        .replace(/<p><ul>/gim, '<ul>')
        .replace(/<\/ul><\/p>/gim, '</ul>');

      // Sanitize with DOMPurify
      const cleanHtml = DOMPurify.sanitize(html, {
        ALLOWED_TAGS: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'strong', 'em', 'code', 'pre', 'ul', 'ol', 'li', 'a', 'br', 'hr', 'blockquote', 'table', 'thead', 'tbody', 'tr', 'th', 'td'],
        ALLOWED_ATTR: ['href', 'target', 'rel', 'class'],
        ALLOW_DATA_ATTR: false
      });

      containerRef.current.innerHTML = cleanHtml;
      prevContentRef.current = content;
    } catch (e) {
      console.error('[MarkdownRenderer] Render error:', e);
      containerRef.current.textContent = content;
    }
  }, [content]);

  return (
    <div
      ref={containerRef}
      className={`et-markdown ${className}`}
      style={{
        fontFamily: "'DM Mono', monospace",
        fontSize: '13px',
        lineHeight: '1.8',
        color: '#d6f5e3',
        background: '#0d1410',
        border: '1px solid #1a4d30',
        borderRadius: '12px',
        padding: '32px 36px',
        maxWidth: '800px',
        margin: '0 auto',
        overflow: 'auto'
      }}
    />
  );
};

export default MarkdownRenderer;
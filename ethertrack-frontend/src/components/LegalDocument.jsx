/**
 * components/LegalDocument.jsx — EtherTrack
 * Public legal document page with Markdown rendering
 */

import React, { useState, useEffect, useContext } from 'react';
import { useParams, Link } from 'react-router-dom';
import { AuthContext } from '../App';
import { apiFetch } from '../services/api';
import MarkdownRenderer from './MarkdownRenderer';

const LegalDocument = () => {
  const { documentId } = useParams();
  const { isAuthenticated, sessionChecked } = useContext(AuthContext);
  const [document, setDocument] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [hasScrolledToBottom, setHasScrolledToBottom] = useState(false);

  const DOCUMENT_TITLES = {
    terms_of_service: 'Terms of Service',
    privacy_policy: 'Privacy Policy',
    disclaimer: 'Disclaimer'
  };

  const DOCUMENT_ROUTES = {
    terms_of_service: '/legal/terms-of-service',
    privacy_policy: '/legal/privacy-policy',
    disclaimer: '/legal/disclaimer'
  };

  // Convert hyphenated documentId from URL to underscore format for API
  // Guard against undefined documentId
  const apiDocumentId = documentId ? documentId.replace(/-/g, '_') : null;

  useEffect(() => {
    if (!apiDocumentId || !DOCUMENT_TITLES[apiDocumentId]) {
      setError('Invalid document');
      setLoading(false);
      return;
    }

    const fetchDocument = async () => {
      try {
        const data = await apiFetch(`/api/legal/documents/${apiDocumentId}`);
        if (data) {
          setDocument(data);
        } else {
          setError('Document not found');
        }
      } catch (e) {
        console.error('[LegalDocument] Fetch error:', e);
        setError(e.message || 'Failed to load document');
      } finally {
        setLoading(false);
      }
    };

    fetchDocument();
  }, [apiDocumentId]);

  const handleScroll = (e) => {
    const { scrollTop, scrollHeight, clientHeight } = e.target;
    if (scrollTop + clientHeight >= scrollHeight - 50) {
      setHasScrolledToBottom(true);
    }
  };

  if (!sessionChecked) {
    return (
      <div style={{
        minHeight: '100vh',
        background: '#080c0a',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: "'DM Mono', monospace"
      }}>
        <div style={{ width: 20, height: 20, border: '2px solid #22c55e22', borderTopColor: '#22c55e', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  const title = DOCUMENT_TITLES[apiDocumentId] || 'Legal Document';

  if (loading) {
    return (
      <div style={{
        minHeight: '100vh',
        background: '#080c0a',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: "'DM Mono', monospace",
        color: '#22c55e'
      }}>
        <div style={{ width: 20, height: 20, border: '2px solid #22c55e22', borderTopColor: '#22c55e', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{
        minHeight: '100vh',
        background: '#080c0a',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: "'DM Mono', monospace",
        color: '#f87171'
      }}>
        <div style={{ textAlign: 'center', padding: 40 }}>
          <h2>⚠ Failed to load document</h2>
          <p style={{ marginTop: 12, color: '#86efac99' }}>{error}</p>
          <Link to="/" style={{ color: '#22c55e', marginTop: 16, display: 'inline-block' }}>← Back to Home</Link>
        </div>
      </div>
    );
  }

  if (!document) {
    return (
      <div style={{
        minHeight: '100vh',
        background: '#080c0a',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: "'DM Mono', monospace",
        color: '#86efac99'
      }}>
        <div style={{ textAlign: 'center', padding: 40 }}>
          <h2>Document not found</h2>
          <Link to="/" style={{ color: '#22c55e', marginTop: 16, display: 'inline-block' }}>← Back to Home</Link>
        </div>
      </div>
    );
  }

  const formatDate = (dateStr) => {
    if (!dateStr) return '—';
    try {
      return new Date(dateStr).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@300;400;500&display=swap');
        * { box-sizing: border-box; }
        .ld-root { min-height: 100vh; background: #060908; font-family: 'DM Mono', monospace; color: #f0fdf4; position: relative; padding: 40px 24px 80px; }
        .ld-root::before { content: ''; position: fixed; inset: 0; z-index: 0; background-image: linear-gradient(rgba(34,197,94,0.025) 1px,transparent 1px), linear-gradient(90deg,rgba(34,197,94,0.025) 1px,transparent 1px); background-size: 44px 44px; pointer-events: none; }
        .ld-wrap { position: relative; z-index: 1; max-width: 860px; margin: 0 auto; }
        .ld-label { font-size: 9px; color: #4ade8077; letter-spacing: .2em; margin-bottom: 6px; }
        .ld-title { font-size: 28px; font-weight: 500; color: #f0fdf4; margin-bottom: 2px; letter-spacing: .02em; }
        .ld-title span { color: #22c55e; }
        .ld-sub { font-size: 10px; color: #4ade8066; letter-spacing: .1em; margin-bottom: 32px; }
        .ld-meta { display: flex; flex-wrap: wrap; gap: 16px; margin-bottom: 24px; padding: 16px; background: #080c0a; border: 1px solid #1a4d30; border-radius: 8px; font-size: 11px; color: #86efac88; }
        .ld-meta-item { display: flex; align-items: center; gap: 6px; }
        .ld-meta-label { color: #4ade8055; font-weight: 500; letter-spacing: .08em; }
        .ld-actions { display: flex; gap: 12px; margin-bottom: 32px; flex-wrap: wrap; }
        .ld-btn { padding: 10px 20px; border-radius: 8px; border: 1px solid #22c55e44; background: transparent; color: #22c55e; cursor: pointer; font-family: 'DM Mono', monospace; font-size: 10px; letter-spacing: .08em; transition: all .2s; text-decoration: none; display: inline-flex; align-items: center; }
        .ld-btn:hover { background: #0d2e1f; border-color: #22c55e; }
        .ld-btn-secondary { border-color: #60a5fa44; color: #60a5fa; }
        .ld-btn-secondary:hover { background: #0a1628; border-color: #60a5fa; }
        .ld-content { animation: fadeUp .35s ease both; }
        .ld-scroll-container { max-height: 60vh; overflow-y: auto; padding-right: 8px; margin-bottom: 24px; border: 1px solid #1a4d30; border-radius: 8px; background: #080c0a; }
        .ld-scroll-container::-webkit-scrollbar { width: 8px; }
        .ld-scroll-container::-webkit-scrollbar-track { background: #060908; border-radius: 4px; }
        .ld-scroll-container::-webkit-scrollbar-thumb { background: #22c55e44; border-radius: 4px; }
        .ld-scroll-container::-webkit-scrollbar-thumb:hover { background: #22c55e; }
        .ld-read-confirm { margin-top: 16px; padding: 16px; background: #080c0a; border: 1px solid #1a4d30; border-radius: 8px; display: flex; align-items: center; gap: 12px; }
        .ld-read-confirm input[type="checkbox"] { width: 18px; height: 18px; accent-color: #22c55e; cursor: pointer; flex-shrink: 0; }
        .ld-read-confirm label { font-size: 12px; color: #d6f5e3; cursor: pointer; line-height: 1.5; }
        .ld-read-confirm input[type="checkbox"]:disabled + span { opacity: 0.5; cursor: not-allowed; }
        @keyframes fadeUp { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        .ld-footer { margin-top: 40px; padding-top: 24px; border-top: 1px solid #1a4d30; text-align: center; font-size: 11px; color: #86efac55; }
        @media(max-width: 640px) { .ld-title { font-size: 22px; } .ld-actions { flex-direction: column; } .ld-btn { width: 100%; justify-content: center; } }
      `}</style>

      <div className="ld-root">
        <div className="ld-wrap">
          <div className="ld-label">ETHERTRACK · LEGAL</div>
          <div className="ld-title">{title}</div>
          <div className="ld-sub">OFFICIAL PLATFORM POLICY · READ CAREFULLY</div>

          <div className="ld-meta">
            <div className="ld-meta-item">
              <span className="ld-meta-label">VERSION</span>
              <span>{document.version || '—'}</span>
            </div>
            <div className="ld-meta-item">
              <span className="ld-meta-label">EFFECTIVE</span>
              <span>{formatDate(document.effective_at)}</span>
            </div>
            <div className="ld-meta-item">
              <span className="ld-meta-label">PUBLISHED</span>
              <span>{formatDate(document.published_at)}</span>
            </div>
            <div className="ld-meta-item">
              <span className="ld-meta-label">SOURCE</span>
              <span>{document.source || 'database'}</span>
            </div>
          </div>

          <div className="ld-actions">
            <a href={DOCUMENT_ROUTES[apiDocumentId] || '#'} className="ld-btn" target="_blank" rel="noopener noreferrer">
              📄 Open Full Document
            </a>
            {isAuthenticated && (
              <Link to="/edit-profile?tab=legal" className="ld-btn ld-btn-secondary">
                ⚖ Review in Profile
              </Link>
            )}
            {!isAuthenticated && (
              <Link to="/signup" className="ld-btn ld-btn-secondary">
                📝 Create Account
              </Link>
            )}
          </div>

          <div className="ld-scroll-container" onScroll={handleScroll}>
            <div className="ld-content" style={{ padding: '32px 36px' }}>
              <MarkdownRenderer content={document.content} />
            </div>
          </div>

          {/* Scroll-to-read confirmation */}
          <div className="ld-read-confirm">
            <input
              type="checkbox"
              id="read-confirm"
              checked={hasScrolledToBottom}
              disabled={!hasScrolledToBottom}
              onChange={() => {}}
            />
            <label htmlFor="read-confirm">
              <strong>I have read and understood the entire document above.</strong>
              {hasScrolledToBottom ? ' ✅' : ' (Scroll to the bottom to enable)'}
            </label>
          </div>

          <div className="ld-footer">
            EtherTrack Technologies Private Limited · CIN: U62090PN2026PTC257708 · Flat 306, Truspace Prima Angulus, Patil Wasti, Patil Nagar, Baner Gaon, Balewadi, Pune, Maharashtra 411045, India
          </div>
        </div>
      </div>
    </>
  );
};

export default LegalDocument;
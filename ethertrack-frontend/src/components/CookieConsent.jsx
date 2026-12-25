/**
 * components/CookieConsent.jsx — EtherTrack
 * Production-ready cookie consent banner with accept/reject/manage options
 * Gates Google Analytics behind explicit consent
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { X, Cookie, CheckCircle2, Settings } from 'lucide-react';
import { apiFetch } from '../services/api';
import { AuthContext } from '../App';
import { useContext } from 'react';

const CookieConsent = () => {
  const { isAuthenticated, dbUser } = useContext(AuthContext);
  const [showBanner, setShowBanner] = useState(false);
  const [showPreferences, setShowPreferences] = useState(false);
  const [consentStatus, setConsentStatus] = useState({
    analytics: null, // null = not decided, true = granted, false = rejected
  });
  const [saving, setSaving] = useState(false);
  const [mounted, setMounted] = useState(false);

  // Check for existing consent on mount
  useEffect(() => {
    setMounted(true);
    
    // First check localStorage for anonymous consent
    const anonymousConsent = localStorage.getItem('et_cookie_consent');
    if (anonymousConsent) {
      try {
        const parsed = JSON.parse(anonymousConsent);
        setConsentStatus(parsed);
        setShowBanner(false);
        return;
      } catch {}
    }

    // If authenticated, fetch from backend
    if (isAuthenticated) {
      fetchUserConsent();
    } else {
      // Show banner for anonymous users
      setShowBanner(true);
    }
  }, [isAuthenticated]);

  const fetchUserConsent = async () => {
    try {
      const data = await apiFetch('/api/legal/consents');
      if (data?.consents?.analytics) {
        setConsentStatus({ analytics: data.consents.analytics.status === 'granted' });
      }
    } catch (e) {
      console.warn('[CookieConsent] Failed to fetch user consent:', e.message);
    }
    setShowBanner(!consentStatus.analytics); // Show if not decided
  };

  const handleConsent = useCallback(async (granted) => {
    const newStatus = { analytics: granted };
    setConsentStatus(newStatus);
    
    // Save to localStorage for anonymous users
    localStorage.setItem('et_cookie_consent', JSON.stringify(newStatus));
    
    // If authenticated, save to backend
    if (isAuthenticated) {
      setSaving(true);
      try {
        await apiFetch('/api/legal/consents', {
          method: 'POST',
          body: JSON.stringify({ purpose: 'analytics', status: granted ? 'granted' : 'withdrawn' })
        });
      } catch (e) {
        console.warn('[CookieConsent] Failed to save consent:', e.message);
      } finally {
        setSaving(false);
      }
    }
    
    // Initialize analytics if granted
    if (granted) {
      initializeAnalytics();
    }
    
    setShowBanner(false);
    setShowPreferences(false);
  }, [isAuthenticated]);

  const handleRejectAll = () => handleConsent(false);
  const handleAcceptAll = () => handleConsent(true);

  const togglePreferences = () => setShowPreferences(!showPreferences);

  // Initialize Google Analytics
  const initializeAnalytics = useCallback(() => {
    if (window.gtagInitialized) return;
    
    const GA_MEASUREMENT_ID = process.env.REACT_APP_GA_MEASUREMENT_ID;
    if (!GA_MEASUREMENT_ID) return;

    // Load gtag script
    const script1 = document.createElement('script');
    script1.async = true;
    script1.src = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;
    document.head.appendChild(script1);

    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() {
      window.dataLayer.push(arguments);
    };
    window.gtag('js', new Date());
    window.gtag('config', GA_MEASUREMENT_ID, {
      send_page_view: false // We'll send page views manually
    });
    
    window.gtagInitialized = true;
    console.log('[CookieConsent] Google Analytics initialized');
  }, []);

  // If consent already granted on mount, initialize analytics
  useEffect(() => {
    if (mounted && consentStatus.analytics === true) {
      initializeAnalytics();
    }
  }, [mounted, consentStatus.analytics, initializeAnalytics]);

  if (!mounted || !showBanner) return null;

  return (
    <>
      <style>{`
        .cc-banner {
          position: fixed;
          bottom: 24px;
          right: 24px;
          left: 24px;
          max-width: 520px;
          margin: 0 auto;
          z-index: 9999;
          animation: ccSlideUp 0.3s ease-out;
          font-family: 'DM Mono', monospace;
        }
        @keyframes ccSlideUp {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .cc-card {
          background: #0d1410;
          border: 1px solid #1a4d30;
          border-radius: 14px;
          padding: 24px;
          box-shadow: 0 20px 60px rgba(0,0,0,0.5);
        }
        .cc-header {
          display: flex;
          align-items: flex-start;
          gap: 12px;
          margin-bottom: 16px;
        }
        .cc-icon {
          width: 32px;
          height: 32px;
          border-radius: 8px;
          background: linear-gradient(135deg, #22c55e22, #052e16);
          border: 1px solid #22c55e33;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          color: #22c55e;
        }
        .cc-title { font-size: 14px; font-weight: 500; color: #f0fdf4; margin-bottom: 4px; }
        .cc-subtitle { font-size: 11px; color: #86efac88; line-height: 1.5; }
        .cc-text { font-size: 12px; color: #d6f5e3; line-height: 1.7; margin-bottom: 20px; }
        .cc-text a { color: #22c55e; text-decoration: underline; }
        .cc-buttons { display: flex; gap: 10px; flex-wrap: wrap; }
        .cc-btn {
          padding: 10px 20px;
          border-radius: 8px;
          font-family: 'DM Mono', monospace;
          font-size: 11px;
          font-weight: 500;
          letter-spacing: 0.08em;
          cursor: pointer;
          transition: all 0.2s;
          border: none;
        }
        .cc-btn-primary {
          background: linear-gradient(135deg, #22c55e, #16a34a);
          color: #000;
          flex: 1;
        }
        .cc-btn-primary:hover { opacity: 0.9; }
        .cc-btn-secondary {
          background: transparent;
          color: #86efac;
          border: 1px solid #1a4d30;
          flex: 1;
        }
        .cc-btn-secondary:hover { border-color: #22c55e; color: #22c55e; }
        .cc-btn-outline {
          background: transparent;
          color: #60a5fa;
          border: 1px solid #1a4d30;
          padding: 10px 16px;
        }
        .cc-btn-outline:hover { border-color: #60a5fa; }
        .cc-preferences {
          margin-top: 16px;
          padding-top: 16px;
          border-top: 1px solid #1a4d30;
          animation: ccFadeIn 0.2s ease;
        }
        @keyframes ccFadeIn { from { opacity: 0; } to { opacity: 1; } }
        .cc-pref-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 12px 0;
        }
        .cc-pref-info { display: flex; flex-direction: column; gap: 2px; }
        .cc-pref-label { font-size: 11px; font-weight: 500; color: #f0fdf4; }
        .cc-pref-desc { font-size: 10px; color: #86efac88; }
        .cc-toggle {
          position: relative;
          width: 44px;
          height: 24px;
          border-radius: 12px;
          background: #0f2a1a;
          border: 1px solid #1a4d30;
          cursor: pointer;
          transition: all 0.2s;
        }
        .cc-toggle.on { background: #16a34a; border-color: #22c55e; }
        .cc-toggle-thumb {
          position: absolute;
          top: 2px;
          left: 2px;
          width: 18px;
          height: 18px;
          border-radius: 10px;
          background: #86efac88;
          transition: all 0.2s;
        }
        .cc-toggle.on .cc-toggle-thumb { transform: translateX(20px); background: #fff; }
        .cc-close {
          position: absolute;
          top: 12px;
          right: 12px;
          background: none;
          border: none;
          color: #86efac55;
          cursor: pointer;
          padding: 4px;
          font-size: 16px;
          line-height: 1;
        }
        .cc-close:hover { color: #22c55e; }
        @media (max-width: 480px) {
          .cc-banner { bottom: 12px; right: 12px; left: 12px; }
          .cc-btn { flex: 1 1 100%; }
        }
      `}</style>

      <div className="cc-banner" role="dialog" aria-label="Cookie consent">
        <button className="cc-close" onClick={() => setShowBanner(false)} aria-label="Dismiss">
          <X size={18} />
        </button>
        
        <div className="cc-card">
          {!showPreferences ? (
            <>
              <div className="cc-header">
                <div className="cc-icon"><Cookie size={18} /></div>
                <div>
                  <div className="cc-title">Cookie Preferences</div>
                  <div className="cc-subtitle">We use cookies to improve your experience</div>
                </div>
              </div>
              <p className="cc-text">
                We use <strong>essential cookies</strong> for authentication, security, and platform functionality.
                These cannot be disabled.
                <br />
                With your consent, we also use <strong>Google Analytics</strong> to understand how you use the platform
                and improve our services. <Link to="/legal/privacy-policy">Learn more in our Privacy Policy</Link>.
              </p>
              <div className="cc-buttons">
                <button className="cc-btn cc-btn-secondary" onClick={handleRejectAll} disabled={saving}>
                  {saving ? '…' : 'Reject Analytics'}
                </button>
                <button className="cc-btn cc-btn-primary" onClick={handleAcceptAll} disabled={saving}>
                  {saving ? '…' : 'Accept Analytics'}
                </button>
              </div>
              <button className="cc-btn cc-btn-outline" onClick={togglePreferences} style={{ width: '100%', marginTop: '12px' }}>
                <Settings size={14} style={{ verticalAlign: 'middle', marginRight: '6px' }} />
                Manage Preferences
              </button>
            </>
          ) : (
            <div className="cc-preferences">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <div className="cc-title">Manage Preferences</div>
                <button className="cc-close" onClick={togglePreferences} aria-label="Close preferences"><X size={18} /></button>
              </div>
              <p className="cc-text" style={{ marginBottom: '16px', fontSize: '11px' }}>
                Essential cookies are always enabled. Optional analytics cookies require your consent.
              </p>
              
              <div className="cc-pref-row">
                <div className="cc-pref-info">
                  <span className="cc-pref-label">Essential Cookies</span>
                  <span className="cc-pref-desc">Required for authentication, security, session management</span>
                </div>
                <div className="cc-toggle on" style={{ pointerEvents: 'none' }} aria-disabled="true">
                  <div className="cc-toggle-thumb" />
                </div>
              </div>
              
              <div className="cc-pref-row">
                <div className="cc-pref-info">
                  <span className="cc-pref-label">Analytics Cookies</span>
                  <span className="cc-pref-desc">Google Analytics — anonymous usage data for platform improvements</span>
                </div>
                <div
                  className={`cc-toggle ${consentStatus.analytics === true ? 'on' : ''}`}
                  onClick={() => handleConsent(consentStatus.analytics !== true)}
                  disabled={saving}
                  role="switch"
                  aria-checked={consentStatus.analytics === true}
                >
                  <div className="cc-toggle-thumb" />
                </div>
              </div>
              
              <div style={{ marginTop: '20px', display: 'flex', gap: '10px' }}>
                <button className="cc-btn cc-btn-secondary" onClick={handleRejectAll} disabled={saving} style={{ flex: 1 }}>
                  Reject All
                </button>
                <button className="cc-btn cc-btn-primary" onClick={handleAcceptAll} disabled={saving} style={{ flex: 1 }}>
                  Accept All
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default CookieConsent;
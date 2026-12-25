/**
 * LegalDocument.test.jsx — Tests for legal document pages and consent flow
 */

import React from 'react';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import LegalDocument from './LegalDocument';
import CookieConsent from './CookieConsent';
import Signup from './Signup';

// Define mock auth context value at top level for use in tests
const mockAuthContextValue = {
  isAuthenticated: false,
  sessionChecked: true,
  user: null,
  dbUser: null,
  handleLogin: jest.fn(),
  handleLogout: jest.fn(),
  handleKycComplete: jest.fn(),
  kycCompleted: false,
  setKycCompleted: jest.fn(),
  planSelected: false,
  setPlanSelected: jest.fn(),
  setDbUser: jest.fn(),
};

// Mock firebase before any component imports it
jest.mock('firebase/app', () => ({
  initializeApp: jest.fn(),
  getApps: jest.fn(() => []),
  getApp: jest.fn(),
}));

jest.mock('firebase/auth', () => ({
  getAuth: jest.fn(),
  signInWithPopup: jest.fn(),
  GoogleAuthProvider: jest.fn(),
  FacebookAuthProvider: jest.fn(),
  onAuthStateChanged: jest.fn(),
  signOut: jest.fn(),
}));

jest.mock('firebase/firestore', () => ({
  getFirestore: jest.fn(),
  collection: jest.fn(),
  doc: jest.fn(),
  getDoc: jest.fn(),
  setDoc: jest.fn(),
}));

// Mock firebase config
jest.mock('../firebaseConfigure', () => ({
  firebaseConfig: {
    apiKey: 'test-api-key',
    authDomain: 'test-project.firebaseapp.com',
    projectId: 'test-project',
    storageBucket: 'test-project.appspot.com',
    messagingSenderId: '123456789',
    appId: '1:123456789:web:abcdef',
  },
  app: {},
  auth: {},
  db: {},
}));

// Mock Signup component to avoid image imports and firebase dependencies
jest.mock('./Signup', () => {
  return function MockSignup({ children, ...props }) {
    return <div data-testid="mock-signup" {...props}>{children}</div>;
  };
});

// Mock legal documents for apiFetch
const mockLegalDocuments = {
  terms_of_service: {
    document_id: 'terms_of_service',
    version: '2026-10-15',
    content: '# Terms of Service\n\n## 1. Agreement\n\nThese are the terms.',
    content_hash: 'abc123',
    effective_at: '2026-10-15T00:00:00Z',
    published_at: '2026-10-15T00:00:00Z',
  },
  privacy_policy: {
    document_id: 'privacy_policy',
    version: '2026-10-15',
    content: '# Privacy Policy\n\n## 1. Data Collection\n\nWe collect data.',
    content_hash: 'def456',
    effective_at: '2026-10-15T00:00:00Z',
    published_at: '2026-10-15T00:00:00Z',
  },
  disclaimer: {
    document_id: 'disclaimer',
    version: '2026-10-15',
    content: '# Disclaimer\n\n## 1. General\n\nThis is a disclaimer.',
    content_hash: 'ghi789',
    effective_at: '2026-10-15T00:00:00Z',
    published_at: '2026-10-15T00:00:00Z',
  },
};

// Mock AuthContext with inline context creation to avoid hoisting issues
jest.mock('../App', () => {
  const mockReact = require('react');
  const mockAuthContextValueForFactory = {
    isAuthenticated: false,
    sessionChecked: true,
    user: null,
    dbUser: null,
    handleLogin: jest.fn(),
    handleLogout: jest.fn(),
    handleKycComplete: jest.fn(),
    kycCompleted: false,
    setKycCompleted: jest.fn(),
    planSelected: false,
    setPlanSelected: jest.fn(),
    setDbUser: jest.fn(),
  };
  const mockAuthContext = mockReact.createContext(mockAuthContextValueForFactory);
  return { AuthContext: mockAuthContext };
});

// Mock apiFetch with default implementation
jest.mock('../services/api', () => ({
  apiFetch: jest.fn((path) => {
    const docId = path.split('/').pop();
    const doc = mockLegalDocuments[docId];
    if (doc) {
      return Promise.resolve(doc);
    }
    return Promise.reject(new Error('Not found'));
  }),
  authAPI: {
    me: jest.fn(),
    verifyEmail: jest.fn(),
    register: jest.fn(),
    login: jest.fn(),
  },
}));

// Get the mocked AuthContext for use in tests
const { AuthContext: MockAuthContext } = require('../App');

const renderWithProviders = (component, initialEntries = ['/']) => {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <MockAuthContext.Provider value={mockAuthContextValue}>
        <Routes>
          <Route path="/legal/:documentId" element={component} />
        </Routes>
      </MockAuthContext.Provider>
    </MemoryRouter>
  );
};

const renderWithoutRoutes = (component) => {
  return render(
    <MemoryRouter>
      <MockAuthContext.Provider value={mockAuthContextValue}>
        {component}
      </MockAuthContext.Provider>
    </MemoryRouter>
  );
};

describe('LegalDocument Component', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    mockAuthContextValue.isAuthenticated = false;
    mockAuthContextValue.sessionChecked = true;
  });

  test('renders Terms of Service document', async () => {
    renderWithProviders(<LegalDocument />, ['/legal/terms_of_service']);
    
    await waitFor(() => {
      expect(screen.getByText('Terms of Service')).toBeInTheDocument();
    });
    
    await waitFor(() => {
      expect(screen.getByText('These are the terms.')).toBeInTheDocument();
    });
  });

  test('renders Privacy Policy document', async () => {
    renderWithProviders(<LegalDocument />, ['/legal/privacy_policy']);
    
    await waitFor(() => {
      expect(screen.getByText('Privacy Policy')).toBeInTheDocument();
    });
  });

  test('renders Disclaimer document', async () => {
    renderWithProviders(<LegalDocument />, ['/legal/disclaimer']);
    
    await waitFor(() => {
      expect(screen.getByText('Disclaimer')).toBeInTheDocument();
    });
  });

  test('shows loading state initially', () => {
    // Override mock to never resolve
    require('../services/api').apiFetch.mockImplementation(() => new Promise(() => {}));

    renderWithProviders(<LegalDocument />, ['/legal/terms_of_service']);
    
    // Spinner is a div with animation: spin
    const spinner = document.querySelector('div[style*="animation: spin"]');
    expect(spinner).toBeInTheDocument();
  });

  test('shows error state when document fetch fails', async () => {
    require('../services/api').apiFetch.mockRejectedValue(new Error('Network error'));

    renderWithProviders(<LegalDocument />, ['/legal/terms_of_service']);
    
    await waitFor(() => {
      expect(screen.getByText('Network error')).toBeInTheDocument();
    });
  });
});

describe('CookieConsent Component', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    delete window.gtagInitialized;
    delete window.dataLayer;
    delete window.gtag;
  });

  test('shows banner when no consent stored', async () => {
    mockAuthContextValue.isAuthenticated = false;
    require('../services/api').apiFetch.mockResolvedValue({ consents: {} });
    
    renderWithoutRoutes(<CookieConsent />);
    
    await waitFor(() => {
      expect(screen.getByText('Cookie Preferences')).toBeInTheDocument();
    });
  });

  test('does not show banner when analytics consent granted in localStorage', () => {
    localStorage.setItem('et_cookie_consent', JSON.stringify({ analytics: true }));
    mockAuthContextValue.isAuthenticated = false;
    
    renderWithoutRoutes(<CookieConsent />);
    
    expect(screen.queryByText('Cookie Preferences')).not.toBeInTheDocument();
  });

  test('does not show banner when analytics consent rejected in localStorage', () => {
    localStorage.setItem('et_cookie_consent', JSON.stringify({ analytics: false }));
    mockAuthContextValue.isAuthenticated = false;
    
    renderWithoutRoutes(<CookieConsent />);
    
    expect(screen.queryByText('Cookie Preferences')).not.toBeInTheDocument();
  });

  test('accepts analytics consent and stores in localStorage', async () => {
    mockAuthContextValue.isAuthenticated = false;
    require('../services/api').apiFetch.mockResolvedValue({ consents: {} });
    
    renderWithoutRoutes(<CookieConsent />);
    
    await waitFor(() => {
      expect(screen.getByText('Cookie Preferences')).toBeInTheDocument();
    });
    
    fireEvent.click(screen.getByText('Accept Analytics'));
    
    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem('et_cookie_consent'));
      expect(stored.analytics).toBe(true);
    });
  });

  test('rejects analytics consent and stores in localStorage', async () => {
    mockAuthContextValue.isAuthenticated = false;
    require('../services/api').apiFetch.mockResolvedValue({ consents: {} });
    
    renderWithoutRoutes(<CookieConsent />);
    
    await waitFor(() => {
      expect(screen.getByText('Cookie Preferences')).toBeInTheDocument();
    });
    
    fireEvent.click(screen.getByText('Reject Analytics'));
    
    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem('et_cookie_consent'));
      expect(stored.analytics).toBe(false);
    });
  });

  test('opens preferences panel when Manage Preferences clicked', async () => {
    mockAuthContextValue.isAuthenticated = false;
    require('../services/api').apiFetch.mockResolvedValue({ consents: {} });
    
    renderWithoutRoutes(<CookieConsent />);
    
    await waitFor(() => {
      expect(screen.getByText('Cookie Preferences')).toBeInTheDocument();
    });
    
    fireEvent.click(screen.getByText('Manage Preferences'));
    
    await waitFor(() => {
      expect(screen.getByText('Manage Preferences')).toBeInTheDocument(); // Title in panel
      expect(screen.getByText('Essential Cookies')).toBeInTheDocument();
      expect(screen.getByText('Analytics Cookies')).toBeInTheDocument();
    });
  });
});
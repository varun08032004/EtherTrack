/**
 * lib/consentPurposes.js — EtherTrack
 * Centralized consent purpose definitions
 */

const CONSENT_PURPOSES = {
    ANALYTICS: 'analytics',
    // Future: MARKETING: 'marketing',
    // Future: PERSONALIZATION: 'personalization'
};

const CONSENT_PURPOSE_METADATA = {
    analytics: {
        label: 'Analytics & Performance',
        description: 'Allow Google Analytics to collect anonymous usage data to help us improve the platform',
        required: false,
        cookieNames: ['_ga', '_gid', '_gat', '_ga_*'],
        thirdPartyDomains: ['google-analytics.com', 'googletagmanager.com'],
        privacyPolicySection: 'Section 7.2'
    }
};

function getConsentPurpose(purpose) {
    return CONSENT_PURPOSE_METADATA[purpose] || null;
}

function getAllConsentPurposes() {
    return Object.values(CONSENT_PURPOSES);
}

function isValidConsentPurpose(purpose) {
    return Object.values(CONSENT_PURPOSES).includes(purpose);
}

module.exports = {
    CONSENT_PURPOSES,
    CONSENT_PURPOSE_METADATA,
    getConsentPurpose,
    getAllConsentPurposes,
    isValidConsentPurpose
};
// lib/firebaseAdmin.js — EtherTrack
// Centralised Firebase Admin SDK initialisation.
'use strict';

const admin = require('firebase-admin');

// Skip initialization in test environment
if (process.env.NODE_ENV === 'test') {
  console.log('[firebaseAdmin] Test environment detected, skipping initialization');
  module.exports = admin;
} else {
  if (!admin.apps.length) {
    const required = ['FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY'];
    const missing  = required.filter(k => !process.env[k]);

    if (missing.length) {
      throw new Error(
        `[firebaseAdmin] FATAL: Missing required environment variables:\n  ${missing.join('\n  ')}\n` +
        'Firebase Admin SDK will not function. Set these in your .env file.'
      );
    }

    admin.initializeApp({
      credential: admin.credential.cert({
        projectId:   process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey:  process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
      }),
    });

    console.log('✅ Firebase Admin SDK initialised');
  }

  module.exports = admin;
}
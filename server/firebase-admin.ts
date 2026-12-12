import fs from 'node:fs';
import path from 'node:path';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export interface FirebaseAppletConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket: string;
}

const configPath = path.resolve(import.meta.dirname, '../firebase-applet-config.json');
const rawConfig = JSON.parse(fs.readFileSync(configPath, 'utf8')) as FirebaseAppletConfig;

if (
  !rawConfig.projectId ||
  rawConfig.projectId.includes('remixed-project-id') ||
  rawConfig.firestoreDatabaseId.includes('remixed-firestore-database-id')
) {
  throw new Error('Firebase configuration contains uninitialized placeholder values.');
}

export const FIREBASE_CONFIG = rawConfig;
export const FIREBASE_PROJECT_ID = rawConfig.projectId;
export const FIRESTORE_DATABASE_ID = rawConfig.firestoreDatabaseId || '(default)';
export const BOOTSTRAPPED_ADMIN_EMAIL = 'queenkay110025@gmail.com';

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: FIREBASE_PROJECT_ID });

export const adminAuth = getAuth(adminApp);

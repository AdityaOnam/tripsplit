"use client";
import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from "firebase/firestore";

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export const firebaseConfigured = Boolean(config.apiKey && config.projectId);

let app: FirebaseApp | undefined;
let _db: Firestore | undefined;
let _auth: Auth | undefined;

function ensureApp() {
  if (!firebaseConfigured) throw new Error("Firebase is not configured. Copy .env.example to .env.local.");
  if (!app) app = getApps().length ? getApp() : initializeApp(config);
  return app;
}

export function db(): Firestore {
  if (_db) return _db;
  const a = ensureApp();
  try {
    // Offline cache: writes queue while offline and replay on reconnect.
    _db = initializeFirestore(a, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  } catch {
    _db = getFirestore(a);
  }
  return _db;
}

export function auth(): Auth {
  if (!_auth) _auth = getAuth(ensureApp());
  return _auth;
}

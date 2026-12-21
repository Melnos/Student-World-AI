// @ts-ignore
import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
// @ts-ignore
import { getAuth, type Auth } from "firebase/auth";
// @ts-ignore
import { getFirestore, type Firestore } from "firebase/firestore";
// @ts-ignore
import { getStorage, type FirebaseStorage } from "firebase/storage";
// @ts-ignore
import { getFunctions, type Functions } from "firebase/functions";

const firebaseConfig = {
  apiKey: (import.meta.env.VITE_FIREBASE_API_KEY as string) || "",
  authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string) || "",
  projectId: (import.meta.env.VITE_FIREBASE_PROJECT_ID as string) || "",
  storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string) || "",
  messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string) || "",
  appId: (import.meta.env.VITE_FIREBASE_APP_ID as string) || "",
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.projectId &&
  firebaseConfig.appId
);

let app: FirebaseApp | undefined;
let auth: Auth | undefined;
let db: Firestore | undefined;
let storage: FirebaseStorage | undefined;
let functions: Functions | undefined;

if (isFirebaseConfigured) {
  try {
    app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
    auth = getAuth(app);
    db = getFirestore(app);
    storage = getStorage(app);
    functions = getFunctions(app);
  } catch (e) {
    console.error("Failed to initialize Firebase:", e);
  }
}

export { app as firebaseApp, auth as firebaseAuth, db as firebaseFirestore, storage as firebaseStorage, functions as firebaseFunctions };



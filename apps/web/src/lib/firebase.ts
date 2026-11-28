import { getApp, getApps, initializeApp, type FirebaseOptions } from "firebase/app";
import {
  FacebookAuthProvider,
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
} from "firebase/auth";
import { getDatabase } from "firebase/database";

function requireConfigValue(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(`Missing Firebase client configuration: ${name}`);
  }
  return value;
}

function getFirebaseConfig(): FirebaseOptions {
  return {
    apiKey: requireConfigValue(
      "NEXT_PUBLIC_FIREBASE_API_KEY",
      process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    ),
    authDomain: requireConfigValue(
      "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN",
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    ),
    projectId: requireConfigValue(
      "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    ),
    databaseURL: requireConfigValue(
      "NEXT_PUBLIC_FIREBASE_DATABASE_URL",
      process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
    ),
    messagingSenderId: requireConfigValue(
      "NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID",
      process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    ),
    appId: requireConfigValue(
      "NEXT_PUBLIC_FIREBASE_APP_ID",
      process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    ),
  };
}

export function getFirebaseApp() {
  if (getApps().length > 0) {
    return getApp();
  }

  return initializeApp(getFirebaseConfig());
}

export function getVoxaRealtimeDatabase() {
  return getDatabase(getFirebaseApp());
}

export async function signInWithSocialProvider(
  providerName: "google" | "facebook"
): Promise<string> {
  const auth = getAuth(getFirebaseApp());
  const provider =
    providerName === "google"
      ? new GoogleAuthProvider()
      : new FacebookAuthProvider();
  const result = await signInWithPopup(auth, provider);
  return result.user.getIdToken();
}

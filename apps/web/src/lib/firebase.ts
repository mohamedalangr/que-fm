import { getApp, getApps, initializeApp, type FirebaseOptions } from "firebase/app";
import {
  FacebookAuthProvider,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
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
  try {
    const result = await signInWithPopup(auth, provider);
    return result.user.getIdToken();
  } catch (err: unknown) {
    const code = (err as { code?: string } | null)?.code || "";
    if (
      code === "auth/popup-blocked" ||
      code === "auth/operation-not-supported-in-this-environment"
    ) {
      await signInWithRedirect(auth, provider);
      throw new Error("Redirecting to sign in...");
    }
    if (
      code === "auth/popup-closed-by-user" ||
      code === "auth/cancelled-popup-request"
    ) {
      throw new Error("Sign-in window was closed before completing. Please try again.");
    }
    throw err;
  }
}

export async function consumeSocialRedirectResult(): Promise<string | null> {
  try {
    const auth = getAuth(getFirebaseApp());
    const result = await getRedirectResult(auth);
    if (result?.user) {
      return result.user.getIdToken();
    }
  } catch {
    // ignore
  }
  return null;
}

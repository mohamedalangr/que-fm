import { createVoxaClient } from "@voxa/shared";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

export const AUTH_TOKEN_KEY = "voxa_auth_token";
export const AUTH_USER_KEY = "voxa_auth_user";

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(AUTH_TOKEN_KEY);
}

export function setStoredAuth(token: string, userJson: unknown): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(AUTH_TOKEN_KEY, token);
  window.localStorage.setItem(AUTH_USER_KEY, JSON.stringify(userJson));
  window.dispatchEvent(new Event("voxa-auth-change"));
}

export function clearStoredAuth(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(AUTH_TOKEN_KEY);
  window.localStorage.removeItem(AUTH_USER_KEY);
  window.dispatchEvent(new Event("voxa-auth-change"));
}

export const voxaApi = createVoxaClient({
  baseUrl: API_BASE_URL,
  getToken: getStoredToken,
});

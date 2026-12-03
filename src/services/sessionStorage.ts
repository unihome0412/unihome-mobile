import * as SecureStore from "expo-secure-store";

const REFRESH_TOKEN_KEY = "unihome_refresh_token";
const SESSION_EMAIL_KEY = "unihome_session_email";
const REGISTERED_EMAILS_KEY = "unihome_registered_emails";
const READ_CONVERSATIONS_KEY = "unihome_read_conversations";

/**
 * Access token vive únicamente en memoria del proceso (ADR-M002 Opción B / FT-02 §3).
 * Refresh token se guarda cifrado en Android Keystore mediante expo-secure-store (MM-104).
 */
export interface PendingGuestIntent {
  action: "detail" | "favorite";
  unitId: string;
  universityId?: string;
  universityName?: string;
}

let inMemoryAccessToken: string | null = null;
let inMemoryExpiresAt: string | null = null;
const inMemoryRegisteredEmails = new Set<string>();
let inMemoryReadConversations: Record<string, number> = {};
let inMemoryOwnLastMessages: Record<string, { texto: string; ts: number }> = {};
let readConversationsLoaded = false;
let inMemoryPendingGuestIntent: PendingGuestIntent | null = null;

export const sessionStorage = {
  getAccessToken(): string | null {
    return inMemoryAccessToken;
  },

  getExpiresAt(): string | null {
    return inMemoryExpiresAt;
  },

  setAccessToken(token: string | null, expiraEn?: string | null): void {
    inMemoryAccessToken = token;
    inMemoryExpiresAt = expiraEn ?? null;
  },

  async getRefreshToken(): Promise<string | null> {
    try {
      return await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
    } catch {
      return null;
    }
  },

  async setRefreshToken(token: string): Promise<void> {
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token);
  },

  async getSessionEmail(): Promise<string | null> {
    try {
      return await SecureStore.getItemAsync(SESSION_EMAIL_KEY);
    } catch {
      return null;
    }
  },

  async setSessionEmail(email: string): Promise<void> {
    await SecureStore.setItemAsync(SESSION_EMAIL_KEY, email);
    await this.addRegisteredEmail(email);
  },

  /**
   * Registro y consulta local de correos ya registrados (DEC-09 / MV-F01-R08)
   * Evita duplicados en cliente y complementa la validación 409 del backend.
   */
  async getRegisteredEmails(): Promise<string[]> {
    try {
      const stored = await SecureStore.getItemAsync(REGISTERED_EMAILS_KEY);
      if (stored) {
        const parsed: string[] = JSON.parse(stored);
        parsed.forEach((e) => inMemoryRegisteredEmails.add(e.trim().toLowerCase()));
      }
    } catch {
      // Ignorar si no hay datos o error de parseo
    }
    return Array.from(inMemoryRegisteredEmails);
  },

  async addRegisteredEmail(email: string): Promise<void> {
    const clean = email.trim().toLowerCase();
    if (!clean) return;
    inMemoryRegisteredEmails.add(clean);
    try {
      await SecureStore.setItemAsync(
        REGISTERED_EMAILS_KEY,
        JSON.stringify(Array.from(inMemoryRegisteredEmails))
      );
    } catch {
      // Ignorar si no se puede escribir
    }
  },

  async isEmailRegistered(email: string): Promise<boolean> {
    const clean = email.trim().toLowerCase();
    if (inMemoryRegisteredEmails.has(clean)) return true;
    const list = await this.getRegisteredEmails();
    return list.includes(clean);
  },

  getReadConversationsSync(): Record<string, number> {
    return { ...inMemoryReadConversations };
  },

  async getReadConversations(): Promise<Record<string, number>> {
    if (readConversationsLoaded) {
      return { ...inMemoryReadConversations };
    }
    try {
      const raw = await SecureStore.getItemAsync(READ_CONVERSATIONS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          const clean: Record<string, number> = {};
          for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
            if (typeof v === "number" && Number.isFinite(v)) {
              clean[k] = v;
            }
          }
          inMemoryReadConversations = { ...clean, ...inMemoryReadConversations };
        }
      }
    } catch {
      // Ignorar si no se puede leer
    } finally {
      readConversationsLoaded = true;
    }
    return { ...inMemoryReadConversations };
  },

  async markConversationRead(
    conversationId: string,
    activityIso?: string | null
  ): Promise<void> {
    if (!conversationId) return;
    const parsedTs = activityIso ? Date.parse(activityIso) : NaN;
    const nextTs = Number.isNaN(parsedTs) ? Date.now() : Math.max(parsedTs, Date.now());
    const prevTs = inMemoryReadConversations[conversationId] ?? 0;
    const finalTs = Math.max(prevTs, nextTs);
    inMemoryReadConversations[conversationId] = finalTs;
    try {
      await SecureStore.setItemAsync(
        READ_CONVERSATIONS_KEY,
        JSON.stringify(inMemoryReadConversations)
      );
    } catch {
      // Ignorar si el Keystore no está disponible en entorno de prueba
    }
  },

  markOwnLastMessage(
    conversationId: string,
    texto: string,
    enviadoEn?: string | null
  ): void {
    if (!conversationId) return;
    const parsedTs = enviadoEn ? Date.parse(enviadoEn) : NaN;
    const ts = Number.isNaN(parsedTs) ? Date.now() : parsedTs;
    inMemoryOwnLastMessages[conversationId] = {
      texto: texto.trim(),
      ts,
    };
  },

  isOwnLastMessage(
    conversationId: string,
    ultimoMensaje?: string | null,
    ultimaActividad?: string | null
  ): boolean {
    const own = inMemoryOwnLastMessages[conversationId];
    if (!own || !ultimoMensaje) return false;
    if (ultimoMensaje.trim() !== own.texto) return false;
    const actTs = ultimaActividad ? Date.parse(ultimaActividad) : NaN;
    if (Number.isNaN(actTs)) return true;
    return Math.abs(actTs - own.ts) <= 10000;
  },

  setPendingGuestIntent(intent: PendingGuestIntent | null): void {
    inMemoryPendingGuestIntent = intent;
  },

  getPendingGuestIntent(): PendingGuestIntent | null {
    return inMemoryPendingGuestIntent ? { ...inMemoryPendingGuestIntent } : null;
  },

  consumePendingGuestIntent(): PendingGuestIntent | null {
    const current = inMemoryPendingGuestIntent ? { ...inMemoryPendingGuestIntent } : null;
    inMemoryPendingGuestIntent = null;
    return current;
  },

  /**
   * Limpia de forma total las credenciales en memoria y en el Keystore del dispositivo (SES-13 / MV-A03-R06).
   */
  async clearSession(): Promise<void> {
    inMemoryAccessToken = null;
    inMemoryExpiresAt = null;
    inMemoryReadConversations = {};
    inMemoryOwnLastMessages = {};
    inMemoryPendingGuestIntent = null;
    readConversationsLoaded = false;
    try {
      await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
      await SecureStore.deleteItemAsync(SESSION_EMAIL_KEY);
      await SecureStore.deleteItemAsync(READ_CONVERSATIONS_KEY);
    } catch {
      // Ignorar si la clave ya no existía
    }
  },
};

function decodeBase64UrlToString(input: string): string | null {
  try {
    const base64 = input.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    if (typeof globalThis.atob === "function") {
      return globalThis.atob(padded);
    }
    const chars =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let output = "";
    let buffer = 0;
    let bits = 0;
    for (let i = 0; i < padded.length; i += 1) {
      const ch = padded[i];
      if (ch === "=") break;
      const idx = chars.indexOf(ch);
      if (idx === -1) continue;
      buffer = (buffer << 6) | idx;
      bits += 6;
      if (bits >= 8) {
        bits -= 8;
        output += String.fromCharCode((buffer >> bits) & 0xff);
      }
    }
    return output;
  } catch {
    return null;
  }
}

export function isAdminToken(token: string | null): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length < 2) return false;
  const decoded = decodeBase64UrlToString(parts[1]);
  if (!decoded) return false;
  try {
    const payload = JSON.parse(decoded) as Record<string, unknown>;
    const rawRole =
      payload.role ??
      payload.roles ??
      payload["http://schemas.microsoft.com/ws/2008/06/identity/claims/role"];
    const roles = Array.isArray(rawRole) ? rawRole : rawRole ? [rawRole] : [];
    return roles.some((r) => {
      const norm = String(r).trim().toLowerCase();
      return norm === "admin" || norm === "administrador";
    });
  } catch {
    return false;
  }
}

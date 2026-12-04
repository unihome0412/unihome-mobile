import * as SecureStore from "expo-secure-store";

const REFRESH_TOKEN_KEY = "unihome_refresh_token";
const SESSION_EMAIL_KEY = "unihome_session_email";
const REGISTERED_EMAILS_KEY = "unihome_registered_emails";
const READ_CONVERSATIONS_KEY = "unihome_read_conversations_v2";
const OWN_LAST_MESSAGES_KEY = "unihome_own_last_messages_v1";
const SEEN_NOTIFICATIONS_KEY = "unihome_seen_notifications_v1";
const SEEN_VISITS_KEY = "unihome_seen_visits_v1";
const LINKED_UNITS_KEY = "unihome_linked_units_v1";
const SELECTED_UNIVERSITY_KEY = "unihome_selected_university_v1";
export const UNIVERSITY_CLEARED_SENTINEL = "__NONE__";

export interface StoredSelectedUniversity {
  id: string;
  siglas: string;
  nombre: string;
  ciudad: string;
}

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

export interface ReadConversationMeta {
  ts: number;
  activityIso?: string;
  lastMessage?: string;
}

let inMemoryAccessToken: string | null = null;
let inMemoryExpiresAt: string | null = null;
let inMemoryActiveEmail: string | null = null;
const inMemoryRegisteredEmails = new Set<string>();
let inMemoryReadMetaByScope: Record<string, ReadConversationMeta> = {};
let inMemoryOwnMessagesByScope: Record<string, { texto: string; ts: number }> = {};
let inMemorySeenNotifsByEmail: Record<string, number> = {};
let inMemorySeenVisitsByEmail: Record<string, string[]> = {};
let inMemoryLinkedUnitsByEmail: Record<string, string[]> = {};
let inMemorySelectedUniversityByEmail: Record<
  string,
  StoredSelectedUniversity | typeof UNIVERSITY_CLEARED_SENTINEL
> = {};
let readStateLoaded = false;
let inMemoryPendingGuestIntent: PendingGuestIntent | null = null;

function normalizeScopeEmail(email?: string | null): string {
  const candidate = (email ?? inMemoryActiveEmail ?? "").trim().toLowerCase();
  return candidate || "__default__";
}

function makeScopedConvKey(conversationId: string, email?: string | null): string {
  return `${normalizeScopeEmail(email)}::${conversationId}`;
}

async function ensureReadStateLoaded(): Promise<void> {
  if (readStateLoaded) return;
  if (process.env.NODE_ENV === "test") {
    readStateLoaded = true;
    return;
  }
  try {
    const [rawRead, rawOwn, rawNotifs] = await Promise.all([
      SecureStore.getItemAsync(READ_CONVERSATIONS_KEY).catch(() => null),
      SecureStore.getItemAsync(OWN_LAST_MESSAGES_KEY).catch(() => null),
      SecureStore.getItemAsync(SEEN_NOTIFICATIONS_KEY).catch(() => null),
    ]);

    if (rawRead) {
      const parsed = JSON.parse(rawRead) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const clean: Record<string, ReadConversationMeta> = {};
        for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
          if (typeof v === "number" && Number.isFinite(v)) {
            clean[k] = { ts: v };
          } else if (v && typeof v === "object" && !Array.isArray(v)) {
            const obj = v as Record<string, unknown>;
            const ts = typeof obj.ts === "number" && Number.isFinite(obj.ts) ? obj.ts : 0;
            clean[k] = {
              ts,
              activityIso:
                typeof obj.activityIso === "string" ? obj.activityIso : undefined,
              lastMessage:
                typeof obj.lastMessage === "string" ? obj.lastMessage : undefined,
            };
          }
        }
        inMemoryReadMetaByScope = { ...clean, ...inMemoryReadMetaByScope };
      }
    }

    if (rawOwn) {
      const parsedOwn = JSON.parse(rawOwn) as unknown;
      if (parsedOwn && typeof parsedOwn === "object" && !Array.isArray(parsedOwn)) {
        const cleanOwn: Record<string, { texto: string; ts: number }> = {};
        for (const [k, v] of Object.entries(parsedOwn as Record<string, unknown>)) {
          if (v && typeof v === "object" && !Array.isArray(v)) {
            const obj = v as Record<string, unknown>;
            if (typeof obj.texto === "string" && typeof obj.ts === "number") {
              cleanOwn[k] = { texto: obj.texto, ts: obj.ts };
            }
          }
        }
        inMemoryOwnMessagesByScope = { ...cleanOwn, ...inMemoryOwnMessagesByScope };
      }
    }

    if (rawNotifs) {
      const parsedNotifs = JSON.parse(rawNotifs) as unknown;
      if (parsedNotifs && typeof parsedNotifs === "object" && !Array.isArray(parsedNotifs)) {
        const cleanNotifs: Record<string, number> = {};
        for (const [k, v] of Object.entries(parsedNotifs as Record<string, unknown>)) {
          if (typeof v === "number" && Number.isFinite(v)) {
            cleanNotifs[k] = v;
          }
        }
        inMemorySeenNotifsByEmail = { ...cleanNotifs, ...inMemorySeenNotifsByEmail };
      }
    }
  } catch {
    // Ignorar errores de parseo o Keystore no disponible
  } finally {
    readStateLoaded = true;
  }
}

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

  setActiveEmailInMemory(email: string | null): void {
    inMemoryActiveEmail = email ? email.trim().toLowerCase() : null;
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
      const stored = await SecureStore.getItemAsync(SESSION_EMAIL_KEY);
      if (stored) {
        inMemoryActiveEmail = stored.trim().toLowerCase();
      }
      return stored;
    } catch {
      return null;
    }
  },

  async setSessionEmail(email: string): Promise<void> {
    const clean = email.trim().toLowerCase();
    inMemoryActiveEmail = clean;
    await SecureStore.setItemAsync(SESSION_EMAIL_KEY, clean);
    await this.addRegisteredEmail(clean);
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

  async removeRegisteredEmail(email: string): Promise<void> {
    const clean = email.trim().toLowerCase();
    if (!clean) return;
    inMemoryRegisteredEmails.delete(clean);
    try {
      const stored = await SecureStore.getItemAsync(REGISTERED_EMAILS_KEY);
      if (stored) {
        const parsed: string[] = JSON.parse(stored);
        const filtered = parsed
          .map((e) => e.trim().toLowerCase())
          .filter((e) => e && e !== clean);
        filtered.forEach((e) => inMemoryRegisteredEmails.add(e));
        await SecureStore.setItemAsync(
          REGISTERED_EMAILS_KEY,
          JSON.stringify(Array.from(inMemoryRegisteredEmails))
        );
      }
    } catch {
      // Ignorar si no se puede actualizar SecureStore
    }
  },

  getReadConversationsSync(email?: string | null): Record<string, number> {
    const prefix = `${normalizeScopeEmail(email)}::`;
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(inMemoryReadMetaByScope)) {
      if (k.startsWith(prefix)) {
        out[k.slice(prefix.length)] = v.ts;
      } else if (!k.includes("::")) {
        out[k] = v.ts;
      }
    }
    return out;
  },

  async getReadConversations(email?: string | null): Promise<Record<string, number>> {
    await ensureReadStateLoaded();
    return this.getReadConversationsSync(email);
  },

  async getReadConversationsMeta(
    email?: string | null
  ): Promise<Record<string, ReadConversationMeta>> {
    await ensureReadStateLoaded();
    const prefix = `${normalizeScopeEmail(email)}::`;
    const out: Record<string, ReadConversationMeta> = {};
    for (const [k, v] of Object.entries(inMemoryReadMetaByScope)) {
      if (k.startsWith(prefix)) {
        out[k.slice(prefix.length)] = { ...v };
      } else if (!k.includes("::") && !out[k]) {
        out[k] = { ...v };
      }
    }
    return out;
  },

  async markConversationRead(
    conversationId: string,
    activityIso?: string | null,
    lastMessage?: string | null,
    email?: string | null
  ): Promise<void> {
    if (!conversationId) return;
    await ensureReadStateLoaded();
    const scopedKey = makeScopedConvKey(conversationId, email);
    const parsedTs = activityIso ? Date.parse(activityIso) : NaN;
    const nextTs = Number.isNaN(parsedTs) ? Date.now() : Math.max(parsedTs, Date.now());
    const prev = inMemoryReadMetaByScope[scopedKey];
    const finalTs = Math.max(prev?.ts ?? 0, nextTs);
    inMemoryReadMetaByScope[scopedKey] = {
      ts: finalTs,
      activityIso: activityIso?.trim() || prev?.activityIso,
      lastMessage:
        typeof lastMessage === "string" && lastMessage.trim()
          ? lastMessage.trim()
          : prev?.lastMessage,
    };
    try {
      await SecureStore.setItemAsync(
        READ_CONVERSATIONS_KEY,
        JSON.stringify(inMemoryReadMetaByScope)
      );
    } catch {
      // Ignorar si el Keystore no está disponible en entorno de prueba
    }
  },

  markOwnLastMessage(
    conversationId: string,
    texto: string,
    enviadoEn?: string | null,
    email?: string | null
  ): void {
    if (!conversationId || !texto.trim()) return;
    const scopedKey = makeScopedConvKey(conversationId, email);
    const parsedTs = enviadoEn ? Date.parse(enviadoEn) : NaN;
    const ts = Number.isNaN(parsedTs) ? Date.now() : parsedTs;
    inMemoryOwnMessagesByScope[scopedKey] = {
      texto: texto.trim(),
      ts,
    };
    try {
      void SecureStore.setItemAsync(
        OWN_LAST_MESSAGES_KEY,
        JSON.stringify(inMemoryOwnMessagesByScope)
      ).catch(() => {});
    } catch {
      // Ignorar en entorno de pruebas
    }
  },

  isOwnLastMessage(
    conversationId: string,
    ultimoMensaje?: string | null,
    ultimaActividad?: string | null,
    email?: string | null
  ): boolean {
    if (!ultimoMensaje) return false;
    const scopedKey = makeScopedConvKey(conversationId, email);
    const own =
      inMemoryOwnMessagesByScope[scopedKey] ?? inMemoryOwnMessagesByScope[conversationId];
    if (!own) return false;
    if (!messageMatchesPreview(ultimoMensaje, own.texto)) return false;
    const actTs = ultimaActividad ? Date.parse(ultimaActividad) : NaN;
    if (Number.isNaN(actTs)) return true;
    return Math.abs(actTs - own.ts) <= 120_000;
  },

  isConversationUnread(
    conv: {
      conversacionId: string;
      ultimoMensaje?: string | null;
      ultimaActividad: string;
    },
    metaMap: Record<string, ReadConversationMeta>,
    email?: string | null
  ): boolean {
    const msg = conv.ultimoMensaje?.trim();
    if (!msg) return false;
    if (
      this.isOwnLastMessage(
        conv.conversacionId,
        msg,
        conv.ultimaActividad,
        email
      )
    ) {
      return false;
    }
    const meta = metaMap[conv.conversacionId];
    if (!meta) return true;
    if (meta.activityIso && conv.ultimaActividad && meta.activityIso === conv.ultimaActividad) {
      return false;
    }
    const convTs = Date.parse(conv.ultimaActividad);
    if (meta.lastMessage && messageMatchesPreview(meta.lastMessage, msg)) {
      if (Number.isNaN(convTs)) return false;
      if (meta.ts > 0 && convTs <= meta.ts + 60_000) {
        return false;
      }
    }
    return Number.isNaN(convTs) ? meta.ts === 0 : convTs > meta.ts + 1500;
  },

  async getLastSeenNotificationsTs(email?: string | null): Promise<number> {
    await ensureReadStateLoaded();
    const key = normalizeScopeEmail(email);
    return inMemorySeenNotifsByEmail[key] ?? 0;
  },

  async markNotificationsSeen(ts = Date.now(), email?: string | null): Promise<void> {
    await ensureReadStateLoaded();
    const key = normalizeScopeEmail(email);
    const prev = inMemorySeenNotifsByEmail[key] ?? 0;
    inMemorySeenNotifsByEmail[key] = Math.max(prev, ts);
    try {
      await SecureStore.setItemAsync(
        SEEN_NOTIFICATIONS_KEY,
        JSON.stringify(inMemorySeenNotifsByEmail)
      );
    } catch {
      // Ignorar en entorno de pruebas
    }
  },

  async purgeAccountLocalReadState(email?: string | null): Promise<void> {
    await ensureReadStateLoaded();
    const scope = normalizeScopeEmail(email);
    const prefix = `${scope}::`;
    for (const k of Object.keys(inMemoryReadMetaByScope)) {
      if (k.startsWith(prefix)) delete inMemoryReadMetaByScope[k];
    }
    for (const k of Object.keys(inMemoryOwnMessagesByScope)) {
      if (k.startsWith(prefix)) delete inMemoryOwnMessagesByScope[k];
    }
    delete inMemorySeenNotifsByEmail[scope];
    delete inMemoryLinkedUnitsByEmail[scope];
    try {
      await Promise.all([
        SecureStore.setItemAsync(
          READ_CONVERSATIONS_KEY,
          JSON.stringify(inMemoryReadMetaByScope)
        ),
        SecureStore.setItemAsync(
          OWN_LAST_MESSAGES_KEY,
          JSON.stringify(inMemoryOwnMessagesByScope)
        ),
        SecureStore.setItemAsync(
          SEEN_NOTIFICATIONS_KEY,
          JSON.stringify(inMemorySeenNotifsByEmail)
        ),
        SecureStore.setItemAsync(
          LINKED_UNITS_KEY,
          JSON.stringify(inMemoryLinkedUnitsByEmail)
        ),
      ]);
    } catch {
      // Ignorar en entorno de pruebas
    }
  },

  async getSeenVisitSignatures(email?: string | null): Promise<string[]> {
    const scope = normalizeScopeEmail(email);
    if (inMemorySeenVisitsByEmail[scope]) {
      return inMemorySeenVisitsByEmail[scope];
    }
    if (process.env.NODE_ENV !== "test") {
      try {
        const raw = await SecureStore.getItemAsync(SEEN_VISITS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Record<string, unknown>;
          const list = parsed?.[scope];
          if (Array.isArray(list)) {
            const clean = list.filter((x): x is string => typeof x === "string");
            inMemorySeenVisitsByEmail[scope] = clean;
            return clean;
          }
        }
      } catch {
        // Ignorar errores de lectura
      }
    }
    return [];
  },

  async markVisitsSeen(signatures: string[], email?: string | null): Promise<void> {
    if (signatures.length === 0) return;
    const scope = normalizeScopeEmail(email);
    const current = inMemorySeenVisitsByEmail[scope] ?? [];
    const merged = Array.from(new Set([...current, ...signatures])).slice(-100);
    inMemorySeenVisitsByEmail[scope] = merged;
    if (process.env.NODE_ENV === "test") return;
    try {
      const raw = await SecureStore.getItemAsync(SEEN_VISITS_KEY).catch(() => null);
      const all = raw ? (JSON.parse(raw) as Record<string, string[]>) : {};
      all[scope] = merged;
      await SecureStore.setItemAsync(SEEN_VISITS_KEY, JSON.stringify(all));
    } catch {
      // Ignorar si SecureStore no está disponible
    }
  },

  async getSelectedUniversity(
    email?: string | null
  ): Promise<StoredSelectedUniversity | null> {
    const scope = normalizeScopeEmail(email);
    const inMem = inMemorySelectedUniversityByEmail[scope];
    if (inMem === UNIVERSITY_CLEARED_SENTINEL) {
      return null;
    }
    if (inMem) {
      return inMem;
    }
    if (process.env.NODE_ENV !== "test") {
      try {
        const raw = await SecureStore.getItemAsync(SELECTED_UNIVERSITY_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Record<string, unknown>;
          const rawCandidate = parsed?.[scope];
          if (rawCandidate === UNIVERSITY_CLEARED_SENTINEL) {
            inMemorySelectedUniversityByEmail[scope] = UNIVERSITY_CLEARED_SENTINEL;
            return null;
          }
          const candidate = rawCandidate as Partial<StoredSelectedUniversity> | undefined;
          if (
            candidate &&
            typeof candidate.id === "string" &&
            typeof candidate.siglas === "string" &&
            typeof candidate.nombre === "string" &&
            typeof candidate.ciudad === "string"
          ) {
            const clean: StoredSelectedUniversity = {
              id: candidate.id,
              siglas: candidate.siglas,
              nombre: candidate.nombre,
              ciudad: candidate.ciudad,
            };
            inMemorySelectedUniversityByEmail[scope] = clean;
            return clean;
          }
        }
      } catch {
        // Ignorar errores de lectura
      }
    }
    return null;
  },

  async isUniversityClearedByUser(email?: string | null): Promise<boolean> {
    const scope = normalizeScopeEmail(email);
    const inMem = inMemorySelectedUniversityByEmail[scope];
    if (inMem === UNIVERSITY_CLEARED_SENTINEL) return true;
    if (inMem) return false;
    if (process.env.NODE_ENV !== "test") {
      try {
        const raw = await SecureStore.getItemAsync(SELECTED_UNIVERSITY_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Record<string, unknown>;
          if (parsed?.[scope] === UNIVERSITY_CLEARED_SENTINEL) {
            inMemorySelectedUniversityByEmail[scope] = UNIVERSITY_CLEARED_SENTINEL;
            return true;
          }
        }
      } catch {
        // Ignorar errores de lectura
      }
    }
    return false;
  },

  async markUniversityClearedByUser(email?: string | null): Promise<void> {
    const scope = normalizeScopeEmail(email);
    inMemorySelectedUniversityByEmail[scope] = UNIVERSITY_CLEARED_SENTINEL;
    if (process.env.NODE_ENV === "test") return;
    try {
      const raw = await SecureStore.getItemAsync(SELECTED_UNIVERSITY_KEY).catch(() => null);
      const all = raw
        ? (JSON.parse(raw) as Record<
            string,
            StoredSelectedUniversity | typeof UNIVERSITY_CLEARED_SENTINEL
          >)
        : {};
      all[scope] = UNIVERSITY_CLEARED_SENTINEL;
      await SecureStore.setItemAsync(SELECTED_UNIVERSITY_KEY, JSON.stringify(all));
    } catch {
      // Ignorar si SecureStore no está disponible
    }
  },

  async setSelectedUniversity(
    uni: StoredSelectedUniversity | null,
    email?: string | null
  ): Promise<void> {
    const scope = normalizeScopeEmail(email);
    if (uni) {
      inMemorySelectedUniversityByEmail[scope] = uni;
    } else {
      delete inMemorySelectedUniversityByEmail[scope];
    }
    if (process.env.NODE_ENV === "test") return;
    try {
      const raw = await SecureStore.getItemAsync(SELECTED_UNIVERSITY_KEY).catch(() => null);
      const all = raw
        ? (JSON.parse(raw) as Record<
            string,
            StoredSelectedUniversity | typeof UNIVERSITY_CLEARED_SENTINEL
          >)
        : {};
      if (uni) {
        all[scope] = uni;
      } else {
        delete all[scope];
      }
      await SecureStore.setItemAsync(SELECTED_UNIVERSITY_KEY, JSON.stringify(all));
    } catch {
      // Ignorar si SecureStore no está disponible
    }
  },

  getLinkedUnitIdsSync(email?: string | null): string[] {
    const scope = normalizeScopeEmail(email);
    return [...(inMemoryLinkedUnitsByEmail[scope] ?? [])];
  },

  async getLinkedUnitIds(email?: string | null): Promise<string[]> {
    const scope = normalizeScopeEmail(email);
    if (!inMemoryLinkedUnitsByEmail[scope] && process.env.NODE_ENV !== "test") {
      try {
        const raw = await SecureStore.getItemAsync(LINKED_UNITS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as unknown;
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
              if (Array.isArray(v)) {
                inMemoryLinkedUnitsByEmail[k] = v.filter(
                  (id): id is string => typeof id === "string"
                );
              }
            }
          }
        }
      } catch {
        // Ignorar errores de lectura
      }
    }
    return [...(inMemoryLinkedUnitsByEmail[scope] ?? [])];
  },

  addLinkedUnitId(unitId: string, email?: string | null): void {
    if (!unitId) return;
    const scope = normalizeScopeEmail(email);
    const prev = inMemoryLinkedUnitsByEmail[scope] ?? [];
    if (prev.includes(unitId)) return;
    inMemoryLinkedUnitsByEmail[scope] = [...prev, unitId];
    if (process.env.NODE_ENV !== "test") {
      void SecureStore.setItemAsync(
        LINKED_UNITS_KEY,
        JSON.stringify(inMemoryLinkedUnitsByEmail)
      ).catch(() => {});
    }
  },

  removeLinkedUnitId(unitId: string, email?: string | null): void {
    if (!unitId) return;
    const scope = normalizeScopeEmail(email);
    const prev = inMemoryLinkedUnitsByEmail[scope] ?? [];
    inMemoryLinkedUnitsByEmail[scope] = prev.filter((id) => id !== unitId);
    if (process.env.NODE_ENV !== "test") {
      void SecureStore.setItemAsync(
        LINKED_UNITS_KEY,
        JSON.stringify(inMemoryLinkedUnitsByEmail)
      ).catch(() => {});
    }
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
   * Limpia las credenciales de sesión en memoria y Keystore al cerrar sesión (SES-13 / MV-A03-R06),
   * preservando el historial de mensajes ya vistos por correo para evitar badges fantasma al reingresar.
   */
  async clearSession(): Promise<void> {
    inMemoryAccessToken = null;
    inMemoryExpiresAt = null;
    inMemoryActiveEmail = null;
    inMemoryPendingGuestIntent = null;
    try {
      await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
      await SecureStore.deleteItemAsync(SESSION_EMAIL_KEY);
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

export function getAccountIdFromToken(token: string | null): string | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length < 2) return null;
  const decoded = decodeBase64UrlToString(parts[1]);
  if (!decoded) return null;
  try {
    const payload = JSON.parse(decoded) as Record<string, unknown>;
    const rawSub =
      payload.sub ??
      payload.nameid ??
      payload["http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier"];
    return typeof rawSub === "string" && rawSub.trim() ? rawSub.trim() : null;
  } catch {
    return null;
  }
}

/**
 * Normaliza un identificador de cuenta (Guid) para compararlo sin importar su formato.
 * El backend emite el claim JWT `sub` como Guid "N" (32 hex sin guiones), mientras que
 * los DTO de chat (remitenteAccountId / otroAccountId) serializan el Guid con guiones ("D").
 */
export function normalizeAccountId(id: string | null | undefined): string {
  return (id ?? "").replace(/[{}-]/g, "").trim().toLowerCase();
}

export function isSameAccountId(
  a: string | null | undefined,
  b: string | null | undefined
): boolean {
  const na = normalizeAccountId(a);
  const nb = normalizeAccountId(b);
  return na.length > 0 && na === nb;
}

/**
 * El backend recorta la vista previa `ultimoMensaje` a 140 caracteres
 * (SendMessageService.PreviewMaxLength). Compara texto completo vs. vista previa.
 */
export function messageMatchesPreview(
  a: string | null | undefined,
  b: string | null | undefined
): boolean {
  const x = (a ?? "").trim();
  const y = (b ?? "").trim();
  if (!x || !y) return false;
  if (x === y) return true;
  const [shorter, longer] = x.length <= y.length ? [x, y] : [y, x];
  return shorter.length >= 120 && longer.startsWith(shorter);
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

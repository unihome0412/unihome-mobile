import Constants from "expo-constants";
import * as Device from "expo-device";
import {
  AndroidImportance,
  getExpoPushTokenAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from "expo-notifications";
import { Platform } from "react-native";
import { ApiError, authApi } from "./authApi";

export interface PushDiagnostics {
  token: string | null;
  status: string;
  httpStatus: number | null;
  error: string | null;
  updatedAt: string | null;
}

let handlerConfigured = false;
let lastRegisteredPushToken: string | null = null;
let pushDiagnostics: PushDiagnostics = {
  token: null,
  status: "idle",
  httpStatus: null,
  error: null,
  updatedAt: null,
};

const pushDiagnosticListeners = new Set<(diag: PushDiagnostics) => void>();

export function getPushDiagnostics(): PushDiagnostics {
  return { ...pushDiagnostics };
}

export function subscribePushDiagnostics(
  listener: (diag: PushDiagnostics) => void
): () => void {
  pushDiagnosticListeners.add(listener);
  return () => {
    pushDiagnosticListeners.delete(listener);
  };
}

function setPushDiagnostics(next: Omit<PushDiagnostics, "updatedAt">): void {
  pushDiagnostics = {
    ...next,
    updatedAt: new Date().toISOString(),
  };
  const snapshot = { ...pushDiagnostics };
  pushDiagnosticListeners.forEach((listener) => listener(snapshot));
}

function logPushDev(level: "log" | "warn", message: string, detail?: unknown): void {
  if (typeof __DEV__ !== "undefined" && __DEV__ && process.env.NODE_ENV !== "test") {
    if (detail !== undefined) {
      console[level](`[Push] ${message}`, detail);
    } else {
      console[level](`[Push] ${message}`);
    }
  }
}

export type PushNavigationTarget =
  | {
      screen: "ChatThread";
      params: {
        conversationId: string;
        otherName?: string;
        unitTitle?: string;
        unitId?: string;
      };
    }
  | {
      screen: "FirstEntry";
      params: {
        initialTab: "Mensajes";
        initialSegment: "visitas" | "chats";
      };
    }
  | {
      screen: "UnitRepairs";
      params: {
        unitId: string;
        canUpdateStatus?: boolean;
      };
    }
  | {
      screen: "RentControl";
      params: {
        unitId: string;
        periodo?: string;
      };
    }
  | {
      screen: "MyRent";
      params: {
        unitId: string;
        periodo?: string;
      };
    }
  | {
      screen: "AdminVerificationList";
    }
  | {
      screen: "AdminVerificationDetail";
      params: {
        expedienteId: string;
      };
    }
  | {
      screen: "MyVerification";
    }
  | {
      screen: "ListingDetail";
      params: {
        unitId: string;
      };
    }
  | {
      screen: "Notifications";
    };

/**
 * Configura cómo se muestran las notificaciones push cuando la app está abierta en primer plano.
 */
export function configureForegroundPushBehavior(): void {
  if (handlerConfigured || process.env.NODE_ENV === "test") {
    return;
  }
  handlerConfigured = true;
  setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

function resolveEasProjectId(): string | undefined {
  const fromExpoConfig = (
    Constants.expoConfig?.extra as { eas?: { projectId?: unknown } } | undefined
  )?.eas?.projectId;
  if (typeof fromExpoConfig === "string" && fromExpoConfig.trim()) {
    return fromExpoConfig.trim();
  }
  const fromEasConfig = (Constants as unknown as { easConfig?: { projectId?: unknown } })
    .easConfig?.projectId;
  if (typeof fromEasConfig === "string" && fromEasConfig.trim()) {
    return fromEasConfig.trim();
  }
  const fromEnv = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
  return typeof fromEnv === "string" && fromEnv.trim() ? fromEnv.trim() : undefined;
}

/**
 * Solicita permiso al usuario (obligatorio en Android 13+), crea el canal por defecto,
 * obtiene el ExpoPushToken y lo envía al backend de forma tolerante si el endpoint aún no existe.
 */
export async function registerDevicePushToken(): Promise<string | null> {
  if (Platform.OS === "web" || !Device.isDevice) {
    const reason =
      Platform.OS === "web"
        ? "Push no disponible en web."
        : "Push requiere dispositivo físico (no emulador).";
    setPushDiagnostics({
      token: null,
      status: Platform.OS === "web" ? "unsupported_web" : "emulator_unsupported",
      httpStatus: null,
      error: reason,
    });
    logPushDev("warn", reason);
    return null;
  }

  try {
    if (Platform.OS === "android") {
      try {
        await setNotificationChannelAsync("default", {
          name: "Notificaciones UniHome",
          importance: AndroidImportance.MAX,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: "#D9544A",
        });
      } catch (channelErr) {
        logPushDev("warn", "No se pudo crear el canal Android por defecto", channelErr);
      }
    }

    const existingPerm = await getPermissionsAsync();
    let finalStatus = existingPerm.status;
    if (finalStatus !== "granted") {
      const requested = await requestPermissionsAsync();
      finalStatus = requested.status;
    }
    if (finalStatus !== "granted") {
      setPushDiagnostics({
        token: null,
        status: "permission_denied",
        httpStatus: null,
        error: `Permiso de notificaciones: ${finalStatus}`,
      });
      logPushDev("warn", `Permiso denegado: ${finalStatus}`);
      return null;
    }

    const projectId = resolveEasProjectId();
    const tokenResult = await getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    const expoPushToken = tokenResult?.data;
    if (!expoPushToken) {
      setPushDiagnostics({
        token: null,
        status: "token_empty",
        httpStatus: null,
        error: "getExpoPushTokenAsync devolvió vacío.",
      });
      logPushDev("warn", "getExpoPushTokenAsync devolvió vacío");
      return null;
    }

    lastRegisteredPushToken = expoPushToken;
    logPushDev("log", `ExpoPushToken obtenido: ${expoPushToken}`);
    const plataforma: "android" | "ios" = Platform.OS === "ios" ? "ios" : "android";
    try {
      await authApi.registrarPushToken({ token: expoPushToken, plataforma });
      setPushDiagnostics({
        token: expoPushToken,
        status: "registered",
        httpStatus: 204,
        error: null,
      });
      logPushDev("log", "POST /api/v1/dispositivos/push-token -> 204 (OK)");
    } catch (err) {
      const httpStatus =
        err instanceof ApiError
          ? err.status
          : typeof (err as { status?: unknown } | null)?.status === "number"
            ? (err as { status: number }).status
            : null;
      const errMsg =
        err instanceof ApiError
          ? err.detail || err.message
          : err instanceof Error
            ? err.message
            : "Error desconocido al registrar push-token";
      setPushDiagnostics({
        token: expoPushToken,
        status: "backend_error",
        httpStatus,
        error: errMsg,
      });
      logPushDev(
        "warn",
        `POST /api/v1/dispositivos/push-token falló (HTTP ${httpStatus ?? "red"}): ${errMsg}`
      );
    }

    return expoPushToken;
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    setPushDiagnostics({
      token: null,
      status: "token_error",
      httpStatus: null,
      error: errMsg,
    });
    logPushDev("warn", `Error en getExpoPushTokenAsync / registro push: ${errMsg}`, err);
    return null;
  }
}

/**
 * Desvincula el token activo al cerrar sesión o eliminar cuenta para no cruzar notificaciones.
 */
export async function unregisterDevicePushToken(): Promise<void> {
  const tokenToRemove = lastRegisteredPushToken;
  lastRegisteredPushToken = null;
  if (!tokenToRemove) {
    return;
  }
  try {
    await authApi.eliminarPushToken(tokenToRemove);
  } catch {
    // No bloquea el cierre de sesión si el endpoint aún no está disponible
  }
}

/**
 * Traduce el payload `data` de una notificación push a la pantalla de destino autenticada.
 */
export function parsePushNavigationTarget(
  rawData: Record<string, unknown> | undefined
): PushNavigationTarget {
  if (!rawData) {
    return { screen: "Notifications" };
  }

  const rawType =
    typeof rawData.type === "string"
      ? rawData.type.trim().toLowerCase()
      : typeof rawData.tipo === "string"
        ? rawData.tipo.trim().toLowerCase()
        : typeof rawData.screen === "string"
          ? rawData.screen.trim().toLowerCase()
          : "";
  const unitId =
    typeof rawData.unitId === "string" && rawData.unitId.trim()
      ? rawData.unitId.trim()
      : undefined;
  const periodo =
    typeof rawData.periodo === "string" && rawData.periodo.trim()
      ? rawData.periodo.trim()
      : undefined;
  const isOwner = rawData.role === "owner" || rawData.isOwner === true;
  const isAdmin = rawData.role === "admin" || rawData.isAdmin === true;

  if (typeof rawData.conversationId === "string" && rawData.conversationId.trim()) {
    return {
      screen: "ChatThread",
      params: {
        conversationId: rawData.conversationId.trim(),
        otherName:
          typeof rawData.otherName === "string" ? rawData.otherName : undefined,
        unitTitle:
          typeof rawData.unitTitle === "string" ? rawData.unitTitle : undefined,
        ...(unitId ? { unitId } : {}),
      },
    };
  }

  if (
    (typeof rawData.visitaId === "string" && rawData.visitaId.trim()) ||
    /(visita|visit)/.test(rawType)
  ) {
    return {
      screen: "FirstEntry",
      params: {
        initialTab: "Mensajes",
        initialSegment: "visitas",
      },
    };
  }

  if (/(reparaci[oó]n|repair)/.test(rawType) && unitId) {
    return {
      screen: "UnitRepairs",
      params: {
        unitId,
        canUpdateStatus: isOwner,
      },
    };
  }

  if (/(renta|rent|pago|payment)/.test(rawType) && unitId) {
    if (isOwner) {
      return {
        screen: "RentControl",
        params: { unitId, ...(periodo ? { periodo } : {}) },
      };
    }
    return {
      screen: "MyRent",
      params: { unitId, ...(periodo ? { periodo } : {}) },
    };
  }

  if (typeof rawData.expedienteId === "string" && rawData.expedienteId.trim()) {
    return {
      screen: "AdminVerificationDetail",
      params: { expedienteId: rawData.expedienteId.trim() },
    };
  }

  if (/(verificaci[oó]n|verification)/.test(rawType)) {
    return isAdmin ? { screen: "AdminVerificationList" } : { screen: "MyVerification" };
  }

  if (unitId) {
    return {
      screen: "ListingDetail",
      params: { unitId },
    };
  }

  return { screen: "Notifications" };
}

export function getLastRegisteredPushTokenForTests(): string | null {
  return lastRegisteredPushToken;
}

export function resetPushStateForTests(): void {
  handlerConfigured = false;
  lastRegisteredPushToken = null;
}

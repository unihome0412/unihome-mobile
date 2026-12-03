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
import { authApi } from "./authApi";

let handlerConfigured = false;
let lastRegisteredPushToken: string | null = null;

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
    return null;
  }

  try {
    if (Platform.OS === "android") {
      await setNotificationChannelAsync("default", {
        name: "Notificaciones UniHome",
        importance: AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: "#D9544A",
      });
    }

    const existingPerm = await getPermissionsAsync();
    let finalStatus = existingPerm.status;
    if (finalStatus !== "granted") {
      const requested = await requestPermissionsAsync();
      finalStatus = requested.status;
    }
    if (finalStatus !== "granted") {
      return null;
    }

    const projectId = resolveEasProjectId();
    const tokenResult = await getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    const expoPushToken = tokenResult?.data;
    if (!expoPushToken) {
      return null;
    }

    lastRegisteredPushToken = expoPushToken;
    const plataforma: "android" | "ios" = Platform.OS === "ios" ? "ios" : "android";
    await authApi.registrarPushToken({ token: expoPushToken, plataforma }).catch(() => {
      // Silencioso mientras el backend publica EP-PUSH-01 o si no hay red puntual
    });

    return expoPushToken;
  } catch {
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

  if (/(visita|visit)/.test(rawType)) {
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

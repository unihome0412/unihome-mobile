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
      };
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
  if (rawData && typeof rawData.conversationId === "string" && rawData.conversationId.trim()) {
    return {
      screen: "ChatThread",
      params: {
        conversationId: rawData.conversationId.trim(),
        otherName:
          typeof rawData.otherName === "string" ? rawData.otherName : undefined,
        unitTitle:
          typeof rawData.unitTitle === "string" ? rawData.unitTitle : undefined,
      },
    };
  }
  if (rawData && typeof rawData.unitId === "string" && rawData.unitId.trim()) {
    return {
      screen: "ListingDetail",
      params: {
        unitId: rawData.unitId.trim(),
      },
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

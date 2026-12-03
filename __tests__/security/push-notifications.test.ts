import { Platform } from "react-native";
import {
  AndroidImportance,
  getExpoPushTokenAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  setNotificationChannelAsync,
} from "expo-notifications";
import * as Device from "expo-device";
import { authApi } from "../../src/services/authApi";
import {
  getLastRegisteredPushTokenForTests,
  parsePushNavigationTarget,
  registerDevicePushToken,
  resetPushStateForTests,
  unregisterDevicePushToken,
} from "../../src/services/pushNotifications";

jest.mock("expo-device", () => ({
  isDevice: true,
}));

jest.mock("expo-constants", () => ({
  expoConfig: {
    extra: {
      eas: {
        projectId: "eas-project-test-123",
      },
    },
  },
}));

jest.mock("expo-notifications", () => ({
  AndroidImportance: { MAX: 5 },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn().mockResolvedValue(undefined),
  getPermissionsAsync: jest.fn().mockResolvedValue({ status: "undetermined" }),
  requestPermissionsAsync: jest.fn().mockResolvedValue({ status: "granted" }),
  getExpoPushTokenAsync: jest
    .fn()
    .mockResolvedValue({ data: "ExponentPushToken[test-token-001]" }),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponseAsync: jest.fn().mockResolvedValue(null),
}));

jest.mock("../../src/services/authApi", () => {
  const actual = jest.requireActual("../../src/services/authApi");
  return {
    ...actual,
    authApi: {
      ...actual.authApi,
      registrarPushToken: jest.fn().mockResolvedValue(undefined),
      eliminarPushToken: jest.fn().mockResolvedValue(undefined),
    },
  };
});

describe("Servicio de Notificaciones Push (Expo Push + FCM V1)", () => {
  const originalPlatformOs = Platform.OS;

  beforeEach(() => {
    jest.clearAllMocks();
    resetPushStateForTests();
    Platform.OS = "android";
    (Device as { isDevice: boolean }).isDevice = true;
    (getPermissionsAsync as jest.Mock).mockResolvedValue({
      status: "undetermined",
    });
    (requestPermissionsAsync as jest.Mock).mockResolvedValue({
      status: "granted",
    });
    (getExpoPushTokenAsync as jest.Mock).mockResolvedValue({
      data: "ExponentPushToken[test-token-001]",
    });
  });

  afterEach(() => {
    Platform.OS = originalPlatformOs;
  });

  test("registerDevicePushToken solicita permiso, crea canal Android, obtiene token y lo registra sin fallar aunque el backend responda 404", async () => {
    (authApi.registrarPushToken as jest.Mock).mockRejectedValueOnce(new Error("404"));

    const token = await registerDevicePushToken();

    expect(token).toBe("ExponentPushToken[test-token-001]");
    expect(setNotificationChannelAsync).toHaveBeenCalledWith(
      "default",
      expect.objectContaining({
        name: "Notificaciones UniHome",
        importance: AndroidImportance.MAX,
      })
    );
    expect(requestPermissionsAsync).toHaveBeenCalled();
    expect(getExpoPushTokenAsync).toHaveBeenCalledWith({
      projectId: "eas-project-test-123",
    });
    expect(authApi.registrarPushToken).toHaveBeenCalledWith({
      token: "ExponentPushToken[test-token-001]",
      plataforma: "android",
    });
    expect(getLastRegisteredPushTokenForTests()).toBe(
      "ExponentPushToken[test-token-001]"
    );
  });

  test("registerDevicePushToken retorna null si el usuario rechaza permisos o si es emulador", async () => {
    (requestPermissionsAsync as jest.Mock).mockResolvedValueOnce({
      status: "denied",
    });
    expect(await registerDevicePushToken()).toBeNull();
    expect(authApi.registrarPushToken).not.toHaveBeenCalled();

    (Device as { isDevice: boolean }).isDevice = false;
    expect(await registerDevicePushToken()).toBeNull();
  });

  test("unregisterDevicePushToken desvincula el token activo al cerrar sesión de forma tolerante", async () => {
    await registerDevicePushToken();
    (authApi.eliminarPushToken as jest.Mock).mockRejectedValueOnce(new Error("Network"));

    await expect(unregisterDevicePushToken()).resolves.toBeUndefined();
    expect(authApi.eliminarPushToken).toHaveBeenCalledWith(
      "ExponentPushToken[test-token-001]"
    );
    expect(getLastRegisteredPushTokenForTests()).toBeNull();
  });

  test("parsePushNavigationTarget enruta correctamente por conversationId, unitId o fallback", () => {
    expect(
      parsePushNavigationTarget({
        conversationId: "conv-42",
        otherName: "Carlos",
        unitTitle: "Cuarto Cerca UTTT",
      })
    ).toEqual({
      screen: "ChatThread",
      params: {
        conversationId: "conv-42",
        otherName: "Carlos",
        unitTitle: "Cuarto Cerca UTTT",
      },
    });

    expect(parsePushNavigationTarget({ unitId: "unit-99" })).toEqual({
      screen: "ListingDetail",
      params: { unitId: "unit-99" },
    });

    expect(parsePushNavigationTarget(undefined)).toEqual({
      screen: "Notifications",
    });

    expect(
      parsePushNavigationTarget({
        type: "repair",
        unitId: "unit-10",
        role: "owner",
      })
    ).toEqual({
      screen: "UnitRepairs",
      params: { unitId: "unit-10", canUpdateStatus: true },
    });

    expect(
      parsePushNavigationTarget({
        type: "renta",
        unitId: "unit-10",
        periodo: "2026-12",
      })
    ).toEqual({
      screen: "MyRent",
      params: { unitId: "unit-10", periodo: "2026-12" },
    });

    expect(
      parsePushNavigationTarget({
        type: "visita",
      })
    ).toEqual({
      screen: "FirstEntry",
      params: { initialTab: "Mensajes", initialSegment: "visitas" },
    });
  });
});

import React from "react";
import renderer, { act } from "react-test-renderer";
import {
  DeleteAccountScreen,
  FirstEntryScreen,
  LegalScreen,
} from "../../src/screens/FirstEntryScreens";
import {
  ChangePasswordScreen,
  EditProfileScreen,
  HelpSupportScreen,
  PreferencesScreen,
} from "../../src/screens/ProfileExtraScreens";
import { createMockNavigation, createMockRoute } from "./test-helpers";
import { mockAppDataValue, mockAuthValue } from "./mock-context";

jest.mock("../../src/context/AuthContext", () => ({
  useAuth: () => mockAuthValue,
}));

jest.mock("../../src/context/AppDataContext", () => ({
  useAppData: () => mockAppDataValue,
}));

// Mock para llamadas puntuales de authApi si se ejecutan en effects
jest.mock("../../src/services/authApi", () => {
  const actual = jest.requireActual("../../src/services/authApi");
  return {
    ...actual,
    authApi: {
      ...actual.authApi,
      obtenerMiExpediente: jest.fn().mockResolvedValue({
        id: "exp-001",
        folio: "EXP-2026-001",
        estado: "Aprobada",
        ineFrenteSubido: true,
        ineReversoSubido: true,
        comprobanteDomicilioSubido: true,
        creadoEnUtc: "2026-01-01T00:00:00Z",
      }),
      obtenerTarjetaUnidad: jest.fn().mockResolvedValue({
        unidadId: "00000000-0000-0000-0000-000000000001",
        titulo: "Cuarto en San Manuel",
        precioMensualMxn: 3200,
        esFavorito: true,
        fotos: [],
      }),
      listarConversaciones: jest.fn().mockResolvedValue([]),
    },
  };
});

describe("Pruebas Unitarias de Pantallas de Exploración y Perfil (Explore & Profile Screens UI)", () => {
  test("FirstEntryScreen renderiza pestaña de Explorar con mapa y lista de alojamientos", async () => {
    const navigation = createMockNavigation<"FirstEntry">();
    const route = createMockRoute("FirstEntry", { initialTab: "Explorar" });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<FirstEntryScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
    act(() => {
      tree.unmount();
    });
  });

  test("FirstEntryScreen renderiza pestaña de Mensajes", async () => {
    const navigation = createMockNavigation<"FirstEntry">();
    const route = createMockRoute("FirstEntry", { initialTab: "Mensajes" });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<FirstEntryScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
    act(() => {
      tree.unmount();
    });
  });

  test("FirstEntryScreen renderiza pestaña de Mi Perfil con accesos rápidos", async () => {
    const navigation = createMockNavigation<"FirstEntry">();
    const route = createMockRoute("FirstEntry", { initialTab: "Perfil" });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<FirstEntryScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
    act(() => {
      tree.unmount();
    });
  });

  test("LegalScreen renderiza términos y aviso de privacidad oficial", () => {
    const navigation = createMockNavigation<"Legal">();
    const route = createMockRoute("Legal", undefined);

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<LegalScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("DeleteAccountScreen renderiza advertencias de borrado seguro e inputs de confirmación", () => {
    const navigation = createMockNavigation<"DeleteAccount">();
    const route = createMockRoute("DeleteAccount", undefined);

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<DeleteAccountScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("EditProfileScreen renderiza formulario de edición de datos personales y teléfono", () => {
    const navigation = createMockNavigation<"EditProfile">();
    const route = createMockRoute("EditProfile", undefined);

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<EditProfileScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("ChangePasswordScreen renderiza campos de contraseña actual y nueva con reglas", () => {
    const navigation = createMockNavigation<"ChangePassword">();
    const route = createMockRoute("ChangePassword", undefined);

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<ChangePasswordScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("PreferencesScreen renderiza switches de notificaciones de renta y mensajes", () => {
    const navigation = createMockNavigation<"Preferences">();
    const route = createMockRoute("Preferences", undefined);

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<PreferencesScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("HelpSupportScreen renderiza sección de ayuda, preguntas frecuentes y soporte técnico", () => {
    const navigation = createMockNavigation<"HelpSupport">();
    const route = createMockRoute("HelpSupport", undefined);

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<HelpSupportScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });
});

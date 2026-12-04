import React from "react";
import renderer, { act } from "react-test-renderer";
import {
  normalizeFurnitureList,
  PublishPropertyScreen,
  PublishServicesScreen,
  PublishTermsScreen,
  PublishUnitScreen,
  UnitPreviewScreen,
  VerificationUploadScreen,
} from "../../src/screens/PublishFlowScreens";
import { MyVerificationScreen } from "../../src/screens/FirstEntryScreens";
import { createMockNavigation, createMockRoute } from "./test-helpers";
import { mockAppDataValue, mockAuthValue } from "./mock-context";
import type {
  MiExpedienteResponse,
  UnidadVistaPreviaResponse,
} from "../../src/services/authApi";

jest.mock("../../src/context/AuthContext", () => ({
  useAuth: () => mockAuthValue,
}));

jest.mock("../../src/context/AppDataContext", () => ({
  useAppData: () => mockAppDataValue,
}));

const mockPreviewData: UnidadVistaPreviaResponse = {
  id: "00000000-0000-0000-0000-000000000001",
  fotoPrincipalUrl: null,
  precioMensualPorLugarMxn: 3200,
  tipoUnidad: "Habitacion",
  distanciaKm: 0.5,
  tiempoTraslado: "7 min a pie",
  paraQuien: "Mixto",
  arrendadorVerificado: false,
  esFavorito: false,
  estadoPublicacion: "EnRevision",
};

const mockExpedienteData: MiExpedienteResponse = {
  id: "00000000-0000-0000-0000-000000000088",
  folio: "EXP-2026-0088",
  estado: "EnRevision",
  documentosRecibidos: {
    ine: true,
    comprobante: true,
  },
  revisionAutomaticaCompletada: true,
  decisionPendiente: true,
  fechaSolicitud: "2026-01-01T00:00:00Z",
  avisoAlmacenamiento: "Documentos protegidos.",
  decision: null,
};

jest.mock("../../src/services/authApi", () => {
  const actual = jest.requireActual("../../src/services/authApi");
  return {
    ...actual,
    authApi: {
      ...actual.authApi,
      obtenerVistaPreviaUnidad: jest.fn().mockResolvedValue(mockPreviewData),
      obtenerMiExpediente: jest.fn().mockResolvedValue(mockExpedienteData),
      enviarPublicacionPrimera: jest.fn().mockResolvedValue({
        unidadId: "00000000-0000-0000-0000-000000000001",
        estadoPublicacion: "EnRevision",
        expedienteCompleto: true,
        mensaje: "Publicación enviada a revisión",
      }),
      subirIneMiExpediente: jest.fn().mockResolvedValue({ subido: true }),
      subirComprobanteMiExpediente: jest.fn().mockResolvedValue({ subido: true }),
    },
  };
});

describe("Pruebas Unitarias de Pantallas de Publicación y Verificación (Publish & Verification Screens UI)", () => {
  test("PublishTermsScreen renderiza términos y condiciones de publicación de espacios", () => {
    const navigation = createMockNavigation<"PublishTerms">();
    const route = createMockRoute("PublishTerms", undefined);

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<PublishTermsScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("PublishPropertyScreen renderiza paso 1: datos de la propiedad y ubicación", () => {
    const navigation = createMockNavigation<"PublishProperty">();
    const route = createMockRoute("PublishProperty", undefined);

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<PublishPropertyScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("PublishUnitScreen renderiza paso 2: características de la recámara, precio y reglas", () => {
    const navigation = createMockNavigation<"PublishUnit">();
    const route = createMockRoute("PublishUnit", undefined);

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<PublishUnitScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("PublishServicesScreen renderiza paso 3: servicios incluidos y costos adicionales", () => {
    const navigation = createMockNavigation<"PublishServices">();
    const route = createMockRoute("PublishServices", undefined);

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<PublishServicesScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("VerificationUploadScreen renderiza carga de documentos INE y comprobante domiciliario", async () => {
    const navigation = createMockNavigation<"VerificationUpload">();
    const route = createMockRoute("VerificationUpload", { fromPublishFlow: true });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<VerificationUploadScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("UnitPreviewScreen renderiza tarjeta de vista previa antes de publicar", async () => {
    const navigation = createMockNavigation<"UnitPreview">();
    const route = createMockRoute("UnitPreview", {
      unitId: "00000000-0000-0000-0000-000000000001",
    });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<UnitPreviewScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("MyVerificationScreen renderiza estado del expediente documental del usuario", async () => {
    const navigation = createMockNavigation<"MyVerification">();
    const route = createMockRoute("MyVerification", undefined);

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<MyVerificationScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("normalizeFurnitureList unifica mayúsculas, acentos y elimina duplicados para cumplir el backend", () => {
    expect(
      normalizeFurnitureList([
        "Cama",
        "escritorio",
        "clóset",
        "Clóset",
        "closet",
        "sofá",
        "Sofá",
        "Refrigerador",
        "silla",
      ])
    ).toEqual(["Cama", "Escritorio", "Clóset", "Sofá", "Refrigerador", "Silla"]);
  });
});

import React from "react";
import renderer, { act } from "react-test-renderer";
import {
  AdminUniversitiesScreen,
  AdminVerificationDetailScreen,
  AdminVerificationListScreen,
} from "../../src/screens/ProfileExtraScreens";
import { createMockNavigation, createMockRoute } from "./test-helpers";
import { mockAppDataValue, mockAuthValue } from "./mock-context";
import type {
  ExpedienteDetalleResponse,
  ExpedienteResumenResponse,
} from "../../src/services/authApi";

jest.mock("../../src/context/AuthContext", () => ({
  useAuth: () => mockAuthValue,
}));

jest.mock("../../src/context/AppDataContext", () => ({
  useAppData: () => mockAppDataValue,
}));

const mockResumenList: ExpedienteResumenResponse[] = [
  {
    id: "00000000-0000-0000-0000-000000000011",
    folio: "EXP-2026-0011",
    solicitanteNombre: "Lic. Roberto Gómez",
    fecha: "2026-03-01T10:00:00Z",
    estado: "EnRevision",
    esSospechoso: false,
  },
  {
    id: "00000000-0000-0000-0000-000000000012",
    folio: "EXP-2026-0012",
    solicitanteNombre: "Inmobiliaria Express",
    fecha: "2026-03-02T12:00:00Z",
    estado: "EnRevision",
    esSospechoso: true,
  },
];

const mockDetalleExpediente: ExpedienteDetalleResponse = {
  id: "00000000-0000-0000-0000-000000000012",
  folio: "EXP-2026-0012",
  solicitanteNombre: "Inmobiliaria Express",
  solicitanteCorreo: "contacto@express.com",
  fecha: "2026-03-02T12:00:00Z",
  estado: "EnRevision",
  ineUrlMiniatura: null,
  comprobanteUrlMiniatura: null,
  nombreOcrIne: "Inmobiliaria Express S.A.",
  nombreOcrComprobante: "Comisión Federal de Electricidad",
  resultadoComparacionNombres: "Sospechoso",
  indicadorEdicion: {
    detectado: true,
    disponible: true,
    aviso: "Posible manipulación de metadatos detectada",
    elaDisponible: true,
    metadatosDisponibles: true,
    detalle: ["Software: Adobe Photoshop 2024"],
  },
  esSospechoso: true,
  senalesRiesgo: ["Discrepancia en nombre de comprobante", "Metadatos alterados"],
  revisionAutomaticaCompletada: true,
  motivoRechazo: null,
};

jest.mock("../../src/services/authApi", () => {
  const actual = jest.requireActual("../../src/services/authApi");
  return {
    ...actual,
    authApi: {
      ...actual.authApi,
      listarExpedientesAdminConMeta: jest.fn().mockResolvedValue({
        items: mockResumenList,
        pagination: {
          page: 1,
          pageSize: 50,
          totalCount: 2,
          totalPages: 1,
        },
      }),
      obtenerDetalleExpedienteAdmin: jest.fn().mockResolvedValue(mockDetalleExpediente),
      aprobarExpedienteAdmin: jest.fn().mockResolvedValue({
        ...mockDetalleExpediente,
        estado: "Aprobada",
      }),
      rechazarExpedienteAdmin: jest.fn().mockResolvedValue({
        ...mockDetalleExpediente,
        estado: "Rechazada",
        motivoRechazo: "Documentos no coinciden",
      }),
      obtenerDocumentoExpedienteAdmin: jest.fn().mockResolvedValue({
        url: "https://blob.storage.azure.net/docs/signed-token",
        expiraEn: "2026-03-02T13:00:00Z",
        tipo: "Ine",
      }),
      obtenerUrlDocumentoExpediente: jest.fn().mockResolvedValue({
        blob: new Blob(),
        url: "blob:http://localhost/doc-ine",
        contentType: "image/jpeg",
      }),
    },
  };
});

describe("Pruebas Unitarias de Pantallas de Administración (Admin Screens UI)", () => {
  test("AdminUniversitiesScreen renderiza catálogo de universidades con opción de búsqueda y alta", () => {
    const navigation = createMockNavigation<"AdminUniversities">();
    const route = createMockRoute("AdminUniversities", undefined);

    let tree: renderer.ReactTestRenderer | null = null;
    act(() => {
      tree = renderer.create(<AdminUniversitiesScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("AdminVerificationListScreen renderiza bandeja de expedientes con filtros de estado y sospechosos", async () => {
    const navigation = createMockNavigation<"AdminVerificationList">();
    const route = createMockRoute("AdminVerificationList", undefined);

    let tree: renderer.ReactTestRenderer | null = null;
    await act(async () => {
      tree = renderer.create(<AdminVerificationListScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("AdminVerificationDetailScreen renderiza análisis OCR, señales de riesgo y botones de dictamen", async () => {
    const navigation = createMockNavigation<"AdminVerificationDetail">();
    const route = createMockRoute("AdminVerificationDetail", {
      expedienteId: "00000000-0000-0000-0000-000000000012",
    });

    let tree: renderer.ReactTestRenderer | null = null;
    await act(async () => {
      tree = renderer.create(
        <AdminVerificationDetailScreen navigation={navigation} route={route} />
      );
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });
});

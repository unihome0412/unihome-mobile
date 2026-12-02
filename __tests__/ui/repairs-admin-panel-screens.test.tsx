import React from "react";
import renderer, { act } from "react-test-renderer";
import {
  AdminEditUserScreen,
  AdminUsersScreen,
  CreateRepairScreen,
  LandlordPanelScreen,
  UnitRepairsScreen,
} from "../../src/screens/RepairsAdminPanelScreens";
import { createMockNavigation, createMockRoute } from "./test-helpers";
import {
  authApi,
  type AdminCuentaResponse,
  type ReparacionResponse,
  type ResumenPanelResponse,
} from "../../src/services/authApi";

const mockResumen: ResumenPanelResponse = {
  periodo: "2026-11",
  rentasRegistradasDelMesMxn: 12600,
  numeroPropiedades: 2,
  reparacionesAbiertas: 1,
};

const mockRepairs: ReparacionResponse[] = [
  {
    id: "rep-001",
    unitId: "unit-001",
    titulo: "Fuga en llave de cocina",
    descripcion: "Gotea lentamente al cerrar la llave.",
    estado: 0,
    foto: null,
    reportadoPorAccountId: "acc-100",
    reportadoPorNombreCompleto: "Valeria Sánchez",
    creadoEn: "2026-11-25T10:00:00Z",
    actualizadoEn: "2026-11-25T10:00:00Z",
  },
];

const mockAdminAccount: AdminCuentaResponse = {
  id: "acc-100",
  nombreCompleto: "Valeria Sánchez",
  correo: "valeria@uttt.edu.mx",
  estado: 0,
  etiqueta: 0,
  creadaEn: "2026-08-01T00:00:00Z",
};

jest.mock("../../src/services/authApi", () => {
  const actual = jest.requireActual("../../src/services/authApi");
  return {
    ...actual,
    authApi: {
      ...actual.authApi,
      obtenerMiResumen: jest.fn(),
      listarReparacionesUnidad: jest.fn(),
      crearReparacionUnidad: jest.fn(),
      cambiarEstadoReparacionUnidad: jest.fn(),
      listarCuentasAdminConMeta: jest.fn(),
      editarCuentaAdmin: jest.fn(),
      cambiarEstadoCuentaAdmin: jest.fn(),
    },
  };
});

jest.setTimeout(15000);

describe("Pruebas Unitarias de Panel, Reparaciones y Admin Usuarios (RepairsAdminPanelScreens UI)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("LandlordPanelScreen renderiza métricas de rentas, propiedades y reparaciones", async () => {
    (authApi.obtenerMiResumen as jest.Mock).mockResolvedValueOnce(mockResumen);

    const navigation = createMockNavigation<"LandlordPanel">();
    const route = createMockRoute("LandlordPanel", undefined);

    let tree: renderer.ReactTestRenderer | null = null;
    await act(async () => {
      tree = renderer.create(<LandlordPanelScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
    expect(authApi.obtenerMiResumen).toHaveBeenCalledTimes(1);
  });

  test("UnitRepairsScreen renderiza lista de reportes y controles de estado", async () => {
    (authApi.listarReparacionesUnidad as jest.Mock).mockResolvedValueOnce(mockRepairs);

    const navigation = createMockNavigation<"UnitRepairs">();
    const route = createMockRoute("UnitRepairs", {
      unitId: "unit-001",
      title: "Depa 302",
      canUpdateStatus: true,
    });

    let tree: renderer.ReactTestRenderer | null = null;
    await act(async () => {
      tree = renderer.create(<UnitRepairsScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
    expect(authApi.listarReparacionesUnidad).toHaveBeenCalledWith("unit-001");
  });

  test("CreateRepairScreen renderiza formulario de nuevo reporte de reparación", () => {
    const navigation = createMockNavigation<"CreateRepair">();
    const route = createMockRoute("CreateRepair", {
      unitId: "unit-001",
      title: "Depa 302",
    });

    let tree: renderer.ReactTestRenderer | null = null;
    act(() => {
      tree = renderer.create(<CreateRepairScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("AdminUsersScreen renderiza listado de cuentas con buscador y conteo", async () => {
    (authApi.listarCuentasAdminConMeta as jest.Mock).mockResolvedValueOnce({
      items: [mockAdminAccount],
      pagination: { totalCount: 1, page: 1, pageSize: 50 },
    });

    const navigation = createMockNavigation<"AdminUsers">();
    const route = createMockRoute("AdminUsers", undefined);

    let tree: renderer.ReactTestRenderer | null = null;
    await act(async () => {
      tree = renderer.create(<AdminUsersScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
    expect(authApi.listarCuentasAdminConMeta).toHaveBeenCalledTimes(1);
  });

  test("AdminEditUserScreen renderiza edición de cuenta y acción de suspender/reactivar", () => {
    const navigation = createMockNavigation<"AdminEditUser">();
    const route = createMockRoute("AdminEditUser", {
      account: mockAdminAccount,
    });

    let tree: renderer.ReactTestRenderer | null = null;
    act(() => {
      tree = renderer.create(
        <AdminEditUserScreen navigation={navigation} route={route} />
      );
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });
});

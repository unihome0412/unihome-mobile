import React from "react";
import renderer, { act } from "react-test-renderer";
import {
  InviteTenantScreen,
  JoinUnitScreen,
  MyPropertiesScreen,
  UnitManagementScreen,
} from "../../src/screens/PropertiesOccupancyScreens";
import { createMockNavigation, createMockRoute } from "./test-helpers";
import {
  authApi,
  type InquilinoResponse,
  type InvitacionUnidadResponse,
  type MiPropiedadResponse,
  type UnidadResponse,
} from "../../src/services/authApi";

const mockProperties: MiPropiedadResponse[] = [
  {
    id: "prop-001",
    nombre: "Residencia San Manuel",
    tipoPropiedad: "Casa",
    totalHabitaciones: 2,
    habitacionesDisponibles: 1,
    habitaciones: [
      { id: "unit-001", tipoUnidad: "Habitacion", estado: "Disponible" },
      { id: "unit-002", tipoUnidad: "Estudio", estado: "Ocupado" },
    ],
  },
];

const mockUnitDetail: UnidadResponse = {
  id: "unit-001",
  propiedadId: "prop-001",
  universidadId: "uni-001",
  tipoUnidad: "Habitacion",
  ocupacion: "Individual",
  lugares: 1,
  precioMensualPorLugarMxn: 3200,
  tamanoM2: 16,
  paraQuien: "Mixto",
  bano: "Privado",
  mobiliario: "Amueblado",
  muebles: ["Cama", "Escritorio"],
  plantillaBase: "HabitacionIndividual",
  informacionZona: "A 5 minutos de CU",
  reglasConvivencia: "No fiestas entre semana",
  servicios: [{ nombre: "Internet", modalidad: "Incluido", montoMensualMxn: null }],
  totalFotos: 3,
  estadoPublicacion: "Aprobada",
  fechaAlta: "2026-10-01T00:00:00Z",
  estadoOcupacion: "Disponible",
};

const mockTenants: InquilinoResponse[] = [
  {
    accountId: "acc-100",
    nombreCompleto: "Valeria Sánchez",
    fechaVinculo: "2026-08-15T10:00:00Z",
  },
];

const mockInvite: InvitacionUnidadResponse = {
  codigo: "UH302-2026",
  vigenciaHasta: "2026-12-01T23:59:59Z",
};

jest.mock("../../src/services/authApi", () => {
  const actual = jest.requireActual("../../src/services/authApi");
  return {
    ...actual,
    authApi: {
      ...actual.authApi,
      listarMisPropiedades: jest.fn(),
      obtenerDetalleUnidad: jest.fn(),
      listarInquilinosUnidad: jest.fn(),
      obtenerInvitacionUnidad: jest.fn(),
      unirseAUnidad: jest.fn(),
      actualizarMantenimientoUnidad: jest.fn(),
      desvincularInquilinoUnidad: jest.fn(),
      salirDeUnidad: jest.fn(),
    },
  };
});

jest.setTimeout(15000);

describe("Pruebas Unitarias de Propiedades, Ocupación e Invitaciones (PropertiesOccupancyScreens UI)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("MyPropertiesScreen renderiza listado de propiedades y habitaciones con filtros", async () => {
    (authApi.listarMisPropiedades as jest.Mock).mockResolvedValueOnce(mockProperties);

    const navigation = createMockNavigation<"MyProperties">();
    const route = createMockRoute("MyProperties", undefined);

    let tree: renderer.ReactTestRenderer | null = null;
    await act(async () => {
      tree = renderer.create(<MyPropertiesScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
    expect(authApi.listarMisPropiedades).toHaveBeenCalledTimes(1);
  });

  test("MyPropertiesScreen renderiza Empty State cuando no existen propiedades", async () => {
    (authApi.listarMisPropiedades as jest.Mock).mockResolvedValueOnce([]);

    const navigation = createMockNavigation<"MyProperties">();
    const route = createMockRoute("MyProperties", undefined);

    let tree: renderer.ReactTestRenderer | null = null;
    await act(async () => {
      tree = renderer.create(<MyPropertiesScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("UnitManagementScreen renderiza detalle interno, mantenimiento e inquilinos vinculados", async () => {
    (authApi.obtenerDetalleUnidad as jest.Mock).mockResolvedValueOnce(mockUnitDetail);
    (authApi.listarInquilinosUnidad as jest.Mock).mockResolvedValueOnce(mockTenants);

    const navigation = createMockNavigation<"UnitManagement">();
    const route = createMockRoute("UnitManagement", {
      unitId: "unit-001",
      title: "Habitación #1 · Residencia San Manuel",
    });

    let tree: renderer.ReactTestRenderer | null = null;
    await act(async () => {
      tree = renderer.create(
        <UnitManagementScreen navigation={navigation} route={route} />
      );
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
    expect(authApi.obtenerDetalleUnidad).toHaveBeenCalledWith("unit-001");
    expect(authApi.listarInquilinosUnidad).toHaveBeenCalledWith("unit-001");
  });

  test("InviteTenantScreen renderiza código de invitación y vigencia", async () => {
    (authApi.obtenerInvitacionUnidad as jest.Mock).mockResolvedValueOnce(mockInvite);

    const navigation = createMockNavigation<"InviteTenant">();
    const route = createMockRoute("InviteTenant", {
      unitId: "unit-001",
      title: "Habitación #1",
    });

    let tree: renderer.ReactTestRenderer | null = null;
    await act(async () => {
      tree = renderer.create(<InviteTenantScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
    expect(authApi.obtenerInvitacionUnidad).toHaveBeenCalledWith("unit-001");
  });

  test("JoinUnitScreen renderiza campo de código de invitación y botón de vinculación", () => {
    const navigation = createMockNavigation<"JoinUnit">();
    const route = createMockRoute("JoinUnit", undefined);

    let tree: renderer.ReactTestRenderer | null = null;
    act(() => {
      tree = renderer.create(<JoinUnitScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });
});

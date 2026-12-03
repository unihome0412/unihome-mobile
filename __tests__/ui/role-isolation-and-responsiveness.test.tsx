import React from "react";
import { Dimensions } from "react-native";
import renderer, { act } from "react-test-renderer";
import { RentSummaryScreen } from "../../src/screens/RentScreens";
import {
  AdminUsersScreen,
  LandlordPanelScreen,
  UnitRepairsScreen,
} from "../../src/screens/RepairsAdminPanelScreens";
import { authApi } from "../../src/services/authApi";
import { createMockNavigation, createMockRoute } from "./test-helpers";

jest.mock("../../src/services/authApi", () => {
  const actual = jest.requireActual("../../src/services/authApi");
  return {
    ...actual,
    authApi: {
      ...actual.authApi,
      obtenerMiResumenRenta: jest.fn(),
      listarReparacionesUnidad: jest.fn(),
      obtenerMiResumen: jest.fn(),
      listarCuentasAdminConMeta: jest.fn(),
    },
  };
});

jest.setTimeout(15000);

function collectAllText(tree: renderer.ReactTestRenderer): string {
  return tree.root
    .findAll((node) => typeof node.props?.children === "string")
    .map((node) => String(node.props.children))
    .join(" | ");
}

describe("Aislamiento estricto por rol y responsividad", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (authApi.obtenerMiResumenRenta as jest.Mock).mockResolvedValue({
      periodo: "2026-11",
      comoPropietario: [],
      comoInquilino: [],
      aviso: "Informativo.",
    });
    (authApi.listarReparacionesUnidad as jest.Mock).mockResolvedValue([]);
    (authApi.obtenerMiResumen as jest.Mock).mockResolvedValue({
      periodo: "2026-11",
      rentasRegistradasMxn: 0,
      totalPropiedades: 3,
      reparacionesAbiertas: 0,
      aviso: "Informativo.",
    });
    (authApi.listarCuentasAdminConMeta as jest.Mock).mockResolvedValue({
      items: [],
      pagination: { page: 1, pageSize: 50, totalCount: 0, totalPages: 1 },
    });
  });

  it("UnitRepairsScreen: Arrendador NO ve 'Crear reporte de reparación', solo sus reparaciones pendientes", async () => {
    const navigation = createMockNavigation<"UnitRepairs">();
    const route = createMockRoute("UnitRepairs", {
      unitId: "u-1",
      title: "Habitación #1",
      canUpdateStatus: true,
    });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<UnitRepairsScreen navigation={navigation} route={route} />);
    });

    const text = collectAllText(tree!);
    expect(text).toContain("Sin reparaciones pendientes");
    expect(text).not.toContain("Crear reporte de reparación");
  });

  it("UnitRepairsScreen: Estudiante inquilino SÍ ve 'Crear reporte de reparación' y NO ve botones de cambio de estado", async () => {
    (authApi.listarReparacionesUnidad as jest.Mock).mockResolvedValueOnce([
      {
        id: "rep-1",
        unitId: "u-1",
        titulo: "Fuga de agua",
        descripcion: "Gotea debajo del lavabo",
        estado: "Pendiente",
        reportadoPorNombreCompleto: "Estudiante Demo",
        creadoEn: "2026-11-25T10:00:00Z",
      },
    ]);

    const navigation = createMockNavigation<"UnitRepairs">();
    const route = createMockRoute("UnitRepairs", {
      unitId: "u-1",
      title: "Habitación #1",
      canUpdateStatus: false,
    });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<UnitRepairsScreen navigation={navigation} route={route} />);
    });

    const text = collectAllText(tree!);
    expect(text).toContain("Crear reporte de reparación");
    expect(text).toContain("Fuga de agua");
    expect(text).not.toContain("En proceso");
    expect(text).not.toContain("Resuelto");
  });

  it("RentSummaryScreen: Estudiante inquilino NO ve botón 'Mis propiedades' ni 'Unirme con código'", async () => {
    const navigation = createMockNavigation<"RentSummary">();
    const route = createMockRoute("RentSummary", {
      isApprovedLandlord: false,
      isLinkedTenant: true,
    });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<RentSummaryScreen navigation={navigation} route={route} />);
    });

    const text = collectAllText(tree!);
    expect(text).toContain("Mi renta");
    expect(text).toContain("Tu cuota mensual e historial de pagos");
    expect(text).not.toContain("Mis espacios");
    expect(text).not.toContain("Mis propiedades");
    expect(text).not.toContain("Unirme con código");
  });

  it("RentSummaryScreen: Arrendador aprobado ve 'Cobros' y 'Mis espacios' y NO ve 'Unirme con código'", async () => {
    const navigation = createMockNavigation<"RentSummary">();
    const route = createMockRoute("RentSummary", {
      isApprovedLandlord: true,
      isLinkedTenant: false,
    });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<RentSummaryScreen navigation={navigation} route={route} />);
    });

    const text = collectAllText(tree!);
    expect(text).toContain("Cobros");
    expect(text).toContain("Resumen mensual y control de rentas de tus espacios");
    expect(text).toContain("Mis espacios");
    expect(text).not.toContain("Unirme con código");
  });

  it("Responsividad: pantallas clave renderizan sin errores en móvil compacto (320px), estándar (390px) y tablet (768px) con fontScale 1.5", async () => {
    const viewports = [
      { width: 320, height: 568, scale: 2, fontScale: 1.5 },
      { width: 390, height: 844, scale: 3, fontScale: 1.0 },
      { width: 768, height: 1024, scale: 2, fontScale: 1.3 },
    ];

    const origGet = Dimensions.get.bind(Dimensions);
    for (const vp of viewports) {
      jest.spyOn(Dimensions, "get").mockReturnValue(vp);

      await act(async () => {
        renderer.create(
          <LandlordPanelScreen
            navigation={createMockNavigation<"LandlordPanel">()}
            route={createMockRoute("LandlordPanel", undefined)}
          />
        );
        renderer.create(
          <AdminUsersScreen
            navigation={createMockNavigation<"AdminUsers">()}
            route={createMockRoute("AdminUsers", undefined)}
          />
        );
      });
    }
    jest.spyOn(Dimensions, "get").mockImplementation(origGet);
  });
});

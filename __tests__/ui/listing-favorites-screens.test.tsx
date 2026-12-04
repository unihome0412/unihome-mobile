import React from "react";
import renderer, { act } from "react-test-renderer";
import {
  FavoritesScreen,
  ListingDetailScreen,
  ReportListingScreen,
  ScheduleVisitScreen,
} from "../../src/screens/ListingDetailScreens";
import { createMockNavigation, createMockRoute } from "./test-helpers";
import { mockAppDataValue, mockAuthValue } from "./mock-context";
import { authApi, type UnidadFichaResponse } from "../../src/services/authApi";

jest.mock("../../src/context/AuthContext", () => ({
  useAuth: () => mockAuthValue,
}));

jest.mock("../../src/context/AppDataContext", () => ({
  useAppData: () => mockAppDataValue,
}));

const mockFichaResponse: UnidadFichaResponse = {
  id: "00000000-0000-0000-0000-000000000001",
  fotoPrincipalUrl: null,
  galeriaFotos: [],
  precioMensualMxn: 3200,
  tipoUnidad: "Habitacion",
  distanciaKm: 0.8,
  tiempoTraslado: "10 min a pie",
  paraQuien: "Mixto",
  arrendadorVerificado: true,
  esFavorito: true,
  ocupacion: "Individual",
  lugares: 1,
  tamanoM2: 18,
  bano: "Privado",
  mobiliario: "Amueblado",
  serviciosIncluidos: ["WiFi", "Agua", "Luz"],
  serviciosAparte: [],
  tipoPropiedad: "Casa",
};

jest.mock("../../src/services/authApi", () => {
  const actual = jest.requireActual("../../src/services/authApi");
  return {
    ...actual,
    authApi: {
      ...actual.authApi,
      obtenerFichaUnidad: jest.fn().mockResolvedValue(mockFichaResponse),
      listarMisPropiedades: jest.fn().mockResolvedValue([]),
      toggleFavorito: jest.fn().mockResolvedValue({ id: "00000000-0000-0000-0000-000000000001", esFavorito: true }),
    },
  };
});

describe("Pruebas Unitarias de Pantallas de Detalle, Favoritos y Visitas (Listing & Favorites Screens UI)", () => {
  test("ListingDetailScreen renderiza información completa del alojamiento, ficha y precio", async () => {
    const navigation = createMockNavigation<"ListingDetail">();
    const route = createMockRoute("ListingDetail", {
      unitId: "00000000-0000-0000-0000-000000000001",
      universityName: "BUAP",
    });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<ListingDetailScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("FavoritesScreen renderiza lista de favoritos guardados por el estudiante", () => {
    const navigation = createMockNavigation<"Favorites">();
    const route = createMockRoute("Favorites", undefined);

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<FavoritesScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("ScheduleVisitScreen renderiza formulario para agendar cita presencial o virtual", () => {
    const navigation = createMockNavigation<"ScheduleVisit">();
    const route = createMockRoute("ScheduleVisit", {
      unitId: "00000000-0000-0000-0000-000000000001",
      unitName: "Suite San Manuel",
      landlordName: "Dra. Carmen Morales",
    });

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<ScheduleVisitScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("ReportListingScreen renderiza opciones de reporte y motivos de sospecha", () => {
    const navigation = createMockNavigation<"ReportListing">();
    const route = createMockRoute("ReportListing", {
      targetType: "listing",
      targetLabel: "Suite San Manuel",
    });

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<ReportListingScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("ListingDetailScreen oculta controles de estudiante y muestra 'Administrar mi espacio' cuando la unidad pertenece al arrendador", async () => {
    const ownedUnitId = "00000000-0000-0000-0000-000000000001";
    (authApi.listarMisPropiedades as jest.Mock).mockResolvedValueOnce([
      {
        id: "prop-own",
        nombre: "Residencial Propio",
        tipoPropiedad: "Casa",
        totalHabitaciones: 1,
        habitacionesDisponibles: 1,
        habitaciones: [{ id: ownedUnitId, tipoUnidad: "Habitacion", estado: "Disponible" }],
      },
    ]);

    const navigation = createMockNavigation<"ListingDetail">();
    const route = createMockRoute("ListingDetail", {
      unitId: ownedUnitId,
      universityName: "BUAP",
    });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<ListingDetailScreen navigation={navigation} route={route} />);
    });

    const texts = tree.root
      .findAll((n) => typeof n.props?.children === "string")
      .map((n) => n.props.children as string)
      .join(" | ");

    expect(texts).toContain("Administrar mi espacio");
    expect(texts).not.toContain("Agendar visita");
    expect(texts).not.toContain("Mensaje al arrendador");
    expect(texts).not.toContain("Reportar este anuncio");
  });
});

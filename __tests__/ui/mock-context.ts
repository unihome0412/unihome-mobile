import { REFERENCE_LISTINGS, REFERENCE_UNIVERSITIES } from "../../src/data/listingsCatalog";
import type { MiPerfilResponse, MiPublicacionMapaResponse } from "../../src/services/authApi";

export const mockProfile: MiPerfilResponse = {
  nombreCompleto: "Valeria Sánchez",
  correo: "valeria@alumno.buap.mx",
  fechaNacimiento: "2002-05-10",
  genero: "Mujer",
  universidadActual: {
    id: "00000000-0000-0000-0000-000000000001",
    nombreYCampus: "BUAP - Ciudad Universitaria",
  },
  etiquetaCuenta: "ConEspaciosPublicados",
  vinculadoAUnidad: false,
  puedePublicar: true,
};

export const mockMyMapPin: MiPublicacionMapaResponse = {
  id: "00000000-0000-0000-0000-000000000099",
  latitud: 19.002,
  longitud: -98.201,
  precioMensualMxn: 3200,
  tipoUnidad: "Habitacion",
  etiqueta: "Tu espacio · En revisión",
  estadoPublicacion: "EnRevision",
};

export const mockAuthValue = {
  status: "ConSesion" as const,
  userEmail: "valeria@alumno.buap.mx",
  selectedUniversity: {
    id: "00000000-0000-0000-0000-000000000001",
    siglas: "BUAP",
    nombre: "Benemérita Universidad Autónoma de Puebla",
    ciudad: "Puebla",
  },
  setSelectedUniversity: jest.fn(),
  login: jest.fn().mockResolvedValue(undefined),
  logout: jest.fn().mockResolvedValue(undefined),
  deleteAccount: jest.fn().mockResolvedValue(undefined),
};

export const mockAppDataValue = {
  profile: mockProfile,
  profileFromServer: true,
  refreshProfile: jest.fn().mockResolvedValue(undefined),
  updateLocalProfile: jest.fn(),
  phone: "2221234567",

  universities: REFERENCE_UNIVERSITIES,
  universitiesFromServer: true,
  isLoadingUniversities: false,
  totalAdminUniversitiesCount: REFERENCE_UNIVERSITIES.length,
  refreshUniversities: jest.fn().mockResolvedValue(undefined),
  refreshAdminUniversities: jest.fn().mockResolvedValue(undefined),
  createUniversity: jest.fn().mockResolvedValue({ ok: true, notice: "Creada" }),
  updateUniversity: jest.fn().mockResolvedValue({ ok: true, notice: "Actualizada" }),
  addOrUpdateUniversity: jest.fn().mockResolvedValue({ ok: true, notice: "Guardada" }),
  toggleUniversityActive: jest.fn().mockResolvedValue({ ok: true, notice: "Estado cambiado" }),

  listings: REFERENCE_LISTINGS,
  publishedListings: [REFERENCE_LISTINGS[0]],
  mapPins: [
    {
      id: REFERENCE_LISTINGS[0].id,
      titulo: REFERENCE_LISTINGS[0].name,
      precioMensualMxn: REFERENCE_LISTINGS[0].price,
      latitud: 19.001,
      longitud: -98.202,
    },
  ],
  myMapPin: mockMyMapPin,
  refreshMyMapPin: jest.fn().mockResolvedValue(undefined),
  explorationFromServer: true,
  explorationError: null as string | null,
  isLoadingExploration: false,
  totalExplorationCount: REFERENCE_LISTINGS.length,
  loadDemoCatalog: jest.fn(),
  refreshExploration: jest.fn().mockResolvedValue(undefined),

  favoriteIds: [REFERENCE_LISTINGS[0].id],
  isLoadingFavorites: false,
  togglingFavoriteIds: [],
  totalFavoritesCount: 1,
  toggleFavorite: jest.fn().mockResolvedValue({ saved: true, notice: "Guardado" }),
  ensureFavorite: jest
    .fn()
    .mockResolvedValue({ saved: true, notice: "Alojamiento guardado en favoritos" }),
  refreshFavorites: jest.fn().mockResolvedValue(undefined),

  visitRequests: [],
  addVisitRequest: jest.fn(() => ({ ok: true })),
  updateVisitRequestStatus: jest.fn(),
  isVisitSlotOccupied: jest.fn(() => false),
  landlordVisitSchedule: {
    days: ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"] as (
      | "Lun"
      | "Mar"
      | "Mié"
      | "Jue"
      | "Vie"
      | "Sáb"
      | "Dom"
    )[],
    slots: ["10:00", "11:00", "12:00", "16:00", "17:00"],
  },
  setLandlordVisitSchedule: jest.fn(),

  userReports: [],
  addUserReport: jest.fn(),

  prefs: {
    renta: true,
    mensajes: true,
    reparaciones: false,
    novedades: true,
  },
  setPrefs: jest.fn(),

  termsAccepted: true,
  setTermsAccepted: jest.fn(),

  draftProperty: {
    name: "Residencia Universitaria San Claudio",
    kind: "Casa" as const,
    address: "Av. San Claudio 1234",
    colonia: "Jardines de San Manuel",
    universityId: "00000000-0000-0000-0000-000000000001",
    universityName: "BUAP - Ciudad Universitaria",
    km: 0.5,
    pin: [50, 50] as [number, number],
    zone: "Zona tranquila y segura",
    rules: "No fiestas, no fumar dentro",
  },
  setDraftProperty: jest.fn(),
  draftUnit: {
    title: "Recámara Individual Amueblada",
    category: "Individual",
    floor: "Planta alta",
    price: 3200,
    deposit: 3200,
    bath: "Privado",
    furniture: "Amueblada",
    gender: "Mixto",
    dimensions: "16 m²",
    services: ["WiFi", "Agua", "Luz"],
    rules: "Sin mascotas",
    photos: [],
  },
  setDraftUnit: jest.fn(),
  resetDraftPublication: jest.fn(),
  publishCompletedUnit: jest.fn().mockReturnValue(REFERENCE_LISTINGS[0]),
};

describe("Mocks de Contexto Global (AuthContext y AppDataContext)", () => {
  test("mockAuthValue provee sesión activa y métodos autenticados", () => {
    expect(mockAuthValue.status).toBe("ConSesion");
    expect(mockAuthValue.userEmail).toBeTruthy();
    expect(mockAuthValue.selectedUniversity.siglas).toBe("BUAP");
  });

  test("mockAppDataValue provee catálogos y estados de publicación", () => {
    expect(mockAppDataValue.listings.length).toBeGreaterThan(0);
    expect(mockAppDataValue.universities.length).toBeGreaterThan(0);
    expect(mockAppDataValue.profile.etiquetaCuenta).toBe("ConEspaciosPublicados");
  });
});


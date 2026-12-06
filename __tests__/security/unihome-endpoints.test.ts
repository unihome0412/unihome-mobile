import {
  API_BASE_URL,
  ApiClientError,
  authApi,
  buildPhotoUrl,
  getActiveApiBaseUrl,
  toApiGender,
} from "../../src/services/authApi";
import { latLngToTileXY } from "../../src/components/ui";
import { latLngToMapPercent } from "../../src/screens/FirstEntryScreens";
import {
  resolveUploadableFile,
  resolveUploadableFiles,
} from "../../src/screens/PublishFlowScreens";
import { sessionStorage } from "../../src/services/sessionStorage";
import { colors, fonts } from "../../src/theme/tokens";
import {
  CANONICAL_FURNITURE_OPTIONS,
  DEFAULT_PHOTOS,
  evaluatePasswordRules,
  formatDateEs,
  getListingImageSource,
  initialsOf,
  kmFromPin,
  kmText,
  MAX_EMAIL_LENGTH,
  MAX_NAME_LENGTH,
  MAX_PASSWORD_LENGTH,
  mapFavoritoResponseToListing,
  mapFichaResponseToListing,
  mapTarjetaResponseToListing,
  mapUniversidadAdminToItem,
  mapUniversidadResumenToItem,
  money,
  ratingOf,
  resolveUniversityCoords,
  sanitizeFullName,
  sanitizePhoneMX,
  toBanoEnum,
  toMobiliarioEnum,
  toModalidadServicioEnum,
  toOcupacionEnum,
  toParaQuienEnum,
  toTipoPropiedadEnum,
  toTipoUnidadEnum,
  travelText,
  UI_SERVICE_TO_ENUM,
  validateFullName,
  validateStrictEmail,
} from "../../src/data/listingsCatalog";

jest.mock("../../src/services/sessionStorage", () => {
  let mockAccess: string | null = "valid-access-token";
  let mockExpires: string | null = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  let mockRefresh: string | null = "stored-valid-refresh-token";
  let mockEmail: string | null = "test@unihome.edu.mx";

  return {
    sessionStorage: {
      getAccessToken: jest.fn(() => mockAccess),
      getExpiresAt: jest.fn(() => mockExpires),
      setAccessToken: jest.fn((token: string | null, exp?: string | null) => {
        mockAccess = token;
        mockExpires = exp ?? null;
      }),
      getRefreshToken: jest.fn(async () => mockRefresh),
      setRefreshToken: jest.fn(async (token: string) => {
        mockRefresh = token;
      }),
      getSessionEmail: jest.fn(async () => mockEmail),
      setSessionEmail: jest.fn(async (email: string) => {
        mockEmail = email;
      }),
      isEmailRegistered: jest.fn(async () => false),
      addRegisteredEmail: jest.fn(async () => {}),
      clearSession: jest.fn(async () => {
        mockAccess = null;
        mockExpires = null;
        mockRefresh = null;
        mockEmail = null;
      }),
    },
  };
});

function mockJsonResponse(
  body: unknown,
  status = 200,
  responseHeaders: Record<string, string> = {}
): Response {
  const normalized = Object.fromEntries(
    Object.entries(responseHeaders).map(([k, v]) => [k.toLowerCase(), v])
  );
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name: string) => normalized[name.toLowerCase()] ?? null,
    },
    text: async () => (body === undefined ? "" : JSON.stringify(body)),
    json: async () => body,
  } as unknown as Response;
}

describe("Contratos de endpoints M01..M07 en authApi", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    sessionStorage.setAccessToken(
      "valid-access-token",
      new Date(Date.now() + 10 * 60 * 1000).toISOString()
    );
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.clearAllMocks();
  });

  test("M01 Recuperación (EP-M01-06 y EP-M01-07) envía correo normalizado y token", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(mockJsonResponse({ mensaje: "Si el correo existe, recibirás instrucciones." }))
      .mockResolvedValueOnce(mockJsonResponse(undefined, 200));

    const res = await authApi.solicitarRecuperacionContrasena("  Usuario@UniHome.EDU.MX ");
    expect(res.mensaje).toContain("instrucciones");
    expect((global.fetch as jest.Mock).mock.calls[0][1].body).toBe(
      JSON.stringify({ correo: "usuario@unihome.edu.mx" })
    );

    await authApi.confirmarRecuperacionContrasena({
      token: " abc-123 ",
      nuevaContrasena: "NuevaClaveSegura123!",
    });
    expect((global.fetch as jest.Mock).mock.calls[1][0]).toContain(
      "/api/v1/auth/recuperacion/confirmacion"
    );
  });

  test("M02 Perfil (EP-M02-01) obtiene mi-perfil con Bearer token", async () => {
    const profilePayload = {
      id: "11111111-1111-1111-1111-111111111111",
      nombreCompleto: "Valeria Sánchez",
      correo: "valeria@uttt.edu.mx",
      universidadActual: {
        id: "22222222-2222-2222-2222-222222222222",
        nombreYCampus: "UTTT · Campus Tula-Tepeji",
      },
      etiquetaCuenta: "UsuarioUniHome",
      estadoPrimeraPublicacion: "EnRevision",
    };
    global.fetch = jest.fn().mockResolvedValueOnce(mockJsonResponse(profilePayload));

    const perfil = await authApi.obtenerMiPerfil();
    expect(perfil.etiquetaCuenta).toBe("UsuarioUniHome");
    expect(perfil.universidadActual?.nombreYCampus).toBe("UTTT · Campus Tula-Tepeji");
    expect(perfil.estadoPrimeraPublicacion).toBe("EnRevision");
  });

  test("M03 Universidades públicas y administración (EP-M03-01..05)", async () => {
    const adminUni = {
      id: "22222222-2222-2222-2222-222222222222",
      nombreYCampus: "UTTT · Campus Tula-Tepeji",
      activa: true,
      fechaAlta: "2026-10-01T00:00:00Z",
    };

    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(
        mockJsonResponse([{ id: adminUni.id, nombreYCampus: adminUni.nombreYCampus }])
      )
      .mockResolvedValueOnce(mockJsonResponse([adminUni]))
      .mockResolvedValueOnce(mockJsonResponse(adminUni, 201))
      .mockResolvedValueOnce(mockJsonResponse(adminUni))
      .mockResolvedValueOnce(mockJsonResponse({ ...adminUni, activa: false }));

    const pub = await authApi.buscarUniversidades("uttt");
    expect(pub).toHaveLength(1);
    expect((global.fetch as jest.Mock).mock.calls[0][0]).toContain("?buscar=uttt");

    const list = await authApi.listarUniversidadesAdmin(1, 25);
    expect(list[0].activa).toBe(true);
    expect((global.fetch as jest.Mock).mock.calls[1][0]).toContain("page=1&pageSize=25");

    await authApi.crearUniversidadAdmin(" UTTT · Campus Tula-Tepeji ");
    await authApi.editarUniversidadAdmin(adminUni.id, "UTTT · Tula");
    const toggled = await authApi.cambiarEstadoUniversidadAdmin(adminUni.id, false);
    expect(toggled.activa).toBe(false);
  });

  test("Paginación X-Total-Count en listas vacías 200 OK y errores 403/409 en M03 Admin", async () => {
    const emptyHeaders = {
      "X-Total-Count": "0",
      "X-Page": "1",
      "X-Page-Size": "20",
    };

    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(mockJsonResponse([], 200, emptyHeaders))
      .mockResolvedValueOnce(mockJsonResponse([], 200, emptyHeaders))
      .mockResolvedValueOnce(mockJsonResponse([], 200, emptyHeaders))
      .mockResolvedValueOnce({
        ok: false,
        status: 403,
        headers: { get: () => null },
        json: async () => ({ detail: "Acceso administrativo requerido." }),
      } as unknown as Response)
      .mockResolvedValueOnce({
        ok: false,
        status: 409,
        headers: { get: () => null },
        json: async () => ({ detail: "Ya existe una universidad con ese nombre y campus." }),
      } as unknown as Response);

    const emptyUnis = await authApi.listarUniversidadesAdminConMeta(1, 20);
    expect(emptyUnis.items).toEqual([]);
    expect(emptyUnis.pagination.totalCount).toBe(0);

    const emptyExpl = await authApi.explorarListaConMeta();
    expect(emptyExpl.items).toEqual([]);
    expect(emptyExpl.pagination.totalCount).toBe(0);

    const emptyFavs = await authApi.listarFavoritosConMeta();
    expect(emptyFavs.items).toEqual([]);
    expect(emptyFavs.pagination.totalCount).toBe(0);

    await expect(authApi.crearUniversidadAdmin("UTTT · Tula")).rejects.toMatchObject({
      status: 403,
      detail: "Acceso administrativo requerido.",
    });

    await expect(
      authApi.editarUniversidadAdmin("22222222-2222-2222-2222-222222222222", "UTTT · Tula")
    ).rejects.toMatchObject({
      status: 409,
      detail: "Ya existe una universidad con ese nombre y campus.",
    });
  });

  test("M04 Exploración mapa, lista, tarjeta y ficha (EP-M04-01..04)", async () => {
    const unitId = "33333333-3333-3333-3333-333333333333";
    const cardDto = {
      id: unitId,
      fotoPrincipalUrl: null,
      precioMensualMxn: 4200,
      tipoUnidad: "Departamento",
      distanciaKm: 0.6,
      tiempoTraslado: "8 min caminando",
      paraQuien: "Mixto",
      arrendadorVerificado: true,
      esFavorito: false,
    };
    const fichaDto = {
      ...cardDto,
      galeriaFotos: [],
      ocupacion: "Compartida",
      lugares: 3,
      tamanoM2: 72,
      bano: "Compartido",
      mobiliario: "Amueblado",
      serviciosIncluidos: ["Agua", "Internet"],
      serviciosAparte: [{ nombre: "Luz", montoMensualMxn: 180 }],
      tipoPropiedad: "Departamento",
    };

    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(
        mockJsonResponse([{ id: unitId, latitud: 20.05, longitud: -99.34, precioMensualMxn: 4200 }])
      )
      .mockResolvedValueOnce(
        mockJsonResponse([cardDto], 200, {
          "X-Total-Count": "42",
          "X-Page": "1",
          "X-Page-Size": "20",
        })
      )
      .mockResolvedValueOnce(mockJsonResponse(cardDto))
      .mockResolvedValueOnce(mockJsonResponse(fichaDto));

    const pins = await authApi.explorarMapa({ precioMaxMxn: 4500, soloIndividual: false });
    expect(pins[0].precioMensualMxn).toBe(4200);

    const list = await authApi.explorarLista({ paraQuien: "Mixto" });
    expect(list[0].id).toBe(unitId);
    expect(authApi.obtenerMetaPaginacion()).toEqual({
      totalCount: 42,
      page: 1,
      pageSize: 20,
    });

    const card = await authApi.obtenerTarjetaUnidad(unitId);
    expect(card.arrendadorVerificado).toBe(true);

    const ficha = await authApi.obtenerFichaUnidad(unitId);
    expect(ficha.serviciosIncluidos).toContain("Agua");
  });

  test("M05 Flujo de publicación y M07 Favoritos (EP-M05-01..07 y EP-M07-01..03)", async () => {
    const propId = "44444444-4444-4444-4444-444444444444";
    const unitId = "55555555-5555-5555-5555-555555555555";
    const unitRes = {
      id: unitId,
      propiedadId: propId,
      tipoUnidad: "Habitacion",
      ocupacion: "Individual",
      lugares: 1,
      precioMensualPorLugarMxn: 3500,
      tamanoM2: 18,
      paraQuien: "SoloMujeres",
      bano: "Privado",
      mobiliario: "Amueblado",
      muebles: ["Cama"],
      plantillaBase: "HabitacionIndividual",
      estadoPublicacion: "Borrador",
      fotoPrincipalUrl: null,
      galeriaFotos: [],
      servicios: [],
      informacionZona: "Cerca del campus",
      reglasConvivencia: "Sin ruido nocturno",
      fechaAlta: "2026-11-10T00:00:00Z",
    };

    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(
        mockJsonResponse({ aceptada: true, versionTerminos: "1.0", fechaAceptacion: "2026-11-10" })
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          id: propId,
          nombre: "Casa Pinos",
          direccion: "Av. Universidad 10",
          colonia: "Universidad",
          tipoPropiedad: "Casa",
          universidadId: "22222222-2222-2222-2222-222222222222",
          latitud: 20.05,
          longitud: -99.34,
          piso: null,
          numeroUnidad: null,
          estadoPublicacion: "Borrador",
          fechaAlta: "2026-11-10",
          ubicacionSugerida: false,
        })
      )
      .mockResolvedValueOnce(mockJsonResponse(unitRes, 201))
      .mockResolvedValueOnce(mockJsonResponse(unitRes))
      .mockResolvedValueOnce(mockJsonResponse(unitRes))
      .mockResolvedValueOnce(mockJsonResponse(unitRes))
      .mockResolvedValueOnce(mockJsonResponse({ tituloSugerido: "Habitación", ficha: {} }))
      .mockResolvedValueOnce(mockJsonResponse([], 200))
      .mockResolvedValueOnce(mockJsonResponse(undefined, 204))
      .mockResolvedValueOnce(mockJsonResponse(undefined, 204));

    const terminos = await authApi.aceptarTerminosPrimeraPublicacion("1.0");
    expect(terminos.aceptada).toBe(true);

    const prop = await authApi.crearPropiedad({
      nombre: "Casa Pinos",
      direccion: "Av. Universidad 10",
      colonia: "Universidad",
      tipoPropiedad: "Casa",
      universidadId: "22222222-2222-2222-2222-222222222222",
    });
    expect(prop.id).toBe(propId);

    await authApi.crearUnidad(propId, {
      tipoUnidad: "Habitacion",
      ocupacion: "Individual",
      lugares: 1,
      precioMensualPorLugarMxn: 3500,
      tamanoM2: 18,
      paraQuien: "SoloMujeres",
      bano: "Privado",
      mobiliario: "Amueblado",
      muebles: ["Cama"],
      plantillaBase: "HabitacionIndividual",
    });
    await authApi.subirFotosUnidad(unitId, [
      { uri: "file:///tmp/foto.jpg", name: "foto.jpg", type: "image/jpeg" },
    ]);
    const uploadCall = (global.fetch as jest.Mock).mock.calls[3];
    const uploadedForm = uploadCall[1].body as FormData & { getAll?: (k: string) => unknown[] };
    expect(uploadedForm).toBeInstanceOf(FormData);
    if (typeof uploadedForm.getAll === "function") {
      expect(uploadedForm.getAll("Fotos")).toHaveLength(1);
      expect(uploadedForm.getAll("fotos")).toHaveLength(0);
    }
    await authApi.actualizarServiciosUnidad(unitId, [
      { nombre: "Agua", modalidad: "Incluido" },
    ]);
    await authApi.actualizarZonaReglasUnidad(unitId, {
      informacionZona: "Cerca del campus",
      reglasConvivencia: "Sin ruido nocturno",
    });
    await authApi.obtenerVistaPreviaUnidad(unitId);

    const favs = await authApi.listarFavoritos();
    expect(favs).toEqual([]);
    await authApi.guardarFavorito(unitId);
    await authApi.eliminarFavorito(unitId);
  });
});

describe("Helpers y mapeadores de enums en listingsCatalog", () => {
  test("Convierte correctamente etiquetas UI a enums estrictos de C#", () => {
    expect(toParaQuienEnum("Solo mujeres")).toBe("SoloMujeres");
    expect(toParaQuienEnum("Solo hombres")).toBe("SoloHombres");
    expect(toParaQuienEnum("Mixto")).toBe("Mixto");

    expect(toTipoUnidadEnum("Habitación")).toBe("Habitacion");
    expect(toTipoUnidadEnum("Departamento")).toBe("Departamento");
    expect(toTipoUnidadEnum("Estudio")).toBe("Estudio");

    expect(toTipoPropiedadEnum("Casa")).toBe("Casa");
    expect(toTipoPropiedadEnum("Edificio")).toBe("Edificio");

    expect(toOcupacionEnum("Individual")).toBe("Individual");
    expect(toOcupacionEnum("Compartido")).toBe("Compartida");

    expect(toBanoEnum("Privado")).toBe("Privado");
    expect(toBanoEnum("Compartido")).toBe("Compartido");

    expect(toMobiliarioEnum("Amueblado")).toBe("Amueblado");
    expect(toMobiliarioEnum("Parcial")).toBe("Parcial");
    expect(toMobiliarioEnum("Sin muebles")).toBe("SinMuebles");

    expect(toModalidadServicioEnum(true)).toBe("Incluido");
    expect(toModalidadServicioEnum(false)).toBe("Aparte");
  });

  test("Mapea universidades, tarjetas, fichas y favoritos del backend", () => {
    const uniItem = mapUniversidadResumenToItem({
      id: "uni-1",
      nombreYCampus: "UTTT · Campus Tula-Tepeji",
    });
    expect(uniItem.siglas).toBe("UTTT");
    expect(uniItem.ciudad).toBe("Campus Tula-Tepeji");

    const adminItem = mapUniversidadAdminToItem({
      id: "uni-1",
      nombreYCampus: "BUAP",
      activa: false,
      fechaAlta: "2026-10-10",
    });
    expect(adminItem.activa).toBe(false);
    expect(adminItem.siglas).toBe("BUAP");

    const cardListing = mapTarjetaResponseToListing({
      id: "12345678-1234-1234-1234-123456789012",
      fotoPrincipalUrl: "https://cdn.example.com/foto.jpg",
      precioMensualMxn: 3800,
      tipoUnidad: "Estudio",
      distanciaKm: 1.4,
      tiempoTraslado: null,
      paraQuien: "SoloMujeres",
      arrendadorVerificado: true,
      esFavorito: true,
    });
    expect(cardListing.gender).toBe("Solo mujeres");
    expect(cardListing.distance).toBe("17 min caminando");

    const fichaListing = mapFichaResponseToListing({
      id: cardListing.id,
      fotoPrincipalUrl: null,
      galeriaFotos: [],
      precioMensualMxn: 4100,
      tipoUnidad: "Habitacion",
      distanciaKm: 2.2,
      tiempoTraslado: "12 min en transporte",
      paraQuien: "Mixto",
      arrendadorVerificado: true,
      esFavorito: false,
      ocupacion: "Compartida",
      lugares: 2,
      tamanoM2: 30,
      bano: "Privado",
      mobiliario: "SinMuebles",
      serviciosIncluidos: ["Agua", "CocinaEquipada"],
      serviciosAparte: [{ nombre: "LimpiezaAreasComunes", montoMensualMxn: 150 }],
      tipoPropiedad: "Casa",
    });
    expect(fichaListing.type).toBe("Compartido");
    expect(fichaListing.furniture).toBe("Sin muebles");
    expect(fichaListing.services.some((s) => s.name === "Cocina equipada" && s.included)).toBe(true);

    const favListing = mapFavoritoResponseToListing({
      unidadId: cardListing.id,
      tarjeta: {
        id: cardListing.id,
        fotoPrincipalUrl: null,
        precioMensualMxn: 3800,
        tipoUnidad: "Estudio",
        distanciaKm: 1.4,
        tiempoTraslado: null,
        paraQuien: "Mixto",
        arrendadorVerificado: false,
        esFavorito: true,
        estadoActual: "Ocupada",
      },
    });
    expect(favListing.status).toBe("Ocupada");
  });

  test("Formateadores y utilidades de imagen y distancia", () => {
    expect(money(4200)).toBe("$4,200 MXN");
    expect(kmText(0.6)).toBe("0.6 km");
    expect(travelText(0.5)).toBe("6 min caminando");
    expect(travelText(3)).toBe("16 min en transporte");
    expect(kmFromPin([24, 62])).toBeGreaterThanOrEqual(0.2);
    expect(initialsOf("Fernando Soto")).toBe("FS");
    expect(ratingOf([{ name: "Ana", rating: 5, date: "Oct", text: "Bien" }])).toBe(5);
    expect(ratingOf([])).toBe(0);
    expect(formatDateEs("2026-12-01")).toContain("diciembre de 2026");
    expect(formatDateEs("no-es-fecha")).toBe("no-es-fecha");
    expect(getListingImageSource(DEFAULT_PHOTOS[0])).toBe(DEFAULT_PHOTOS[0]);
    expect(getListingImageSource("https://cdn.example.com/a.jpg")).toEqual({
      uri: "https://cdn.example.com/a.jpg",
    });
    expect(getListingImageSource("/api/v1/fotos/abc123")).toEqual({
      uri: `${API_BASE_URL}/api/v1/fotos/abc123`,
      headers: { Authorization: "Bearer valid-access-token" },
    });
    expect(buildPhotoUrl("tokenRef")).toBe(`${API_BASE_URL}/api/v1/fotos/tokenRef`);
    expect(getListingImageSource("file:///tmp/local-preview.jpg")).toEqual({
      uri: "file:///tmp/local-preview.jpg",
    });
    expect(getListingImageSource(null)).toBe(DEFAULT_PHOTOS[0]);
    expect(colors.coralDark).toBeTruthy();
    expect(fonts.sans).toBeTruthy();
  });

  test("M01 Confirmación, reenvío, logout, baja de cuenta y manejo de errores HTTP", async () => {
    expect(toApiGender("Mujer")).toBe("Mujer");
    expect(toApiGender("Hombre")).toBe("Hombre");
    expect(toApiGender("Otro")).toBe("PrefiereNoDecir");

    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(
        mockJsonResponse({ correoConfirmado: true }, 200)
      )
      .mockResolvedValueOnce(mockJsonResponse(undefined, 202))
      .mockResolvedValueOnce(mockJsonResponse(undefined, 202))
      .mockResolvedValueOnce(mockJsonResponse(undefined, 204))
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(mockJsonResponse(undefined, 204));

    const conf = await authApi.confirmarCorreo({
      correo: " ANA@UTTT.EDU.MX ",
      codigo: " 123456 ",
    });
    expect(conf.correoConfirmado).toBe(true);
    expect(conf.confirmado).toBe(true);
    expect(conf.correo).toBe("ana@uttt.edu.mx");

    const reenvio1 = await authApi.reenviarCodigoConfirmacion("ana@uttt.edu.mx");
    expect(reenvio1.mensaje).toContain("Solicitud aceptada");
    await authApi.reenviarCodigoConfirmacion({ correo: "ana@uttt.edu.mx" });

    const logoutOk = await authApi.cerrarSesion();
    expect(logoutOk.serverNotified).toBe(true);

    const logoutOffline = await authApi.cerrarSesion();
    expect(logoutOffline.serverNotified).toBe(false);

    sessionStorage.setAccessToken(
      "valid-access-token",
      new Date(Date.now() + 10 * 60 * 1000).toISOString()
    );
    await authApi.eliminarMiCuenta({
      contrasena: "Password123!",
      confirmacionPerdidaInformacion: true,
    });
    expect(sessionStorage.clearSession).toHaveBeenCalled();
  });

  test("Manejo de errores 400/403/404/410/429/500, red y reintento 401 con refresh", async () => {
    const mockErr = (status: number, body: unknown, retryAfter?: string) =>
      ({
        ok: false,
        status,
        headers: { get: (k: string) => (k === "Retry-After" ? (retryAfter ?? null) : null) },
        json: async () => body,
      }) as unknown as Response;

    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(
        mockErr(400, { detail: "Campo inválido", errors: { correo: ["Formato incorrecto"] } })
      )
      .mockResolvedValueOnce(mockErr(403, { detail: "Correo pendiente" }))
      .mockResolvedValueOnce(mockErr(404, { title: "Not found" }))
      .mockResolvedValueOnce(mockErr(410, {}))
      .mockResolvedValueOnce(mockErr(429, {}, "30"))
      .mockResolvedValueOnce(mockErr(503, {}))
      .mockRejectedValueOnce(new Error("network down"));

    await expect(authApi.buscarUniversidades()).rejects.toThrow(ApiClientError);
    await expect(authApi.buscarUniversidades()).rejects.toMatchObject({ status: 403 });
    await expect(authApi.buscarUniversidades()).rejects.toMatchObject({ status: 404 });
    await expect(authApi.buscarUniversidades()).rejects.toMatchObject({ status: 410 });
    await expect(authApi.buscarUniversidades()).rejects.toMatchObject({
      status: 429,
      retryAfterSeconds: 30,
    });
    await expect(authApi.buscarUniversidades()).rejects.toMatchObject({ status: 503 });
    await expect(authApi.buscarUniversidades()).rejects.toMatchObject({ status: 0 });

    // Prueba de reintento automático 401 -> refreshSessionSingleFlight -> 200 OK
    sessionStorage.setAccessToken(
      "valid-access-token",
      new Date(Date.now() + 10 * 60 * 1000).toISOString()
    );
    (sessionStorage.getRefreshToken as jest.Mock).mockResolvedValue("valid-refresh");
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(mockErr(401, { detail: "Token expirado" }))
      .mockResolvedValueOnce(
        mockJsonResponse({
          accessToken: "new-access",
          refreshToken: "new-refresh",
          expiraEn: new Date(Date.now() + 600_000).toISOString(),
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          id: "u1",
          nombreCompleto: "Ana López",
          correo: "ana@uttt.edu.mx",
          universidadActual: null,
          etiquetaCuenta: "UsuarioUniHome",
        })
      );

    const perfil = await authApi.obtenerMiPerfil();
    expect(perfil.nombreCompleto).toBe("Ana López");

    // Refresh fallido (401) limpia sesión y refrescarSesion retorna null
    global.fetch = jest.fn().mockResolvedValueOnce(mockErr(401, {}));
    const failedRefresh = await authApi.refrescarSesion();
    expect(failedRefresh).toBeNull();
  });
});

describe("Contratos M05 cierre y M06 Verificación en authApi", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    sessionStorage.setAccessToken(
      "valid-access-token",
      new Date(Date.now() + 10 * 60 * 1000).toISOString()
    );
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.clearAllMocks();
  });

  test("M05 cierre y mapa privado (EP-M05-08 y EP-M05-10)", async () => {
    const pubDto = {
      id: "44444444-4444-4444-4444-444444444444",
      estado: "EnRevision",
      fechaEnvio: "2026-11-17T12:00:00Z",
    };
    const mapaDto = {
      id: "55555555-5555-5555-5555-555555555555",
      latitud: 20.056,
      longitud: -99.345,
      precioMensualMxn: 3800,
      tipoUnidad: "Habitacion",
      etiqueta: "En revisión",
      estadoPublicacion: "EnRevision",
    };

    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(mockJsonResponse(pubDto))
      .mockResolvedValueOnce(mockJsonResponse(mapaDto));

    const enviada = await authApi.enviarPrimeraPublicacion();
    expect(enviada.estado).toBe("EnRevision");
    expect((global.fetch as jest.Mock).mock.calls[0][0]).toContain(
      "/api/v1/publicaciones/primera/enviar"
    );

    const estadoMapa = await authApi.obtenerEstadoMiPublicacionMapa();
    expect(estadoMapa.estadoPublicacion).toBe("EnRevision");
    expect(estadoMapa.etiqueta).toBe("En revisión");
    expect((global.fetch as jest.Mock).mock.calls[1][0]).toContain(
      "/api/v1/mi-publicacion/estado-mapa"
    );
  });

  test("M06 Verificación solicitante (EP-M06-01..03) sube multipart y consulta expediente", async () => {
    const expDto = {
      id: "66666666-6666-6666-6666-666666666666",
      folio: "EXP-2026-0001",
      estado: "EnRevision",
      documentosRecibidos: { ine: true, comprobante: true },
      revisionAutomaticaCompletada: true,
      decisionPendiente: true,
      fechaSolicitud: "2026-11-17T12:00:00Z",
      avisoAlmacenamiento: "Almacenamiento cifrado y acceso restringido.",
      decision: null,
    };

    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(mockJsonResponse(expDto))
      .mockResolvedValueOnce(mockJsonResponse(expDto))
      .mockResolvedValueOnce(mockJsonResponse(expDto));

    const file = { uri: "file:///tmp/ine.jpg", name: "ine.jpg", type: "image/jpeg" };
    const ineRes = await authApi.subirIneExpediente({
      archivo: file,
      nombreArchivoOriginal: "ine-frente.jpg",
    });
    expect(ineRes.documentosRecibidos.ine).toBe(true);
    const ineCall = (global.fetch as jest.Mock).mock.calls[0];
    expect(ineCall[0]).toContain("/api/v1/expedientes/mi-expediente/ine");
    expect(ineCall[1].body).toBeInstanceOf(FormData);

    const compRes = await authApi.subirComprobanteExpediente({ archivo: file });
    expect(compRes.documentosRecibidos.comprobante).toBe(true);
    expect((global.fetch as jest.Mock).mock.calls[1][0]).toContain(
      "/api/v1/expedientes/mi-expediente/comprobante"
    );

    const miExp = await authApi.obtenerMiExpediente();
    expect(miExp.folio).toBe("EXP-2026-0001");
    expect((global.fetch as jest.Mock).mock.calls[2][0]).toContain(
      "/api/v1/expedientes/mi-expediente"
    );
  });

  test("M06 Administración y documentos firmados (EP-M06-04..08)", async () => {
    const expId = "77777777-7777-7777-7777-777777777777";
    const resumenDto = {
      id: expId,
      folio: "EXP-2026-0002",
      solicitanteNombre: "Valeria Sánchez",
      fecha: "2026-11-17T12:00:00Z",
      estado: "EnRevision",
      esSospechoso: true,
    };
    const detalleDto = {
      id: expId,
      folio: "EXP-2026-0002",
      solicitanteNombre: "Valeria Sánchez",
      solicitanteCorreo: "valeria@uttt.edu.mx",
      fecha: "2026-11-17T12:00:00Z",
      estado: "EnRevision",
      ineUrlMiniatura: "/api/v1/expedientes/documentos/tok-mini-1",
      comprobanteUrlMiniatura: null,
      nombreOcrIne: "VALERIA SANCHEZ",
      nombreOcrComprobante: "VALERIA SANCHEZ",
      resultadoComparacionNombres: "CoincidenciaOrientativa",
      indicadorEdicion: {
        detectado: false,
        disponible: true,
        aviso: "Sin indicios de edición",
        elaDisponible: true,
        metadatosDisponibles: true,
        detalle: [],
      },
      esSospechoso: false,
      senalesRiesgo: [],
      revisionAutomaticaCompletada: true,
      motivoRechazo: null,
    };
    const docUrlDto = {
      url: "/api/v1/expedientes/documentos/tok-firmado-123",
      expiraEn: "2026-11-17T12:15:00Z",
      tipo: "Ine",
    };

    const headers = {
      "X-Total-Count": "1",
      "X-Page": "1",
      "X-Page-Size": "20",
    };
    const fakeBlob = new Blob(["pdf-bytes"], { type: "application/pdf" });

    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(mockJsonResponse([resumenDto], 200, headers))
      .mockResolvedValueOnce(mockJsonResponse(detalleDto))
      .mockResolvedValueOnce(mockJsonResponse(docUrlDto))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: { get: (name: string) => (name.toLowerCase() === "content-type" ? "application/pdf" : null) },
        blob: async () => fakeBlob,
      } as unknown as Response)
      .mockResolvedValueOnce(mockJsonResponse({ ...detalleDto, estado: "Aprobado" }))
      .mockResolvedValueOnce(
        mockJsonResponse({ ...detalleDto, estado: "Rechazado", motivoRechazo: "INE ilegible" })
      );

    const lista = await authApi.listarExpedientesAdminConMeta({
      estado: "EnRevision",
      prioridadSospechosos: true,
      page: 1,
      pageSize: 20,
    });
    expect(lista.items).toHaveLength(1);
    expect(lista.pagination.totalCount).toBe(1);
    expect((global.fetch as jest.Mock).mock.calls[0][0]).toContain(
      "/api/v1/admin/expedientes?estado=EnRevision&prioridadSospechosos=true&page=1&pageSize=20"
    );

    const detalle = await authApi.obtenerDetalleExpedienteAdmin(expId);
    expect(detalle.resultadoComparacionNombres).toBe("CoincidenciaOrientativa");

    const docUrl = await authApi.obtenerDocumentoExpedienteAdmin(expId, "Ine");
    expect(docUrl.tipo).toBe("Ine");

    const binary = await authApi.obtenerUrlDocumentoExpediente(docUrl.url);
    expect(binary.contentType).toBe("application/pdf");
    expect(binary.url).toContain("/api/v1/expedientes/documentos/tok-firmado-123");

    const aprobado = await authApi.aprobarExpedienteAdmin(expId);
    expect(aprobado.estado).toBe("Aprobado");

    const rechazado = await authApi.rechazarExpedienteAdmin(expId, "  INE ilegible  ");
    expect(rechazado.estado).toBe("Rechazado");
    expect((global.fetch as jest.Mock).mock.calls[5][1].body).toBe(
      JSON.stringify({ motivo: "INE ilegible" })
    );
  });

  test("M06 Bandeja Admin propaga 403 sin privilegio, X-Total-Count=0 y conflicto 409 en dictamen", async () => {
    const emptyHeaders = {
      "X-Total-Count": "0",
      "X-Page": "1",
      "X-Page-Size": "50",
    };

    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(mockJsonResponse([], 200, emptyHeaders))
      .mockResolvedValueOnce({
        ok: false,
        status: 403,
        headers: { get: () => null },
        json: async () => ({ detail: "La cuenta no tiene privilegio administrativo." }),
      } as unknown as Response)
      .mockResolvedValueOnce({
        ok: false,
        status: 409,
        headers: { get: () => null },
        json: async () => ({ detail: "El expediente no está en revisión o ya fue decidido." }),
      } as unknown as Response);

    const emptyRes = await authApi.listarExpedientesAdminConMeta({
      prioridadSospechosos: false,
      page: 1,
      pageSize: 50,
    });
    expect(emptyRes.items).toEqual([]);
    expect(emptyRes.pagination.totalCount).toBe(0);

    await expect(authApi.listarExpedientesAdmin()).rejects.toMatchObject({
      status: 403,
      detail: "La cuenta no tiene privilegio administrativo.",
    });

    await expect(
      authApi.aprobarExpedienteAdmin("77777777-7777-7777-7777-777777777777")
    ).rejects.toMatchObject({
      status: 409,
      detail: "El expediente no está en revisión o ya fue decidido.",
    });
  });
});

describe("URL local configurable y reglas de validación de formularios", () => {
  const originalEnvUrl = process.env.EXPO_PUBLIC_API_BASE_URL;

  afterEach(() => {
    if (originalEnvUrl === undefined) {
      delete process.env.EXPO_PUBLIC_API_BASE_URL;
    } else {
      process.env.EXPO_PUBLIC_API_BASE_URL = originalEnvUrl;
    }
  });

  test("getActiveApiBaseUrl mantiene Azure HTTPS por defecto y permite override local sin slash final", () => {
    delete process.env.EXPO_PUBLIC_API_BASE_URL;
    expect(getActiveApiBaseUrl()).toBe(API_BASE_URL);
    expect(API_BASE_URL.startsWith("https://")).toBe(true);

    process.env.EXPO_PUBLIC_API_BASE_URL = "  http://10.0.2.2:5102///  ";
    expect(getActiveApiBaseUrl()).toBe("http://10.0.2.2:5102");

    process.env.EXPO_PUBLIC_API_BASE_URL = "http://192.168.1.50:5102/";
    expect(getActiveApiBaseUrl()).toBe("http://192.168.1.50:5102");
  });

  test("Sanitización y validación de nombre completo, correo y teléfono MX", () => {
    expect(MAX_NAME_LENGTH).toBe(80);
    expect(MAX_EMAIL_LENGTH).toBe(100);

    expect(sanitizeFullName("Valeria123!  Sánchez@")).toBe("Valeria Sánchez");
    expect(sanitizeFullName("A".repeat(120)).length).toBe(80);

    expect(validateFullName("An")).toContain("entre 3 y 80");
    expect(validateFullName("Valeria 123")).toContain("Solo se permiten letras");
    expect(validateFullName("Valeria Sánchez Pérez")).toBeNull();

    expect(validateStrictEmail("")).toContain("Ingresa tu correo");
    expect(validateStrictEmail("ana..perez@uttt.edu.mx")).toContain("formato válido");
    expect(validateStrictEmail("ana@localhost")).toContain("dominio de correo válido");
    expect(validateStrictEmail(`${"a".repeat(95)}@ut.mx`)).toContain("100");
    expect(validateStrictEmail("estudiante@uttt.edu.mx")).toBeNull();

    expect(sanitizePhoneMX("(773) 123-4567 ext 99")).toBe("7731234567");
  });

  test("Política de contraseña rechaza números consecutivos, exceso de longitud y exige confirmación", () => {
    expect(MAX_PASSWORD_LENGTH).toBe(30);

    const consecutive = evaluatePasswordRules("Clave123!", "Clave123!");
    expect(consecutive.hasNumber).toBe(true);
    expect(consecutive.noConsecutiveNumbers).toBe(false);
    expect(consecutive.allPasswordRulesValid).toBe(false);

    const descending = evaluatePasswordRules("Clave98!", "Clave98!");
    expect(descending.noConsecutiveNumbers).toBe(false);
    expect(descending.allPasswordRulesValid).toBe(false);

    const tooLong = evaluatePasswordRules(`Clave135!${"a".repeat(25)}`, "");
    expect(tooLong.minLength).toBe(false);
    expect(tooLong.allPasswordRulesValid).toBe(false);

    const valid = evaluatePasswordRules("Clave135!", "Clave135!");
    expect(valid.minLength).toBe(true);
    expect(valid.upperAndLower).toBe(true);
    expect(valid.hasNumber).toBe(true);
    expect(valid.hasSpecial).toBe(true);
    expect(valid.noConsecutiveNumbers).toBe(true);
    expect(valid.matchesConfirm).toBe(true);
    expect(valid.allPasswordRulesValid).toBe(true);
  });

  test("Catálogos canónicos de muebles (6) y servicios (8) coinciden con UniHome.Domain", () => {
    expect(CANONICAL_FURNITURE_OPTIONS).toEqual([
      "Cama",
      "Escritorio",
      "Clóset",
      "Silla",
      "Sofá",
      "Refrigerador",
    ]);
    expect(Object.values(UI_SERVICE_TO_ENUM)).toEqual([
      "Agua",
      "Luz",
      "Gas",
      "Internet",
      "Lavadora",
      "CocinaEquipada",
      "Estacionamiento",
      "LimpiezaAreasComunes",
    ]);
  });

  test("resolveUploadableFile y resolveUploadableFiles preparan archivos JPEG/PNG reales para multipart", async () => {
    const pngFile = await resolveUploadableFile("file:///tmp/ine.png", "ine.png");
    expect(pngFile).toEqual({
      uri: "file:///tmp/ine.png",
      name: "ine.png",
      type: "image/png",
    });

    const batch = await resolveUploadableFiles([
      DEFAULT_PHOTOS[0],
      "file:///tmp/cuarto.jpg",
    ]);
    expect(batch).toHaveLength(2);
    expect(batch[0].name).toBe("espacio-1.jpg");
    expect(batch[0].type).toBe("image/jpeg");
    expect(batch[1]).toEqual({
      uri: "file:///tmp/cuarto.jpg",
      name: "espacio-2.jpg",
      type: "image/jpeg",
    });
  });

  test("latLngToMapPercent proyecta coordenadas Web Mercator exactas sin posiciones inventadas", () => {
    const utttCenter = { latitud: 20.00921, longitud: -99.34279 };
    const center = latLngToMapPercent(
      utttCenter.latitud,
      utttCenter.longitud,
      utttCenter
    );
    expect(center).toEqual([50, 50]);

    const northPoint = latLngToMapPercent(
      utttCenter.latitud + 0.005,
      utttCenter.longitud,
      utttCenter
    );
    const southPoint = latLngToMapPercent(
      utttCenter.latitud - 0.005,
      utttCenter.longitud,
      utttCenter
    );
    expect(northPoint[1]).toBeLessThan(50);
    expect(southPoint[1]).toBeGreaterThan(50);
  });

  test("resolveUniversityCoords asigna coordenadas geográficas verificadas a universidades del backend", () => {
    const uttt = resolveUniversityCoords("UTTT · Campus Tula-Tepeji");
    expect(uttt).toEqual({ latitud: 20.00921, longitud: -99.34279 });

    const mapped = mapUniversidadResumenToItem({
      id: "22222222-2222-2222-2222-222222222222",
      nombreYCampus: "UAEH · Ciudad del Conocimiento",
    });
    expect(mapped.latitud).toBe(20.09521);
    expect(mapped.longitud).toBe(-98.71388);

    const custom = resolveUniversityCoords(
      "UPMH · Campus Tolcayuca",
      "99999999-9999-9999-9999-999999999999"
    );
    expect(custom).toEqual({ latitud: 19.94574, longitud: -98.88987 });

    const itp = mapUniversidadResumenToItem({
      id: "f3fe6f31-8e11-432c-ad1a-7959ed4027a1",
      nombreYCampus: "Instituto Tecnológico de Pachuca (ITP)",
    });
    expect(itp.siglas).toBe("ITP");
    expect(itp.latitud).toBe(20.08406);
    expect(itp.longitud).toBe(-98.77505);

    const itsoeh = mapUniversidadResumenToItem({
      id: "a6cc9bea-f785-4475-981f-10248330921c",
      nombreYCampus:
        "Instituto Tecnológico Superior del Occidente del Estado de Hidalgo (ITSOEH)",
    });
    expect(itsoeh.siglas).toBe("ITSOEH");
    expect(itsoeh.latitud).toBe(20.20551);
    expect(itsoeh.longitud).toBe(-99.22178);

    const upp = mapUniversidadResumenToItem({
      id: "eef863b4-1119-4b51-9603-d03383c39fdc",
      nombreYCampus: "Universidad Politécnica de Pachuca (UPP)",
    });
    expect(upp.siglas).toBe("UPP");
    expect(upp.latitud).toBe(19.97981);
    expect(upp.longitud).toBe(-98.68467);
  });

  test("latLngToTileXY calcula índices Web Mercator para mosaicos cartográficos reales", () => {
    const tile = latLngToTileXY(20.00921, -99.34279, 15);
    expect(tile.x).toBeGreaterThan(0);
    expect(tile.y).toBeGreaterThan(0);
  });
});

describe("Contratos de 20 nuevos endpoints desplegados (Chat, Notifications, MyProperties, UnitOccupancy, Rent)", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    sessionStorage.setAccessToken(
      "valid-access-token",
      new Date(Date.now() + 10 * 60 * 1000).toISOString()
    );
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.clearAllMocks();
  });

  test("Chat (4 endpoints): iniciar, listar conversaciones, listar mensajes paginados y enviar mensaje (con 429)", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(
        mockJsonResponse({
          conversacionId: "conv-1",
          unidadId: "unit-1",
          otroAccountId: "acc-2",
          otroNombreCompleto: "Fernando Soto",
          creadaEn: "2026-11-24T12:00:00Z",
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse([
          {
            conversacionId: "conv-1",
            unidadId: "unit-1",
            tipoUnidad: "Habitacion",
            precioMensualPorLugarMxn: 3200,
            otroAccountId: "acc-2",
            otroNombreCompleto: "Fernando Soto",
            ultimoMensaje: "Hola, ¿sigue disponible?",
            ultimaActividad: "2026-11-24T12:05:00Z",
          },
        ])
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          mensajes: [
            {
              id: "msg-1",
              conversacionId: "conv-1",
              remitenteAccountId: "acc-1",
              texto: "Hola, ¿sigue disponible?",
              enviadoEn: "2026-11-24T12:05:00Z",
            },
          ],
          siguienteCursor: { fecha: "2026-11-24T12:05:00Z", mensajeId: "msg-1" },
          aviso: "No compartas datos bancarios por chat.",
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse(
          {
            id: "msg-2",
            conversacionId: "conv-1",
            remitenteAccountId: "acc-1",
            texto: "Sí, podemos agendar visita.",
            enviadoEn: "2026-11-24T12:06:00Z",
            aviso: "Mensaje enviado.",
          },
          201
        )
      )
      .mockResolvedValueOnce(
        mockJsonResponse(
          { detail: "Demasiados mensajes enviados. Espera un momento." },
          429,
          { "Retry-After": "30" }
        )
      );

    global.fetch = fetchMock;

    const conv = await authApi.iniciarConversacion("unit-1");
    expect(conv.conversacionId).toBe("conv-1");
    expect(fetchMock.mock.calls[0][0]).toBe(`${API_BASE_URL}/api/v1/unidades/unit-1/conversaciones`);
    expect(fetchMock.mock.calls[0][1].method).toBe("POST");

    const list = await authApi.listarConversaciones();
    expect(list).toHaveLength(1);
    expect(fetchMock.mock.calls[1][0]).toBe(`${API_BASE_URL}/api/v1/conversaciones`);

    const page = await authApi.listarMensajesConversacion("conv-1", {
      antes: "2026-11-24T12:10:00Z",
      antesId: "msg-9",
      limite: 20,
    });
    expect(page.mensajes).toHaveLength(1);
    expect(page.siguienteCursor?.mensajeId).toBe("msg-1");
    expect(fetchMock.mock.calls[2][0]).toBe(
      `${API_BASE_URL}/api/v1/conversaciones/conv-1/mensajes?antes=2026-11-24T12%3A10%3A00Z&antesId=msg-9&limite=20`
    );

    const sent = await authApi.enviarMensajeConversacion("conv-1", "  Sí, podemos agendar visita.  ");
    expect(sent.id).toBe("msg-2");
    expect(JSON.parse(fetchMock.mock.calls[3][1].body)).toEqual({
      texto: "Sí, podemos agendar visita.",
    });

    await expect(authApi.enviarMensajeConversacion("conv-1", "spam")).rejects.toMatchObject({
      status: 429,
      retryAfterSeconds: 30,
    });
  });

  test("Notifications (1 endpoint): listarNotificaciones consume GET /api/v1/notificaciones", async () => {
    const fetchMock = jest.fn().mockResolvedValueOnce(
      mockJsonResponse([
        {
          id: "notif-1",
          tipo: 1,
          mensaje: "Se registró tu pago de octubre.",
          unitId: "unit-1",
          periodo: "2026-10",
          creadoEn: "2026-11-24T10:00:00Z",
          aviso: "Registro informativo.",
        },
      ])
    );
    global.fetch = fetchMock;

    const notifs = await authApi.listarNotificaciones();
    expect(notifs).toHaveLength(1);
    expect(notifs[0].periodo).toBe("2026-10");
    expect(fetchMock.mock.calls[0][0]).toBe(`${API_BASE_URL}/api/v1/notificaciones`);
    expect(fetchMock.mock.calls[0][1].method).toBe("GET");
  });

  test("MyProperties & Units/detalle (2 endpoints): listarMisPropiedades con filtros y obtenerDetalleUnidad", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(
        mockJsonResponse([
          {
            id: "prop-1",
            nombre: "Casa San Manuel",
            tipoPropiedad: "Casa",
            totalHabitaciones: 3,
            habitacionesDisponibles: 1,
            habitaciones: [
              { id: "unit-1", tipoUnidad: "Habitacion", estado: "Disponible" },
            ],
          },
        ])
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          id: "unit-1",
          propiedadId: "prop-1",
          universidadId: "uni-1",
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
          informacionZona: "Cerca de CU",
          reglasConvivencia: "No fumar",
          servicios: [],
          totalFotos: 3,
          estadoPublicacion: "Aprobada",
          fechaAlta: "2026-10-01T00:00:00Z",
          estadoOcupacion: "Disponible",
        })
      );
    global.fetch = fetchMock;

    const props = await authApi.listarMisPropiedades({
      tipoPropiedad: "Casa",
      estadoHabitacion: "Disponible",
    });
    expect(props).toHaveLength(1);
    expect(props[0].habitaciones[0].estado).toBe("Disponible");
    expect(fetchMock.mock.calls[0][0]).toBe(
      `${API_BASE_URL}/api/v1/mis-propiedades?tipoPropiedad=Casa&estadoHabitacion=Disponible`
    );

    const detail = await authApi.obtenerDetalleUnidad("unit-1");
    expect(detail.estadoOcupacion).toBe("Disponible");
    expect(fetchMock.mock.calls[1][0]).toBe(`${API_BASE_URL}/api/v1/unidades/unit-1/detalle`);
  });

  test("UnitOccupancy (6 endpoints): inquilinos, invitacion, unirse (200/409/410), mantenimiento y bajas", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(
        mockJsonResponse([
          {
            accountId: "acc-10",
            nombreCompleto: "Valeria Sánchez",
            fechaVinculo: "2026-08-01T00:00:00Z",
          },
        ])
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          codigo: "UH302-2026",
          vigenciaHasta: "2026-12-01T00:00:00Z",
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          unidadId: "unit-1",
          estado: "Activo",
          fechaVinculo: "2026-11-24T12:00:00Z",
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse({ detail: "La unidad ya no tiene lugares disponibles." }, 409)
      )
      .mockResolvedValueOnce(
        mockJsonResponse({ detail: "El código de invitación expiró." }, 410)
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          id: "unit-1",
          propiedadId: "prop-1",
          universidadId: "uni-1",
          tipoUnidad: "Habitacion",
          ocupacion: "Individual",
          lugares: 1,
          precioMensualPorLugarMxn: 3200,
          tamanoM2: 16,
          paraQuien: "Mixto",
          bano: "Privado",
          mobiliario: "Amueblado",
          muebles: [],
          plantillaBase: null,
          informacionZona: null,
          reglasConvivencia: null,
          servicios: [],
          totalFotos: 1,
          estadoPublicacion: "Aprobada",
          fechaAlta: "2026-10-01T00:00:00Z",
          estadoOcupacion: "Mantenimiento",
        })
      )
      .mockResolvedValueOnce(mockJsonResponse(undefined, 204))
      .mockResolvedValueOnce(mockJsonResponse(undefined, 204));

    global.fetch = fetchMock;

    const tenants = await authApi.listarInquilinosUnidad("unit-1");
    expect(tenants).toHaveLength(1);
    expect(fetchMock.mock.calls[0][0]).toBe(`${API_BASE_URL}/api/v1/unidades/unit-1/inquilinos`);

    const invite = await authApi.obtenerInvitacionUnidad("unit-1");
    expect(invite.codigo).toBe("UH302-2026");
    expect(fetchMock.mock.calls[1][0]).toBe(`${API_BASE_URL}/api/v1/unidades/unit-1/invitacion`);

    const joined = await authApi.unirseAUnidad("  UH302-2026  ");
    expect(joined.estado).toBe("Activo");
    expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toEqual({ codigo: "UH302-2026" });

    await expect(authApi.unirseAUnidad("LLENO")).rejects.toMatchObject({
      status: 409,
      detail: "La unidad ya no tiene lugares disponibles.",
    });

    await expect(authApi.unirseAUnidad("EXPIRADO")).rejects.toMatchObject({
      status: 410,
      detail: "El código de invitación expiró.",
    });

    const maint = await authApi.actualizarMantenimientoUnidad("unit-1", true);
    expect(maint.estadoOcupacion).toBe("Mantenimiento");
    expect(fetchMock.mock.calls[5][1].method).toBe("PUT");
    expect(JSON.parse(fetchMock.mock.calls[5][1].body)).toEqual({ enMantenimiento: true });

    await authApi.desvincularInquilinoUnidad("unit-1", "acc-10");
    expect(fetchMock.mock.calls[6][0]).toBe(
      `${API_BASE_URL}/api/v1/unidades/unit-1/inquilinos/acc-10`
    );
    expect(fetchMock.mock.calls[6][1].method).toBe("DELETE");
    expect(JSON.parse(fetchMock.mock.calls[6][1].body)).toEqual({ confirmacion: true });

    await authApi.salirDeUnidad("unit-1");
    expect(fetchMock.mock.calls[7][0]).toBe(`${API_BASE_URL}/api/v1/unidades/unit-1/mi-vinculo`);
    expect(fetchMock.mock.calls[7][1].method).toBe("DELETE");
    expect(JSON.parse(fetchMock.mock.calls[7][1].body)).toEqual({ confirmacion: true });
  });

  test("Rent (7 endpoints): configurar, dividir, registrar pago, pagos unidad, mi renta, mis pagos y resumen", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(
        mockJsonResponse({
          unitId: "unit-1",
          periodo: "2026-11",
          rentaTotalMxn: 9000,
          diaCorte: 5,
          fechaCorte: "2026-11-05",
          conceptos: [
            { nombre: "Renta", esFijo: true },
            { nombre: "Mantenimiento", esFijo: true },
            { nombre: "Luz", esFijo: true },
            { nombre: "Gas", esFijo: true },
          ],
          metodoDivision: null,
          cuotas: [],
          aviso: "Registro informativo.",
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          unitId: "unit-1",
          periodo: "2026-11",
          rentaTotalMxn: 9000,
          diaCorte: 5,
          fechaCorte: "2026-11-05",
          conceptos: [
            { nombre: "Renta", esFijo: true },
            { nombre: "Mantenimiento", esFijo: true },
            { nombre: "Luz", esFijo: true },
            { nombre: "Gas", esFijo: true },
          ],
          metodoDivision: "Igual",
          cuotas: [{ inquilinoAccountId: "acc-10", montoMxn: 4500 }],
          aviso: "División guardada.",
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse(
          {
            inquilinoAccountId: "acc-10",
            montoMxn: 4500,
            fechaRecepcion: "2026-11-04",
            registradoEnUtc: "2026-11-04T18:00:00Z",
            aviso: "Pago registrado.",
          },
          201
        )
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          unitId: "unit-1",
          periodo: "2026-11",
          fechaCorte: "2026-11-05",
          inquilinos: [
            {
              inquilinoAccountId: "acc-10",
              cuotaMxn: 4500,
              pagadoMxn: 4500,
              saldoMxn: 0,
              estado: "Registrado",
            },
          ],
          aviso: "Estado actualizado.",
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          unitId: "unit-1",
          periodo: "2026-11",
          fechaCorte: "2026-11-05",
          cuotaMxn: 4500,
          pagadoMxn: 4500,
          saldoMxn: 0,
          estado: "Registrado",
          aviso: "Al corriente.",
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          pagos: [
            {
              periodo: "2026-11",
              montoMxn: 4500,
              fechaRecepcion: "2026-11-04",
              registradoEnUtc: "2026-11-04T18:00:00Z",
            },
          ],
          aviso: "Historial informativo.",
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          periodo: "2026-11",
          comoPropietario: [
            {
              unitId: "unit-1",
              rentaTotalMxn: 9000,
              recaudadoMxn: 4500,
              pendienteMxn: 4500,
              divisionPendiente: false,
            },
          ],
          comoInquilino: [
            {
              unitId: "unit-2",
              cuotaMxn: 3200,
              pagadoMxn: 3200,
              saldoMxn: 0,
              estado: "Registrado",
            },
          ],
          aviso: "Resumen consolidado.",
        })
      );

    global.fetch = fetchMock;

    const configured = await authApi.configurarRentaPeriodo("unit-1", "2026-11", {
      rentaTotalMxn: 9000,
      diaCorte: 5,
      conceptos: [
        { nombre: "Renta", esFijo: true },
        { nombre: "Mantenimiento", esFijo: true },
        { nombre: "Luz", esFijo: true },
        { nombre: "Gas", esFijo: true },
      ],
    });
    expect(configured.rentaTotalMxn).toBe(9000);
    expect(fetchMock.mock.calls[0][0]).toBe(`${API_BASE_URL}/api/v1/unidades/unit-1/renta/2026-11`);
    expect(fetchMock.mock.calls[0][1].method).toBe("PUT");

    const divided = await authApi.dividirRentaPeriodo("unit-1", "2026-11", {
      metodo: "Igual",
      cuotas: [{ inquilinoAccountId: "acc-10", montoMxn: 4500 }],
    });
    expect(divided.metodoDivision).toBe("Igual");
    expect(fetchMock.mock.calls[1][0]).toBe(
      `${API_BASE_URL}/api/v1/unidades/unit-1/renta/2026-11/division`
    );

    const paid = await authApi.registrarPagoRenta("unit-1", "2026-11", "acc-10", {
      montoMxn: 4500,
      fechaRecepcion: "2026-11-04",
    });
    expect(paid.montoMxn).toBe(4500);
    expect(fetchMock.mock.calls[2][0]).toBe(
      `${API_BASE_URL}/api/v1/unidades/unit-1/renta/2026-11/pagos/acc-10`
    );
    expect(fetchMock.mock.calls[2][1].method).toBe("POST");

    const unitPayments = await authApi.listarPagosRentaUnidad("unit-1", "2026-11");
    expect(unitPayments.inquilinos[0].saldoMxn).toBe(0);
    expect(fetchMock.mock.calls[3][0]).toBe(
      `${API_BASE_URL}/api/v1/unidades/unit-1/renta/2026-11/pagos`
    );

    const myRent = await authApi.obtenerMiRentaPeriodo("unit-1", "2026-11");
    expect(myRent.cuotaMxn).toBe(4500);
    expect(fetchMock.mock.calls[4][0]).toBe(
      `${API_BASE_URL}/api/v1/unidades/unit-1/renta/2026-11/mi-renta`
    );

    const myPayments = await authApi.listarMisPagosRenta("unit-1");
    expect(myPayments.pagos).toHaveLength(1);
    expect(fetchMock.mock.calls[5][0]).toBe(
      `${API_BASE_URL}/api/v1/unidades/unit-1/renta/mis-pagos`
    );

    const summary = await authApi.obtenerMiResumenRenta("2026-11");
    expect(summary.comoPropietario).toHaveLength(1);
    expect(summary.comoInquilino).toHaveLength(1);
    expect(fetchMock.mock.calls[6][0]).toBe(`${API_BASE_URL}/api/v1/mi-resumen-renta/2026-11`);
  });

  test("Bloque 5 (8 endpoints): AdminCuentas (3), Reparaciones (3), Summary (1) y Perfil/mi-universidad (1)", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(
        mockJsonResponse(
          [
            {
              id: "acc-1",
              nombreCompleto: "Valeria Sánchez",
              correo: "valeria@uttt.edu.mx",
              estado: 0,
              etiqueta: 0,
              creadaEn: "2026-10-01T00:00:00Z",
            },
          ],
          200,
          { "X-Total-Count": "1", "X-Page": "1", "X-Page-Size": "20" }
        )
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          id: "acc-1",
          nombreCompleto: "Valeria S. Pérez",
          correo: "valeria@uttt.edu.mx",
          estado: 0,
          etiqueta: 0,
          creadaEn: "2026-10-01T00:00:00Z",
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          id: "acc-1",
          nombreCompleto: "Valeria S. Pérez",
          correo: "valeria@uttt.edu.mx",
          estado: 1,
          etiqueta: 0,
          creadaEn: "2026-10-01T00:00:00Z",
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse(
          {
            id: "rep-1",
            unitId: "unit-1",
            titulo: "Fuga en lavabo",
            descripcion: "Gotea debajo del lavabo del baño",
            estado: "Pendiente",
            foto: null,
            reportadoPorAccountId: "acc-1",
            reportadoPorNombreCompleto: "Valeria Sánchez",
            creadoEn: "2026-11-25T10:00:00Z",
            actualizadoEn: "2026-11-25T10:00:00Z",
          },
          201
        )
      )
      .mockResolvedValueOnce(
        mockJsonResponse([
          {
            id: "rep-1",
            unitId: "unit-1",
            titulo: "Fuga en lavabo",
            descripcion: "Gotea debajo del lavabo del baño",
            estado: "Pendiente",
            foto: null,
            reportadoPorAccountId: "acc-1",
            reportadoPorNombreCompleto: "Valeria Sánchez",
            creadoEn: "2026-11-25T10:00:00Z",
            actualizadoEn: "2026-11-25T10:00:00Z",
          },
        ])
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          id: "rep-1",
          unitId: "unit-1",
          titulo: "Fuga en lavabo",
          descripcion: "Gotea debajo del lavabo del baño",
          estado: "EnProceso",
          foto: null,
          reportadoPorAccountId: "acc-1",
          reportadoPorNombreCompleto: "Valeria Sánchez",
          creadoEn: "2026-11-25T10:00:00Z",
          actualizadoEn: "2026-11-25T11:00:00Z",
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          periodo: "2026-11",
          rentasRegistradasDelMesMxn: 12600,
          numeroPropiedades: 2,
          reparacionesAbiertas: 1,
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          nombreCompleto: "Valeria Sánchez",
          correo: "valeria@uttt.edu.mx",
          fechaNacimiento: "2004-05-15",
          genero: "Mujer",
          universidadActual: {
            id: "uni-1",
            nombreYCampus: "UTTT · Campus Tula-Tepeji",
          },
          etiquetaCuenta: "UsuarioUniHome",
          vinculadoAUnidad: false,
          puedePublicar: true,
        })
      );

    global.fetch = fetchMock;

    const cuentas = await authApi.listarCuentasAdminConMeta({
      buscar: "Valeria",
      filtro: 0,
      page: 1,
      pageSize: 20,
    });
    expect(cuentas.items).toHaveLength(1);
    expect(cuentas.pagination.totalCount).toBe(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      `${API_BASE_URL}/api/v1/admin/cuentas?buscar=Valeria&filtro=0&page=1&pageSize=20`
    );

    const edited = await authApi.editarCuentaAdmin("acc-1", {
      nombreCompleto: "  Valeria S. Pérez ",
      correo: "VALERIA@UTTT.EDU.MX",
    });
    expect(edited.nombreCompleto).toBe("Valeria S. Pérez");
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
      nombreCompleto: "Valeria S. Pérez",
      correo: "valeria@uttt.edu.mx",
    });

    const suspended = await authApi.cambiarEstadoCuentaAdmin("acc-1", true);
    expect(suspended.estado).toBe(1);
    expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toEqual({ suspendida: true });

    const createdRep = await authApi.crearReparacionUnidad("unit-1", {
      titulo: "Fuga en lavabo",
      descripcion: "Gotea debajo del lavabo del baño",
    });
    expect(createdRep.id).toBe("rep-1");
    expect(fetchMock.mock.calls[3][0]).toBe(`${API_BASE_URL}/api/v1/unidades/unit-1/reparaciones`);
    expect(fetchMock.mock.calls[3][1].method).toBe("POST");

    const listRep = await authApi.listarReparacionesUnidad("unit-1");
    expect(listRep).toHaveLength(1);
    expect(fetchMock.mock.calls[4][0]).toBe(`${API_BASE_URL}/api/v1/unidades/unit-1/reparaciones`);

    const updRep = await authApi.cambiarEstadoReparacionUnidad("unit-1", "rep-1", "EnProceso");
    expect(updRep.estado).toBe("EnProceso");
    expect(fetchMock.mock.calls[5][0]).toBe(
      `${API_BASE_URL}/api/v1/unidades/unit-1/reparaciones/rep-1/estado`
    );
    expect(JSON.parse(fetchMock.mock.calls[5][1].body)).toEqual({ estado: "EnProceso" });

    const resumen = await authApi.obtenerMiResumen();
    expect(resumen.reparacionesAbiertas).toBe(1);
    expect(fetchMock.mock.calls[6][0]).toBe(`${API_BASE_URL}/api/v1/mi-resumen`);

    const perfil = await authApi.actualizarMiUniversidad("uni-1");
    expect(perfil.universidadActual?.id).toBe("uni-1");
    expect(fetchMock.mock.calls[7][0]).toBe(`${API_BASE_URL}/api/v1/perfil/mi-universidad`);
    expect(JSON.parse(fetchMock.mock.calls[7][1].body)).toEqual({ universidadId: "uni-1" });
  });

  test("EP-M15: Visitas v1.11.0 consume exactamente los 6 endpoints con contratos reales", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(
        mockJsonResponse(
          {
            days: ["Lun", "Mar"],
            slots: ["10:00", "16:00"],
            slotsByDay: { Lun: ["10:00"], Mar: ["16:00"] },
          },
          200
        )
      )
      .mockResolvedValueOnce(
        mockJsonResponse(
          {
            days: ["Lun"],
            slots: ["11:00"],
            slotsByDay: { Lun: ["11:00"] },
          },
          200
        )
      )
      .mockResolvedValueOnce(
        mockJsonResponse(
          {
            unitId: "unit-1",
            timeZone: "America/Mexico_City",
            days: [{ fechaIso: "2026-12-10", day: "Jue", slots: ["10:00"] }],
          },
          200
        )
      )
      .mockResolvedValueOnce(
        mockJsonResponse(
          {
            requestId: "vis-1",
            id: "unit-1",
            unitName: "Cuarto UTTT",
            landlord: "Valeria",
            requesterName: "Carlos",
            day: "Jue 10 dic",
            fechaIso: "2026-12-10",
            time: "10:00",
            status: "Pendiente",
          },
          201
        )
      )
      .mockResolvedValueOnce(
        mockJsonResponse(
          {
            items: [],
            nextCursor: null,
          },
          200
        )
      )
      .mockResolvedValueOnce(
        mockJsonResponse(
          {
            requestId: "vis-1",
            id: "unit-1",
            unitName: "Cuarto UTTT",
            landlord: "Valeria",
            requesterName: "Carlos",
            day: "Jue 10 dic",
            fechaIso: "2026-12-10",
            time: "10:00",
            status: "Confirmada",
          },
          200
        )
      );

    global.fetch = fetchMock as unknown as typeof fetch;

    const mySched = await authApi.obtenerMisHorariosVisita();
    expect(mySched.days).toEqual(["Lun", "Mar"]);
    expect(fetchMock.mock.calls[0][0]).toBe(`${API_BASE_URL}/api/v1/mis-horarios-visita`);
    expect(fetchMock.mock.calls[0][1].method).toBe("GET");

    const savedSched = await authApi.guardarMisHorariosVisita({
      days: ["Lun"],
      slots: ["11:00"],
      slotsByDay: { Lun: ["11:00"] },
    });
    expect(savedSched.slotsByDay.Lun).toEqual(["11:00"]);
    expect(fetchMock.mock.calls[1][0]).toBe(`${API_BASE_URL}/api/v1/mis-horarios-visita`);
    expect(fetchMock.mock.calls[1][1].method).toBe("PUT");

    const avail = await authApi.obtenerHorariosVisitaUnidad("unit-1");
    expect(avail.days[0].slots).toEqual(["10:00"]);
    expect(fetchMock.mock.calls[2][0]).toBe(
      `${API_BASE_URL}/api/v1/unidades/unit-1/horarios-visita`
    );

    const createdVisit = await authApi.solicitarVisitaUnidad("unit-1", {
      fechaIso: "2026-12-10",
      time: "10:00",
      note: "Iré puntual",
    });
    expect(createdVisit.requestId).toBe("vis-1");
    expect(fetchMock.mock.calls[3][0]).toBe(
      `${API_BASE_URL}/api/v1/unidades/unit-1/visitas`
    );
    expect(fetchMock.mock.calls[3][1].method).toBe("POST");

    const listVisits = await authApi.listarVisitas("estudiante", null, 20);
    expect(listVisits.items).toEqual([]);
    expect(fetchMock.mock.calls[4][0]).toBe(
      `${API_BASE_URL}/api/v1/visitas?rol=estudiante&limite=20`
    );

    const updatedVisit = await authApi.cambiarEstadoVisita("vis-1", {
      status: "Confirmada",
    });
    expect(updatedVisit.status).toBe("Confirmada");
    expect(fetchMock.mock.calls[5][0]).toBe(
      `${API_BASE_URL}/api/v1/visitas/vis-1/estado`
    );
    expect(fetchMock.mock.calls[5][1].method).toBe("PATCH");
  });
});

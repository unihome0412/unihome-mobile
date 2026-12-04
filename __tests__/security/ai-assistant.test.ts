import { ApiError, authApi } from "../../src/services/authApi";
import { sessionStorage } from "../../src/services/sessionStorage";

jest.mock("../../src/services/sessionStorage", () => ({
  sessionStorage: {
    getAccessToken: jest.fn(() => "valid-access-token"),
    getExpiresAt: jest.fn(() => new Date(Date.now() + 10 * 60 * 1000).toISOString()),
    setAccessToken: jest.fn(),
    getRefreshToken: jest.fn(async () => "valid-refresh-token"),
    setRefreshToken: jest.fn(async () => {}),
    getSessionEmail: jest.fn(async () => "student@uni.edu"),
    setSessionEmail: jest.fn(async () => {}),
    clearSession: jest.fn(async () => {}),
  },
}));

function mockJson(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => "application/json" },
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

describe("Asistentes de IA generativa (sin API keys en el cliente móvil)", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.clearAllMocks();
  });

  it("buscarConIa invoca POST /api/v1/exploracion/busqueda-ia sin enviar claves de terceros", async () => {
    const fetchMock = jest.fn(async () =>
      mockJson({
        resumen: "Encontramos 1 alojamiento desde $3,500 MXN/mes.",
        filtrosAplicados: {
          universidadId: "11111111-1111-1111-1111-111111111111",
          universidadNombre: "UTTT",
          distanciaMaxKm: 1.5,
          precioMaxMxn: 4000,
          soloIndividual: true,
          paraQuien: "SoloMujeres",
        },
        resultados: [],
        total: 0,
      })
    );
    global.fetch = fetchMock as unknown as typeof fetch;

    const result = await authApi.buscarConIa({
      consulta: "cuarto privado solo mujeres maximo 4000",
      universidadId: "11111111-1111-1111-1111-111111111111",
    });

    expect(result.resumen).toContain("3,500");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/api/v1/exploracion/busqueda-ia");
    expect(url).not.toContain("generativelanguage.googleapis.com");
    expect(url).not.toContain("key=");
    expect(init.method).toBe("POST");
    const headers = (init.headers ?? {}) as Record<string, string>;
    expect(headers["x-goog-api-key"]).toBeUndefined();
  });

  it("redactarEspacioConIa invoca POST /api/v1/asistente/redaccion-espacio con Bearer y sin claves externas", async () => {
    const fetchMock = jest.fn(async () =>
      mockJson({
        informacionZona: "Zona tranquila con transporte cercano.",
        reglasConvivencia: "- Respetar horarios de silencio.",
      })
    );
    global.fetch = fetchMock as unknown as typeof fetch;

    const result = await authApi.redactarEspacioConIa({
      tipoPropiedad: "Casa",
      colonia: "Centro",
      notasZona: "Cerca del transporte",
      notasReglas: "Sin fiestas",
    });

    expect(result.informacionZona).toContain("Zona tranquila");
    expect(result.reglasConvivencia).toContain("silencio");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/api/v1/asistente/redaccion-espacio");
    expect(url).not.toContain("generativelanguage.googleapis.com");
    expect(init.method).toBe("POST");
    const headers = (init.headers ?? {}) as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer valid-access-token");
    expect(headers["x-goog-api-key"]).toBeUndefined();
  });

  it("buscarConIa funciona en modo invitado (sin token ni universidadId) enviando universidadId=null", async () => {
    (sessionStorage.getAccessToken as jest.Mock).mockReturnValueOnce(null);
    const fetchMock = jest.fn(async () =>
      mockJson({
        resumen: "Sin resultados exactos para esos filtros.",
        filtrosAplicados: {},
        resultados: [],
        total: 0,
      })
    );
    global.fetch = fetchMock as unknown as typeof fetch;

    const result = await authApi.buscarConIa({
      consulta: "departamento para hombres",
    });

    expect(result.total).toBe(0);
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const parsedBody = JSON.parse(String(init.body));
    expect(parsedBody).toEqual({
      consulta: "departamento para hombres",
      universidadId: null,
      page: 1,
      pageSize: 10,
    });
    const headers = (init.headers ?? {}) as Record<string, string>;
    expect(headers.Authorization).toBeUndefined();
  });

  it("redactarEspacioConIa propaga ApiError con mensaje claro si el servicio IA responde 503", async () => {
    const fetchMock = jest.fn(async () =>
      mockJson({ detail: "Servicio de IA temporalmente no disponible." }, 503)
    );
    global.fetch = fetchMock as unknown as typeof fetch;

    await expect(
      authApi.redactarEspacioConIa({
        tipoPropiedad: "Casa",
        colonia: "Centro",
      })
    ).rejects.toMatchObject<Partial<ApiError>>({
      status: 503,
      detail: "El servicio no está disponible temporalmente. Intenta de nuevo en unos momentos.",
    });
  });
});

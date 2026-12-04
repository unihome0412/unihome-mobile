import React from "react";
import renderer, { act } from "react-test-renderer";
import {
  computeEqualSharesMxn,
  ConfigureRentScreen,
  formatPaymentState,
  MyRentScreen,
  RegisterPaymentScreen,
  RentControlScreen,
  RentSummaryScreen,
  resolvePendingBalanceMxn,
} from "../../src/screens/RentScreens";
import { colors } from "../../src/theme/tokens";
import { createMockNavigation, createMockRoute } from "./test-helpers";
import {
  ApiClientError,
  authApi,
  cleanTechnicalErrorMessage,
  type EstadoPagosRentaResponse,
  type MiPropiedadResponse,
  type MiRentaResponse,
  type MiResumenRentaResponse,
  type MisPagosResponse,
  type UnidadResponse,
} from "../../src/services/authApi";

const mockSummary: MiResumenRentaResponse = {
  periodo: "2026-12",
  comoPropietario: [
    {
      unitId: "unit-001",
      rentaTotalMxn: 2200,
      recaudadoMxn: 2200,
      pendienteMxn: 0,
      divisionPendiente: false,
    },
  ],
  comoInquilino: [
    {
      unitId: "unit-002",
      cuotaMxn: 3200,
      pagadoMxn: 1200,
      saldoMxn: -2000, // pagado - cuota en GetMyRentSummaryService.cs
      estado: "Parcial",
    },
  ],
  aviso: "Registro informativo de UniHome.",
};

const mockProperties: MiPropiedadResponse[] = [
  {
    id: "prop-001",
    nombre: "Residencial Los Arcos",
    tipoPropiedad: "Casa",
    totalHabitaciones: 2,
    habitacionesDisponibles: 0,
    habitaciones: [
      { id: "unit-001", tipoUnidad: "Habitacion", estado: "Ocupado" },
      { id: "unit-099", tipoUnidad: "Habitacion", estado: "Ocupado" },
    ],
  },
];

const mockIndividualUnit: UnidadResponse = {
  id: "unit-001",
  propiedadId: "prop-001",
  universidadId: "uni-001",
  tipoUnidad: "Habitacion",
  ocupacion: "Individual",
  lugares: 1,
  precioMensualPorLugarMxn: 2200,
  tamanoM2: 16,
  paraQuien: "Mixto",
  bano: "Privado",
  mobiliario: "Amueblado",
  muebles: ["Cama", "Escritorio"],
  plantillaBase: "HabitacionIndividual",
  informacionZona: "A 5 minutos de UTTT",
  reglasConvivencia: "No fumar dentro de la habitación.",
  servicios: [
    { nombre: "Internet", modalidad: "Incluido", montoMensualMxn: null },
    { nombre: "Agua", modalidad: "Incluido", montoMensualMxn: null },
    { nombre: "Luz", modalidad: "Incluido", montoMensualMxn: null },
    { nombre: "LimpiezaAreasComunes", modalidad: "Incluido", montoMensualMxn: null },
  ],
  totalFotos: 1,
  estadoPublicacion: "Aprobada",
  fechaAlta: "2026-11-01T00:00:00Z",
  estadoOcupacion: "Ocupado",
};

const mockSharedUnit: UnidadResponse = {
  ...mockIndividualUnit,
  id: "unit-shared",
  ocupacion: "Compartida",
  lugares: 3,
  precioMensualPorLugarMxn: 1800,
};

const mockMyRent: MiRentaResponse = {
  unitId: "unit-002",
  periodo: "2026-12",
  fechaCorte: "2026-12-05",
  cuotaMxn: 3200,
  pagadoMxn: 3200,
  saldoMxn: 0,
  estado: "Registrado",
  aviso: "Tu cuota está al corriente.",
};

const mockMyPayments: MisPagosResponse = {
  pagos: [
    {
      periodo: "2026-12",
      montoMxn: 3200,
      fechaRecepcion: "2026-12-03",
      registradoEnUtc: "2026-12-03T16:00:00Z",
    },
  ],
  aviso: "Historial informativo.",
};

const mockUnitPayments: EstadoPagosRentaResponse = {
  unitId: "unit-001",
  periodo: "2026-12",
  fechaCorte: "2026-12-05",
  inquilinos: [
    {
      inquilinoAccountId: "acc-100",
      cuotaMxn: 2200,
      pagadoMxn: 1000,
      saldoMxn: 1200,
      estado: "Parcial",
    },
  ],
  aviso: "Control de rentas.",
};

jest.mock("../../src/services/authApi", () => {
  const actual = jest.requireActual("../../src/services/authApi");
  return {
    ...actual,
    authApi: {
      ...actual.authApi,
      obtenerDetalleUnidad: jest.fn(),
      obtenerFichaUnidad: jest.fn(),
      listarMisPropiedades: jest.fn(),
      obtenerMiResumenRenta: jest.fn(),
      obtenerMiRentaPeriodo: jest.fn(),
      listarMisPagosRenta: jest.fn(),
      listarPagosRentaUnidad: jest.fn(),
      listarInquilinosUnidad: jest.fn(),
      configurarRentaPeriodo: jest.fn(),
      dividirRentaPeriodo: jest.fn(),
      registrarPagoRenta: jest.fn(),
      salirDeUnidad: jest.fn(),
      listarConversaciones: jest.fn(),
      iniciarConversacion: jest.fn(),
      enviarMensajeConversacion: jest.fn(),
    },
  };
});

function collectAllText(tree: renderer.ReactTestRenderer): string {
  return tree.root
    .findAll((node) => {
      const ch = node.props?.children;
      return typeof ch === "string" || Array.isArray(ch);
    })
    .map((node) => {
      const ch = node.props.children;
      if (typeof ch === "string") return ch;
      if (Array.isArray(ch)) {
        return ch.filter((i) => typeof i === "string" || typeof i === "number").join("");
      }
      return "";
    })
    .filter(Boolean)
    .join(" | ");
}

function findPressableByLabel(
  tree: renderer.ReactTestRenderer,
  label: string
): renderer.ReactTestInstance {
  const found = tree.root.findAll(
    (n) =>
      typeof n.props?.onPress === "function" &&
      n.findAll((c) => c.props?.children === label).length > 0
  );
  if (found.length === 0) {
    throw new Error(`No se encontró botón "${label}"`);
  }
  return found[found.length - 1];
}

jest.setTimeout(15000);

describe("Pruebas Unitarias del Módulo de Rentas y Cobranza (RentScreens UI + Escenarios A/B/C/D)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("formatPaymentState, resolvePendingBalanceMxn y computeEqualSharesMxn cumplen contratos v1.9.0", () => {
    expect(formatPaymentState("Registrado").label).toBe("Pagado");
    expect(formatPaymentState("Parcial").label).toBe("Parcial");
    expect(formatPaymentState("Pendiente").label).toBe("Pendiente");
    expect(formatPaymentState(2).label).toBe("Pagado");

    expect(resolvePendingBalanceMxn(3200, 1200, -2000)).toBe(2000);
    expect(resolvePendingBalanceMxn(2200, 2200, 0)).toBe(0);

    const shares = computeEqualSharesMxn(1000, [
      { accountId: "ffffffff-ffff-ffff-ffff-ffffffffffff", nombreCompleto: "B", fechaVinculo: "" },
      { accountId: "11111111-1111-1111-1111-111111111111", nombreCompleto: "A", fechaVinculo: "" },
      { accountId: "88888888-8888-8888-8888-888888888888", nombreCompleto: "C", fechaVinculo: "" },
    ]);
    expect(shares["11111111-1111-1111-1111-111111111111"]).toBe(333.34);
    expect(shares["88888888-8888-8888-8888-888888888888"]).toBe(333.33);
    expect(shares["ffffffff-ffff-ffff-ffff-ffffffffffff"]).toBe(333.33);
  });

  test("Escenario C: RentSummaryScreen cruza mis-propiedades, resuelve nombres reales y detecta unidades ocupadas sin configurar", async () => {
    (authApi.obtenerMiResumenRenta as jest.Mock).mockResolvedValueOnce(mockSummary);
    (authApi.listarMisPropiedades as jest.Mock).mockResolvedValueOnce(mockProperties);

    const navigation = createMockNavigation<"RentSummary">();
    const route = createMockRoute("RentSummary", {
      isApprovedLandlord: true,
      isLinkedTenant: true,
    });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<RentSummaryScreen navigation={navigation} route={route} />);
    });

    const text = collectAllText(tree);
    expect(text).toContain("Residencial Los Arcos");
    expect(text).toContain("Habitacion #1");
    expect(text).toContain("Habitacion #2");
    expect(text).toContain("Sin configurar");
    expect(text).toContain("Configurar cobro");
    // Saldo normalizado positivo ($2,000 en lugar de -$2,000)
    expect(text).toContain("$2,000 MXN");
  });

  test("MyRentScreen renderiza cuota del inquilino con enum string 'Registrado', oculta 'Avisar pago al arrendador' cuando ya está pagado y muestra historial", async () => {
    (authApi.obtenerMiRentaPeriodo as jest.Mock).mockResolvedValueOnce(mockMyRent);
    (authApi.listarMisPagosRenta as jest.Mock).mockResolvedValueOnce(mockMyPayments);
    (authApi.obtenerFichaUnidad as jest.Mock).mockResolvedValueOnce({
      id: "unit-002",
      fotoPrincipalUrl: null,
      galeriaFotos: [],
      precioMensualMxn: 3200,
      tipoUnidad: "Habitacion",
      distanciaKm: 0.5,
      tiempoTraslado: "5 min",
      paraQuien: "Mixto",
      arrendadorVerificado: true,
      esFavorito: false,
      ocupacion: "Individual",
      lugares: 1,
      tamanoM2: 18,
      bano: "Privado",
      mobiliario: "Amueblado",
      serviciosIncluidos: ["Internet", "Agua"],
      serviciosAparte: [],
      tipoPropiedad: "Casa",
    });

    const navigation = createMockNavigation<"MyRent">();
    const route = createMockRoute("MyRent", {
      unitId: "unit-002",
      periodo: "2026-12",
    });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<MyRentScreen navigation={navigation} route={route} />);
    });

    const text = collectAllText(tree);
    expect(text).toContain("Pagado");
    expect(text).toContain("Servicios incluidos: Internet, Agua");
    expect(text).not.toContain("Avisar pago al arrendador");

    const heroCard = tree.root.findByProps({ testID: "hero-rent-card" });
    const flatHeroStyle = Object.assign({}, ...(Array.isArray(heroCard.props.style) ? heroCard.props.style.filter(Boolean) : [heroCard.props.style]));
    expect(flatHeroStyle.backgroundColor).toBe(colors.mintDark);

    expect(authApi.obtenerMiRentaPeriodo).toHaveBeenCalledWith("unit-002", "2026-12");
    expect(authApi.listarMisPagosRenta).toHaveBeenCalledWith("unit-002");
  });

  test("Bloque A: MyRentScreen en estado 'Pendiente' prellena borrador de aviso de pago en ChatThread sin auto-enviar", async () => {
    (authApi.obtenerMiRentaPeriodo as jest.Mock).mockResolvedValueOnce({
      unitId: "unit-002",
      periodo: "2026-12",
      fechaCorte: "2026-12-06",
      cuotaMxn: 2200,
      pagadoMxn: 0,
      saldoMxn: 2200,
      estado: "Pendiente",
      aviso: "UniHome no procesa pagos ni interviene en transacciones económicas entre las partes.",
    });
    (authApi.listarMisPagosRenta as jest.Mock).mockResolvedValueOnce({
      pagos: [],
      aviso: "",
    });
    (authApi.obtenerFichaUnidad as jest.Mock).mockResolvedValueOnce({
      id: "unit-002",
      fotoPrincipalUrl: null,
      galeriaFotos: [],
      precioMensualMxn: 2200,
      tipoUnidad: "Habitacion",
      distanciaKm: 0.4,
      tiempoTraslado: "4 min",
      paraQuien: "Mixto",
      arrendadorVerificado: true,
      esFavorito: false,
      ocupacion: "Individual",
      lugares: 1,
      tamanoM2: 16,
      bano: "Privado",
      mobiliario: "Amueblado",
      serviciosIncluidos: ["Internet", "Agua", "Luz"],
      serviciosAparte: [],
      tipoPropiedad: "Casa",
    });
    (authApi.listarConversaciones as jest.Mock).mockResolvedValue([
      {
        conversacionId: "conv-rent-002",
        unidadId: "unit-002",
        tipoUnidad: "Habitacion",
        precioMensualPorLugarMxn: 2200,
        otroAccountId: "acc-landlord-002",
        otroNombreCompleto: "Arrendador Los Arcos",
        ultimoMensaje: "Bienvenido",
        ultimaActividad: "2026-12-02T22:00:00Z",
      },
    ]);

    const navigation = createMockNavigation<"MyRent">();
    const route = createMockRoute("MyRent", {
      unitId: "unit-002",
      periodo: "2026-12",
      title: "Habitacion #1 · Residencial Los Arcos",
    });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<MyRentScreen navigation={navigation} route={route} />);
    });

    const text = collectAllText(tree);
    expect(text).toContain("Pendiente");
    expect(text).toContain("Avisar pago al arrendador");
    expect(text).toContain(
      "El estado cambiará a Pagado únicamente cuando tu arrendador confirme y registre el pago."
    );
    expect(text).toContain("Servicios incluidos: Internet, Agua, Luz");
    expect(text).toContain("Reparaciones y mantenimiento");

    const notifyBtn = findPressableByLabel(tree, "Avisar pago al arrendador");
    await act(async () => {
      await notifyBtn.props.onPress();
    });

    expect(authApi.enviarMensajeConversacion).not.toHaveBeenCalled();
    expect(navigation.navigate).toHaveBeenCalledWith("ChatThread", {
      conversationId: "conv-rent-002",
      otherName: "Arrendador Los Arcos",
      unitTitle: "Habitacion #1 · Residencial Los Arcos",
      otherAccountId: "acc-landlord-002",
      unitId: "unit-002",
      initialDraft:
        "Hola, ya realicé el pago de $2,200 MXN correspondiente a 2026-12. Referencia/nota: ",
    });
  });

  test("MyRentScreen nunca muestra ID técnico (8f48b5c1) cuando obtenerFichaUnidad falla y resuelve etiqueta limpia desde conversaciones o fallback", async () => {
    (authApi.obtenerMiRentaPeriodo as jest.Mock).mockResolvedValueOnce({
      unitId: "8f48b5c1-0000-0000-0000-000000000001",
      periodo: "2026-12",
      fechaCorte: "2026-12-06",
      cuotaMxn: 2200,
      pagadoMxn: 0,
      saldoMxn: 2200,
      estado: "Pendiente",
      aviso: "",
    });
    (authApi.listarMisPagosRenta as jest.Mock).mockResolvedValueOnce({
      pagos: [],
      aviso: "",
    });
    (authApi.obtenerFichaUnidad as jest.Mock).mockRejectedValueOnce(new Error("404"));
    (authApi.listarConversaciones as jest.Mock).mockResolvedValue([
      {
        conversacionId: "conv-1",
        unidadId: "8f48b5c1-0000-0000-0000-000000000001",
        tipoUnidad: "Habitacion",
        precioMensualPorLugarMxn: 2200,
        otroAccountId: "acc-l",
        otroNombreCompleto: "Arrendador",
        ultimoMensaje: "Hola",
        ultimaActividad: "2026-12-02T22:00:00Z",
      },
    ]);

    const navigation = createMockNavigation<"MyRent">();
    const route = createMockRoute("MyRent", {
      unitId: "8f48b5c1-0000-0000-0000-000000000001",
      periodo: "2026-12",
    });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<MyRentScreen navigation={navigation} route={route} />);
    });

    const text = collectAllText(tree);
    expect(text).not.toContain("8f48b5c1");
    expect(text).toContain("Habitacion · $2,200 MXN/mes");
  });

  test("Escenario A + Fallo parcial: ConfigureRentScreen prellena $2,200 reales con 1 inquilino, oculta división y permite reintentar si PUT division falla", async () => {
    (authApi.obtenerDetalleUnidad as jest.Mock).mockResolvedValueOnce(mockIndividualUnit);
    (authApi.listarInquilinosUnidad as jest.Mock).mockResolvedValueOnce([
      {
        accountId: "acc-delia",
        nombreCompleto: "Delia Leslie",
        fechaVinculo: "2026-12-02T22:56:00Z",
      },
    ]);
    (authApi.obtenerMiResumenRenta as jest.Mock).mockResolvedValueOnce(null);
    (authApi.listarPagosRentaUnidad as jest.Mock)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);

    (authApi.configurarRentaPeriodo as jest.Mock).mockResolvedValueOnce({
      unitId: "unit-001",
      periodo: "2026-12",
      rentaTotalMxn: 2200,
      diaCorte: 5,
      fechaCorte: "2026-12-05",
      conceptos: [],
      metodoDivision: null,
      cuotas: [],
      aviso: "Configuración lista.",
    });

    // Primer intento: falla PUT .../division (503), segundo intento: éxito
    (authApi.dividirRentaPeriodo as jest.Mock)
      .mockRejectedValueOnce(
        new ApiClientError({
          status: 503,
          message: "Servicio temporalmente no disponible",
          detail: "Falla temporal de red al dividir",
        })
      )
      .mockResolvedValueOnce({
        unitId: "unit-001",
        periodo: "2026-12",
        rentaTotalMxn: 2200,
        diaCorte: 5,
        fechaCorte: "2026-12-05",
        conceptos: [],
        metodoDivision: "Igual",
        cuotas: [{ inquilinoAccountId: "acc-delia", montoMxn: 2200 }],
        aviso: "Cobro activado.",
      });

    const navigation = createMockNavigation<"ConfigureRent">();
    const route = createMockRoute("ConfigureRent", {
      unitId: "unit-001",
      periodo: "2026-12",
      title: "Habitacion #1 · Residencial Los Arcos",
    });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <ConfigureRentScreen navigation={navigation} route={route} />
      );
    });

    const totalInput = tree.root.findByProps({
      accessibilityLabel: "Renta mensual total",
    });
    expect(totalInput.props.value).toBe("2200");

    const screenText = collectAllText(tree);
    expect(screenText).toContain("Cuota asignada a Delia Leslie");
    expect(screenText).not.toContain("2. División entre inquilinos");
    expect(screenText).toContain("Guardar y generar cobro");

    // Ejecutar guardado encadenado -> falla parcial en división
    const saveBtn = findPressableByLabel(tree, "Guardar y generar cobro");
    await act(async () => {
      await saveBtn.props.onPress();
    });

    expect(authApi.configurarRentaPeriodo).toHaveBeenCalledTimes(1);
    expect(authApi.configurarRentaPeriodo).toHaveBeenCalledWith("unit-001", "2026-12", {
      rentaTotalMxn: 2200,
      diaCorte: 5,
      conceptos: [
        { nombre: "Renta", esFijo: true },
        { nombre: "Mantenimiento", esFijo: true },
        { nombre: "Luz", esFijo: true },
        { nombre: "Gas", esFijo: true },
      ],
    });
    expect(authApi.dividirRentaPeriodo).toHaveBeenCalledTimes(1);

    const partialFailText = collectAllText(tree);
    expect(partialFailText).toContain("Renta guardada · Faltó asignar cuotas");
    expect(partialFailText).toContain("Reintentar asignación de cuotas");

    // Reintentar solo PUT .../division sin volver a ejecutar PUT .../renta
    const retryBtn = findPressableByLabel(tree, "Reintentar asignación de cuotas");
    await act(async () => {
      await retryBtn.props.onPress();
    });

    expect(authApi.configurarRentaPeriodo).toHaveBeenCalledTimes(1);
    expect(authApi.dividirRentaPeriodo).toHaveBeenCalledTimes(2);
    expect(collectAllText(tree)).toContain("Cobro activado.");
  });

  test("Caso límite 0 inquilinos: ConfigureRentScreen guarda solo configuración base sin disparar PUT division", async () => {
    (authApi.obtenerDetalleUnidad as jest.Mock).mockResolvedValueOnce(mockIndividualUnit);
    (authApi.listarInquilinosUnidad as jest.Mock).mockResolvedValueOnce([]);
    (authApi.obtenerMiResumenRenta as jest.Mock).mockResolvedValueOnce(null);
    (authApi.listarPagosRentaUnidad as jest.Mock)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    (authApi.configurarRentaPeriodo as jest.Mock).mockResolvedValueOnce({
      unitId: "unit-001",
      periodo: "2026-12",
      rentaTotalMxn: 2200,
      diaCorte: 5,
      fechaCorte: "2026-12-05",
      conceptos: [],
      metodoDivision: null,
      cuotas: [],
      aviso: "",
    });

    const navigation = createMockNavigation<"ConfigureRent">();
    const route = createMockRoute("ConfigureRent", {
      unitId: "unit-001",
      periodo: "2026-12",
    });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <ConfigureRentScreen navigation={navigation} route={route} />
      );
    });

    expect(collectAllText(tree)).toContain("Sin inquilinos vinculados todavía");
    const baseBtn = findPressableByLabel(tree, "Guardar configuración base");
    await act(async () => {
      await baseBtn.props.onPress();
    });

    expect(authApi.configurarRentaPeriodo).toHaveBeenCalledTimes(1);
    expect(authApi.dividirRentaPeriodo).not.toHaveBeenCalled();
  });

  test("Escenario B + D: ConfigureRentScreen con 2+ inquilinos prellena por lugares, valida suma personalizada y permite copiar mes pasado", async () => {
    (authApi.obtenerDetalleUnidad as jest.Mock).mockResolvedValueOnce(mockSharedUnit);
    (authApi.listarInquilinosUnidad as jest.Mock).mockResolvedValueOnce([
      { accountId: "acc-1", nombreCompleto: "Ana Uno", fechaVinculo: "" },
      { accountId: "acc-2", nombreCompleto: "Luis Dos", fechaVinculo: "" },
    ]);
    (authApi.obtenerMiResumenRenta as jest.Mock).mockResolvedValueOnce(null);
    (authApi.listarPagosRentaUnidad as jest.Mock)
      .mockResolvedValueOnce(null) // periodo actual 2026-12 sin configurar
      .mockResolvedValueOnce({
        // mes anterior 2026-11 configurado
        unitId: "unit-shared",
        periodo: "2026-11",
        fechaCorte: "2026-11-10",
        inquilinos: [
          { inquilinoAccountId: "acc-1", cuotaMxn: 2000, pagadoMxn: 2000, saldoMxn: 0, estado: "Registrado" },
          { inquilinoAccountId: "acc-2", cuotaMxn: 1800, pagadoMxn: 1800, saldoMxn: 0, estado: "Registrado" },
        ],
        aviso: "",
      });

    const navigation = createMockNavigation<"ConfigureRent">();
    const route = createMockRoute("ConfigureRent", {
      unitId: "unit-shared",
      periodo: "2026-12",
    });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <ConfigureRentScreen navigation={navigation} route={route} />
      );
    });

    // Prellenado inicial: $1,800 × 2 inquilinos = $3,600
    const totalInput = tree.root.findByProps({
      accessibilityLabel: "Renta mensual total",
    });
    expect(totalInput.props.value).toBe("3600");
    expect(collectAllText(tree)).toContain("2. División entre inquilinos (2)");

    // Aplicar "Usar mes pasado" (Escenario D: $3,800 y corte día 10 con cuotas personalizadas)
    const copyPrevBtn = findPressableByLabel(tree, "Usar mes pasado");
    act(() => {
      copyPrevBtn.props.onPress();
    });

    expect(totalInput.props.value).toBe("3800");
    expect(collectAllText(tree)).toContain("100% cuadrado");
  });

  test("RentControlScreen renderiza estado de pagos por inquilino", async () => {
    (authApi.listarPagosRentaUnidad as jest.Mock).mockResolvedValueOnce(mockUnitPayments);
    (authApi.listarInquilinosUnidad as jest.Mock).mockResolvedValueOnce([
      {
        accountId: "acc-100",
        nombreCompleto: "Valeria Sánchez",
        fechaVinculo: "2026-08-01T00:00:00Z",
      },
    ]);

    const navigation = createMockNavigation<"RentControl">();
    const route = createMockRoute("RentControl", {
      unitId: "unit-001",
      periodo: "2026-12",
    });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<RentControlScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
    expect(authApi.listarPagosRentaUnidad).toHaveBeenCalledWith("unit-001", "2026-12");
  });

  test("RegisterPaymentScreen renderiza formulario de registro de pago con monto sugerido", () => {
    const navigation = createMockNavigation<"RegisterPayment">();
    const route = createMockRoute("RegisterPayment", {
      unitId: "unit-001",
      periodo: "2026-12",
      tenantAccountId: "acc-100",
      tenantName: "Valeria Sánchez",
      suggestedAmount: 1200,
    });

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <RegisterPaymentScreen navigation={navigation} route={route} />
      );
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("RegisterPaymentScreen muestra contexto de deuda compartida, hint de pago parcial, calendario hoy y redirige a RentControl al confirmar", async () => {
    expect(
      cleanTechnicalErrorMessage(
        "La fecha de recepción no puede ser futura. (Parameter 'receivedOn')"
      )
    ).toBe("La fecha de recepción no puede ser futura.");

    (authApi.registrarPagoRenta as jest.Mock).mockResolvedValueOnce({
      unitId: "unit-001",
      periodo: "2026-12",
      inquilinoAccountId: "acc-100",
      montoMxn: 1000,
      fechaRecepcion: "2026-12-03",
      registradoEnUtc: "2026-12-03T18:00:00Z",
      aviso: "UniHome no procesa pagos.",
    });

    const navigation = createMockNavigation<"RegisterPayment">();
    const route = createMockRoute("RegisterPayment", {
      unitId: "unit-001",
      periodo: "2026-12",
      tenantAccountId: "acc-100",
      tenantName: "Delia Leslie",
      suggestedAmount: 2200,
      title: "Habitacion #1 · Residencial Los Arcos",
      quotaMxn: 2200,
      paidMxn: 0,
      pendingMxn: 2200,
      unitTotalMxn: 4400,
      tenantCount: 2,
    });

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <RegisterPaymentScreen navigation={navigation} route={route} />
      );
    });

    const initialText = collectAllText(tree);
    expect(initialText).toContain("Resumen del periodo 2026-12");
    expect(initialText).toContain("Cuota de Delia Leslie: $2,200 MXN de $4,400 MXN de la unidad (2 inquilinos)");

    // Editar monto a pago parcial ($1,000 de $2,200)
    const montoInput = tree.root.findByProps({ accessibilityLabel: "Monto recibido" });
    act(() => {
      montoInput.props.onChangeText("1000");
    });
    expect(collectAllText(tree)).toContain(
      "Quedará como pago parcial · Restarán $1,200 MXN"
    );

    // Abrir selector de calendario visual
    const dateBtn = tree.root.findByProps({
      accessibilityLabel: "Seleccionar fecha de recepción",
    });
    act(() => {
      dateBtn.props.onPress();
    });
    expect(collectAllText(tree)).toContain("Cerrar");

    // Confirmar registro -> debe redirigir directo a RentControl con aviso breve
    const submitBtn = findPressableByLabel(tree, "Confirmar registro de pago");
    await act(async () => {
      await submitBtn.props.onPress();
    });

    expect(authApi.registrarPagoRenta).toHaveBeenCalledWith(
      "unit-001",
      "2026-12",
      "acc-100",
      expect.objectContaining({
        montoMxn: 1000,
      })
    );
    expect(navigation.navigate).toHaveBeenCalledWith("RentControl", {
      unitId: "unit-001",
      periodo: "2026-12",
      title: "Habitacion #1 · Residencial Los Arcos",
      paymentNotice: "Pago de $1,000 MXN registrado correctamente.",
    });
    expect(collectAllText(tree)).not.toContain("UniHome no procesa pagos.");
  });
});

import React from "react";
import renderer, { act } from "react-test-renderer";
import {
  ConfigureRentScreen,
  MyRentScreen,
  RegisterPaymentScreen,
  RentControlScreen,
  RentSummaryScreen,
} from "../../src/screens/RentScreens";
import { createMockNavigation, createMockRoute } from "./test-helpers";
import {
  authApi,
  type EstadoPagosRentaResponse,
  type MiRentaResponse,
  type MiResumenRentaResponse,
  type MisPagosResponse,
} from "../../src/services/authApi";

const mockSummary: MiResumenRentaResponse = {
  periodo: "2026-11",
  comoPropietario: [
    {
      unitId: "unit-001",
      rentaTotalMxn: 6000,
      recaudadoMxn: 3000,
      pendienteMxn: 3000,
      divisionPendiente: false,
    },
  ],
  comoInquilino: [
    {
      unitId: "unit-002",
      cuotaMxn: 3200,
      pagadoMxn: 3200,
      saldoMxn: 0,
      estado: 2,
    },
  ],
  aviso: "Registro informativo de UniHome.",
};

const mockMyRent: MiRentaResponse = {
  unitId: "unit-002",
  periodo: "2026-11",
  fechaCorte: "2026-11-05",
  cuotaMxn: 3200,
  pagadoMxn: 3200,
  saldoMxn: 0,
  estado: 2,
  aviso: "Tu cuota está al corriente.",
};

const mockMyPayments: MisPagosResponse = {
  pagos: [
    {
      periodo: "2026-11",
      montoMxn: 3200,
      fechaRecepcion: "2026-11-03",
      registradoEnUtc: "2026-11-03T16:00:00Z",
    },
  ],
  aviso: "Historial informativo.",
};

const mockUnitPayments: EstadoPagosRentaResponse = {
  unitId: "unit-001",
  periodo: "2026-11",
  fechaCorte: "2026-11-05",
  inquilinos: [
    {
      inquilinoAccountId: "acc-100",
      cuotaMxn: 3000,
      pagadoMxn: 1500,
      saldoMxn: 1500,
      estado: 1,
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
      obtenerMiResumenRenta: jest.fn(),
      obtenerMiRentaPeriodo: jest.fn(),
      listarMisPagosRenta: jest.fn(),
      listarPagosRentaUnidad: jest.fn(),
      listarInquilinosUnidad: jest.fn(),
      configurarRentaPeriodo: jest.fn(),
      dividirRentaPeriodo: jest.fn(),
      registrarPagoRenta: jest.fn(),
      salirDeUnidad: jest.fn(),
    },
  };
});

jest.setTimeout(15000);

describe("Pruebas Unitarias del Módulo de Rentas y Cobranza (RentScreens UI)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("RentSummaryScreen renderiza resumen de rentas como propietario e inquilino", async () => {
    (authApi.obtenerMiResumenRenta as jest.Mock).mockResolvedValueOnce(mockSummary);

    const navigation = createMockNavigation<"RentSummary">();
    const route = createMockRoute("RentSummary", undefined);

    let tree: renderer.ReactTestRenderer | null = null;
    await act(async () => {
      tree = renderer.create(<RentSummaryScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
    expect(authApi.obtenerMiResumenRenta).toHaveBeenCalledTimes(1);
  });

  test("MyRentScreen renderiza cuota del inquilino e historial de pagos", async () => {
    (authApi.obtenerMiRentaPeriodo as jest.Mock).mockResolvedValueOnce(mockMyRent);
    (authApi.listarMisPagosRenta as jest.Mock).mockResolvedValueOnce(mockMyPayments);

    const navigation = createMockNavigation<"MyRent">();
    const route = createMockRoute("MyRent", {
      unitId: "unit-002",
      periodo: "2026-11",
    });

    let tree: renderer.ReactTestRenderer | null = null;
    await act(async () => {
      tree = renderer.create(<MyRentScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
    expect(authApi.obtenerMiRentaPeriodo).toHaveBeenCalledWith("unit-002", "2026-11");
    expect(authApi.listarMisPagosRenta).toHaveBeenCalledWith("unit-002");
  });

  test("ConfigureRentScreen renderiza configuración de monto, conceptos y división", async () => {
    (authApi.listarInquilinosUnidad as jest.Mock).mockResolvedValueOnce([
      {
        accountId: "acc-100",
        nombreCompleto: "Valeria Sánchez",
        fechaVinculo: "2026-08-01T00:00:00Z",
      },
    ]);

    const navigation = createMockNavigation<"ConfigureRent">();
    const route = createMockRoute("ConfigureRent", {
      unitId: "unit-001",
      periodo: "2026-11",
    });

    let tree: renderer.ReactTestRenderer | null = null;
    await act(async () => {
      tree = renderer.create(
        <ConfigureRentScreen navigation={navigation} route={route} />
      );
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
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
      periodo: "2026-11",
    });

    let tree: renderer.ReactTestRenderer | null = null;
    await act(async () => {
      tree = renderer.create(<RentControlScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
    expect(authApi.listarPagosRentaUnidad).toHaveBeenCalledWith("unit-001", "2026-11");
  });

  test("RegisterPaymentScreen renderiza formulario de registro de pago con monto sugerido", () => {
    const navigation = createMockNavigation<"RegisterPayment">();
    const route = createMockRoute("RegisterPayment", {
      unitId: "unit-001",
      periodo: "2026-11",
      tenantAccountId: "acc-100",
      tenantName: "Valeria Sánchez",
      suggestedAmount: 1500,
    });

    let tree: renderer.ReactTestRenderer | null = null;
    act(() => {
      tree = renderer.create(
        <RegisterPaymentScreen navigation={navigation} route={route} />
      );
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });
});

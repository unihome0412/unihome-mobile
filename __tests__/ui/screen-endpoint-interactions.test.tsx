import React from "react";
import { Text } from "react-native";
import renderer, { act, type ReactTestInstance } from "react-test-renderer";
import { ChatThreadScreen } from "../../src/screens/ChatNotificationsScreens";
import {
  JoinUnitScreen,
  UnitManagementScreen,
} from "../../src/screens/PropertiesOccupancyScreens";
import { RegisterPaymentScreen } from "../../src/screens/RentScreens";
import {
  AdminEditUserScreen,
  CreateRepairScreen,
  UnitRepairsScreen,
} from "../../src/screens/RepairsAdminPanelScreens";
import { createMockNavigation, createMockRoute } from "./test-helpers";
import {
  ApiClientError,
  authApi,
  type AdminCuentaResponse,
  type ReparacionResponse,
  type UnidadResponse,
} from "../../src/services/authApi";

jest.mock("../../src/services/authApi", () => {
  const actual = jest.requireActual("../../src/services/authApi");
  return {
    ...actual,
    authApi: {
      ...actual.authApi,
      listarMensajesConversacion: jest.fn(),
      enviarMensajeConversacion: jest.fn(),
      unirseAUnidad: jest.fn(),
      obtenerDetalleUnidad: jest.fn(),
      listarInquilinosUnidad: jest.fn(),
      actualizarMantenimientoUnidad: jest.fn(),
      registrarPagoRenta: jest.fn(),
      crearReparacionUnidad: jest.fn(),
      listarReparacionesUnidad: jest.fn(),
      cambiarEstadoReparacionUnidad: jest.fn(),
      editarCuentaAdmin: jest.fn(),
    },
  };
});

function collectAllText(root: ReactTestInstance): string {
  return root
    .findAllByType(Text)
    .map((node) => {
      const children = node.props.children;
      if (Array.isArray(children)) {
        return children.filter((c) => typeof c === "string" || typeof c === "number").join("");
      }
      return typeof children === "string" || typeof children === "number"
        ? String(children)
        : "";
    })
    .join(" ");
}

function findButtonByText(root: ReactTestInstance, label: string): ReactTestInstance {
  const buttons = root.findAll((node) => {
    if (typeof node.props.onPress !== "function") return false;
    try {
      const text = collectAllText(node);
      return text.includes(label);
    } catch {
      return false;
    }
  });
  if (buttons.length === 0) {
    throw new Error(`No se encontró botón con texto "${label}"`);
  }
  return buttons[buttons.length - 1];
}

jest.setTimeout(15000);

describe("Pruebas de Interacción Pantalla ↔ Endpoint (UI Integration Tests)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("ChatThreadScreen envía mensaje real al endpoint y maneja rate limit 429", async () => {
    (authApi.listarMensajesConversacion as jest.Mock).mockResolvedValueOnce({
      mensajes: [],
      siguienteCursor: null,
      aviso: "Chat seguro UniHome.",
    });
    (authApi.enviarMensajeConversacion as jest.Mock)
      .mockResolvedValueOnce({
        id: "msg-101",
        conversacionId: "conv-001",
        remitenteAccountId: "acc-me",
        texto: "Hola, ¿sigue disponible?",
        enviadoEn: "2026-11-26T01:00:00Z",
        aviso: "Enviado",
      })
      .mockRejectedValueOnce(
        new ApiClientError({
          status: 429,
          message: "Espera 30 segundos.",
          detail: "Demasiados mensajes seguidos.",
          retryAfterSeconds: 30,
        })
      );

    const navigation = createMockNavigation<"ChatThread">();
    const route = createMockRoute("ChatThread", {
      conversationId: "conv-001",
      otherName: "Fernando Soto",
    });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<ChatThreadScreen navigation={navigation} route={route} />);
    });

    const root = tree!.root;
    const input = root.findByProps({ accessibilityLabel: "Escribir mensaje" });
    const sendBtn = root.findByProps({ accessibilityLabel: "Enviar mensaje" });

    act(() => {
      input.props.onChangeText("Hola, ¿sigue disponible?");
    });
    await act(async () => {
      await sendBtn.props.onPress();
    });

    expect(authApi.enviarMensajeConversacion).toHaveBeenCalledWith(
      "conv-001",
      "Hola, ¿sigue disponible?"
    );
    expect(collectAllText(root)).toContain("Hola, ¿sigue disponible?");

    // Segundo envío devuelve 429
    act(() => {
      input.props.onChangeText("Segundo mensaje rápido");
    });
    await act(async () => {
      await sendBtn.props.onPress();
    });

    expect(collectAllText(root)).toContain("Demasiados mensajes seguidos.");
  });

  test("JoinUnitScreen llama a unirseAUnidad y muestra avisos claros en 409, 410 y éxito", async () => {
    (authApi.unirseAUnidad as jest.Mock)
      .mockRejectedValueOnce(
        new ApiClientError({
          status: 409,
          message: "Conflicto",
          detail: "La unidad ya no tiene lugares disponibles.",
        })
      )
      .mockRejectedValueOnce(
        new ApiClientError({
          status: 410,
          message: "Expirado",
          detail: "El código de invitación venció.",
        })
      )
      .mockResolvedValueOnce({
        unidadId: "unit-302",
        estado: "Activo",
        fechaVinculo: "2026-11-26T01:00:00Z",
      });

    const navigation = createMockNavigation<"JoinUnit">();
    const route = createMockRoute("JoinUnit", undefined);

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<JoinUnitScreen navigation={navigation} route={route} />);
    });

    const root = tree!.root;
    const input = root.findByProps({ accessibilityLabel: "Código de invitación" });

    // Caso 409
    act(() => {
      input.props.onChangeText("UH-LLENO");
    });
    await act(async () => {
      await findButtonByText(root, "Unirme a la unidad").props.onPress();
    });
    expect(authApi.unirseAUnidad).toHaveBeenCalledWith("UH-LLENO");
    expect(collectAllText(root)).toContain("Sin lugares disponibles (409)");

    // Caso 410
    act(() => {
      input.props.onChangeText("UH-VENCIDO");
    });
    await act(async () => {
      await findButtonByText(root, "Unirme a la unidad").props.onPress();
    });
    expect(collectAllText(root)).toContain("Código expirado (410)");

    // Caso 200 éxito
    act(() => {
      input.props.onChangeText("UH302-2026");
    });
    await act(async () => {
      await findButtonByText(root, "Unirme a la unidad").props.onPress();
    });
    expect(authApi.unirseAUnidad).toHaveBeenLastCalledWith("UH302-2026");
    expect(collectAllText(root)).toContain("Tu vínculo activo");
  });

  test("RegisterPaymentScreen valida formulario y envía POST registrarPagoRenta", async () => {
    (authApi.registrarPagoRenta as jest.Mock).mockResolvedValueOnce({
      inquilinoAccountId: "acc-100",
      montoMxn: 1800,
      fechaRecepcion: "2026-11-26",
      registradoEnUtc: "2026-11-26T01:00:00Z",
      aviso: "Pago registrado correctamente.",
    });

    const navigation = createMockNavigation<"RegisterPayment">();
    const route = createMockRoute("RegisterPayment", {
      unitId: "unit-001",
      periodo: "2026-11",
      tenantAccountId: "acc-100",
      tenantName: "Valeria Sánchez",
      suggestedAmount: 1500,
    });

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <RegisterPaymentScreen navigation={navigation} route={route} />
      );
    });

    const now = new Date();
    const targetIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;

    const root = tree!.root;
    act(() => {
      root.findByProps({ accessibilityLabel: "Monto recibido" }).props.onChangeText("1800");
      root.findByProps({ accessibilityLabel: "Seleccionar fecha de recepción" }).props.onPress();
    });
    act(() => {
      root.findByProps({ accessibilityLabel: `Elegir ${targetIso}` }).props.onPress();
    });

    await act(async () => {
      await findButtonByText(root, "Confirmar registro de pago").props.onPress();
    });

    expect(authApi.registrarPagoRenta).toHaveBeenCalledWith(
      "unit-001",
      "2026-11",
      "acc-100",
      { montoMxn: 1800, fechaRecepcion: targetIso }
    );
    expect(navigation.navigate).toHaveBeenCalledWith("RentControl", {
      unitId: "unit-001",
      periodo: "2026-11",
      title: undefined,
      paymentNotice: "Pago de $1,800 MXN registrado correctamente.",
    });
  });

  test("CreateRepairScreen envía POST crearReparacionUnidad y limpia el formulario", async () => {
    (authApi.crearReparacionUnidad as jest.Mock).mockResolvedValueOnce({
      id: "rep-99",
      unitId: "unit-001",
      titulo: "Fuga de agua",
      descripcion: "Gotea la tubería del baño",
      estado: "Pendiente",
      foto: null,
      reportadoPorAccountId: "acc-100",
      reportadoPorNombreCompleto: "Valeria Sánchez",
      creadoEn: "2026-11-26T01:00:00Z",
      actualizadoEn: "2026-11-26T01:00:00Z",
    });

    const navigation = createMockNavigation<"CreateRepair">();
    const route = createMockRoute("CreateRepair", {
      unitId: "unit-001",
      title: "Depa 302",
    });

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<CreateRepairScreen navigation={navigation} route={route} />);
    });

    const root = tree!.root;
    act(() => {
      root
        .findByProps({ accessibilityLabel: "Título del problema" })
        .props.onChangeText("Fuga de agua");
      root
        .findByProps({ accessibilityLabel: "Descripción detallada" })
        .props.onChangeText("Gotea la tubería del baño");
    });

    await act(async () => {
      await findButtonByText(root, "Enviar reporte").props.onPress();
    });

    expect(authApi.crearReparacionUnidad).toHaveBeenCalledWith("unit-001", {
      titulo: "Fuga de agua",
      descripcion: "Gotea la tubería del baño",
    });
    expect(collectAllText(root)).toContain("Reporte de reparación enviado correctamente.");
  });

  test("UnitManagementScreen alterna mantenimiento y UnitRepairsScreen actualiza estado del reporte", async () => {
    const unitBase: UnidadResponse = {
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
      muebles: ["Cama"],
      plantillaBase: "HabitacionIndividual",
      informacionZona: "Cerca de CU",
      reglasConvivencia: "No fiestas",
      servicios: [],
      totalFotos: 2,
      estadoPublicacion: "Aprobada",
      fechaAlta: "2026-10-01T00:00:00Z",
      estadoOcupacion: "Disponible",
    };

    (authApi.obtenerDetalleUnidad as jest.Mock).mockResolvedValueOnce(unitBase);
    (authApi.listarInquilinosUnidad as jest.Mock).mockResolvedValueOnce([]);
    (authApi.actualizarMantenimientoUnidad as jest.Mock).mockResolvedValueOnce({
      ...unitBase,
      estadoOcupacion: "Mantenimiento",
    });

    const navUnit = createMockNavigation<"UnitManagement">();
    const routeUnit = createMockRoute("UnitManagement", { unitId: "unit-001" });

    let unitTree: renderer.ReactTestRenderer | null = null;
    await act(async () => {
      unitTree = renderer.create(
        <UnitManagementScreen navigation={navUnit} route={routeUnit} />
      );
    });

    await act(async () => {
      await findButtonByText(unitTree!.root, "Marcar unidad en mantenimiento").props.onPress();
    });
    expect(authApi.actualizarMantenimientoUnidad).toHaveBeenCalledWith("unit-001", true);

    // Ahora probar cambio de estado en UnitRepairsScreen con enums string v1.9.0 y mensajes legibles en 400/403
    const repBase: ReparacionResponse = {
      id: "rep-001",
      unitId: "unit-001",
      titulo: "Fuga en lavabo",
      descripcion: "Gotea al cerrar",
      estado: "Pendiente",
      foto: null,
      reportadoPorAccountId: "acc-100",
      reportadoPorNombreCompleto: "Valeria",
      creadoEn: "2026-11-25T10:00:00Z",
      actualizadoEn: "2026-11-25T10:00:00Z",
    };
    (authApi.listarReparacionesUnidad as jest.Mock).mockResolvedValueOnce([repBase]);
    (authApi.cambiarEstadoReparacionUnidad as jest.Mock)
      .mockResolvedValueOnce({
        ...repBase,
        estado: "EnProceso",
      })
      .mockRejectedValueOnce(
        new ApiClientError({
          status: 400,
          message: "Revise los campos indicados en errors.",
          detail: "Revise los campos indicados en errors.",
        })
      )
      .mockRejectedValueOnce(
        new ApiClientError({
          status: 403,
          message: "Forbidden",
          detail: "La operación no está permitida.",
        })
      )
      .mockResolvedValueOnce({
        ...repBase,
        estado: "Atendido",
      });

    const navRep = createMockNavigation<"UnitRepairs">();
    const routeRep = createMockRoute("UnitRepairs", {
      unitId: "unit-001",
      canUpdateStatus: true,
    });

    let repTree!: renderer.ReactTestRenderer;
    await act(async () => {
      repTree = renderer.create(<UnitRepairsScreen navigation={navRep} route={routeRep} />);
    });

    // El chip "Pendiente" actual inicia deshabilitado para no repetir peticiones
    const initialPendingChip = findButtonByText(repTree.root, "Pendiente");
    expect(initialPendingChip.props.disabled).toBe(true);

    await act(async () => {
      await findButtonByText(repTree.root, "En proceso").props.onPress();
    });
    expect(authApi.cambiarEstadoReparacionUnidad).toHaveBeenCalledWith(
      "unit-001",
      "rep-001",
      "EnProceso"
    );

    // Ahora "En proceso" está activo/deshabilitado
    expect(findButtonByText(repTree.root, "En proceso").props.disabled).toBe(true);

    // Probar manejo legible de 400 genérico ("Revise los campos indicados en errors.")
    await act(async () => {
      await findButtonByText(repTree.root, "Resuelto").props.onPress();
    });
    expect(collectAllText(repTree.root)).toContain(
      "No pudimos actualizar el estado del reporte. Inténtalo nuevamente."
    );
    expect(collectAllText(repTree.root)).not.toContain(
      "Revise los campos indicados en errors."
    );

    // Probar manejo legible de 403
    await act(async () => {
      await findButtonByText(repTree.root, "Resuelto").props.onPress();
    });
    expect(collectAllText(repTree.root)).toContain(
      "Solo el arrendador titular de este espacio puede cambiar el estado del reporte."
    );

    // Finalmente marcar como "Atendido" ("Resuelto")
    await act(async () => {
      await findButtonByText(repTree.root, "Resuelto").props.onPress();
    });
    expect(authApi.cambiarEstadoReparacionUnidad).toHaveBeenLastCalledWith(
      "unit-001",
      "rep-001",
      "Atendido"
    );
  });

  test("AdminEditUserScreen guarda cambios reales mediante editarCuentaAdmin", async () => {
    const acc: AdminCuentaResponse = {
      id: "acc-100",
      nombreCompleto: "Valeria Sánchez",
      correo: "valeria@uttt.edu.mx",
      estado: 0,
      etiqueta: 0,
      creadaEn: "2026-08-01T00:00:00Z",
    };

    (authApi.editarCuentaAdmin as jest.Mock).mockResolvedValueOnce({
      ...acc,
      nombreCompleto: "Valeria Sánchez Pérez",
    });

    const navigation = createMockNavigation<"AdminEditUser">();
    const route = createMockRoute("AdminEditUser", { account: acc });

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <AdminEditUserScreen navigation={navigation} route={route} />
      );
    });

    const root = tree!.root;
    act(() => {
      root
        .findByProps({ accessibilityLabel: "Nombre completo" })
        .props.onChangeText("Valeria Sánchez Pérez");
    });

    await act(async () => {
      await findButtonByText(root, "Guardar cambios").props.onPress();
    });

    expect(authApi.editarCuentaAdmin).toHaveBeenCalledWith("acc-100", {
      nombreCompleto: "Valeria Sánchez Pérez",
      correo: "valeria@uttt.edu.mx",
    });
    expect(collectAllText(root)).toContain("Datos de la cuenta actualizados.");
  });
});

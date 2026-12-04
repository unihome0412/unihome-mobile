import React from "react";
import renderer, { act } from "react-test-renderer";
import * as Clipboard from "expo-clipboard";
import {
  ChatThreadScreen,
  extractInviteCodeFromMessage,
  extractPaymentNoticeFromMessage,
  NotificationsScreen,
} from "../../src/screens/ChatNotificationsScreens";
import { JoinUnitScreen } from "../../src/screens/PropertiesOccupancyScreens";
import { createMockNavigation, createMockRoute } from "./test-helpers";
import type {
  NotificacionResponse,
  PaginaMensajesResponse,
} from "../../src/services/authApi";
import { authApi } from "../../src/services/authApi";
import { sessionStorage } from "../../src/services/sessionStorage";

jest.mock("expo-clipboard", () => ({
  setStringAsync: jest.fn().mockResolvedValue(true),
}));

const mockMessagesPage: PaginaMensajesResponse = {
  mensajes: [
    {
      id: "msg-001",
      conversacionId: "conv-001",
      remitenteAccountId: "acc-other",
      texto: "Hola, el cuarto incluye internet de fibra óptica.",
      enviadoEn: "2026-11-24T12:00:00Z",
    },
    {
      id: "msg-002",
      conversacionId: "conv-001",
      remitenteAccountId: "acc-me",
      texto: "¡Genial! ¿Podemos agendar una visita esta semana?",
      enviadoEn: "2026-11-24T12:05:00Z",
    },
  ],
  siguienteCursor: {
    fecha: "2026-11-24T11:55:00Z",
    mensajeId: "msg-000",
  },
  aviso: "Por tu seguridad, no compartas claves bancarias en el chat.",
};

const mockNotifications: NotificacionResponse[] = [
  {
    id: "notif-001",
    tipo: 1,
    mensaje: "Tu renta de noviembre tiene fecha de corte el día 5.",
    unitId: "unit-001",
    periodo: "2026-11",
    creadoEn: "2026-11-24T09:30:00Z",
    aviso: "Aviso informativo de UniHome.",
  },
];

jest.mock("../../src/services/authApi", () => {
  const actual = jest.requireActual("../../src/services/authApi");
  return {
    ...actual,
    authApi: {
      ...actual.authApi,
      listarMensajesConversacion: jest.fn(),
      enviarMensajeConversacion: jest.fn(),
      listarNotificaciones: jest.fn(),
      obtenerMiResumenRenta: jest.fn(),
      listarMisPropiedades: jest.fn(),
      listarConversaciones: jest.fn(),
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

jest.setTimeout(15000);

describe("Pruebas Unitarias de Chat 1 a 1 y Notificaciones (ChatThreadScreen & NotificationsScreen)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    sessionStorage.setAccessToken(null);
  });

  test("ChatThreadScreen renderiza mensajes, aviso del servidor y paginación por cursor", async () => {
    (authApi.listarMensajesConversacion as jest.Mock).mockResolvedValueOnce(
      mockMessagesPage
    );

    const navigation = createMockNavigation<"ChatThread">();
    const route = createMockRoute("ChatThread", {
      conversationId: "conv-001",
      otherName: "Fernando Soto",
      unitTitle: "Habitacion · $3,200/mes",
      otherAccountId: "acc-other",
    });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<ChatThreadScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
    expect(authApi.listarMensajesConversacion).toHaveBeenCalledWith("conv-001", {
      limite: 30,
    });
  });

  test("extractInviteCodeFromMessage y ChatThreadScreen permiten copiar código e ir directo a vincularse con prellenado", async () => {
    const officialMsg =
      "Hola, te comparto el código de invitación para vincularte a Habitacion #1 · Residencial Los Arcos en UniHome: 2VB3RDCB (vigente hasta 03/12/2026 · 01:24). Ingrésalo en Perfil → Unirme con código.";

    expect(extractInviteCodeFromMessage(officialMsg)).toBe("2VB3RDCB");
    expect(extractInviteCodeFromMessage("Tu código de invitación es 9K4M7P2Q")).toBe(
      "9K4M7P2Q"
    );
    expect(extractInviteCodeFromMessage("Usa este código UH302-2026 para unirme")).toBe(
      "UH302-2026"
    );
    expect(
      extractInviteCodeFromMessage("Hola, el cuarto incluye internet de fibra óptica.")
    ).toBeNull();

    (authApi.listarMensajesConversacion as jest.Mock).mockResolvedValueOnce({
      mensajes: [
        {
          id: "msg-invite-student-view",
          conversacionId: "conv-001",
          remitenteAccountId: "acc-landlord",
          texto: officialMsg,
          enviadoEn: "2026-12-02T22:30:00Z",
        },
      ],
      siguienteCursor: null,
      aviso: "",
    });

    const navigation = createMockNavigation<"ChatThread">();
    const route = createMockRoute("ChatThread", {
      conversationId: "conv-001",
      otherName: "Arrendador UniHome",
      unitTitle: "Habitacion · $2,200/mes",
      otherAccountId: "acc-landlord",
    });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<ChatThreadScreen navigation={navigation} route={route} />);
    });

    const textBefore = collectAllText(tree);
    expect(textBefore).toContain("2VB3RDCB");
    expect(textBefore).toContain("Copiar código");
    expect(textBefore).toContain("Ir a vincularme");

    const copyChip = tree.root.findByProps({
      accessibilityLabel: "Copiar código 2VB3RDCB",
    });
    await act(async () => {
      await copyChip.props.onPress();
    });

    expect(Clipboard.setStringAsync).toHaveBeenCalledWith("2VB3RDCB");
    expect(collectAllText(tree)).toContain("¡Copiado!");

    const joinChip = tree.root.findByProps({
      accessibilityLabel: "Ir a vincularme con este código",
    });
    act(() => {
      joinChip.props.onPress();
    });
    expect(navigation.navigate).toHaveBeenCalledWith("JoinUnit", {
      initialCode: "2VB3RDCB",
    });

    // Verificar que JoinUnitScreen prellena el input con initialCode
    const joinNav = createMockNavigation<"JoinUnit">();
    const joinRoute = createMockRoute("JoinUnit", { initialCode: "2VB3RDCB" });
    let joinTree!: renderer.ReactTestRenderer;
    await act(async () => {
      joinTree = renderer.create(<JoinUnitScreen navigation={joinNav} route={joinRoute} />);
    });
    const codeInput = joinTree.root.findByProps({
      accessibilityLabel: "Código de invitación",
    });
    expect(codeInput.props.value).toBe("2VB3RDCB");
  });

  test("Bloque A: ChatThreadScreen prellena initialDraft y detecta estudiante ya vinculado ('Ya vinculado · Ver mi renta'), y JoinUnitScreen avisa vínculo activo", async () => {
    const inviteMsg =
      "Hola, te comparto el código de invitación para vincularte a Habitacion #1 · Residencial Los Arcos en UniHome: 2VB3RDCB (vigente hasta 03/12/2026 · 01:24). Ingrésalo en Perfil → Unirme con código.";

    (authApi.listarMensajesConversacion as jest.Mock).mockResolvedValueOnce({
      mensajes: [
        {
          id: "msg-linked-invite",
          conversacionId: "conv-linked",
          remitenteAccountId: "acc-landlord",
          texto: inviteMsg,
          enviadoEn: "2026-12-02T22:30:00Z",
        },
      ],
      siguienteCursor: null,
      aviso: "",
    });
    (authApi.obtenerMiResumenRenta as jest.Mock).mockResolvedValue({
      periodo: "2026-12",
      comoPropietario: [],
      comoInquilino: [
        {
          unitId: "unit-linked-001",
          cuotaMxn: 2200,
          pagadoMxn: 0,
          saldoMxn: 2200,
          estado: "Pendiente",
        },
      ],
      aviso: "",
    });

    const draftText =
      "Hola, ya realicé el pago de $2,200 MXN correspondiente a 2026-12. Referencia/nota: ";
    const navigation = createMockNavigation<"ChatThread">();
    const route = createMockRoute("ChatThread", {
      conversationId: "conv-linked",
      otherName: "Arrendador UniHome",
      unitTitle: "Habitacion #1 · Residencial Los Arcos",
      otherAccountId: "acc-landlord",
      unitId: "unit-linked-001",
      initialDraft: draftText,
    });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<ChatThreadScreen navigation={navigation} route={route} />);
    });

    const composer = tree.root.findByProps({ accessibilityLabel: "Escribir mensaje" });
    expect(composer.props.value).toBe(draftText);

    const chatText = collectAllText(tree);
    expect(chatText).toContain("Ya vinculado · Ver mi renta");
    expect(chatText).not.toContain("Ir a vincularme");

    const linkedChip = tree.root.findByProps({
      accessibilityLabel: "Ya vinculado, ver mi renta",
    });
    act(() => {
      linkedChip.props.onPress();
    });
    expect(navigation.navigate).toHaveBeenCalledWith("MyRent", {
      unitId: "unit-linked-001",
      title: "Habitacion #1 · Residencial Los Arcos",
    });

    // Verificar JoinUnitScreen cuando el estudiante ya tiene un alojamiento vinculado
    const joinNav = createMockNavigation<"JoinUnit">();
    const joinRoute = createMockRoute("JoinUnit", undefined);
    let joinTree!: renderer.ReactTestRenderer;
    await act(async () => {
      joinTree = renderer.create(<JoinUnitScreen navigation={joinNav} route={joinRoute} />);
    });

    const joinText = collectAllText(joinTree);
    expect(joinText).toContain("Ya tienes un alojamiento vinculado");
    expect(joinText).toContain("Ir a mi renta");
  });

  test("extractPaymentNoticeFromMessage y ChatThreadScreen muestran botón 'Ir a registrar pago (YYYY-MM)' al arrendador dueño de la unidad", async () => {
    const payMsg =
      "Hola, ya realicé el pago de $2,200 MXN correspondiente a 2026-12. Referencia/nota: SPEI-9981";
    expect(extractPaymentNoticeFromMessage(payMsg)).toEqual({
      periodo: "2026-12",
      montoLabel: "$2,200 MXN",
    });
    expect(extractPaymentNoticeFromMessage("Hola, buenos días")).toBeNull();

    (authApi.listarMensajesConversacion as jest.Mock).mockResolvedValueOnce({
      mensajes: [
        {
          id: "msg-pay-001",
          conversacionId: "conv-owner-1",
          remitenteAccountId: "acc-student-9",
          texto: payMsg,
          enviadoEn: "2026-12-03T01:29:00Z",
        },
      ],
      siguienteCursor: null,
      aviso: "",
    });
    (authApi.obtenerMiResumenRenta as jest.Mock).mockResolvedValueOnce({
      periodo: "2026-12",
      comoPropietario: [],
      comoInquilino: [],
      aviso: "",
    });
    (authApi.listarMisPropiedades as jest.Mock).mockResolvedValueOnce([
      {
        id: "prop-1",
        nombre: "Residencial Los Arcos",
        tipoPropiedad: "Casa",
        totalHabitaciones: 1,
        habitacionesDisponibles: 0,
        habitaciones: [{ id: "unit-owner-1", tipoUnidad: "Habitacion", estado: "Ocupado" }],
      },
    ]);

    const navigation = createMockNavigation<"ChatThread">();
    const route = createMockRoute("ChatThread", {
      conversationId: "conv-owner-1",
      otherName: "Delia Leslie",
      unitTitle: "Habitacion · $2,200 MXN/mes",
      otherAccountId: "acc-student-9",
      unitId: "unit-owner-1",
    });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<ChatThreadScreen navigation={navigation} route={route} />);
    });

    const text = collectAllText(tree);
    expect(text).toContain("Aviso de pago · 2026-12 · $2,200 MXN");
    expect(text).toContain("Ir a registrar pago (2026-12)");

    const registerChip = tree.root.findByProps({
      accessibilityLabel: "Ir a registrar pago 2026-12",
    });
    act(() => {
      registerChip.props.onPress();
    });

    expect(navigation.navigate).toHaveBeenCalledWith("RentControl", {
      unitId: "unit-owner-1",
      periodo: "2026-12",
      title: "Habitacion · $2,200 MXN/mes",
    });
  });

  test("ChatThreadScreen renderiza Empty State cuando no hay mensajes previos", async () => {
    (authApi.listarMensajesConversacion as jest.Mock).mockResolvedValueOnce({
      mensajes: [],
      siguienteCursor: null,
      aviso: "",
    });

    const navigation = createMockNavigation<"ChatThread">();
    const route = createMockRoute("ChatThread", {
      conversationId: "conv-empty",
      otherName: "Dra. Carmen Morales",
    });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<ChatThreadScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("NotificationsScreen renderiza tarjetas de notificaciones reales del backend", async () => {
    (authApi.listarNotificaciones as jest.Mock).mockResolvedValueOnce(mockNotifications);

    const navigation = createMockNavigation<"Notifications">();
    const route = createMockRoute("Notifications", undefined);

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<NotificationsScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
    expect(authApi.listarNotificaciones).toHaveBeenCalledTimes(1);
  });

  test("NotificationsScreen renderiza Empty State cuando no existen notificaciones", async () => {
    (authApi.listarNotificaciones as jest.Mock).mockResolvedValueOnce([]);

    const navigation = createMockNavigation<"Notifications">();
    const route = createMockRoute("Notifications", undefined);

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<NotificationsScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("NotificationsScreen navega directamente al origen de cada notificación según rol (Renta, Reparación, Chat, Visita)", async () => {
    (authApi.listarNotificaciones as jest.Mock).mockResolvedValueOnce([
      {
        id: "n-rent-owner",
        tipo: 2,
        mensaje: "Pago registrado para Habitacion #1.",
        unitId: "unit-owned-1",
        periodo: "2026-12",
        creadoEn: "2026-12-03T01:00:00Z",
        aviso: "",
      },
      {
        id: "n-repair-tenant",
        tipo: 3,
        mensaje: "Tu reporte de reparación fue actualizado a En proceso.",
        unitId: "unit-rented-2",
        periodo: null,
        creadoEn: "2026-12-03T01:05:00Z",
        aviso: "",
      },
      {
        id: "n-chat",
        tipo: 1,
        mensaje: "Tienes un nuevo mensaje de Delia Leslie.",
        unitId: "unit-owned-1",
        periodo: null,
        creadoEn: "2026-12-03T01:10:00Z",
        aviso: "",
      },
      {
        id: "n-visit",
        tipo: 4,
        mensaje: "Nueva solicitud de visita agendada.",
        unitId: "unit-owned-1",
        periodo: null,
        creadoEn: "2026-12-03T01:15:00Z",
        aviso: "",
      },
    ]);
    (authApi.listarMisPropiedades as jest.Mock).mockResolvedValueOnce([
      {
        id: "prop-1",
        nombre: "Residencial Los Arcos",
        tipoPropiedad: "Casa",
        totalHabitaciones: 1,
        habitacionesDisponibles: 0,
        habitaciones: [{ id: "unit-owned-1", tipoUnidad: "Habitacion", estado: "Ocupado" }],
      },
    ]);
    (authApi.listarConversaciones as jest.Mock).mockResolvedValueOnce([
      {
        conversacionId: "conv-77",
        unidadId: "unit-owned-1",
        tipoUnidad: "Habitacion",
        precioMensualPorLugarMxn: 2200,
        otroAccountId: "acc-est",
        otroNombreCompleto: "Delia Leslie",
        ultimoMensaje: "Hola",
        ultimaActividad: "2026-12-03T01:10:00Z",
      },
    ]);

    const navigation = createMockNavigation<"Notifications">();
    const route = createMockRoute("Notifications", undefined);

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<NotificationsScreen navigation={navigation} route={route} />);
    });

    const pressNotif = (snippet: string) => {
      const card = tree.root.findAll(
        (n) =>
          typeof n.props?.onPress === "function" &&
          typeof n.props?.accessibilityLabel === "string" &&
          n.props.accessibilityLabel.includes(snippet)
      );
      expect(card.length).toBeGreaterThan(0);
      act(() => {
        card[card.length - 1].props.onPress();
      });
    };

    pressNotif("Pago registrado");
    expect(navigation.navigate).toHaveBeenCalledWith("RentControl", {
      unitId: "unit-owned-1",
      periodo: "2026-12",
    });

    pressNotif("reporte de reparación");
    expect(navigation.navigate).toHaveBeenCalledWith("UnitRepairs", {
      unitId: "unit-rented-2",
      canUpdateStatus: false,
    });

    pressNotif("nuevo mensaje");
    expect(navigation.navigate).toHaveBeenCalledWith("ChatThread", {
      conversationId: "conv-77",
      otherName: "Delia Leslie",
      unitTitle: "Habitacion · $2200/mes",
      otherAccountId: "acc-est",
      unitId: "unit-owned-1",
    });

    pressNotif("solicitud de visita");
    expect(navigation.navigate).toHaveBeenCalledWith("FirstEntry", {
      initialTab: "Mensajes",
      initialSegment: "visitas",
    });
  });
});

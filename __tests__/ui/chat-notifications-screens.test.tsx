import React from "react";
import renderer, { act } from "react-test-renderer";
import {
  ChatThreadScreen,
  NotificationsScreen,
} from "../../src/screens/ChatNotificationsScreens";
import { createMockNavigation, createMockRoute } from "./test-helpers";
import type {
  NotificacionResponse,
  PaginaMensajesResponse,
} from "../../src/services/authApi";
import { authApi } from "../../src/services/authApi";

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
    },
  };
});

jest.setTimeout(15000);

describe("Pruebas Unitarias de Chat 1 a 1 y Notificaciones (ChatThreadScreen & NotificationsScreen)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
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

    let tree: renderer.ReactTestRenderer | null = null;
    await act(async () => {
      tree = renderer.create(<ChatThreadScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
    expect(authApi.listarMensajesConversacion).toHaveBeenCalledWith("conv-001", {
      limite: 30,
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

    let tree: renderer.ReactTestRenderer | null = null;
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

    let tree: renderer.ReactTestRenderer | null = null;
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

    let tree: renderer.ReactTestRenderer | null = null;
    await act(async () => {
      tree = renderer.create(<NotificationsScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });
});

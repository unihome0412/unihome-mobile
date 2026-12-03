import React from "react";
import renderer, { act } from "react-test-renderer";
import * as Clipboard from "expo-clipboard";
import {
  InviteTenantScreen,
  MyPropertiesScreen,
  UnitManagementScreen,
} from "../../src/screens/PropertiesOccupancyScreens";
import { ScheduleVisitScreen } from "../../src/screens/ListingDetailScreens";
import { FirstEntryScreen } from "../../src/screens/FirstEntryScreens";
import { ChatThreadScreen } from "../../src/screens/ChatNotificationsScreens";
import {
  authApi,
  type ConversacionResumenResponse,
  type InquilinoResponse,
  type InvitacionUnidadResponse,
  type MensajeResponse,
  type MiPropiedadResponse,
  type ReparacionResponse,
  type UnidadResponse,
} from "../../src/services/authApi";
import { isSameAccountId, sessionStorage } from "../../src/services/sessionStorage";
import type { VisitRequestItem } from "../../src/context/AppDataContext";
import { mockAppDataValue, mockAuthValue, mockProfile } from "./mock-context";
import { createMockNavigation, createMockRoute } from "./test-helpers";

jest.mock("expo-clipboard", () => ({
  setStringAsync: jest.fn().mockResolvedValue(true),
}));

const mockAddVisitRequest = jest.fn(() => ({ ok: true }));
let mockCurrentProfile = mockProfile;
let mockCurrentEmail = "valeria@alumno.buap.mx";
let mockVisitsList: VisitRequestItem[] = [
  {
    requestId: "visit-abc",
    id: "unit-001",
    unitName: "Habitación #1 · Residencia San Manuel",
    landlord: "Valeria Sánchez",
    requesterName: "Carlos Estudiante",
    day: "Vie 5 dic",
    fechaIso: "2026-12-05",
    time: "11:00",
    status: "Confirmada" as const,
  },
];

jest.mock("../../src/context/AuthContext", () => ({
  useAuth: () => ({
    ...mockAuthValue,
    userEmail: mockCurrentEmail,
  }),
}));

jest.mock("../../src/context/AppDataContext", () => {
  const actual = jest.requireActual("../../src/context/AppDataContext");
  return {
    ...actual,
    useAppData: () => ({
      ...mockAppDataValue,
      profile: mockCurrentProfile,
      addVisitRequest: mockAddVisitRequest,
      visitRequests: mockVisitsList,
    }),
  };
});

jest.mock("../../src/services/authApi", () => {
  const actual = jest.requireActual("../../src/services/authApi");
  return {
    ...actual,
    authApi: {
      ...actual.authApi,
      listarMisPropiedades: jest.fn(),
      obtenerDetalleUnidad: jest.fn(),
      obtenerMiResumen: jest.fn(),
      listarInquilinosUnidad: jest.fn(),
      listarReparacionesUnidad: jest.fn(),
      obtenerInvitacionUnidad: jest.fn(),
      listarConversaciones: jest.fn(),
      listarMensajesConversacion: jest.fn(),
      listarNotificaciones: jest.fn().mockResolvedValue([]),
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

const mockUnitDetail: UnidadResponse = {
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
  reglasConvivencia: "Sin fiestas",
  servicios: [{ nombre: "Internet", modalidad: "Incluido", montoMensualMxn: null }],
  totalFotos: 2,
  estadoPublicacion: "Aprobada",
  fechaAlta: "2026-10-01T00:00:00Z",
  estadoOcupacion: "Disponible",
};

const mockRepairs: ReparacionResponse[] = [
  {
    id: "rep-1",
    unitId: "unit-001",
    titulo: "Fuga en lavabo",
    descripcion: "Gotea la llave",
    estado: "Pendiente",
    foto: null,
    reportadoPorAccountId: "acc-est-1",
    reportadoPorNombreCompleto: "Carlos Estudiante",
    creadoEn: "2026-12-01T10:00:00Z",
    actualizadoEn: "2026-12-01T10:00:00Z",
  },
  {
    id: "rep-2",
    unitId: "unit-001",
    titulo: "Foco fundido",
    descripcion: "Pasillo principal",
    estado: "EnProceso",
    foto: null,
    reportadoPorAccountId: "acc-est-1",
    reportadoPorNombreCompleto: "Carlos Estudiante",
    creadoEn: "2026-12-01T11:00:00Z",
    actualizadoEn: "2026-12-01T12:00:00Z",
  },
];

describe("Mejoras UX Arrendador, Citas Persistentes y Corrección de Badges Fantasma", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCurrentProfile = mockProfile;
    mockCurrentEmail = "valeria@alumno.buap.mx";
    mockVisitsList = [
      {
        requestId: "visit-abc",
        id: "unit-001",
        unitName: "Habitación #1 · Residencia San Manuel",
        landlord: "Valeria Sánchez",
        requesterName: "Carlos Estudiante",
        day: "Vie 5 dic",
        fechaIso: "2026-12-05",
        time: "11:00",
        status: "Confirmada" as const,
      },
    ];
    sessionStorage.setAccessToken(null);
  });

  test("InviteTenantScreen permite copiar código en 1 toque y enviarlo a chats del mismo u otro espacio", async () => {
    const mockInvite: InvitacionUnidadResponse = {
      codigo: "UH302-2026",
      vigenciaHasta: "2026-12-10T23:59:59Z",
    };
    const mockConvs: ConversacionResumenResponse[] = [
      {
        conversacionId: "conv-same",
        unidadId: "unit-001",
        tipoUnidad: "Habitacion",
        precioMensualPorLugarMxn: 3200,
        otroAccountId: "acc-student-1",
        otroNombreCompleto: "Ana Mismo Espacio",
        ultimoMensaje: "Me interesa",
        ultimaActividad: "2026-12-02T20:00:00Z",
      },
      {
        conversacionId: "conv-other",
        unidadId: "unit-999",
        tipoUnidad: "Departamento",
        precioMensualPorLugarMxn: 5400,
        otroAccountId: "acc-student-2",
        otroNombreCompleto: "Luis Otro Depa",
        ultimoMensaje: "¿Tienes otro disponible?",
        ultimaActividad: "2026-12-02T21:00:00Z",
      },
    ];
    const mockSent: MensajeResponse = {
      id: "msg-invite-1",
      conversacionId: "conv-other",
      remitenteAccountId: "acc-landlord",
      texto: "Hola, te comparto el código UH302-2026",
      enviadoEn: "2026-12-02T22:00:00Z",
      aviso: "",
    };

    (authApi.obtenerInvitacionUnidad as jest.Mock).mockResolvedValueOnce(mockInvite);
    (authApi.listarConversaciones as jest.Mock).mockResolvedValueOnce(mockConvs);
    (authApi.enviarMensajeConversacion as jest.Mock).mockResolvedValueOnce(mockSent);

    const navigation = createMockNavigation<"InviteTenant">();
    const route = createMockRoute("InviteTenant", {
      unitId: "unit-001",
      title: "Habitación #1",
    });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<InviteTenantScreen navigation={navigation} route={route} />);
    });

    // Tocar "Copiar código"
    const copyBtn = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => c.props?.children === "Copiar código").length > 0
    );
    expect(copyBtn.length).toBeGreaterThan(0);
    await act(async () => {
      await copyBtn[copyBtn.length - 1].props.onPress();
    });

    expect(Clipboard.setStringAsync).toHaveBeenCalledWith("UH302-2026");
    expect(collectAllText(tree)).toContain("Código copiado al portapapeles.");

    // Abrir selector de chats
    const openChatPickerBtn = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => c.props?.children === "Enviar a un chat de UniHome").length > 0
    );
    expect(openChatPickerBtn.length).toBeGreaterThan(0);
    await act(async () => {
      await openChatPickerBtn[openChatPickerBtn.length - 1].props.onPress();
    });

    const modalText = collectAllText(tree);
    expect(modalText).toContain("Chats de este espacio");
    expect(modalText).toContain("Otros chats activos (otros espacios)");
    expect(modalText).toContain("Ana Mismo Espacio");
    expect(modalText).toContain("Luis Otro Depa");

    // Enviar código al estudiante que inició chat en otro departamento
    const otherChatBtn = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => c.props?.children === "Luis Otro Depa").length > 0
    );
    expect(otherChatBtn.length).toBeGreaterThan(0);
    await act(async () => {
      await otherChatBtn[otherChatBtn.length - 1].props.onPress();
    });

    expect(authApi.enviarMensajeConversacion).toHaveBeenCalledWith(
      "conv-other",
      expect.stringContaining("UH302-2026")
    );
    expect(navigation.navigate).toHaveBeenCalledWith(
      "ChatThread",
      expect.objectContaining({ conversationId: "conv-other" })
    );
  });

  test("UnitManagementScreen separa Mantenimiento, muestra conteo de reparaciones y jerarquiza Cobros según inquilinos", async () => {
    (authApi.obtenerDetalleUnidad as jest.Mock).mockResolvedValueOnce(mockUnitDetail);
    (authApi.listarInquilinosUnidad as jest.Mock).mockResolvedValueOnce([]);
    (authApi.listarReparacionesUnidad as jest.Mock).mockResolvedValueOnce(mockRepairs);

    const navigation = createMockNavigation<"UnitManagement">();
    const route = createMockRoute("UnitManagement", {
      unitId: "unit-001",
      title: "Habitación #1",
    });

    let emptyTenantsTree!: renderer.ReactTestRenderer;
    await act(async () => {
      emptyTenantsTree = renderer.create(
        <UnitManagementScreen navigation={navigation} route={route} />
      );
    });

    const zeroText = collectAllText(emptyTenantsTree);
    expect(zeroText).toContain("2 reportes pendientes");
    expect(zeroText).toContain("Reparaciones de la unidad (2)");
    expect(zeroText).toContain("Disponibilidad del anuncio");
    expect(zeroText).toContain("Vincula primero al menos 1 inquilino");

    // Verificar que "Control de rentas y pagos" está deshabilitado con 0 inquilinos
    const rentBtnDisabled = emptyTenantsTree.root.findAll(
      (n) =>
        n.props?.accessibilityRole === "button" &&
        n.props?.disabled === true &&
        n.findAll((c) => c.props?.children === "Control de rentas y pagos").length > 0
    );
    expect(rentBtnDisabled.length).toBeGreaterThan(0);

    // Con >= 1 inquilino vinculado, "Control de rentas y pagos" se habilita
    const tenants: InquilinoResponse[] = [
      {
        accountId: "acc-100",
        nombreCompleto: "Valeria Sánchez",
        fechaVinculo: "2026-10-10T10:00:00Z",
      },
    ];
    (authApi.obtenerDetalleUnidad as jest.Mock).mockResolvedValueOnce(mockUnitDetail);
    (authApi.listarInquilinosUnidad as jest.Mock).mockResolvedValueOnce(tenants);
    (authApi.listarReparacionesUnidad as jest.Mock).mockResolvedValueOnce([]);

    let linkedTree!: renderer.ReactTestRenderer;
    await act(async () => {
      linkedTree = renderer.create(
        <UnitManagementScreen navigation={navigation} route={route} />
      );
    });

    const rentBtnEnabled = linkedTree.root.findAll(
      (n) =>
        n.props?.accessibilityRole === "button" &&
        !n.props?.disabled &&
        n.findAll((c) => c.props?.children === "Control de rentas y pagos").length > 0
    );
    expect(rentBtnEnabled.length).toBeGreaterThan(0);
  });

  test("MyPropertiesScreen muestra alerta visual en tarjetas de unidades con reparaciones pendientes", async () => {
    const propsData: MiPropiedadResponse[] = [
      {
        id: "prop-001",
        nombre: "Residencia San Manuel",
        tipoPropiedad: "Casa",
        totalHabitaciones: 1,
        habitacionesDisponibles: 1,
        habitaciones: [{ id: "unit-001", tipoUnidad: "Habitacion", estado: "Ocupado" }],
      },
    ];
    (authApi.listarMisPropiedades as jest.Mock).mockResolvedValueOnce(propsData);
    (authApi.listarReparacionesUnidad as jest.Mock).mockResolvedValueOnce([mockRepairs[0]]);

    const navigation = createMockNavigation<"MyProperties">();
    const route = createMockRoute("MyProperties", undefined);

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<MyPropertiesScreen navigation={navigation} route={route} />);
    });

    expect(collectAllText(tree)).toContain("1 reporte");
  });

  test("ScheduleVisitScreen redirige a Mensajes → Visitas y el filtro predeterminado 'Todas' mantiene visibles citas confirmadas", async () => {
    const schedNav = createMockNavigation<"ScheduleVisit">();
    const schedRoute = createMockRoute("ScheduleVisit", {
      unitId: "unit-001",
      unitName: "Habitación #1",
      landlordName: "Valeria Sánchez",
    });

    let schedTree!: renderer.ReactTestRenderer;
    act(() => {
      schedTree = renderer.create(
        <ScheduleVisitScreen navigation={schedNav} route={schedRoute} />
      );
    });

    const submitBtn = schedTree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => c.props?.children === "Enviar solicitud de visita").length > 0
    );
    expect(submitBtn.length).toBeGreaterThan(0);
    act(() => {
      submitBtn[submitBtn.length - 1].props.onPress();
    });

    expect(schedNav.navigate).toHaveBeenCalledWith("FirstEntry", {
      initialTab: "Mensajes",
      initialSegment: "visitas",
    });

    (authApi.listarConversaciones as jest.Mock).mockResolvedValue([]);
    (authApi.listarMisPropiedades as jest.Mock).mockResolvedValue([
      {
        id: "prop-001",
        nombrePropiedad: "Residencia San Manuel",
        habitaciones: [{ id: "unit-001" }],
      },
    ]);
    const entryNav = createMockNavigation<"FirstEntry">();
    const entryRoute = createMockRoute("FirstEntry", {
      initialTab: "Mensajes",
      initialSegment: "visitas",
    });

    let entryTree!: renderer.ReactTestRenderer;
    await act(async () => {
      entryTree = renderer.create(
        <FirstEntryScreen navigation={entryNav} route={entryRoute} />
      );
    });

    const entryText = collectAllText(entryTree);
    expect(entryText).toContain("Todas");
    expect(entryText).toContain("Habitación #1 · Residencia San Manuel");
    expect(entryText).toContain("Confirmada");
    act(() => {
      entryTree.unmount();
    });
  });

  test("sessionStorage conserva conversaciones leídas tras cerrar sesión y evita badges fantasma por desfase de reloj", async () => {
    const email = "arrendador@unihome.mx";
    sessionStorage.setActiveEmailInMemory(email);

    await sessionStorage.markConversationRead(
      "conv-clock-skew",
      "2099-01-01T12:00:00.000Z",
      "Hola, ya vi tu mensaje",
      email
    );

    // Simular logout normal (clearSession NO debe borrar el estado de lectura de la cuenta)
    await sessionStorage.clearSession();
    sessionStorage.setActiveEmailInMemory(email);

    const metaMap = await sessionStorage.getReadConversationsMeta(email);
    const isUnreadSameActivity = sessionStorage.isConversationUnread(
      {
        conversacionId: "conv-clock-skew",
        ultimoMensaje: "Hola, ya vi tu mensaje",
        ultimaActividad: "2099-01-01T12:00:00.400Z",
      },
      metaMap,
      email
    );
    expect(isUnreadSameActivity).toBe(false);

    // Pero si llega un mensaje nuevo distinto y posterior, sí se detecta como no leído
    const isUnreadNewMsg = sessionStorage.isConversationUnread(
      {
        conversacionId: "conv-clock-skew",
        ultimoMensaje: "Te acabo de escribir otra duda",
        ultimaActividad: "2099-01-01T12:05:00.000Z",
      },
      metaMap,
      email
    );
    expect(isUnreadNewMsg).toBe(true);
  });

  test("ChatThreadScreen alinea a la derecha los mensajes propios del arrendador aunque JWT sub venga en Guid formato N y DTO en formato D", async () => {
    const landlordSubN = "11111111222233334444555566667777";
    const landlordGuidD = "11111111-2222-3333-4444-555566667777";
    const studentGuidD = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";

    expect(isSameAccountId(landlordGuidD, landlordSubN)).toBe(true);
    expect(isSameAccountId(studentGuidD, landlordSubN)).toBe(false);

    // JWT simulado con sub en formato "N" (como emite JwtAccessTokenIssuer.cs)
    const payloadJson = JSON.stringify({ sub: landlordSubN });
    const payloadB64 = Buffer.from(payloadJson, "utf8")
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    sessionStorage.setAccessToken(`header.${payloadB64}.sig`);

    const inviteText =
      "Hola, te comparto el código de invitación para vincularte a Habitacion #1 · Residencial Los Arcos en UniHome: 2VB3RDCB (vigente hasta 03/12/2026 · 01:24). Ingrésalo en Perfil → Unirme con código.";

    (authApi.listarMensajesConversacion as jest.Mock).mockResolvedValueOnce({
      mensajes: [
        {
          id: "m-student",
          conversacionId: "conv-1",
          remitenteAccountId: studentGuidD,
          texto: "hola, buenas tardes",
          enviadoEn: "2026-12-02T20:00:00Z",
        },
        {
          id: "m-landlord-invite",
          conversacionId: "conv-1",
          remitenteAccountId: landlordGuidD,
          texto: inviteText,
          enviadoEn: "2026-12-02T22:30:00Z",
        },
      ],
      siguienteCursor: null,
      aviso: "",
    });

    const nav = createMockNavigation<"ChatThread">();
    const route = createMockRoute("ChatThread", {
      conversationId: "conv-1",
      otherName: "Delia Leslie",
      unitTitle: "Habitacion · $2,200 MXN/mes",
      otherAccountId: studentGuidD,
    });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<ChatThreadScreen navigation={nav} route={route} />);
    });

    // Verificar que el mensaje del estudiante esté alineado a la izquierda y el del arrendador a la derecha
    const findBubbleRowStyle = (textContent: string) => {
      const textNode = tree.root.find((n) => n.props?.children === textContent);
      let curr = textNode.parent;
      while (curr) {
        const st = curr.props?.style;
        if (Array.isArray(st) && st.some((s) => s && "justifyContent" in s)) {
          return Object.assign({}, ...st.filter(Boolean));
        }
        curr = curr.parent;
      }
      return {};
    };

    expect(findBubbleRowStyle("hola, buenas tardes").justifyContent).toBe("flex-start");
    expect(findBubbleRowStyle(inviteText).justifyContent).toBe("flex-end");

    // Verificar que un mensaje largo (>140 chars) marcado como propio NO dispare badge fantasma cuando el backend devuelve preview de 140 chars
    sessionStorage.markOwnLastMessage("conv-1", inviteText, "2026-12-02T22:30:00Z", "arrendador@unihome.mx");
    await sessionStorage.markConversationRead("conv-1", "2026-12-02T22:30:00Z", inviteText, "arrendador@unihome.mx");
    const metaMap = await sessionStorage.getReadConversationsMeta("arrendador@unihome.mx");
    const truncatedPreview = inviteText.slice(0, 140);
    expect(
      sessionStorage.isConversationUnread(
        {
          conversacionId: "conv-1",
          ultimoMensaje: truncatedPreview,
          ultimaActividad: "2026-12-02T22:30:00.500Z",
        },
        metaMap,
        "arrendador@unihome.mx"
      )
    ).toBe(false);
  });

  test("InviteTenantScreen maneja estado sin chats activos y FirstEntryScreen aísla visitas entre cuentas en el mismo dispositivo", async () => {
    (authApi.obtenerInvitacionUnidad as jest.Mock).mockResolvedValueOnce({
      codigo: "UH999-2026",
      vigenciaHasta: "2026-12-10T23:59:59Z",
    });
    (authApi.listarConversaciones as jest.Mock).mockResolvedValueOnce([]);

    const invNav = createMockNavigation<"InviteTenant">();
    const invRoute = createMockRoute("InviteTenant", {
      unitId: "unit-001",
      title: "Habitación #1",
    });

    let invTree!: renderer.ReactTestRenderer;
    await act(async () => {
      invTree = renderer.create(<InviteTenantScreen navigation={invNav} route={invRoute} />);
    });

    const openPickerBtn = invTree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => c.props?.children === "Enviar a un chat de UniHome").length > 0
    );
    await act(async () => {
      await openPickerBtn[openPickerBtn.length - 1].props.onPress();
    });
    expect(collectAllText(invTree)).toContain("Sin conversaciones activas");

    // Aislamiento entre Estudiante A y Estudiante B en el mismo dispositivo
    mockCurrentProfile = {
      ...mockProfile,
      etiquetaCuenta: "UsuarioUniHome",
    };
    mockCurrentEmail = "est2@buap.mx";
    mockVisitsList = [
      {
        requestId: "v-est1",
        id: "unit-001",
        unitName: "Cuarto de Est1",
        landlord: "Arrendador 1",
        requesterName: "Est 1",
        requesterEmail: "est1@buap.mx",
        day: "Lun 7 dic",
        fechaIso: "2026-12-07",
        time: "10:00",
        status: "Pendiente" as const,
      },
      {
        requestId: "v-est2",
        id: "unit-002",
        unitName: "Cuarto de Est2",
        landlord: "Arrendador 2",
        requesterName: "Est 2",
        requesterEmail: "est2@buap.mx",
        day: "Mar 8 dic",
        fechaIso: "2026-12-08",
        time: "12:00",
        status: "Confirmada" as const,
      },
    ];
    (authApi.listarConversaciones as jest.Mock).mockResolvedValue([]);
    (authApi.listarMisPropiedades as jest.Mock).mockResolvedValue([
      {
        id: "prop-001",
        nombrePropiedad: "Residencia San Manuel",
        habitaciones: [{ id: "unit-001" }],
      },
    ]);

    const entryNav = createMockNavigation<"FirstEntry">();
    const entryRoute = createMockRoute("FirstEntry", {
      initialTab: "Mensajes",
      initialSegment: "visitas",
    });

    let est2Tree!: renderer.ReactTestRenderer;
    await act(async () => {
      est2Tree = renderer.create(<FirstEntryScreen navigation={entryNav} route={entryRoute} />);
    });

    const est2Text = collectAllText(est2Tree);
    expect(est2Text).toContain("Cuarto de Est2");
    expect(est2Text).not.toContain("Cuarto de Est1");
    act(() => {
      est2Tree.unmount();
    });
  });

  test("Bloque B: FirstEntryScreen muestra badge de reportes abiertos en pestaña 'Espacios' y lo apaga al llegar a 0", async () => {
    mockCurrentProfile = {
      ...mockProfile,
      etiquetaCuenta: "ConEspaciosPublicados",
    };
    (authApi.listarConversaciones as jest.Mock).mockResolvedValue([]);
    (authApi.listarMisPropiedades as jest.Mock).mockResolvedValue([
      {
        id: "prop-001",
        nombrePropiedad: "Residencia San Manuel",
        habitaciones: [{ id: "unit-001" }],
      },
    ]);
    (authApi.listarMisPropiedades as jest.Mock).mockResolvedValue([]);
    (authApi.obtenerMiResumen as jest.Mock)
      .mockResolvedValueOnce({
        periodo: "2026-12",
        rentasRegistradasDelMesMxn: 2200,
        numeroPropiedades: 1,
        reparacionesAbiertas: 2,
      })
      .mockResolvedValueOnce({
        periodo: "2026-12",
        rentasRegistradasDelMesMxn: 2200,
        numeroPropiedades: 1,
        reparacionesAbiertas: 0,
      });

    const nav = createMockNavigation<"FirstEntry">();
    const route = createMockRoute("FirstEntry", undefined);

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<FirstEntryScreen navigation={nav} route={route} />);
    });
    // Flush setTimeout(..., 0) agendado por useEffect tras el primer commit
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    const tabsWithBadge = tree.root.findAllByProps({
      accessibilityLabel: "Espacios, 2 reportes abiertos",
    });
    expect(tabsWithBadge.length).toBeGreaterThan(0);

    // Tocar la pestaña Espacios vuelve a sincronizar mi-resumen -> cuando reparacionesAbiertas pasa a 0, el badge desaparece
    const pressableTab = tabsWithBadge.find(
      (n) => typeof n.props?.onPress === "function"
    )!;
    await act(async () => {
      pressableTab.props.onPress();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    const clearedTabs = tree.root.findAllByProps({
      accessibilityLabel: "Espacios",
    });
    expect(clearedTabs.length).toBeGreaterThan(0);
    act(() => {
      tree.unmount();
    });
  });
});

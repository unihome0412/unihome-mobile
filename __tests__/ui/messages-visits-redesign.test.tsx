import React from "react";
import renderer, { act } from "react-test-renderer";
import {
  FirstEntryScreen,
  VisitScheduleSettingsScreen,
} from "../../src/screens/FirstEntryScreens";
import { ScheduleVisitScreen } from "../../src/screens/ListingDetailScreens";
import {
  formatVisitScheduleSummary,
  type LandlordVisitSchedule,
  type VisitRequestItem,
} from "../../src/context/AppDataContext";
import {
  buildUpcomingVisitDates,
  isVisitDateTimePast,
} from "../../src/utils/visitSchedule";
import { authApi } from "../../src/services/authApi";
import { mockAppDataValue, mockAuthValue, mockProfile } from "./mock-context";
import { createMockNavigation, createMockRoute } from "./test-helpers";

let mockCurrentProfile = mockProfile;
let mockLandlordSchedule: LandlordVisitSchedule = mockAppDataValue.landlordVisitSchedule;
let mockVisitRequests: VisitRequestItem[] = [
  {
    requestId: "req-1",
    id: "unit-100",
    unitName: "Habitación Individual Cerca UTTT",
    landlord: "Valeria Sánchez",
    requesterName: "Carlos Estudiante",
    requesterEmail: mockAuthValue.userEmail,
    day: "Jue 10 dic",
    fechaIso: new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10),
    time: "10:00",
    note: "Iré con un familiar",
    status: "Pendiente" as const,
  },
];
const mockUpdateVisitStatus = jest.fn();
const mockAddVisitRequest = jest.fn(() => ({
  ok: false,
  error: "Ese horario ya está ocupado por otra visita pendiente o confirmada.",
}));
const mockIsSlotOccupied = jest.fn((_u: string, _d: string, time: string) => time === "10:00");

jest.mock("../../src/context/AuthContext", () => ({
  useAuth: () => mockAuthValue,
}));

jest.mock("../../src/context/AppDataContext", () => {
  const actual = jest.requireActual("../../src/context/AppDataContext");
  return {
    ...actual,
    useAppData: () => ({
      ...mockAppDataValue,
      profile: mockCurrentProfile,
      landlordVisitSchedule: mockLandlordSchedule,
      visitRequests: mockVisitRequests,
      updateVisitRequestStatus: mockUpdateVisitStatus,
      addVisitRequest: mockAddVisitRequest,
      isVisitSlotOccupied: mockIsSlotOccupied,
    }),
  };
});

jest.mock("../../src/services/authApi", () => {
  const actual = jest.requireActual("../../src/services/authApi");
  return {
    ...actual,
    authApi: {
      ...actual.authApi,
      listarConversaciones: jest.fn().mockResolvedValue([]),
      listarNotificaciones: jest.fn().mockResolvedValue([]),
      listarMisPropiedades: jest.fn().mockResolvedValue([
        {
          id: "prop-100",
          nombrePropiedad: "Casa UTTT",
          habitaciones: [{ id: "unit-100" }],
        },
      ]),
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

describe("Rediseño de Mensajes y Visitas (Chats | Visitas y Horarios)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCurrentProfile = mockProfile;
  });

  test("Mensajes separa Chats y Visitas con Segmented Control y muestra Configurar mis horarios solo al Arrendador", async () => {
    const navigation = createMockNavigation<"FirstEntry">();
    const route = createMockRoute("FirstEntry", { initialTab: "Mensajes" });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<FirstEntryScreen navigation={navigation} route={route} />);
    });

    // Pulsar pestaña Mensajes en el tabBar
    const openMensajes = (t: renderer.ReactTestRenderer) => {
      const msgTab = t.root.findAll(
        (n) =>
          n.props?.accessibilityRole === "tab" &&
          n.findAll((c) => c.props?.children === "Mensajes").length > 0
      );
      expect(msgTab.length).toBeGreaterThan(0);
      act(() => {
        msgTab[0].props.onPress();
      });
    };
    openMensajes(tree);

    // Por defecto en Chats: NO muestra Configurar mis horarios ni tarjetas de visita
    const chatsText = collectAllText(tree);
    expect(chatsText).toContain("Chats (0)");
    expect(chatsText).toContain("Visitas (1)");
    expect(chatsText).not.toContain("Configurar mis horarios");

    // Cambiar a segmento Visitas
    const visitasTab = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => {
          const ch = c.props?.children;
          return Array.isArray(ch) ? ch.join("").includes("Visitas (1)") : false;
        }).length > 0
    );
    expect(visitasTab.length).toBeGreaterThan(0);
    act(() => {
      visitasTab[visitasTab.length - 1].props.onPress();
    });

    const visitasText = collectAllText(tree);
    expect(visitasText).toContain("Configurar mis horarios");
    expect(visitasText).toContain("Por confirmar");
    expect(visitasText).toContain("Confirmar");
    expect(visitasText).toContain("Rechazar");

    // Como Estudiante NO ve Configurar mis horarios ni Marcar rentado
    mockCurrentProfile = {
      ...mockProfile,
      etiquetaCuenta: "UsuarioUniHome",
    };
    let studentTree!: renderer.ReactTestRenderer;
    await act(async () => {
      studentTree = renderer.create(
        <FirstEntryScreen navigation={navigation} route={route} />
      );
    });
    const studentMsgTab = studentTree.root.findAll(
      (n) =>
        n.props?.accessibilityRole === "tab" &&
        n.findAll((c) => c.props?.children === "Mensajes").length > 0
    );
    act(() => {
      studentMsgTab[0].props.onPress();
    });
    const studentVisitasTab = studentTree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => {
          const ch = c.props?.children;
          return Array.isArray(ch) ? ch.join("").includes("Visitas (1)") : false;
        }).length > 0
    );
    act(() => {
      studentVisitasTab[studentVisitasTab.length - 1].props.onPress();
    });
    const studentVisitasText = collectAllText(studentTree);
    expect(studentVisitasText).not.toContain("Configurar mis horarios");
    expect(studentVisitasText).not.toContain("Marcar rentado");
    expect(studentVisitasText).toContain("Cancelar cita");
  });

  test("VisitScheduleSettingsScreen muestra días recurrentes y turnos de Mañana/Tarde sin categoría Noche", () => {
    const navigation = createMockNavigation<"VisitScheduleSettings">();
    const route = createMockRoute("VisitScheduleSettings", undefined);

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <VisitScheduleSettingsScreen navigation={navigation} route={route} />
      );
    });

    const text = collectAllText(tree);
    expect(text).toContain("Configurar mis horarios");
    expect(text).toContain("Mañana (09:00–12:00)");
    expect(text).toContain("Tarde (12:00–19:00)");
    expect(text).not.toContain("Noche");
    expect(text).toContain("Lun");
    expect(text).toContain("Dom");
  });

  test("ScheduleVisitScreen bloquea turnos ocupados y evita choques de horario", () => {
    const navigation = createMockNavigation<"ScheduleVisit">();
    const route = createMockRoute("ScheduleVisit", {
      unitId: "unit-100",
      unitName: "Habitación Individual Cerca UTTT",
      landlordName: "Valeria Sánchez",
    });

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <ScheduleVisitScreen navigation={navigation} route={route} />
      );
    });

    // Seleccionar el día de mañana (el segundo día disponible) para garantizar turnos de Mañana y Tarde sin importar la hora actual del sistema
    const dayButtons = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        !n.props?.disabled &&
        n.findAll((c) => {
          const ch = c.props?.children;
          return typeof ch === "string" && /^(Lun|Mar|Mié|Jue|Vie|Sáb|Dom) \d+/.test(ch);
        }).length > 0
    );
    expect(dayButtons.length).toBeGreaterThan(1);
    act(() => {
      dayButtons[1].props.onPress();
    });

    const text = collectAllText(tree);
    expect(text).toContain("10:00 · Ocupado");
    expect(text).toContain("Mañana (09:00–12:00)");
    expect(text).toContain("Tarde (12:00–19:00)");
    expect(text).not.toContain("Noche");
  });

  test("FirstEntryScreen muestra campana en barra superior, badge unificado en Mensajes y acciones útiles en visitas canceladas", async () => {
    const navigation = createMockNavigation<"FirstEntry">();
    const route = createMockRoute("FirstEntry", {
      initialTab: "Mensajes",
      initialSegment: "visitas",
    });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<FirstEntryScreen navigation={navigation} route={route} />);
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    const bellBtns = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        typeof n.props?.accessibilityLabel === "string" &&
        n.props.accessibilityLabel.startsWith("Abrir notificaciones")
    );
    expect(bellBtns.length).toBe(1);

    // El Mock tiene 1 visita Pendiente -> el tab Mensajes debe reflejar el badge unificado (1 pendiente)
    const msgTabWithBadge = tree.root.findAllByProps({
      accessibilityLabel: "Mensajes, 1 pendientes",
    });
    expect(msgTabWithBadge.length).toBeGreaterThan(0);

    act(() => {
      tree.unmount();
    });
  });

  test("Estudiante NO ve badge en Mensajes/Visitas por su propia solicitud 'Por confirmar'", async () => {
    const prevProfile = mockCurrentProfile;
    const prevVisits = mockVisitRequests;
    mockCurrentProfile = {
      ...mockProfile,
      etiquetaCuenta: "UsuarioUniHome",
      estadoPrimeraPublicacion: undefined,
    };
    mockVisitRequests = [
      {
        requestId: "v-student-pending",
        id: "unit-900",
        unitName: "Estudio #858812",
        landlord: "Arrendador UniHome",
        requesterName: "Delia",
        requesterEmail: mockAuthValue.userEmail,
        day: "Lun 7 dic",
        fechaIso: "2026-12-07",
        time: "16:00",
        note: "",
        status: "Pendiente",
      },
    ];

    const navigation = createMockNavigation<"FirstEntry">();
    const route = createMockRoute("FirstEntry", {
      initialTab: "Mensajes",
      initialSegment: "chats",
    });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<FirstEntryScreen navigation={navigation} route={route} />);
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    const msgTabClean = tree.root.findAllByProps({
      accessibilityLabel: "Mensajes",
    });
    expect(msgTabClean.length).toBeGreaterThan(0);

    mockCurrentProfile = prevProfile;
    mockVisitRequests = prevVisits;
    act(() => {
      tree.unmount();
    });
  });

  test("Arrendador NO ve Marcar rentado/Rentado en visitas confirmadas, puede Cancelar y avisar por chat con borrador y Estudiante reagenda directo", async () => {
    const prevProfile = mockCurrentProfile;
    const prevVisits = mockVisitRequests;
    const mockConv = {
      conversacionId: "conv-visit-1",
      unidadId: "unit-100",
      tipoUnidad: "Habitacion",
      precioMensualPorLugarMxn: 3200,
      otroAccountId: "acc-delia",
      otroNombreCompleto: "Delia",
      ultimoMensaje: "Hola",
      ultimaActividad: "2026-12-03T10:00:00Z",
    };
    (authApi.listarConversaciones as jest.Mock).mockResolvedValue([mockConv]);

    mockCurrentProfile = {
      ...mockProfile,
      etiquetaCuenta: "ConEspaciosPublicados",
    };
    mockVisitRequests = [
      {
        requestId: "v-confirmed",
        id: "unit-100",
        unitName: "Estudio #858812",
        landlord: "Arrendador UniHome",
        requesterName: "Delia",
        requesterEmail: mockAuthValue.userEmail,
        day: "Lun 7 dic",
        fechaIso: "2026-12-07",
        time: "16:00",
        note: "",
        status: "Confirmada",
      },
      {
        requestId: "v-cancelled",
        id: "unit-100",
        unitName: "Estudio #858812",
        landlord: "Arrendador UniHome",
        requesterName: "Delia",
        requesterEmail: mockAuthValue.userEmail,
        day: "Sáb 5 dic",
        fechaIso: "2026-12-05",
        time: "11:00",
        note: "",
        status: "Cancelada",
        cancelReason: "Horario no disponible",
      },
      {
        requestId: "v-leaked-no-email",
        id: "unit-999",
        unitName: "Cuarto ajeno sin correo",
        landlord: "Otro",
        requesterName: "Ajeno",
        day: "Dom 6 dic",
        fechaIso: "2026-12-06",
        time: "12:00",
        note: "",
        status: "Rechazada",
      },
    ];

    const navigation = createMockNavigation<"FirstEntry">();
    const route = createMockRoute("FirstEntry", {
      initialTab: "Mensajes",
      initialSegment: "visitas",
    });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<FirstEntryScreen navigation={navigation} route={route} />);
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    const landlordText = collectAllText(tree);
    expect(landlordText).not.toContain("Marcar rentado");
    expect(landlordText).not.toContain("Rentado");
    expect(landlordText).not.toContain("Cuarto ajeno sin correo");
    expect(landlordText).toContain("Cancelar");
    expect(landlordText).toContain("Ir al chat");

    // 1. Tocar Enviar mensaje en visita cancelada abre ChatThread con borrador de reagendado
    const sendMsgBtn = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => c.props?.children === "Enviar mensaje").length > 0
    );
    expect(sendMsgBtn.length).toBeGreaterThan(0);
    await act(async () => {
      await sendMsgBtn[sendMsgBtn.length - 1].props.onPress();
    });

    expect(navigation.navigate).toHaveBeenCalledWith(
      "ChatThread",
      expect.objectContaining({
        conversationId: "conv-visit-1",
        initialDraft: expect.stringContaining(
          "Hola Delia, por Horario no disponible necesito reagendar tu visita de Estudio #858812"
        ),
      })
    );

    // 2. Cancelar visita confirmada y elegir "Cancelar y avisar por chat"
    (navigation.navigate as jest.Mock).mockClear();
    const cancelBtn = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => c.props?.children === "Cancelar").length > 0
    );
    expect(cancelBtn.length).toBeGreaterThan(0);
    act(() => {
      cancelBtn[cancelBtn.length - 1].props.onPress();
    });

    const cancelAndNotifyBtn = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => c.props?.children === "Cancelar y avisar por chat").length > 0
    );
    expect(cancelAndNotifyBtn.length).toBeGreaterThan(0);
    await act(async () => {
      await cancelAndNotifyBtn[cancelAndNotifyBtn.length - 1].props.onPress();
    });

    expect(mockUpdateVisitStatus).toHaveBeenCalledWith(
      "v-confirmed",
      "Cancelada",
      "Horario no disponible"
    );
    expect(navigation.navigate).toHaveBeenCalledWith(
      "ChatThread",
      expect.objectContaining({
        conversationId: "conv-visit-1",
        initialDraft: expect.stringContaining("necesito reagendar tu visita"),
      })
    );

    act(() => {
      tree.unmount();
    });

    // 3. Como Estudiante, Reagendar visita abre directo ScheduleVisit con selector de horarios
    mockCurrentProfile = {
      ...mockProfile,
      etiquetaCuenta: "UsuarioUniHome",
      estadoPrimeraPublicacion: undefined,
    };
    const studentNav = createMockNavigation<"FirstEntry">();
    let studentTree!: renderer.ReactTestRenderer;
    await act(async () => {
      studentTree = renderer.create(
        <FirstEntryScreen
          navigation={studentNav}
          route={createMockRoute("FirstEntry", {
            initialTab: "Mensajes",
            initialSegment: "visitas",
          })}
        />
      );
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    const rescheduleBtn = studentTree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => c.props?.children === "Reagendar visita").length > 0
    );
    expect(rescheduleBtn.length).toBeGreaterThan(0);
    act(() => {
      rescheduleBtn[rescheduleBtn.length - 1].props.onPress();
    });
    expect(studentNav.navigate).toHaveBeenCalledWith("ScheduleVisit", {
      unitId: "unit-100",
      unitName: "Estudio #858812",
      landlordName: "Arrendador UniHome",
      isReschedule: true,
    });

    mockCurrentProfile = prevProfile;
    mockVisitRequests = prevVisits;
    act(() => {
      studentTree.unmount();
    });
  });

  test("VisitScheduleSettingsScreen soporta horarios por día, aplicar a todos y Proponer horario abre ChatThread sin auto-confirmar", async () => {
    const customSchedule: LandlordVisitSchedule = {
      days: ["Lun", "Mar"],
      slots: ["09:00", "16:00"],
      slotsByDay: {
        Lun: ["09:00"],
        Mar: ["16:00", "17:00"],
      },
    };
    expect(formatVisitScheduleSummary(customSchedule)).toBe(
      "2 días activos · Horarios personalizados"
    );

    const settingsNav = createMockNavigation<"VisitScheduleSettings">();
    let settingsTree!: renderer.ReactTestRenderer;
    act(() => {
      settingsTree = renderer.create(
        <VisitScheduleSettingsScreen
          navigation={settingsNav}
          route={createMockRoute("VisitScheduleSettings", undefined)}
        />
      );
    });

    const applyBtn = settingsTree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll(
          (c) =>
            c.props?.children === "Aplicar este horario a todos los días activos"
        ).length > 0
    );
    expect(applyBtn.length).toBeGreaterThan(0);
    act(() => {
      applyBtn[applyBtn.length - 1].props.onPress();
    });
    expect(mockAppDataValue.setLandlordVisitSchedule).toHaveBeenCalled();
    expect(collectAllText(settingsTree)).toContain(
      "aplicado a todos los días activos."
    );

    // Proponer horario en cita Cancelada del Arrendador abre ChatThread con borrador y nunca auto-confirma
    const prevProfile = mockCurrentProfile;
    const prevVisits = mockVisitRequests;
    mockUpdateVisitStatus.mockClear();
    (authApi.listarConversaciones as jest.Mock).mockResolvedValue([
      {
        conversacionId: "conv-prop-1",
        unidadId: "unit-100",
        tipoUnidad: "Habitacion",
        precioMensualPorLugarMxn: 3200,
        otroAccountId: "acc-delia",
        otroNombreCompleto: "Delia",
        ultimoMensaje: "Hola",
        ultimaActividad: "2026-12-03T10:00:00Z",
      },
    ]);
    mockCurrentProfile = {
      ...mockProfile,
      etiquetaCuenta: "ConEspaciosPublicados",
    };
    mockVisitRequests = [
      {
        requestId: "v-cancel-propose",
        id: "unit-100",
        unitName: "Estudio #858812",
        landlord: "Arrendador UniHome",
        requesterName: "Delia",
        requesterEmail: mockAuthValue.userEmail,
        day: "Sáb 5 dic",
        fechaIso: "2026-12-05",
        time: "11:00",
        status: "Cancelada",
        cancelReason: "Horario no disponible",
      },
    ];

    const nav = createMockNavigation<"FirstEntry">();
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <FirstEntryScreen
          navigation={nav}
          route={createMockRoute("FirstEntry", {
            initialTab: "Mensajes",
            initialSegment: "visitas",
          })}
        />
      );
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    const proposeBtn = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => c.props?.children === "Proponer horario").length > 0
    );
    expect(proposeBtn.length).toBeGreaterThan(0);
    act(() => {
      proposeBtn[proposeBtn.length - 1].props.onPress();
    });

    expect(collectAllText(tree)).toContain("Proponer nuevo horario");

    const sendPropBtn = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => c.props?.children === "Enviar propuesta").length > 0
    );
    expect(sendPropBtn.length).toBeGreaterThan(0);
    await act(async () => {
      await sendPropBtn[sendPropBtn.length - 1].props.onPress();
    });

    expect(mockUpdateVisitStatus).not.toHaveBeenCalled();
    expect(nav.navigate).toHaveBeenCalledWith(
      "ChatThread",
      expect.objectContaining({
        conversationId: "conv-prop-1",
        initialDraft: expect.stringContaining(
          "Hola Delia, tuve que cancelar tu visita de Estudio #858812. ¿Te funciona reagendar para el "
        ),
      })
    );

    mockCurrentProfile = prevProfile;
    mockVisitRequests = prevVisits;
    act(() => {
      tree.unmount();
    });
  });

  test("Oculta horas/fechas pasadas en Agendar visita y clasifica citas vencidas en Pasadas", async () => {
    const fakeNowAfternoon = new Date(2026, 11, 3, 13, 30, 0, 0); // Jue 3 dic 13:30
    expect(isVisitDateTimePast("2026-12-03", "12:00", fakeNowAfternoon)).toBe(true);
    expect(isVisitDateTimePast("2026-12-03", "16:00", fakeNowAfternoon)).toBe(false);
    expect(isVisitDateTimePast("2026-12-02", "18:00", fakeNowAfternoon)).toBe(true);

    const sched: LandlordVisitSchedule = {
      days: ["Jue", "Vie"],
      slots: ["10:00", "16:00"],
      slotsByDay: {
        Jue: ["10:00", "16:00"],
        Vie: ["10:00", "16:00"],
      },
    };
    const datesAfternoon = buildUpcomingVisitDates(sched, 4, fakeNowAfternoon);
    expect(datesAfternoon[0].fechaIso).toBe("2026-12-03");
    expect(datesAfternoon[0].slots).toEqual(["16:00"]);

    const fakeNowNight = new Date(2026, 11, 3, 20, 0, 0, 0);
    const datesNight = buildUpcomingVisitDates(sched, 4, fakeNowNight);
    expect(datesNight[0].fechaIso).toBe("2026-12-04");

    // En Mensajes -> Visitas, una cita Confirmada con fecha pasada aparece en Pasadas y no en Próximas
    const prevProfile = mockCurrentProfile;
    const prevVisits = mockVisitRequests;
    mockCurrentProfile = {
      ...mockProfile,
      etiquetaCuenta: "UsuarioUniHome",
      estadoPrimeraPublicacion: undefined,
    };
    mockVisitRequests = [
      {
        requestId: "v-expired-confirmed",
        id: "unit-100",
        unitName: "Cita Vencida Ayer",
        landlord: "Arrendador",
        requesterName: "Estudiante",
        requesterEmail: mockAuthValue.userEmail,
        day: "Mar 1 ene",
        fechaIso: "2025-01-01",
        time: "10:00",
        status: "Confirmada",
      },
    ];

    const nav = createMockNavigation<"FirstEntry">();
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <FirstEntryScreen
          navigation={nav}
          route={createMockRoute("FirstEntry", {
            initialTab: "Mensajes",
            initialSegment: "visitas",
          })}
        />
      );
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    const proximasBtn = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => c.props?.children === "Próximas").length > 0
    );
    act(() => {
      proximasBtn[proximasBtn.length - 1].props.onPress();
    });
    expect(collectAllText(tree)).not.toContain("Cita Vencida Ayer");

    const pasadasBtn = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => c.props?.children === "Pasadas").length > 0
    );
    act(() => {
      pasadasBtn[pasadasBtn.length - 1].props.onPress();
    });
    expect(collectAllText(tree)).toContain("Cita Vencida Ayer");

    mockCurrentProfile = prevProfile;
    mockVisitRequests = prevVisits;
    act(() => {
      tree.unmount();
    });
  });

  test("ScheduleVisitScreen refleja horarios actualizados del arrendador por día y ajusta effectiveSlot al cambiar de día", async () => {
    const prevSchedule = mockLandlordSchedule;
    mockAddVisitRequest.mockClear();
    mockLandlordSchedule = {
      days: ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"],
      slots: ["09:00", "17:00"],
      slotsByDay: {
        Lun: ["09:00"],
        Mar: ["17:00"],
        Mié: ["09:00"],
        Jue: ["17:00"],
        Vie: ["09:00"],
        Sáb: ["17:00"],
        Dom: ["09:00"],
      },
    };

    const navigation = createMockNavigation<"ScheduleVisit">();
    const route = createMockRoute("ScheduleVisit", {
      unitId: "unit-100",
      unitName: "Habitación UTTT",
      landlordName: "Valeria",
      isReschedule: true,
    });

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<ScheduleVisitScreen navigation={navigation} route={route} />);
    });

    const dateButtons = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.props?.accessibilityRole === "button" &&
        typeof n.props?.accessibilityState?.selected === "boolean" &&
        n.findAll((c) => typeof c.props?.children === "string" && /^\w{3} \d+/.test(c.props.children)).length > 0
    );
    expect(dateButtons.length).toBeGreaterThan(1);

    // Cambiar al segundo día disponible (tiene distinto horario al primer día)
    act(() => {
      dateButtons[1].props.onPress();
    });

    const submitBtn = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => c.props?.children === "Enviar solicitud de visita").length > 0
    );
    expect(submitBtn.length).toBeGreaterThan(0);

    act(() => {
      submitBtn[0].props.onPress();
    });

    expect(mockAddVisitRequest).toHaveBeenCalledTimes(1);
    expect(mockAddVisitRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        time: expect.stringMatching(/^(09:00|17:00)$/),
      })
    );

    mockLandlordSchedule = prevSchedule;
    act(() => {
      tree.unmount();
    });
  });
});

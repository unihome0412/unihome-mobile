import React from "react";
import renderer, { act } from "react-test-renderer";
import { WelcomeScreen } from "../../src/screens/WelcomeScreen";
import { LoginScreen } from "../../src/screens/LoginScreen";
import { RegisterScreen } from "../../src/screens/RegisterScreen";
import {
  FirstEntryScreen,
  rankPartialAiMatches,
} from "../../src/screens/FirstEntryScreens";
import { ListingDetailScreen } from "../../src/screens/ListingDetailScreens";
import { authApi } from "../../src/services/authApi";
import { sessionStorage } from "../../src/services/sessionStorage";
import { mockAppDataValue, mockAuthValue, mockProfile } from "./mock-context";
import { createMockNavigation, createMockRoute } from "./test-helpers";

let mockCurrentAuth: {
  status: "SinSesion" | "ConSesion";
  userEmail: string | null;
  selectedUniversity: typeof mockAuthValue.selectedUniversity | null;
  setSelectedUniversity: jest.Mock;
  login: jest.Mock;
  logout: jest.Mock;
  deleteAccount: jest.Mock;
} = {
  ...mockAuthValue,
  status: "SinSesion",
};

const mockToggleFavorite = jest.fn().mockResolvedValue({ saved: true, notice: "Guardado" });
const mockEnsureFavorite = jest
  .fn()
  .mockResolvedValue({ saved: true, notice: "Alojamiento guardado en favoritos" });

let mockCurrentProfile = mockProfile;

jest.mock("../../src/context/AuthContext", () => ({
  useAuth: () => mockCurrentAuth,
}));

jest.mock("../../src/context/AppDataContext", () => ({
  useAppData: () => ({
    ...mockAppDataValue,
    profile: mockCurrentProfile,
    toggleFavorite: mockToggleFavorite,
    ensureFavorite: mockEnsureFavorite,
  }),
}));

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
        return ch.filter((item) => typeof item === "string" || typeof item === "number").join("");
      }
      return "";
    })
    .filter(Boolean)
    .join(" | ");
}

describe("Modo Exploración Invitado (Guest Exploration & Login Resumption)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    sessionStorage.setAccessToken(null);
    sessionStorage.setPendingGuestIntent(null);
    mockCurrentProfile = mockProfile;
    mockCurrentAuth = {
      ...mockAuthValue,
      status: "SinSesion",
      userEmail: null,
      setSelectedUniversity: jest.fn(),
    };
  });

  afterEach(() => {
    sessionStorage.setAccessToken(null);
    sessionStorage.setPendingGuestIntent(null);
  });

  test("WelcomeScreen navega a GuestExplore al pulsar 'Explorar alojamientos'", () => {
    const navigation = createMockNavigation<"Welcome">();
    const route = createMockRoute("Welcome", undefined);

    sessionStorage.setPendingGuestIntent({
      action: "detail",
      unitId: "old-unit",
    });

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<WelcomeScreen navigation={navigation} route={route} />);
    });

    const exploreBtn = tree!.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => c.props?.children === "Explorar alojamientos").length > 0
    );
    expect(exploreBtn.length).toBeGreaterThan(0);

    act(() => {
      exploreBtn[exploreBtn.length - 1].props.onPress();
    });

    expect(sessionStorage.getPendingGuestIntent()).toBeNull();
    expect(navigation.navigate).toHaveBeenCalledWith("GuestExplore");
  });

  test("FirstEntryScreen en arranque en frío sin universidad previa pide elegir universidad y con universidad muestra 'Cambiar' en amarillo pastel", () => {
    mockCurrentAuth = {
      ...mockCurrentAuth,
      selectedUniversity: null,
    };

    const navigation = createMockNavigation<"GuestExplore">();
    const route = createMockRoute("GuestExplore", undefined);

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<FirstEntryScreen navigation={navigation} route={route} />);
    });

    const initialText = collectAllText(tree!);
    expect(initialText).toContain("¿Dónde vas a estudiar?");
    expect(initialText).toContain("Selecciona tu universidad para ver espacios cercanos.");
    expect(mockCurrentAuth.setSelectedUniversity).not.toHaveBeenCalled();

    // Con universidad seleccionada, muestra el mapa y el botón "Cambiar" en amarillo pastel
    mockCurrentAuth = {
      ...mockCurrentAuth,
      selectedUniversity: mockAuthValue.selectedUniversity,
    };
    act(() => {
      tree = renderer.create(<FirstEntryScreen navigation={navigation} route={route} />);
    });

    const text = collectAllText(tree!);
    expect(text).toContain("CERCA DE TU CAMPUS");
    expect(text).toContain("Iniciar sesión");

    const changeBtns = tree!.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => c.props?.children === "Cambiar").length > 0
    );
    expect(changeBtns.length).toBeGreaterThan(0);
    const rawBtnStyle =
      typeof changeBtns[changeBtns.length - 1].props.style === "function"
        ? changeBtns[changeBtns.length - 1].props.style({ pressed: false })
        : changeBtns[changeBtns.length - 1].props.style;
    const flatBtnStyle = Object.assign(
      {},
      ...(Array.isArray(rawBtnStyle) ? rawBtnStyle.filter(Boolean) : [rawBtnStyle])
    );
    expect(flatBtnStyle.backgroundColor).toBe("#fff7df");

    act(() => {
      changeBtns[changeBtns.length - 1].props.onPress();
    });

    expect(mockCurrentAuth.setSelectedUniversity).toHaveBeenCalledWith(null);
    const afterChangeText = collectAllText(tree!);
    expect(afterChangeText).toContain("¿Dónde vas a estudiar?");
    expect(afterChangeText).not.toContain(
      "Usar mi ubicación para ver universidades cercanas"
    );
    expect(afterChangeText).not.toContain("Buscar con IA sin elegir campus");

    // El chip IA integrado funciona también en modo invitado
    const aiToggleBtn = tree!.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.props?.accessibilityLabel === "Activar búsqueda con IA"
    );
    expect(aiToggleBtn.length).toBeGreaterThan(0);
    act(() => {
      aiToggleBtn[0].props.onPress();
    });
    expect(
      tree!.root.findAll(
        (n) => n.props?.placeholder === "Ej. cuarto cerca, máx $4,000..."
      ).length
    ).toBeGreaterThan(0);

    const backToUniBtn = tree!.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.props?.accessibilityLabel === "Volver a búsqueda de universidades"
    );
    expect(backToUniBtn.length).toBeGreaterThan(0);
    act(() => {
      backToUniBtn[0].props.onPress();
    });
    expect(
      tree!.root.findAll(
        (n) =>
          n.props?.placeholder ===
          "Busca tu universidad por siglas, nombre o ciudad..."
      ).length
    ).toBeGreaterThan(0);
  });

  test("FirstEntryScreen en modo invitado limpia selectedUniversity al tocar Inicio", () => {
    const navigation = createMockNavigation<"GuestExplore">();
    const route = createMockRoute("GuestExplore", undefined);

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<FirstEntryScreen navigation={navigation} route={route} />);
    });

    const backBtns = tree!.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.props?.accessibilityLabel === "Volver a bienvenida"
    );
    expect(backBtns.length).toBeGreaterThan(0);

    act(() => {
      backBtns[0].props.onPress();
    });

    expect(mockCurrentAuth.setSelectedUniversity).toHaveBeenCalledWith(null);
    expect(navigation.navigate).toHaveBeenCalledWith("Welcome");
  });

  test("FirstEntryScreen en modo invitado oculta tabBar, muestra barra superior de acceso y guarda intención al abrir detalle o favorito", () => {
    const navigation = createMockNavigation<"GuestExplore">();
    const route = createMockRoute("GuestExplore", undefined);

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<FirstEntryScreen navigation={navigation} route={route} />);
    });

    const text = collectAllText(tree!);
    expect(text).toContain("Iniciar sesión");
    expect(text).toContain("Inicio");

    // No debe existir el menú inferior tablist en modo invitado
    const tabLists = tree!.root.findAll((n) => n.props?.accessibilityRole === "tablist");
    expect(tabLists).toHaveLength(0);

    // Cambiar a vista Lista para interactuar con las tarjetas públicas
    const listToggle = tree!.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => {
          const ch = c.props?.children;
          const str = Array.isArray(ch) ? ch.join("") : typeof ch === "string" ? ch : "";
          return str.includes("en lista");
        }).length > 0
    );
    expect(listToggle.length).toBeGreaterThan(0);
    act(() => {
      listToggle[listToggle.length - 1].props.onPress();
    });

    const targetListing = mockAppDataValue.listings[0];

    // Tocar corazón de favorito redirige a Login con intención "favorite"
    const favButtons = tree!.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        typeof n.props?.accessibilityLabel === "string" &&
        n.props.accessibilityLabel.includes("favoritos")
    );
    expect(favButtons.length).toBeGreaterThan(0);
    act(() => {
      favButtons[0].props.onPress();
    });

    expect(sessionStorage.getPendingGuestIntent()).toEqual({
      action: "favorite",
      unitId: targetListing.id,
      universityId: mockAuthValue.selectedUniversity.id,
      universityName: mockAuthValue.selectedUniversity.nombre,
    });
    expect(navigation.navigate).toHaveBeenCalledWith("Login", {
      guestIntent: "favorite",
    });

    // Tocar tarjeta de alojamiento redirige a Login con intención "detail"
    const cardButtons = tree!.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => c.props?.children === targetListing.name).length > 0
    );
    expect(cardButtons.length).toBeGreaterThan(0);
    act(() => {
      cardButtons[cardButtons.length - 1].props.onPress();
    });

    expect(sessionStorage.getPendingGuestIntent()).toEqual({
      action: "detail",
      unitId: targetListing.id,
      universityId: mockAuthValue.selectedUniversity.id,
      universityName: mockAuthValue.selectedUniversity.nombre,
    });
    expect(navigation.navigate).toHaveBeenCalledWith("Login", {
      guestIntent: "detail",
    });
  });

  test("LoginScreen y RegisterScreen muestran avisos contextuales, conservan intención tras ConfirmEmail y ofrecen 'Seguir explorando sin cuenta'", () => {
    const navigation = createMockNavigation<"Login">();

    // Simulando regreso desde ConfirmEmailScreen sin guestIntent en route.params pero con intención en sessionStorage
    sessionStorage.setPendingGuestIntent({
      action: "detail",
      unitId: "unit-from-register",
      universityName: "UTTT",
    });

    let registerTree: renderer.ReactTestRenderer | null = null;
    act(() => {
      registerTree = renderer.create(
        <RegisterScreen
          navigation={createMockNavigation<"Register">()}
          route={createMockRoute("Register", undefined)}
        />
      );
    });
    expect(collectAllText(registerTree!)).toContain(
      "Al crear, confirmar tu correo e iniciar sesión te llevaremos directo al alojamiento que estabas viendo."
    );

    let afterConfirmTree: renderer.ReactTestRenderer | null = null;
    act(() => {
      afterConfirmTree = renderer.create(
        <LoginScreen
          navigation={navigation}
          route={createMockRoute("Login", {
            prefillEmail: "nuevo@alumno.mx",
            confirmedMessage: "¡Correo confirmado con éxito!",
          })}
        />
      );
    });
    const loginText = collectAllText(afterConfirmTree!);
    expect(loginText).toContain("¡Correo confirmado con éxito!");
    expect(loginText).toContain(
      "Inicia sesión o crea tu cuenta para ver los detalles del alojamiento. Te llevaremos directo a él."
    );
    expect(loginText).toContain("Seguir explorando sin cuenta");

    // Pulsar 'Seguir explorando sin cuenta' limpia la intención y abre GuestExplore
    const keepExploringBtns = afterConfirmTree!.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => c.props?.children === "Seguir explorando sin cuenta").length > 0
    );
    expect(keepExploringBtns.length).toBeGreaterThan(0);
    act(() => {
      keepExploringBtns[keepExploringBtns.length - 1].props.onPress();
    });

    expect(sessionStorage.getPendingGuestIntent()).toBeNull();
    expect(navigation.navigate).toHaveBeenCalledWith("GuestExplore");
  });

  test("FirstEntryScreen al iniciar sesión consume intención 'favorite' con ensureFavorite idempotente y ListingDetail muestra el aviso", () => {
    mockCurrentAuth = {
      ...mockAuthValue,
      status: "ConSesion",
    };
    sessionStorage.setPendingGuestIntent({
      action: "favorite",
      unitId: "unit-resume-123",
      universityName: "Universidad Tecnológica de Tula-Tepeji",
    });

    const navigation = createMockNavigation<"FirstEntry">();
    const route = createMockRoute("FirstEntry", undefined);

    act(() => {
      renderer.create(<FirstEntryScreen navigation={navigation} route={route} />);
    });

    expect(sessionStorage.getPendingGuestIntent()).toBeNull();
    expect(mockEnsureFavorite).toHaveBeenCalledWith("unit-resume-123");
    expect(navigation.navigate).toHaveBeenCalledWith("ListingDetail", {
      unitId: "unit-resume-123",
      universityName: "Universidad Tecnológica de Tula-Tepeji",
      initialNotice: "Alojamiento guardado en favoritos",
    });

    // ListingDetailScreen renderiza el aviso inicial al aterrizar desde la reanudación
    let detailTree: renderer.ReactTestRenderer | null = null;
    act(() => {
      detailTree = renderer.create(
        <ListingDetailScreen
          navigation={createMockNavigation<"ListingDetail">()}
          route={createMockRoute("ListingDetail", {
            unitId: mockAppDataValue.listings[0].id,
            universityName: "Universidad Tecnológica de Tula-Tepeji",
            initialNotice: "Alojamiento guardado en favoritos",
          })}
        />
      );
    });
    expect(collectAllText(detailTree!)).toContain("Alojamiento guardado en favoritos");
  });

  test("FirstEntryScreen limpia la intención pendiente sin abrir detalle si quien inicia sesión es Administrador", () => {
    // JWT base64url con payload {"role":"Admin"}
    sessionStorage.setAccessToken("eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiQWRtaW4ifQ.sig");
    mockCurrentAuth = {
      ...mockAuthValue,
      status: "ConSesion",
    };
    sessionStorage.setPendingGuestIntent({
      action: "detail",
      unitId: "unit-resume-admin",
    });

    const navigation = createMockNavigation<"FirstEntry">();
    const route = createMockRoute("FirstEntry", undefined);

    act(() => {
      renderer.create(<FirstEntryScreen navigation={navigation} route={route} />);
    });

    expect(sessionStorage.getPendingGuestIntent()).toBeNull();
    expect(navigation.navigate).not.toHaveBeenCalledWith(
      "ListingDetail",
      expect.anything()
    );
  });

  test("FirstEntryScreen en ConSesion persiste limpieza explícita tras pulsar Cambiar y no re-hidrata profile.universidadActual al re-montar hasta elegir una nueva", async () => {
    const email = "persist@uttt.edu.mx";
    const mockSetUni = jest.fn();
    mockCurrentAuth = {
      ...mockAuthValue,
      status: "ConSesion",
      userEmail: email,
      selectedUniversity: mockAuthValue.selectedUniversity,
      setSelectedUniversity: mockSetUni,
    };
    mockCurrentProfile = {
      ...mockProfile,
      correo: email,
      universidadActual: {
        id: "550e8400-e29b-41d4-a716-446655440000",
        nombreYCampus: "UTTT · Tula de Allende",
      },
    };
    await sessionStorage.setSelectedUniversity(null, email);

    let firstTree!: renderer.ReactTestRenderer;
    await act(async () => {
      firstTree = renderer.create(
        <FirstEntryScreen
          navigation={createMockNavigation<"FirstEntry">()}
          route={createMockRoute("FirstEntry", undefined)}
        />
      );
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    const changeBtns = firstTree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => c.props?.children === "Cambiar").length > 0
    );
    expect(changeBtns.length).toBeGreaterThan(0);

    await act(async () => {
      changeBtns[changeBtns.length - 1].props.onPress();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    expect(mockSetUni).toHaveBeenCalledWith(null);
    expect(await sessionStorage.isUniversityClearedByUser(email)).toBe(true);
    act(() => {
      firstTree.unmount();
    });

    // Simular re-montaje sin universidad seleccionada aunque profile.universidadActual siga poblado
    mockSetUni.mockClear();
    mockCurrentAuth = {
      ...mockCurrentAuth,
      selectedUniversity: null,
    };

    let remountTree!: renderer.ReactTestRenderer;
    await act(async () => {
      remountTree = renderer.create(
        <FirstEntryScreen
          navigation={createMockNavigation<"FirstEntry">()}
          route={createMockRoute("FirstEntry", undefined)}
        />
      );
      await new Promise((resolve) => setTimeout(resolve, 30));
    });

    expect(mockSetUni).not.toHaveBeenCalled();
    expect(collectAllText(remountTree)).toContain("¿Dónde vas a estudiar?");

    // Al elegir activamente BUAP se limpia el centinela y guarda la nueva universidad
    const buapOption = remountTree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => c.props?.children === "BUAP").length > 0
    );
    expect(buapOption.length).toBeGreaterThan(0);
    await act(async () => {
      buapOption[0].props.onPress();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    expect(await sessionStorage.isUniversityClearedByUser(email)).toBe(false);
    expect(mockSetUni).toHaveBeenCalledWith(
      expect.objectContaining({ siglas: "BUAP" })
    );

    act(() => {
      remountTree.unmount();
    });
  });

  test("Explorar con universidad seleccionada muestra un único buscador IA, sincroniza Mapa/Lista en 0 resultados y limpia con 'Ver opciones disponibles'", async () => {
    mockCurrentAuth = {
      ...mockAuthValue,
      status: "ConSesion",
      userEmail: "est@uttt.edu.mx",
      selectedUniversity: mockAuthValue.selectedUniversity,
    };

    const aiSpy = jest.spyOn(authApi, "buscarConIa").mockResolvedValueOnce({
      resumen: "Sin coincidencias",
      filtrosAplicados: {
        universidadId: mockAuthValue.selectedUniversity.id,
        universidadNombre: "UTTT",
        distanciaMaxKm: null,
        precioMaxMxn: null,
        soloIndividual: null,
        paraQuien: null,
      },
      resultados: [],
      total: 0,
    });

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <FirstEntryScreen
          navigation={createMockNavigation<"FirstEntry">()}
          route={createMockRoute("FirstEntry", undefined)}
        />
      );
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    // Oculta el buscador redundante de universidad cuando ya hay campus elegido
    expect(
      tree.root.findAll(
        (n) =>
          n.props?.placeholder ===
          "Busca tu universidad por siglas, nombre o ciudad..."
      )
    ).toHaveLength(0);

    const aiInput = tree.root.find(
      (n) =>
        n.props?.placeholder ===
        "Busca con IA: ej. cuarto cerca, máx $4,000..."
    );
    act(() => {
      aiInput.props.onChangeText("solo hombres");
    });

    const searchAiBtn = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.props?.accessibilityLabel === "Buscar con IA"
    );
    expect(searchAiBtn.length).toBeGreaterThan(0);

    await act(async () => {
      await searchAiBtn[0].props.onPress();
    });

    expect(aiSpy).toHaveBeenCalledTimes(1);

    const afterFallbackText = collectAllText(tree);
    expect(afterFallbackText).not.toContain("Lista (0)");
    expect(afterFallbackText).toContain("Opciones más parecidas");
    expect(afterFallbackText).toContain("Sin coincidencias exactas.");
    expect(afterFallbackText).toContain("Ver opciones disponibles");

    // En modo mapa tras fallback IA se muestran pines con precio y distancia real (ej. $2,400 · 0.3 km)
    const mapTab = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => c.props?.children === "Mapa").length > 0
    );
    act(() => {
      mapTab[mapTab.length - 1].props.onPress();
    });
    const mapPinsAfterFallback = tree.root.findAll(
      (n) =>
        typeof n.props?.children === "string" &&
        /^\$\d[\d,]* · \d+(\.\d+)? km$/.test(n.props.children)
    );
    expect(mapPinsAfterFallback.length).toBeGreaterThan(0);

    // Tocar "Ver opciones disponibles" restaura el catálogo
    const restoreBtn = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => c.props?.children === "Ver opciones disponibles")
          .length > 0
    );
    expect(restoreBtn.length).toBeGreaterThan(0);
    act(() => {
      restoreBtn[restoreBtn.length - 1].props.onPress();
    });

    expect(collectAllText(tree)).not.toContain("Opciones más parecidas");

    aiSpy.mockRestore();
    act(() => {
      tree.unmount();
    });
  });

  test("Cambiar de pestaña tras pulsar Cambiar NO autoselecciona UTTT y muestra ¿Dónde vas a estudiar? al volver a Explorar", async () => {
    const mockSetUni = jest.fn();
    await sessionStorage.markUniversityClearedByUser("est-tab@uttt.edu.mx");
    mockCurrentAuth = {
      ...mockAuthValue,
      status: "ConSesion",
      userEmail: "est-tab@uttt.edu.mx",
      selectedUniversity: null,
      setSelectedUniversity: mockSetUni,
    };

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <FirstEntryScreen
          navigation={createMockNavigation<"FirstEntry">()}
          route={createMockRoute("FirstEntry", undefined)}
        />
      );
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    expect(collectAllText(tree)).toContain("¿Dónde vas a estudiar?");

    const perfilTab = tree.root.findAll(
      (n) =>
        n.props?.accessibilityRole === "tab" &&
        n.findAll((c) => c.props?.children === "Perfil").length > 0
    );
    expect(perfilTab.length).toBeGreaterThan(0);
    act(() => {
      perfilTab[0].props.onPress();
    });

    expect(mockSetUni).not.toHaveBeenCalled();

    const explorarTab = tree.root.findAll(
      (n) =>
        n.props?.accessibilityRole === "tab" &&
        n.findAll((c) => c.props?.children === "Explorar").length > 0
    );
    expect(explorarTab.length).toBeGreaterThan(0);
    act(() => {
      explorarTab[0].props.onPress();
    });

    expect(mockSetUni).not.toHaveBeenCalled();
    expect(collectAllText(tree)).toContain("¿Dónde vas a estudiar?");

    act(() => {
      tree.unmount();
    });
  });

  test("Al tocar Cambiar aparece 'Volver a [SIGLAS]' para restaurar y 'Buscar con IA sin elegir campus' selecciona el campus inferido", async () => {
    const mockSetUni = jest.fn();
    mockCurrentAuth = {
      ...mockAuthValue,
      status: "ConSesion",
      userEmail: "est-restore@uttt.edu.mx",
      selectedUniversity: mockAuthValue.selectedUniversity,
      setSelectedUniversity: mockSetUni,
    };

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <FirstEntryScreen
          navigation={createMockNavigation<"FirstEntry">()}
          route={createMockRoute("FirstEntry", undefined)}
        />
      );
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    const changeBtns = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => c.props?.children === "Cambiar").length > 0
    );
    act(() => {
      changeBtns[changeBtns.length - 1].props.onPress();
    });

    const restorePrevBtn = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.props?.accessibilityLabel ===
          `Volver a ${mockAuthValue.selectedUniversity.siglas}`
    );
    expect(restorePrevBtn.length).toBeGreaterThan(0);

    // 1. Restaurar la universidad previa con Volver a [SIGLAS]
    mockSetUni.mockClear();
    act(() => {
      restorePrevBtn[0].props.onPress();
    });
    expect(mockSetUni).toHaveBeenCalledWith(mockAuthValue.selectedUniversity);

    // 2. Tocar Cambiar de nuevo y probar acceso compacto de búsqueda IA sin elegir campus
    const changeAgainBtns = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => c.props?.children === "Cambiar").length > 0
    );
    act(() => {
      changeAgainBtns[changeAgainBtns.length - 1].props.onPress();
    });

    const openNoCampusAiBtn = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.props?.accessibilityLabel === "Activar búsqueda con IA"
    );
    expect(openNoCampusAiBtn.length).toBeGreaterThan(0);
    act(() => {
      openNoCampusAiBtn[0].props.onPress();
    });

    const aiSpy = jest.spyOn(authApi, "buscarConIa").mockResolvedValueOnce({
      resumen: "1 cuarto cerca de BUAP",
      filtrosAplicados: {
        universidadId: mockAppDataValue.universities[1].id,
        universidadNombre: "BUAP",
        distanciaMaxKm: 2,
        precioMaxMxn: 4000,
        soloIndividual: true,
        paraQuien: null,
      },
      resultados: [],
      total: 0,
    });

    const aiInput = tree.root.find(
      (n) => n.props?.placeholder === "Ej. cuarto cerca, máx $4,000..."
    );
    act(() => {
      aiInput.props.onChangeText("cuarto cerca de BUAP");
    });

    const searchAiBtn = tree.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.props?.accessibilityLabel === "Buscar con IA"
    );
    await act(async () => {
      await searchAiBtn[0].props.onPress();
    });

    expect(aiSpy).toHaveBeenCalledWith({
      consulta: "cuarto cerca de BUAP",
      universidadId: null,
      page: 1,
      pageSize: 10,
    });
    expect(mockSetUni).toHaveBeenCalledWith(
      expect.objectContaining({ id: mockAppDataValue.universities[1].id })
    );

    aiSpy.mockRestore();
    act(() => {
      tree.unmount();
    });
  });

  test("rankPartialAiMatches prioriza opciones disponibles que cumplen la mayoría de criterios ante 0 resultados exactos", () => {
    const base = mockAppDataValue.listings[0];
    const sampleListings = [
      {
        ...base,
        id: "u-ocupada",
        title: "Departamento Mixto Económico",
        price: 1800,
        gender: "Mixto" as const,
        status: "Ocupada" as const,
      },
      {
        ...base,
        id: "u-solo-mujeres",
        title: "Habitación Individual",
        price: 2500,
        gender: "Solo mujeres" as const,
        status: "Disponible" as const,
      },
      {
        ...base,
        id: "u-depto-mixto",
        title: "Departamento Completo",
        price: 3200,
        gender: "Mixto" as const,
        status: "Disponible" as const,
      },
    ];

    const ranked = rankPartialAiMatches(
      sampleListings,
      {
        universidadId: mockAuthValue.selectedUniversity.id,
        universidadNombre: "UTTT",
        distanciaMaxKm: null,
        precioMaxMxn: 2000,
        soloIndividual: null,
        paraQuien: "Mixto",
      },
      "bueco departamentos de menos de 2000 y mixto"
    );

    expect(ranked.map((r) => r.id)).toEqual(["u-depto-mixto", "u-solo-mujeres"]);
  });

  test("rankPartialAiMatches cubre amenidades, mascotas/reglas, rangos, acentos y errores de escritura", () => {
    const base = mockAppDataValue.listings[0];
    const catalog = [
      {
        ...base,
        id: "u-no-pets",
        title: "Cuarto Económico",
        price: 2200,
        km: 2.4,
        gender: "Solo mujeres" as const,
        rules: "No se aceptan mascotas. Silencio después de las 10pm.",
        services: [{ name: "Agua", included: false, amount: "$150" }],
        status: "Disponible" as const,
      },
      {
        ...base,
        id: "u-pets-wifi",
        title: "Departamento Amueblado",
        price: 3400,
        km: 0.7,
        gender: "Solo mujeres" as const,
        furniture: "Amueblado",
        rules: "Se aceptan mascotas pequeñas. Visitas permitidas hasta las 9pm.",
        services: [
          { name: "Internet", included: true, amount: "Incluido" },
          { name: "CocinaEquipada", included: true, amount: "Incluido" },
          { name: "Lavadora", included: true, amount: "Incluido" },
        ],
        status: "Disponible" as const,
      },
      {
        ...base,
        id: "u-basic-hombres",
        title: "Estudio Básico",
        price: 2900,
        km: 1.8,
        gender: "Solo hombres" as const,
        rules: "Sin visitas",
        services: [{ name: "Luz", included: false, amount: "$200" }],
        status: "Disponible" as const,
      },
    ];

    // 1. Amenidades + errores de escritura + cercanía
    const byAmenities = rankPartialAiMatches(
      catalog,
      null,
      "bueco departamnto amuevlado con internett y lavadora cerca"
    );
    expect(byAmenities[0].id).toBe("u-pets-wifi");

    // 2. Reglas: mascotas (no debe premiar "No se aceptan mascotas")
    const byPets = rankPartialAiMatches(
      catalog,
      null,
      "cuarto para chicas donde acepten mascotas y visitas"
    );
    expect(byPets[0].id).toBe("u-pets-wifi");

    // 3. Presupuesto económico / barato
    const byBudget = rankPartialAiMatches(catalog, null, "algo barato para mujeres");
    expect(byBudget[0].id).toBe("u-no-pets");
  });
});

import React from "react";
import renderer, { act } from "react-test-renderer";
import { WelcomeScreen } from "../../src/screens/WelcomeScreen";
import { LoginScreen } from "../../src/screens/LoginScreen";
import { RegisterScreen } from "../../src/screens/RegisterScreen";
import { FirstEntryScreen } from "../../src/screens/FirstEntryScreens";
import { ListingDetailScreen } from "../../src/screens/ListingDetailScreens";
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

    let tree: renderer.ReactTestRenderer | null = null;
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

  test("FirstEntryScreen en arranque en frío sin universidad previa abre directo el mapa y permite usar 'Cambiar'", () => {
    mockCurrentAuth = {
      ...mockCurrentAuth,
      selectedUniversity: null,
    };

    const navigation = createMockNavigation<"GuestExplore">();
    const route = createMockRoute("GuestExplore", undefined);

    let tree: renderer.ReactTestRenderer | null = null;
    act(() => {
      tree = renderer.create(<FirstEntryScreen navigation={navigation} route={route} />);
    });

    const text = collectAllText(tree!);
    expect(text).toContain("CERCA DE TU CAMPUS");
    expect(text).toContain("Iniciar sesión");
    expect(text).not.toContain("¿Dónde vas a estudiar?");
    expect(mockCurrentAuth.setSelectedUniversity).toHaveBeenCalled();

    // Tocar 'Cambiar' abre el selector de universidad y permite volver al mapa
    const changeBtns = tree!.root.findAll(
      (n) =>
        typeof n.props?.onPress === "function" &&
        n.findAll((c) => c.props?.children === "Cambiar").length > 0
    );
    expect(changeBtns.length).toBeGreaterThan(0);
    act(() => {
      changeBtns[changeBtns.length - 1].props.onPress();
    });

    expect(collectAllText(tree!)).toContain("¿Dónde vas a estudiar?");
  });

  test("FirstEntryScreen en modo invitado oculta tabBar, muestra barra superior de acceso y guarda intención al abrir detalle o favorito", () => {
    const navigation = createMockNavigation<"GuestExplore">();
    const route = createMockRoute("GuestExplore", undefined);

    let tree: renderer.ReactTestRenderer | null = null;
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
});

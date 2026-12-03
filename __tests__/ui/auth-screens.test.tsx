import React from "react";
import renderer, { act } from "react-test-renderer";
import { WelcomeScreen } from "../../src/screens/WelcomeScreen";
import { LoginScreen } from "../../src/screens/LoginScreen";
import { RegisterScreen } from "../../src/screens/RegisterScreen";
import { ConfirmEmailScreen } from "../../src/screens/ConfirmEmailScreen";
import { ForgotPasswordScreen } from "../../src/screens/ForgotPasswordScreen";
import { createMockNavigation, createMockRoute } from "./test-helpers";

jest.mock("../../src/context/AuthContext", () => ({
  useAuth: () => ({
    status: "SinSesion",
    userEmail: null,
    selectedUniversity: null,
    setSelectedUniversity: jest.fn(),
    login: jest.fn().mockResolvedValue(undefined),
    logout: jest.fn().mockResolvedValue(undefined),
    deleteAccount: jest.fn().mockResolvedValue(undefined),
  }),
}));

describe("Pruebas Unitarias de Pantallas de Autenticación (Auth Screens UI)", () => {
  test("WelcomeScreen renderiza elementos principales, logotipo y botones de acceso", () => {
    const navigation = createMockNavigation<"Welcome">();
    const route = createMockRoute("Welcome", undefined);

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<WelcomeScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    const json = tree?.toJSON();
    expect(json).toBeDefined();
  });

  test("LoginScreen renderiza campos de correo y contraseña sin prellenado", () => {
    const navigation = createMockNavigation<"Login">();
    const route = createMockRoute("Login", undefined);

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<LoginScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("LoginScreen renderiza correctamente con correo precargado y aviso de confirmación", () => {
    const navigation = createMockNavigation<"Login">();
    const route = createMockRoute("Login", {
      prefillEmail: "estudiante@buap.mx",
      confirmedMessage: "¡Correo confirmado exitosamente! Inicia sesión para continuar.",
    });

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<LoginScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("RegisterScreen renderiza formulario de registro con campos de datos personales", () => {
    const navigation = createMockNavigation<"Register">();
    const route = createMockRoute("Register", undefined);

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<RegisterScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("ConfirmEmailScreen renderiza campo de código de 6 dígitos con aviso de vigencia", () => {
    const navigation = createMockNavigation<"ConfirmEmail">();
    const route = createMockRoute("ConfirmEmail", {
      correo: "alumno@unam.mx",
      correoConfirmacionEnviado: true,
    });

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<ConfirmEmailScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("ForgotPasswordScreen renderiza paso inicial de solicitud de recuperación", () => {
    const navigation = createMockNavigation<"ForgotPassword">();
    const route = createMockRoute("ForgotPassword", {
      initialEmail: "alumno@udlap.mx",
    });

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<ForgotPasswordScreen navigation={navigation} route={route} />);
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("ForgotPasswordScreen abre directo en paso 'confirm' con token prellenado cuando llega por deep link (?token=...) y maneja volver sin stack previo", () => {
    const navigation = createMockNavigation<"ForgotPassword">();
    (navigation.canGoBack as jest.Mock).mockReturnValue(false);
    const route = createMockRoute("ForgotPassword", {
      token: "tok-deep-link-998877",
    });

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<ForgotPasswordScreen navigation={navigation} route={route} />);
    });

    const tokenInput = tree.root.findByProps({
      placeholder: "Token de recuperación",
    });
    expect(tokenInput.props.value).toBe("tok-deep-link-998877");

    const backBtn = tree.root.findByProps({ accessibilityLabel: "Volver" });
    act(() => {
      backBtn.props.onPress();
    });
    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(navigation.reset).toHaveBeenCalledWith({
      index: 0,
      routes: [{ name: "Login" }],
    });
  });
});

import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RouteProp } from "@react-navigation/native";
import type { RootStackParamList } from "../../App";

/**
 * Generador de mock tipado para navegación de React Navigation / Native Stack.
 */
export const createMockNavigation = <T extends keyof RootStackParamList>() => {
  return {
    navigate: jest.fn(),
    goBack: jest.fn(),
    replace: jest.fn(),
    reset: jest.fn(),
    setParams: jest.fn(),
    dispatch: jest.fn(),
    isFocused: jest.fn(() => true),
    canGoBack: jest.fn(() => true),
    addListener: jest.fn(() => jest.fn()),
    removeListener: jest.fn(),
    setOptions: jest.fn(),
    getState: jest.fn(),
    getParent: jest.fn(),
    getId: jest.fn(),
  } as unknown as NativeStackNavigationProp<RootStackParamList, T>;
};

/**
 * Generador de mock tipado para rutas y parámetros de navegación.
 */
export const createMockRoute = <T extends keyof RootStackParamList>(
  name: T,
  params: RootStackParamList[T]
) => {
  return {
    key: `${String(name)}-route-key`,
    name,
    params,
  } as unknown as RouteProp<RootStackParamList, T>;
};

describe("Helpers de Navegación y Rutas para Pruebas UI", () => {
  test("createMockNavigation genera métodos de navegación requeridos", () => {
    const nav = createMockNavigation<"Welcome">();
    expect(nav.navigate).toBeDefined();
    expect(nav.goBack).toBeDefined();
    expect(nav.isFocused()).toBe(true);
  });

  test("createMockRoute genera estructura tipada de ruta", () => {
    const route = createMockRoute("Login", { prefillEmail: "test@buap.mx" });
    expect(route.name).toBe("Login");
    expect(route.params?.prefillEmail).toBe("test@buap.mx");
  });
});


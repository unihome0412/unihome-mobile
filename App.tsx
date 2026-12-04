import React, { useEffect, useRef } from "react";
import { ActivityIndicator, StatusBar, StyleSheet, Text, View } from "react-native";
import {
  createNavigationContainerRef,
  LinkingOptions,
  NavigationContainer,
} from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import * as Notifications from "expo-notifications";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { AppDataProvider } from "./src/context/AppDataContext";
import { AuthProvider, useAuth } from "./src/context/AuthContext";
import {
  configureForegroundPushBehavior,
  parsePushNavigationTarget,
  type PushNavigationTarget,
  registerDevicePushToken,
} from "./src/services/pushNotifications";
import { WelcomeScreen } from "./src/screens/WelcomeScreen";
import { LoginScreen } from "./src/screens/LoginScreen";
import { RegisterScreen } from "./src/screens/RegisterScreen";
import { ConfirmEmailScreen } from "./src/screens/ConfirmEmailScreen";
import { ForgotPasswordScreen } from "./src/screens/ForgotPasswordScreen";
import {
  DeleteAccountScreen,
  FirstEntryScreen,
  LegalScreen,
  MyVerificationScreen,
  VisitScheduleSettingsScreen,
} from "./src/screens/FirstEntryScreens";
import {
  FavoritesScreen,
  ListingDetailScreen,
  ReportListingScreen,
  ScheduleVisitScreen,
} from "./src/screens/ListingDetailScreens";
import {
  PublishPropertyScreen,
  PublishServicesScreen,
  PublishTermsScreen,
  PublishUnitScreen,
  UnitPreviewScreen,
  VerificationUploadScreen,
} from "./src/screens/PublishFlowScreens";
import {
  AdminUniversitiesScreen,
  AdminVerificationDetailScreen,
  AdminVerificationListScreen,
  ChangePasswordScreen,
  HelpSupportScreen,
  PreferencesScreen,
} from "./src/screens/ProfileExtraScreens";
import {
  ChatThreadScreen,
  NotificationsScreen,
} from "./src/screens/ChatNotificationsScreens";
import {
  InviteTenantScreen,
  JoinUnitScreen,
  MyPropertiesScreen,
  UnitManagementScreen,
} from "./src/screens/PropertiesOccupancyScreens";
import {
  ConfigureRentScreen,
  MyRentScreen,
  RegisterPaymentScreen,
  RentControlScreen,
  RentSummaryScreen,
} from "./src/screens/RentScreens";
import {
  AdminEditUserScreen,
  AdminUsersScreen,
  CreateRepairScreen,
  LandlordPanelScreen,
  UnitRepairsScreen,
} from "./src/screens/RepairsAdminPanelScreens";
import type { AdminCuentaResponse } from "./src/services/authApi";
import { colors } from "./src/theme/tokens";

/**
 * Mapa tipado de rutas de navegación para UniHome Móvil.
 */
export type RootStackParamList = {
  Welcome: undefined;
  GuestExplore: undefined;
  Login:
    | {
        prefillEmail?: string;
        confirmedMessage?: string;
        guestIntent?: "detail" | "favorite";
      }
    | undefined;
  Register: undefined;
  ConfirmEmail: {
    correo: string;
    correoConfirmacionEnviado?: boolean;
  };
  ForgotPassword:
    | {
        initialEmail?: string;
        token?: string;
      }
    | undefined;
  FirstEntry:
    | {
        initialTab?: "Explorar" | "Mensajes" | "Perfil";
        initialSegment?: "chats" | "visitas";
      }
    | undefined;
  ListingDetail: {
    unitId: string;
    universityName?: string;
    initialNotice?: string;
  };
  Favorites: undefined;
  ScheduleVisit: {
    unitId: string;
    unitName: string;
    landlordName: string;
    isReschedule?: boolean;
  };
  ReportListing: {
    targetType?: string;
    targetLabel: string;
  };
  PublishTerms: undefined;
  PublishProperty: undefined;
  PublishUnit: undefined;
  PublishServices: undefined;
  VerificationUpload:
    | {
        unitId?: string;
        fromPublishFlow?: boolean;
      }
    | undefined;
  UnitPreview: {
    unitId: string;
  };
  MyVerification: undefined;
  AdminUniversities: undefined;
  AdminVerificationList: undefined;
  AdminVerificationDetail: {
    expedienteId: string;
  };
  ChangePassword: undefined;
  Preferences: undefined;
  HelpSupport: undefined;
  DeleteAccount: undefined;
  Legal: undefined;
  ChatThread: {
    conversationId: string;
    otherName?: string;
    unitTitle?: string;
    otherAccountId?: string;
    unitId?: string;
    initialDraft?: string;
  };
  VisitScheduleSettings: undefined;
  Notifications: undefined;
  MyProperties: undefined;
  UnitManagement: {
    unitId: string;
    title?: string;
  };
  InviteTenant: {
    unitId: string;
    title?: string;
  };
  JoinUnit:
    | {
        initialCode?: string;
      }
    | undefined;
  RentSummary:
    | {
        isApprovedLandlord?: boolean;
        isLinkedTenant?: boolean;
      }
    | undefined;
  MyRent: {
    unitId: string;
    periodo?: string;
    title?: string;
  };
  ConfigureRent: {
    unitId: string;
    periodo?: string;
    title?: string;
  };
  RentControl: {
    unitId: string;
    periodo?: string;
    title?: string;
    paymentNotice?: string;
  };
  RegisterPayment: {
    unitId: string;
    periodo: string;
    tenantAccountId: string;
    tenantName?: string;
    suggestedAmount?: number;
    title?: string;
    quotaMxn?: number;
    paidMxn?: number;
    pendingMxn?: number;
    unitTotalMxn?: number;
    tenantCount?: number;
  };
  LandlordPanel: undefined;
  UnitRepairs: {
    unitId: string;
    title?: string;
    canUpdateStatus?: boolean;
  };
  CreateRepair: {
    unitId: string;
    title?: string;
  };
  AdminUsers: undefined;
  AdminEditUser: {
    account: AdminCuentaResponse;
  };
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const navigationRef = createNavigationContainerRef<RootStackParamList>();

const linking: LinkingOptions<RootStackParamList> = {
  prefixes: ["unihome://"],
  config: {
    screens: {
      ForgotPassword: "restablecer",
    },
  },
};

configureForegroundPushBehavior();

function navigateToPushTarget(target: PushNavigationTarget): void {
  if (!navigationRef.isReady()) {
    return;
  }
  switch (target.screen) {
    case "ChatThread":
      navigationRef.navigate("ChatThread", target.params);
      return;
    case "FirstEntry":
      navigationRef.navigate("FirstEntry", target.params);
      return;
    case "UnitRepairs":
      navigationRef.navigate("UnitRepairs", target.params);
      return;
    case "RentControl":
      navigationRef.navigate("RentControl", target.params);
      return;
    case "MyRent":
      navigationRef.navigate("MyRent", target.params);
      return;
    case "AdminVerificationList":
      navigationRef.navigate("AdminVerificationList");
      return;
    case "AdminVerificationDetail":
      navigationRef.navigate("AdminVerificationDetail", target.params);
      return;
    case "MyVerification":
      navigationRef.navigate("MyVerification");
      return;
    case "ListingDetail":
      navigationRef.navigate("ListingDetail", target.params);
      return;
    default:
      navigationRef.navigate("Notifications");
  }
}

const AppNavigator: React.FC = () => {
  const { status } = useAuth();
  const isAuthenticated = status === "ConSesion" || status === "Renovando";
  const pendingPushTargetRef = useRef<PushNavigationTarget | null>(null);

  useEffect(() => {
    if (status !== "ConSesion" || process.env.NODE_ENV === "test") {
      return;
    }
    void registerDevicePushToken();
  }, [status]);

  useEffect(() => {
    if (!isAuthenticated || process.env.NODE_ENV === "test") {
      return;
    }

    if (pendingPushTargetRef.current && navigationRef.isReady()) {
      const queued = pendingPushTargetRef.current;
      pendingPushTargetRef.current = null;
      navigateToPushTarget(queued);
    } else if (typeof Notifications.getLastNotificationResponseAsync === "function") {
      void Notifications.getLastNotificationResponseAsync()
        .then((response) => {
          const data = response?.notification.request.content.data as
            | Record<string, unknown>
            | undefined;
          if (!data || Object.keys(data).length === 0) return;
          navigateToPushTarget(parsePushNavigationTarget(data));
        })
        .catch(() => {});
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (process.env.NODE_ENV === "test") {
      return;
    }
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as
        | Record<string, unknown>
        | undefined;
      const target = parsePushNavigationTarget(data);
      if (isAuthenticated && navigationRef.isReady()) {
        navigateToPushTarget(target);
      } else {
        pendingPushTargetRef.current = target;
      }
    });
    return () => {
      sub.remove();
    };
  }, [isAuthenticated]);

  // Mientras se verifica expo-secure-store y POST /api/v1/auth/refresh al arrancar (CM-13 / SES-07)
  if (status === "Restaurando") {
    return (
      <View style={styles.splashContainer}>
        <ActivityIndicator size="large" color={colors.coral} />
        <Text style={styles.splashText}>Restaurando tu sesión segura...</Text>
      </View>
    );
  }

  return (
    <NavigationContainer ref={navigationRef} linking={linking}>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.paper },
          animation: "slide_from_right",
          animationDuration: 240,
        }}
      >
        {isAuthenticated ? (
          <>
            <Stack.Screen name="FirstEntry" component={FirstEntryScreen} />
            <Stack.Screen name="ListingDetail" component={ListingDetailScreen} />
            <Stack.Screen
              name="Favorites"
              component={FavoritesScreen}
              options={{ animation: "fade" }}
            />
            <Stack.Screen
              name="ScheduleVisit"
              component={ScheduleVisitScreen}
              options={{ animation: "fade_from_bottom" }}
            />
            <Stack.Screen
              name="ReportListing"
              component={ReportListingScreen}
              options={{ animation: "fade_from_bottom" }}
            />
            <Stack.Screen
              name="PublishTerms"
              component={PublishTermsScreen}
              options={{ animation: "fade_from_bottom" }}
            />
            <Stack.Screen name="PublishProperty" component={PublishPropertyScreen} />
            <Stack.Screen name="PublishUnit" component={PublishUnitScreen} />
            <Stack.Screen name="PublishServices" component={PublishServicesScreen} />
            <Stack.Screen name="VerificationUpload" component={VerificationUploadScreen} />
            <Stack.Screen name="UnitPreview" component={UnitPreviewScreen} />
            <Stack.Screen name="MyVerification" component={MyVerificationScreen} />
            <Stack.Screen name="AdminUniversities" component={AdminUniversitiesScreen} />
            <Stack.Screen
              name="AdminVerificationList"
              component={AdminVerificationListScreen}
            />
            <Stack.Screen
              name="AdminVerificationDetail"
              component={AdminVerificationDetailScreen}
            />
            <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
            <Stack.Screen
              name="Preferences"
              component={PreferencesScreen}
              options={{ animation: "fade" }}
            />
            <Stack.Screen
              name="HelpSupport"
              component={HelpSupportScreen}
              options={{ animation: "fade" }}
            />
            <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
            <Stack.Screen
              name="DeleteAccount"
              component={DeleteAccountScreen}
              options={{ animation: "fade_from_bottom" }}
            />
            <Stack.Screen name="ChatThread" component={ChatThreadScreen} />
            <Stack.Screen
              name="VisitScheduleSettings"
              component={VisitScheduleSettingsScreen}
            />
            <Stack.Screen
              name="Notifications"
              component={NotificationsScreen}
              options={{ animation: "fade" }}
            />
            <Stack.Screen name="MyProperties" component={MyPropertiesScreen} />
            <Stack.Screen name="UnitManagement" component={UnitManagementScreen} />
            <Stack.Screen
              name="InviteTenant"
              component={InviteTenantScreen}
              options={{ animation: "fade_from_bottom" }}
            />
            <Stack.Screen
              name="JoinUnit"
              component={JoinUnitScreen}
              options={{ animation: "fade_from_bottom" }}
            />
            <Stack.Screen name="RentSummary" component={RentSummaryScreen} />
            <Stack.Screen name="MyRent" component={MyRentScreen} />
            <Stack.Screen
              name="ConfigureRent"
              component={ConfigureRentScreen}
              options={{ animation: "fade_from_bottom" }}
            />
            <Stack.Screen name="RentControl" component={RentControlScreen} />
            <Stack.Screen
              name="RegisterPayment"
              component={RegisterPaymentScreen}
              options={{ animation: "fade_from_bottom" }}
            />
            <Stack.Screen name="LandlordPanel" component={LandlordPanelScreen} />
            <Stack.Screen name="UnitRepairs" component={UnitRepairsScreen} />
            <Stack.Screen
              name="CreateRepair"
              component={CreateRepairScreen}
              options={{ animation: "fade_from_bottom" }}
            />
            <Stack.Screen name="AdminUsers" component={AdminUsersScreen} />
            <Stack.Screen name="AdminEditUser" component={AdminEditUserScreen} />
            <Stack.Screen
              name="Legal"
              component={LegalScreen}
              options={{ presentation: "modal", animation: "fade_from_bottom" }}
            />
          </>
        ) : (
          <>
            <Stack.Screen name="Welcome" component={WelcomeScreen} />
            <Stack.Screen name="GuestExplore" component={FirstEntryScreen} />
            <Stack.Screen
              name="Login"
              component={LoginScreen}
              options={{ animation: "fade_from_bottom" }}
            />
            <Stack.Screen
              name="Register"
              component={RegisterScreen}
              options={{ animation: "fade_from_bottom" }}
            />
            <Stack.Screen name="ConfirmEmail" component={ConfirmEmailScreen} />
            <Stack.Screen
              name="ForgotPassword"
              component={ForgotPasswordScreen}
              options={{ animation: "fade_from_bottom" }}
            />
            <Stack.Screen
              name="Legal"
              component={LegalScreen}
              options={{ presentation: "modal", animation: "fade_from_bottom" }}
            />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <AppDataProvider>
          <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
            <StatusBar barStyle="dark-content" />
            <AppNavigator />
          </SafeAreaView>
        </AppDataProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.paper,
  },
  splashContainer: {
    flex: 1,
    backgroundColor: colors.warmBg,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  splashText: {
    fontSize: 13.5,
    color: colors.slate,
    fontWeight: "600",
  },
});

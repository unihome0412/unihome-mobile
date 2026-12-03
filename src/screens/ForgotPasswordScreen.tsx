import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Button, Field, Icon, inputStyle, Note, PageHeader } from "../components/ui";
import {
  evaluatePasswordRules,
  MAX_EMAIL_LENGTH,
  MAX_PASSWORD_LENGTH,
  validateStrictEmail,
} from "../data/listingsCatalog";
import { ApiError, authApi } from "../services/authApi";
import { useAuth } from "../context/AuthContext";
import { colors } from "../theme/tokens";
import { RootStackParamList } from "../../App";

type Props = NativeStackScreenProps<RootStackParamList, "ForgotPassword">;

/**
 * Pantalla de Recuperación de Contraseña (`HU-006`).
 * Conectada a:
 * - EP-M01-06: POST /api/v1/auth/recuperacion/solicitud
 * - EP-M01-07: POST /api/v1/auth/recuperacion/confirmacion
 */
export const ForgotPasswordScreen: React.FC<Props> = ({ navigation, route }) => {
  const { status } = useAuth();
  const isAuthenticated = status === "ConSesion" || status === "Renovando";

  const initialToken = route.params?.token?.trim().slice(0, 128) ?? "";
  const [step, setStep] = useState<"request" | "confirm">(
    initialToken ? "confirm" : "request"
  );
  const [email, setEmail] = useState(route.params?.initialEmail ?? "");
  const [token, setToken] = useState(initialToken);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);

  const [loading, setLoading] = useState(false);
  const [serverNotice, setServerNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);

  const pwdChecks = evaluatePasswordRules(newPassword, confirmPassword);

  const handleRequestRecovery = async () => {
    setErrorMsg(null);
    setServerNotice(null);
    const cleanEmail = email.trim();
    const emailErr = validateStrictEmail(cleanEmail);
    if (emailErr) {
      setErrorMsg(emailErr);
      return;
    }

    setLoading(true);
    try {
      const res = await authApi.solicitarRecuperacionContrasena(cleanEmail);
      setServerNotice(
        res?.mensaje ||
          "Si el correo está registrado, recibirás instrucciones para restablecer tu contraseña."
      );
      setStep("confirm");
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 404) {
          setErrorMsg(
            "El servicio de recuperación por correo aún no está publicado en el servidor activo."
          );
        } else {
          setErrorMsg(err.detail);
        }
      } else {
        setErrorMsg("No pudimos comunicarnos con el servidor. Verifica tu conexión.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmRecovery = async () => {
    setErrorMsg(null);
    if (!token.trim()) {
      setErrorMsg("Ingresa el código o token que recibiste en tu correo.");
      return;
    }
    if (!pwdChecks.allPasswordRulesValid) {
      setErrorMsg(
        `La nueva contraseña debe tener entre 8 y ${MAX_PASSWORD_LENGTH} caracteres, mayúscula, minúscula, número, carácter especial y sin números consecutivos.`
      );
      return;
    }
    if (!pwdChecks.matchesConfirm) {
      setErrorMsg("Las contraseñas no coinciden.");
      return;
    }

    setLoading(true);
    try {
      await authApi.confirmarRecuperacionContrasena({
        token: token.trim(),
        nuevaContrasena: newPassword,
      });
      setCompleted(true);
      if (!isAuthenticated) {
        navigation.navigate("Login", {
          prefillEmail: email.trim(),
          confirmedMessage:
            "Contraseña restablecida. Inicia sesión con tu nueva contraseña.",
        });
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 400) {
          setErrorMsg(
            err.getFieldError("token") ||
              err.getFieldError("nuevaContrasena") ||
              err.detail ||
              "El código o enlace de recuperación no es válido."
          );
        } else if (err.status === 410) {
          setErrorMsg(
            err.detail || "El código o enlace de recuperación venció. Solicita uno nuevo."
          );
        } else if (err.status === 404) {
          setErrorMsg(
            "La confirmación de recuperación aún no está disponible en el servidor activo."
          );
        } else {
          setErrorMsg(err.detail);
        }
      } else {
        setErrorMsg("Sin conexión con el servidor. Inténtalo de nuevo.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSafeBack = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    navigation.reset({
      index: 0,
      routes: [{ name: isAuthenticated ? "FirstEntry" : "Login" }],
    });
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <PageHeader
          title="Recupera tu contraseña"
          subtitle="Solicita un código de recuperación y define tu nueva contraseña."
          onBack={handleSafeBack}
        />

        <View style={styles.body}>
          {serverNotice ? (
            <View style={styles.noticeWrap}>
              <Note tone="mint" title="Instrucciones enviadas">
                {serverNotice}
              </Note>
            </View>
          ) : null}

          {errorMsg ? (
            <View style={styles.noticeWrap}>
              <Note tone="danger" title="No pudimos completar la acción">
                {errorMsg}
              </Note>
            </View>
          ) : null}

          {completed ? (
            <View style={styles.completedCard}>
              <Note tone="mint" title="Contraseña actualizada">
                Tu contraseña se restableció correctamente. Todas tus sesiones anteriores fueron cerradas por seguridad.
              </Note>
              <View style={{ marginTop: 14 }}>
                <Button onPress={handleSafeBack}>Volver</Button>
              </View>
            </View>
          ) : step === "request" ? (
            <>
              <Field label="Correo electrónico" hint={`Máximo ${MAX_EMAIL_LENGTH} caracteres`}>
                <TextInput
                  style={inputStyle(false)}
                  placeholder="tu.correo@ejemplo.mx"
                  placeholderTextColor="#94a3b8"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  maxLength={MAX_EMAIL_LENGTH}
                  value={email}
                  onChangeText={(v) => {
                    setEmail(v.slice(0, MAX_EMAIL_LENGTH));
                    setErrorMsg(null);
                  }}
                />
              </Field>

              <Button onPress={handleRequestRecovery} loading={loading}>
                Enviar instrucciones
              </Button>

              <TouchableOpacity
                onPress={() => {
                  setErrorMsg(null);
                  setStep("confirm");
                }}
                style={styles.switchStepLink}
              >
                <Text style={styles.switchStepText}>Ya tengo un código de recuperación</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Field
                label="Código o token de recuperación"
                hint="Pega el token enviado a tu correo electrónico (máx. 128 caracteres)."
              >
                <TextInput
                  style={inputStyle(false)}
                  placeholder="Token de recuperación"
                  placeholderTextColor="#94a3b8"
                  autoCapitalize="none"
                  autoCorrect={false}
                  maxLength={128}
                  value={token}
                  onChangeText={(v) => {
                    setToken(v.slice(0, 128));
                    setErrorMsg(null);
                  }}
                />
              </Field>

              <Field
                label="Nueva contraseña"
                hint={`Entre 8 y ${MAX_PASSWORD_LENGTH} caracteres (${newPassword.length}/${MAX_PASSWORD_LENGTH})`}
              >
                <View style={styles.passwordContainer}>
                  <TextInput
                    style={[inputStyle(false), styles.passwordInput]}
                    placeholder={`Entre 8 y ${MAX_PASSWORD_LENGTH} caracteres`}
                    placeholderTextColor="#94a3b8"
                    secureTextEntry={!showNewPwd}
                    autoCapitalize="none"
                    maxLength={MAX_PASSWORD_LENGTH}
                    value={newPassword}
                    onChangeText={(v) => {
                      setNewPassword(v.slice(0, MAX_PASSWORD_LENGTH));
                      setErrorMsg(null);
                    }}
                  />
                  <TouchableOpacity
                    onPress={() => setShowNewPwd((prev) => !prev)}
                    style={styles.eyeButton}
                    accessibilityLabel={showNewPwd ? "Ocultar contraseña" : "Mostrar contraseña"}
                  >
                    <Icon
                      name={showNewPwd ? "eyeOff" : "eye"}
                      size={18}
                      color={colors.slate}
                    />
                  </TouchableOpacity>
                </View>

                <View style={styles.rulesCard}>
                  <Text style={[styles.ruleItem, pwdChecks.minLength ? styles.ruleOk : null]}>
                    {pwdChecks.minLength ? "✓" : "•"} Entre 8 y {MAX_PASSWORD_LENGTH} caracteres
                  </Text>
                  <Text style={[styles.ruleItem, pwdChecks.upperAndLower ? styles.ruleOk : null]}>
                    {pwdChecks.upperAndLower ? "✓" : "•"} Al menos una mayúscula y una minúscula
                  </Text>
                  <Text style={[styles.ruleItem, pwdChecks.hasNumber ? styles.ruleOk : null]}>
                    {pwdChecks.hasNumber ? "✓" : "•"} Al menos un número
                  </Text>
                  <Text style={[styles.ruleItem, pwdChecks.hasSpecial ? styles.ruleOk : null]}>
                    {pwdChecks.hasSpecial ? "✓" : "•"} Al menos un carácter especial (!@#$...)
                  </Text>
                  <Text style={[styles.ruleItem, pwdChecks.noConsecutiveNumbers ? styles.ruleOk : null]}>
                    {pwdChecks.noConsecutiveNumbers ? "✓" : "•"} Sin números consecutivos (ej. 123, 98)
                  </Text>
                </View>
              </Field>

              <Field label="Confirmar nueva contraseña">
                <View style={styles.passwordContainer}>
                  <TextInput
                    style={[inputStyle(false), styles.passwordInput]}
                    placeholder="Repite tu nueva contraseña"
                    placeholderTextColor="#94a3b8"
                    secureTextEntry={!showConfirmPwd}
                    autoCapitalize="none"
                    maxLength={MAX_PASSWORD_LENGTH}
                    value={confirmPassword}
                    onChangeText={(v) => {
                      setConfirmPassword(v.slice(0, MAX_PASSWORD_LENGTH));
                      setErrorMsg(null);
                    }}
                  />
                  <TouchableOpacity
                    onPress={() => setShowConfirmPwd((prev) => !prev)}
                    style={styles.eyeButton}
                    accessibilityLabel={showConfirmPwd ? "Ocultar confirmación" : "Mostrar confirmación"}
                  >
                    <Icon
                      name={showConfirmPwd ? "eyeOff" : "eye"}
                      size={18}
                      color={colors.slate}
                    />
                  </TouchableOpacity>
                </View>
                {confirmPassword.length > 0 ? (
                  <Text style={[styles.ruleItem, { marginTop: 4 }, pwdChecks.matchesConfirm ? styles.ruleOk : styles.ruleErr]}>
                    {pwdChecks.matchesConfirm ? "✓ Las contraseñas coinciden" : "✗ Las contraseñas no coinciden"}
                  </Text>
                ) : null}
              </Field>

              <Button onPress={handleConfirmRecovery} loading={loading}>
                Restablecer contraseña
              </Button>

              <TouchableOpacity
                onPress={() => {
                  setErrorMsg(null);
                  setStep("request");
                }}
                style={styles.switchStepLink}
              >
                <Text style={styles.switchStepText}>Solicitar un nuevo código</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: colors.paper,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.paper,
  },
  scrollContent: {
    paddingBottom: 32,
  },
  body: {
    paddingHorizontal: 22,
    paddingTop: 12,
  },
  noticeWrap: {
    marginBottom: 14,
  },
  completedCard: {
    marginTop: 6,
  },
  passwordContainer: {
    position: "relative",
    justifyContent: "center",
  },
  passwordInput: {
    paddingRight: 44,
  },
  eyeButton: {
    position: "absolute",
    right: 6,
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  switchStepLink: {
    marginTop: 16,
    alignItems: "center",
    paddingVertical: 8,
  },
  switchStepText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.coralDeep,
  },
  rulesCard: {
    marginBottom: 14,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.soft,
    borderWidth: 1,
    borderColor: colors.line,
    gap: 5,
  },
  ruleItem: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "600",
  },
  ruleOk: {
    color: colors.mintDark,
  },
  ruleErr: {
    color: colors.danger,
  },
});

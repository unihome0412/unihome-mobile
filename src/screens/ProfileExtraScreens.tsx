import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import {
  Button,
  Choice,
  Field,
  Icon,
  inputStyle,
  Note,
  PageHeader,
  Tag,
} from "../components/ui";
import { useAppData } from "../context/AppDataContext";
import { useAuth } from "../context/AuthContext";
import {
  evaluatePasswordRules,
  MAX_PASSWORD_LENGTH,
  sanitizePhoneMX,
} from "../data/listingsCatalog";
import {
  ApiError,
  authApi,
  type DocumentoUrlResponse,
  type EstadoExpediente,
  type ExpedienteDetalleResponse,
  type ExpedienteResumenResponse,
} from "../services/authApi";
import { colors } from "../theme/tokens";
import { RootStackParamList } from "../../App";

/**
 * Pantalla Administración de Universidades ("/universidades" en Figma/src/App.tsx líneas 5648-5710).
 * Conectada a EP-M03-02..05 (GET/POST/PUT/PATCH /api/v1/admin/universidades).
 */
type AdminUniversitiesProps = NativeStackScreenProps<
  RootStackParamList,
  "AdminUniversities"
>;

export const AdminUniversitiesScreen: React.FC<AdminUniversitiesProps> = ({
  navigation,
}) => {
  const {
    universities,
    universitiesFromServer,
    refreshAdminUniversities,
    addOrUpdateUniversity,
    toggleUniversityActive,
  } = useAppData();

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [nameInput, setNameInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    refreshAdminUniversities();
  }, [refreshAdminUniversities]);

  const startCreate = () => {
    setEditingId(undefined);
    setNameInput("");
    setFormOpen(true);
    setNotice(null);
  };

  const startEdit = (id: string, nombreYCampus: string) => {
    setEditingId(id);
    setNameInput(nombreYCampus);
    setFormOpen(true);
    setNotice(null);
  };

  const handleSave = async () => {
    const clean = nameInput.trim();
    if (!clean || clean.length < 3 || clean.length > 200) {
      setNotice("El nombre y campus debe tener entre 3 y 200 caracteres.");
      return;
    }
    setSaving(true);
    const result = await addOrUpdateUniversity(clean, editingId);
    setSaving(false);
    setNotice(result.message);
    if (result.ok) {
      setFormOpen(false);
      setEditingId(undefined);
      setNameInput("");
    }
  };

  const handleToggle = async (id: string) => {
    const result = await toggleUniversityActive(id);
    setNotice(result.message);
  };

  return (
    <View style={styles.screen}>
      <PageHeader
        title="Catálogo de universidades"
        subtitle="Administra los campus disponibles para estudiantes"
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.mb14}>
          <Note tone={universitiesFromServer ? "mint" : "gold"}>
            {universitiesFromServer
              ? "Catálogo conectado al servidor UniHome."
              : "Mostrando catálogo de referencia local mientras el servidor sincroniza el módulo de universidades."}
          </Note>
        </View>

        {notice ? (
          <View style={styles.mb14}>
            <Note tone="mint">{notice}</Note>
          </View>
        ) : null}

        {formOpen ? (
          <View style={styles.formCard}>
            <Text style={styles.cardHeading}>
              {editingId ? "Editar universidad" : "Nueva universidad"}
            </Text>
            <Field
              label="Nombre y campus"
              hint={`Ejemplo: UNAM · Campus Ciudad Universitaria (${nameInput.length}/200)`}
            >
              <TextInput
                style={inputStyle(false)}
                placeholder="Siglas · Nombre del campus"
                placeholderTextColor="#94a3b8"
                maxLength={200}
                value={nameInput}
                onChangeText={(value) => setNameInput(value.slice(0, 200))}
              />
            </Field>
            <View style={styles.formButtons}>
              <View style={styles.flex}>
                <Button
                  size="md"
                  variant="secondary"
                  onPress={() => {
                    setFormOpen(false);
                    setEditingId(undefined);
                  }}
                >
                  Cancelar
                </Button>
              </View>
              <View style={styles.flex}>
                <Button size="md" loading={saving} onPress={handleSave}>
                  Guardar
                </Button>
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.mb14}>
            <Button
              size="md"
              onPress={startCreate}
              icon={<Icon name="plus" size={16} color={colors.white} />}
            >
              Agregar universidad
            </Button>
          </View>
        )}

        <View style={styles.listStack}>
          {universities.map((uni) => (
            <View key={uni.id} style={styles.uniCard}>
              <View style={styles.uniTop}>
                <View style={styles.uniInfo}>
                  <Text style={styles.uniSiglas}>{uni.siglas}</Text>
                  <Text style={styles.uniFullName}>{uni.nombreYCampus}</Text>
                  <Text style={styles.uniCity}>{uni.ciudad}</Text>
                </View>
                <Tag tone={uni.activa ? "mint" : "slate"}>
                  {uni.activa ? "Activa" : "Inactiva"}
                </Tag>
              </View>
              <View style={styles.uniActions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => startEdit(uni.id, uni.nombreYCampus)}
                  style={styles.actionChip}
                >
                  <Text style={styles.actionChipText}>Editar</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => handleToggle(uni.id)}
                  style={[
                    styles.actionChip,
                    uni.activa ? styles.actionChipWarn : styles.actionChipMint,
                  ]}
                >
                  <Text
                    style={[
                      styles.actionChipText,
                      uni.activa
                        ? styles.actionChipWarnText
                        : styles.actionChipMintText,
                    ]}
                  >
                    {uni.activa ? "Desactivar" : "Activar"}
                  </Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
};

/**
 * Pantalla Editar Datos Personales ("/editar-perfil" en Figma/src/App.tsx líneas 5163-5215).
 */
type EditProfileProps = NativeStackScreenProps<RootStackParamList, "EditProfile">;

export const EditProfileScreen: React.FC<EditProfileProps> = ({ navigation }) => {
  const { userEmail } = useAuth();
  const { profile, phone, updateLocalProfile } = useAppData();

  const [fullName] = useState(profile?.nombreCompleto ?? "");
  const [phoneInput, setPhoneInput] = useState(phone);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSave = () => {
    setErrorMsg(null);
    const cleanPhone = sanitizePhoneMX(phoneInput);
    if (phoneInput.trim().length > 0 && cleanPhone.length !== 10) {
      setErrorMsg("Ingresa un teléfono válido de 10 dígitos o déjalo vacío.");
      return;
    }
    setErrorMsg(null);
    updateLocalProfile({
      telefono: cleanPhone,
    });
    setPhoneInput(cleanPhone);
    setSavedNotice(
      "Teléfono guardado solo en esta sesión local. El servidor aún no cuenta con edición remota de perfil, por lo que no se sincroniza con otros usuarios ni tras cerrar sesión."
    );
  };

  return (
    <View style={styles.screen}>
      <PageHeader
        title="Editar datos personales"
        subtitle="Consulta tu titularidad y teléfono de referencia local"
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.mb14}>
          <Note tone="gold" title="Datos de cuenta administrados en servidor">
            Tu nombre y correo provienen de tu registro en UniHome (el backend actual no expone edición directa de perfil ni teléfono). El teléfono que captures aquí se usa únicamente como referencia local durante esta sesión.
          </Note>
        </View>

        <Field
          label="Nombre completo"
          hint="Registrado en el servidor. Si requieres corrección, solicítala a soporte/administración."
        >
          <TextInput
            style={[inputStyle(false), styles.disabledInput]}
            value={fullName}
            editable={false}
          />
        </Field>

        <Field
          label="Correo electrónico"
          hint="El correo con el que te registraste no se modifica desde este formulario."
        >
          <TextInput
            style={[inputStyle(false), styles.disabledInput]}
            value={profile?.correo ?? userEmail ?? ""}
            editable={false}
          />
        </Field>

        <Field
          label="Teléfono de contacto (opcional)"
          hint={`10 dígitos sin espacios (${phoneInput.length}/10). Solo se comparte al confirmar una visita.`}
        >
          <TextInput
            style={inputStyle(false)}
            keyboardType="phone-pad"
            placeholder="Ej. 7731234567"
            placeholderTextColor="#94a3b8"
            maxLength={10}
            value={phoneInput}
            onChangeText={(value) => {
              setPhoneInput(sanitizePhoneMX(value));
              setErrorMsg(null);
            }}
          />
        </Field>

        {errorMsg ? (
          <View style={styles.mb14}>
            <Note tone="coral">{errorMsg}</Note>
          </View>
        ) : null}

        {savedNotice ? (
          <View style={styles.mb14}>
            <Note tone="mint">{savedNotice}</Note>
          </View>
        ) : null}

        <Button
          onPress={handleSave}
          icon={<Icon name="check" size={16} color={colors.white} />}
        >
          Guardar cambios
        </Button>
      </ScrollView>
    </View>
  );
};

/**
 * Pantalla Cambiar Contraseña ("/cambiar-contrasena" en Figma/src/App.tsx líneas 5218-5270).
 */
type ChangePasswordProps = NativeStackScreenProps<
  RootStackParamList,
  "ChangePassword"
>;

export const ChangePasswordScreen: React.FC<ChangePasswordProps> = ({
  navigation,
}) => {
  const { userEmail } = useAuth();
  const [currentPwd, setCurrentPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const pwdCheck = evaluatePasswordRules(newPwd, confirmPwd);

  const handleValidate = () => {
    setErrorMsg(null);
    setInfoMsg(null);
    if (!currentPwd) {
      setErrorMsg("Ingresa tu contraseña actual.");
      return;
    }
    if (!pwdCheck.allPasswordRulesValid) {
      setErrorMsg("La nueva contraseña debe cumplir las 5 reglas de seguridad.");
      return;
    }
    if (!pwdCheck.matchesConfirm) {
      setErrorMsg("La confirmación no coincide con la nueva contraseña.");
      return;
    }
    setInfoMsg(
      "Para completar el cambio seguro validando tu correo en el servidor, continúa desde Recuperación de contraseña."
    );
  };

  return (
    <View style={styles.screen}>
      <PageHeader
        title="Cambiar contraseña"
        subtitle="Protege el acceso a tu cuenta UniHome"
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        <Field label="Contraseña actual">
          <View style={styles.passwordContainer}>
            <TextInput
              style={[inputStyle(false), styles.passwordInput]}
              secureTextEntry={!showCurrent}
              autoCapitalize="none"
              placeholder="••••••••"
              placeholderTextColor="#94a3b8"
              maxLength={MAX_PASSWORD_LENGTH}
              value={currentPwd}
              onChangeText={(value) => setCurrentPwd(value.slice(0, MAX_PASSWORD_LENGTH))}
            />
            <TouchableOpacity
              onPress={() => setShowCurrent((prev) => !prev)}
              style={styles.eyeButton}
              accessibilityLabel={showCurrent ? "Ocultar contraseña actual" : "Ver contraseña actual"}
            >
              <Icon name={showCurrent ? "eyeOff" : "eye"} size={18} color={colors.slate} />
            </TouchableOpacity>
          </View>
        </Field>

        <Field label="Nueva contraseña" hint={`8 a ${MAX_PASSWORD_LENGTH} caracteres (${newPwd.length}/${MAX_PASSWORD_LENGTH})`}>
          <View style={styles.passwordContainer}>
            <TextInput
              style={[inputStyle(false), styles.passwordInput]}
              secureTextEntry={!showNew}
              autoCapitalize="none"
              placeholder={`Mínimo 8, máximo ${MAX_PASSWORD_LENGTH}`}
              placeholderTextColor="#94a3b8"
              maxLength={MAX_PASSWORD_LENGTH}
              value={newPwd}
              onChangeText={(value) => setNewPwd(value.slice(0, MAX_PASSWORD_LENGTH))}
            />
            <TouchableOpacity
              onPress={() => setShowNew((prev) => !prev)}
              style={styles.eyeButton}
              accessibilityLabel={showNew ? "Ocultar nueva contraseña" : "Ver nueva contraseña"}
            >
              <Icon name={showNew ? "eyeOff" : "eye"} size={18} color={colors.slate} />
            </TouchableOpacity>
          </View>
        </Field>

        {newPwd.length > 0 ? (
          <View style={styles.rulesCard}>
            <Text style={[styles.ruleItem, pwdCheck.minLength ? styles.ruleOk : styles.ruleErr]}>
              {pwdCheck.minLength ? "✓" : "•"} 8 a {MAX_PASSWORD_LENGTH} caracteres
            </Text>
            <Text style={[styles.ruleItem, pwdCheck.upperAndLower ? styles.ruleOk : styles.ruleErr]}>
              {pwdCheck.upperAndLower ? "✓" : "•"} Mayúscula y minúscula
            </Text>
            <Text style={[styles.ruleItem, pwdCheck.hasNumber ? styles.ruleOk : styles.ruleErr]}>
              {pwdCheck.hasNumber ? "✓" : "•"} Al menos un número
            </Text>
            <Text style={[styles.ruleItem, pwdCheck.hasSpecial ? styles.ruleOk : styles.ruleErr]}>
              {pwdCheck.hasSpecial ? "✓" : "•"} Al menos un carácter especial
            </Text>
            <Text
              style={[
                styles.ruleItem,
                pwdCheck.noConsecutiveNumbers ? styles.ruleOk : styles.ruleErr,
              ]}
            >
              {pwdCheck.noConsecutiveNumbers ? "✓" : "•"} Sin números consecutivos (ej. 12 o 98)
            </Text>
          </View>
        ) : null}

        <Field label="Confirmar nueva contraseña">
          <View style={styles.passwordContainer}>
            <TextInput
              style={[inputStyle(false), styles.passwordInput]}
              secureTextEntry={!showConfirm}
              autoCapitalize="none"
              placeholder="Repite la nueva contraseña"
              placeholderTextColor="#94a3b8"
              maxLength={MAX_PASSWORD_LENGTH}
              value={confirmPwd}
              onChangeText={(value) => setConfirmPwd(value.slice(0, MAX_PASSWORD_LENGTH))}
            />
            <TouchableOpacity
              onPress={() => setShowConfirm((prev) => !prev)}
              style={styles.eyeButton}
              accessibilityLabel={showConfirm ? "Ocultar confirmación" : "Ver confirmación"}
            >
              <Icon name={showConfirm ? "eyeOff" : "eye"} size={18} color={colors.slate} />
            </TouchableOpacity>
          </View>
        </Field>

        {errorMsg ? (
          <View style={styles.mb14}>
            <Note tone="coral">{errorMsg}</Note>
          </View>
        ) : null}

        {infoMsg ? (
          <View style={styles.mb14}>
            <Note tone="gold">{infoMsg}</Note>
          </View>
        ) : null}

        <View style={styles.btnStack}>
          <Button
            onPress={handleValidate}
            icon={<Icon name="lock" size={16} color={colors.white} />}
          >
            Validar cambio de contraseña
          </Button>
          <Button
            variant="secondary"
            onPress={() =>
              navigation.navigate("ForgotPassword", {
                initialEmail: userEmail ?? undefined,
              })
            }
          >
            Restablecer con token por correo (HU-006)
          </Button>
        </View>
      </ScrollView>
    </View>
  );
};

/**
 * Pantalla Preferencias y Notificaciones ("/preferencias" en Figma/src/App.tsx líneas 5273-5325).
 */
type PreferencesProps = NativeStackScreenProps<RootStackParamList, "Preferences">;

const PREF_ROWS: {
  key: "renta" | "mensajes" | "reparaciones" | "novedades";
  title: string;
  subtitle: string;
}[] = [
  {
    key: "renta",
    title: "Recordatorios de visitas y acuerdos",
    subtitle: "Avisos antes de tus citas programadas",
  },
  {
    key: "mensajes",
    title: "Mensajes nuevos",
    subtitle: "Notificaciones de respuestas de arrendadores o estudiantes",
  },
  {
    key: "reparaciones",
    title: "Estado de publicaciones",
    subtitle: "Cambios cuando tu publicación pase de revisión a activa",
  },
  {
    key: "novedades",
    title: "Consejos y novedades UniHome",
    subtitle: "Recomendaciones para rentar de forma segura",
  },
];

export const PreferencesScreen: React.FC<PreferencesProps> = ({ navigation }) => {
  const { prefs, setPrefs } = useAppData();

  return (
    <View style={styles.screen}>
      <PageHeader
        title="Notificaciones"
        subtitle="Elige qué avisos deseas recibir en la aplicación"
        onBack={() => navigation.goBack()}
      />
      <ScrollView style={styles.flex} contentContainerStyle={styles.body}>
        <View style={styles.prefCard}>
          {PREF_ROWS.map((item, idx) => (
            <View
              key={item.key}
              style={[
                styles.prefRow,
                idx < PREF_ROWS.length - 1 ? styles.prefRowBorder : null,
              ]}
            >
              <View style={styles.prefTextCol}>
                <Text style={styles.prefTitle}>{item.title}</Text>
                <Text style={styles.prefSubtitle}>{item.subtitle}</Text>
              </View>
              <Switch
                accessibilityLabel={item.title}
                value={prefs[item.key]}
                onValueChange={(value) =>
                  setPrefs((prev) => ({ ...prev, [item.key]: value }))
                }
                trackColor={{ false: colors.slate200, true: colors.mint }}
                thumbColor={colors.white}
              />
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
};

/**
 * Pantalla Ayuda y Soporte ("/ayuda" en Figma/src/App.tsx líneas 5402-5465).
 */
type HelpSupportProps = NativeStackScreenProps<RootStackParamList, "HelpSupport">;

const FAQ_ITEMS = [
  {
    q: "¿Cómo agendo una visita a un alojamiento?",
    a: "Abre la ficha del alojamiento desde el mapa o la lista y pulsa el botón 'Agendar visita'. Elige el día, el horario preferido y una nota opcional para el arrendador.",
  },
  {
    q: "¿Cómo sé si un arrendador está verificado?",
    a: "Los espacios con arrendador validado muestran la insignia verde 'Arrendador verificado' en la tarjeta y en el encabezado de la ficha.",
  },
  {
    q: "¿Por qué necesito ser mayor de 18 años para publicar?",
    a: "Todo estudiante puede explorar y guardar favoritos. Para publicar espacios como arrendador es indispensable ser mayor de edad y aceptar los términos de publicación.",
  },
  {
    q: "¿Qué hago si veo un anuncio engañoso o un cobro indebido?",
    a: "Al final de cada ficha encontrarás la opción 'Reportar anuncio'. Puedes seleccionar el motivo y enviarlo de forma confidencial.",
  },
];

export const HelpSupportScreen: React.FC<HelpSupportProps> = ({ navigation }) => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [sentNotice, setSentNotice] = useState<string | null>(null);

  const handleSend = () => {
    const cleanMsg = message.trim();
    if (cleanMsg.length < 10) {
      setSentNotice("Describe tu consulta con al menos 10 caracteres para poder ayudarte.");
      return;
    }
    setSentNotice(
      "Registramos tu consulta. Puedes consultar también nuestros términos y aviso legal."
    );
    setSubject("");
    setMessage("");
  };

  return (
    <View style={styles.screen}>
      <PageHeader
        title="Ayuda y soporte"
        subtitle="Preguntas frecuentes y orientación sobre UniHome"
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.sectionHeading}>Preguntas frecuentes</Text>
        <View style={styles.listStack}>
          {FAQ_ITEMS.map((item, index) => {
            const expanded = openFaq === index;
            return (
              <Pressable
                key={item.q}
                accessibilityRole="button"
                onPress={() => setOpenFaq(expanded ? null : index)}
                style={styles.faqCard}
              >
                <View style={styles.faqHeader}>
                  <Text style={styles.faqQuestion}>{item.q}</Text>
                  <Icon
                    name="chevron"
                    size={16}
                    color={colors.slate500}
                  />
                </View>
                {expanded ? <Text style={styles.faqAnswer}>{item.a}</Text> : null}
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.sectionHeading, { marginTop: 22 }]}>
          ¿Necesitas más ayuda?
        </Text>
        <Field label="Tema (opcional)" hint={`${subject.length}/100 caracteres`}>
          <TextInput
            style={inputStyle(false)}
            placeholder="Ej. Dudas sobre verificación o publicación"
            placeholderTextColor="#94a3b8"
            maxLength={100}
            value={subject}
            onChangeText={(value) => setSubject(value.slice(0, 100))}
          />
        </Field>

        <Field label="Cuéntanos tu duda" hint={`Mínimo 10 caracteres (${message.length}/500)`}>
          <TextInput
            style={[inputStyle(false), styles.textArea]}
            multiline
            numberOfLines={3}
            placeholder="Describe en qué podemos orientarte..."
            placeholderTextColor="#94a3b8"
            maxLength={500}
            value={message}
            onChangeText={(value) => setMessage(value.slice(0, 500))}
          />
        </Field>

        {sentNotice ? (
          <View style={styles.mb14}>
            <Note tone={message.trim().length > 0 && message.trim().length < 10 ? "coral" : "mint"}>
              {sentNotice}
            </Note>
          </View>
        ) : null}

        <View style={styles.btnStack}>
          <Button
            disabled={message.trim().length < 10}
            onPress={handleSend}
            icon={<Icon name="chat" size={16} color={colors.white} />}
          >
            Enviar consulta
          </Button>
          <Button variant="secondary" onPress={() => navigation.navigate("Legal")}>
            Ver aviso de privacidad y términos
          </Button>
        </View>
      </ScrollView>
    </View>
  );
};

/**
 * Pantalla EP-M06-04: Bandeja Administrativa de Expedientes de Verificación
 * (`GET /api/v1/admin/expedientes`).
 */
type AdminVerificationListProps = NativeStackScreenProps<
  RootStackParamList,
  "AdminVerificationList"
>;

const EXPEDIENTE_FILTER_OPTIONS = [
  "Todos",
  "EnRevision",
  "Pendiente",
  "Aprobado",
  "Rechazado",
] as const;

type ExpedienteFilterOption = (typeof EXPEDIENTE_FILTER_OPTIONS)[number];

export const AdminVerificationListScreen: React.FC<
  AdminVerificationListProps
> = ({ navigation }) => {
  const [estadoFilter, setEstadoFilter] =
    useState<ExpedienteFilterOption>("Todos");
  const [prioridadSospechosos, setPrioridadSospechosos] = useState(true);
  const [items, setItems] = useState<ExpedienteResumenResponse[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    const estadoParam: EstadoExpediente | undefined =
      estadoFilter === "Todos" ? undefined : estadoFilter;

    authApi
      .listarExpedientesAdminConMeta({
        estado: estadoParam,
        prioridadSospechosos,
        page: 1,
        pageSize: 50,
      })
      .then(({ items: data, pagination }) => {
        if (!active) return;
        const safeItems = Array.isArray(data) ? data : [];
        setItems(safeItems);
        setTotalCount(pagination.totalCount ?? safeItems.length);
        setErrorMsg(null);
      })
      .catch((err) => {
        if (!active) return;
        setItems([]);
        setTotalCount(0);
        if (err instanceof ApiError) {
          setErrorMsg(err.detail || err.message);
        } else {
          setErrorMsg("No pudimos consultar la bandeja de expedientes.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [estadoFilter, prioridadSospechosos, reloadTick]);

  const handleRefresh = () => {
    setLoading(true);
    setErrorMsg(null);
    setReloadTick((prev) => prev + 1);
  };

  return (
    <View style={styles.screen}>
      <PageHeader
        title="Bandeja de verificación"
        subtitle={`Revisión administrativa de expedientes M06 (${totalCount} total)`}
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.formCard}>
          <Field label="Filtrar por estado">
            <Choice
              options={[...EXPEDIENTE_FILTER_OPTIONS]}
              value={estadoFilter}
              onChange={(opt) => {
                setLoading(true);
                setEstadoFilter(opt as ExpedienteFilterOption);
              }}
            />
          </Field>

          <View style={styles.prefRow}>
            <View style={styles.prefTextCol}>
              <Text style={styles.prefTitle}>Priorizar expedientes sospechosos</Text>
              <Text style={styles.prefSubtitle}>
                Muestra primero los casos con alertas de OCR o edición detectada
              </Text>
            </View>
            <Switch
              accessibilityLabel="Priorizar expedientes sospechosos"
              value={prioridadSospechosos}
              onValueChange={(value) => {
                setLoading(true);
                setPrioridadSospechosos(value);
              }}
              trackColor={{ false: colors.slate200, true: colors.mint }}
              thumbColor={colors.white}
            />
          </View>

          <Button size="sm" variant="secondary" onPress={handleRefresh}>
            Actualizar bandeja
          </Button>
        </View>

        {loading ? (
          <View style={styles.adminLoadingBox}>
            <ActivityIndicator size="large" color={colors.coral} />
            <Text style={styles.adminLoadingText}>
              Consultando expedientes en el servidor...
            </Text>
          </View>
        ) : null}

        {errorMsg ? (
          <View style={styles.mb14}>
            <Note tone="danger" title="Acceso o consulta denegada">
              {errorMsg}
            </Note>
          </View>
        ) : null}

        {!loading && !errorMsg && items.length === 0 ? (
          <View style={styles.adminEmptyCard}>
            <Icon name="shield" size={28} color={colors.coralDark} />
            <Text style={styles.cardHeading}>
              No hay expedientes con estos filtros
            </Text>
            <Text style={styles.prefSubtitle}>
              Cambia el filtro de estado o actualiza la bandeja para revisar nuevas solicitudes.
            </Text>
          </View>
        ) : null}

        <View style={styles.listStack}>
          {items.map((exp) => (
            <Pressable
              key={exp.id}
              accessibilityRole="button"
              onPress={() =>
                navigation.navigate("AdminVerificationDetail", {
                  expedienteId: exp.id,
                })
              }
              style={styles.uniCard}
            >
              <View style={styles.uniTop}>
                <View style={styles.uniInfo}>
                  <Text style={styles.uniSiglas}>{exp.folio}</Text>
                  <Text style={styles.uniFullName}>{exp.solicitanteNombre}</Text>
                  <Text style={styles.uniCity}>
                    Fecha: {new Date(exp.fecha).toLocaleDateString("es-MX")}
                  </Text>
                </View>
                <View style={styles.adminBadgeCol}>
                  <Tag
                    tone={
                      exp.estado === "Aprobado"
                        ? "mint"
                        : exp.estado === "Rechazado"
                        ? "coral"
                        : "gold"
                    }
                  >
                    {exp.estado}
                  </Tag>
                  {exp.esSospechoso ? (
                    <Tag tone="coral">Sospechoso · Prioritario</Tag>
                  ) : null}
                </View>
              </View>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
};

/**
 * Pantalla EP-M06-05..08: Detalle Administrativo de Expediente, OCR, Señales de Riesgo
 * y Dictamen (Aprobar / Rechazar con motivo).
 */
type AdminVerificationDetailProps = NativeStackScreenProps<
  RootStackParamList,
  "AdminVerificationDetail"
>;

export const AdminVerificationDetailScreen: React.FC<
  AdminVerificationDetailProps
> = ({ navigation, route }) => {
  const { expedienteId } = route.params;

  const [detalle, setDetalle] = useState<ExpedienteDetalleResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [decisionNotice, setDecisionNotice] = useState<string | null>(null);

  const [loadingDocIne, setLoadingDocIne] = useState(false);
  const [loadingDocComprobante, setLoadingDocComprobante] = useState(false);
  const [signedDocInfo, setSignedDocInfo] = useState<
    (DocumentoUrlResponse & { contentType?: string }) | null
  >(null);

  const [confirmApprove, setConfirmApprove] = useState(false);
  const [approving, setApproving] = useState(false);
  const [motivoRechazo, setMotivoRechazo] = useState("");
  const [motivoError, setMotivoError] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);

  useEffect(() => {
    let active = true;
    authApi
      .obtenerDetalleExpedienteAdmin(expedienteId)
      .then((data) => {
        if (!active) return;
        setDetalle(data);
        setErrorMsg(null);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError) {
          setErrorMsg(err.detail || err.message);
        } else {
          setErrorMsg("No pudimos cargar el detalle del expediente.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [expedienteId]);

  const handleOpenDocument = async (tipo: "Ine" | "Comprobante") => {
    setErrorMsg(null);
    if (tipo === "Ine") {
      setLoadingDocIne(true);
    } else {
      setLoadingDocComprobante(true);
    }

    try {
      const signed = await authApi.obtenerDocumentoExpedienteAdmin(
        expedienteId,
        tipo
      );
      let resolvedContentType: string | undefined;
      try {
        const binary = await authApi.obtenerUrlDocumentoExpediente(signed.url);
        resolvedContentType = binary.contentType;
      } catch {
        // Conserva el enlace firmado aunque la descarga binaria requiera visor externo
      }
      setSignedDocInfo({ ...signed, contentType: resolvedContentType });
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg("No se pudo emitir el enlace temporal del documento.");
      }
    } finally {
      setLoadingDocIne(false);
      setLoadingDocComprobante(false);
    }
  };

  const handleApprove = async () => {
    if (!confirmApprove) {
      setConfirmApprove(true);
      return;
    }

    setErrorMsg(null);
    setDecisionNotice(null);
    setApproving(true);
    try {
      const updated = await authApi.aprobarExpedienteAdmin(expedienteId);
      setDetalle(updated);
      setConfirmApprove(false);
      setDecisionNotice(
        "Expediente aprobado correctamente. La publicación del arrendador quedó habilitada."
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg("No pudimos registrar la aprobación del expediente.");
      }
    } finally {
      setApproving(false);
    }
  };

  const handleReject = async () => {
    const cleanMotivo = motivoRechazo.trim();
    if (!cleanMotivo || cleanMotivo.length < 5) {
      setMotivoError(
        "Ingresa un motivo obligatorio claro (mínimo 5 caracteres) para rechazar el expediente."
      );
      return;
    }

    setMotivoError(null);
    setErrorMsg(null);
    setDecisionNotice(null);
    setRejecting(true);
    try {
      const updated = await authApi.rechazarExpedienteAdmin(
        expedienteId,
        cleanMotivo
      );
      setDetalle(updated);
      setDecisionNotice(
        "Expediente rechazado. El solicitante podrá consultar el motivo desde su perfil."
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg("No pudimos registrar el rechazo del expediente.");
      }
    } finally {
      setRejecting(false);
    }
  };

  return (
    <View style={styles.screen}>
      <PageHeader
        title={detalle ? `Expediente ${detalle.folio}` : "Detalle de expediente"}
        subtitle="Revisión de OCR, señales de edición y dictamen humano (M06)"
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        {loading ? (
          <View style={styles.adminLoadingBox}>
            <ActivityIndicator size="large" color={colors.coral} />
            <Text style={styles.adminLoadingText}>
              Cargando análisis del expediente...
            </Text>
          </View>
        ) : null}

        {errorMsg ? (
          <View style={styles.mb14}>
            <Note tone="danger" title="Error del servidor">
              {errorMsg}
            </Note>
          </View>
        ) : null}

        {decisionNotice ? (
          <View style={styles.mb14}>
            <Note tone="mint">{decisionNotice}</Note>
          </View>
        ) : null}

        {detalle ? (
          <View style={styles.listStack}>
            <View style={styles.uniCard}>
              <View style={styles.uniTop}>
                <View style={styles.uniInfo}>
                  <Text style={styles.uniSiglas}>{detalle.folio}</Text>
                  <Text style={styles.uniFullName}>{detalle.solicitanteNombre}</Text>
                  {detalle.solicitanteCorreo ? (
                    <Text style={styles.uniCity}>{detalle.solicitanteCorreo}</Text>
                  ) : null}
                  <Text style={styles.uniCity}>
                    Fecha: {new Date(detalle.fecha).toLocaleDateString("es-MX")}
                  </Text>
                </View>
                <View style={styles.adminBadgeCol}>
                  <Tag
                    tone={
                      detalle.estado === "Aprobado"
                        ? "mint"
                        : detalle.estado === "Rechazado"
                        ? "coral"
                        : "gold"
                    }
                  >
                    {detalle.estado}
                  </Tag>
                  {detalle.esSospechoso ? (
                    <Tag tone="coral">Sospechoso</Tag>
                  ) : null}
                </View>
              </View>
            </View>

            <View style={styles.uniCard}>
              <Text style={styles.cardHeading}>Comparación de nombres y OCR</Text>
              <View style={styles.mb14}>
                <Tag
                  tone={
                    detalle.resultadoComparacionNombres ===
                    "CoincidenciaOrientativa"
                      ? "mint"
                      : detalle.resultadoComparacionNombres ===
                        "DiferenciaDetectada"
                      ? "coral"
                      : "gold"
                  }
                >
                  {detalle.resultadoComparacionNombres}
                </Tag>
              </View>
              <Text style={styles.uniFullName}>
                Nombre en INE (OCR): {detalle.nombreOcrIne || "No disponible"}
              </Text>
              <Text style={styles.uniFullName}>
                Nombre en Comprobante (OCR):{" "}
                {detalle.nombreOcrComprobante || "No disponible"}
              </Text>
            </View>

            <View style={styles.uniCard}>
              <Text style={styles.cardHeading}>
                Indicador de edición y señales de riesgo
              </Text>
              <Note
                tone={detalle.indicadorEdicion.detectado ? "coral" : "mint"}
                title={
                  detalle.indicadorEdicion.detectado
                    ? "Posible edición detectada"
                    : "Sin edición aparente"
                }
              >
                {detalle.indicadorEdicion.aviso}
              </Note>
              {detalle.indicadorEdicion.detalle.length > 0 ? (
                <View style={{ marginTop: 6 }}>
                  {detalle.indicadorEdicion.detalle.map((line, idx) => (
                    <Text key={`ela-${idx}`} style={styles.uniCity}>
                      • {line}
                    </Text>
                  ))}
                </View>
              ) : null}
              {detalle.senalesRiesgo.length > 0 ? (
                <View style={{ marginTop: 6 }}>
                  {detalle.senalesRiesgo.map((risk, idx) => (
                    <Text key={`risk-${idx}`} style={styles.ruleErr}>
                      ⚠ {risk}
                    </Text>
                  ))}
                </View>
              ) : null}
            </View>

            <View style={styles.uniCard}>
              <Text style={styles.cardHeading}>
                Documentos cifrados (EP-M06-06)
              </Text>
              <View style={styles.btnStack}>
                <Button
                  variant="secondary"
                  loading={loadingDocIne}
                  disabled={loadingDocComprobante}
                  onPress={() => void handleOpenDocument("Ine")}
                >
                  Consultar documento INE firmado
                </Button>
                <Button
                  variant="secondary"
                  loading={loadingDocComprobante}
                  disabled={loadingDocIne}
                  onPress={() => void handleOpenDocument("Comprobante")}
                >
                  Consultar comprobante firmado
                </Button>
              </View>
              {signedDocInfo ? (
                <Note tone="mint" title={`Enlace temporal (${signedDocInfo.tipo})`}>
                  {`Ruta auditada: ${signedDocInfo.url}${
                    signedDocInfo.contentType
                      ? ` · Tipo: ${signedDocInfo.contentType}`
                      : ""
                  } · Expira: ${new Date(
                    signedDocInfo.expiraEn
                  ).toLocaleTimeString("es-MX")}`}
                </Note>
              ) : null}
            </View>

            {detalle.motivoRechazo ? (
              <Note tone="coral" title="Motivo de rechazo registrado">
                {detalle.motivoRechazo}
              </Note>
            ) : null}

            <View style={styles.uniCard}>
              <Text style={styles.cardHeading}>Dictamen administrativo</Text>
              <Button
                loading={approving}
                disabled={rejecting}
                onPress={handleApprove}
                icon={<Icon name="check" size={16} color={colors.white} />}
              >
                {confirmApprove
                  ? "Confirmar aprobación definitiva"
                  : "Aprobar expediente"}
              </Button>

              <View style={{ marginTop: 10 }}>
                <Field
                  label="Motivo de rechazo (obligatorio para rechazar)"
                  hint={`${motivoRechazo.length}/300 caracteres`}
                  error={motivoError}
                >
                  <TextInput
                    style={[inputStyle(Boolean(motivoError)), styles.textArea]}
                    multiline
                    numberOfLines={3}
                    maxLength={300}
                    placeholder="Indica por qué se rechaza el documento o expediente..."
                    placeholderTextColor="#94a3b8"
                    value={motivoRechazo}
                    onChangeText={(val) => {
                      setMotivoRechazo(val.slice(0, 300));
                      if (motivoError) setMotivoError(null);
                    }}
                  />
                </Field>
                <Button
                  variant="danger"
                  loading={rejecting}
                  disabled={approving}
                  onPress={handleReject}
                >
                  Rechazar expediente
                </Button>
              </View>
            </View>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.paper,
  },
  body: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 34,
  },
  mb14: {
    marginBottom: 14,
  },
  formCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.soft,
    padding: 14,
    marginBottom: 16,
  },
  cardHeading: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.ink,
    marginBottom: 10,
  },
  formButtons: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },
  listStack: {
    gap: 10,
  },
  uniCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    padding: 14,
    gap: 10,
  },
  uniTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 10,
  },
  uniInfo: {
    flex: 1,
  },
  uniSiglas: {
    fontSize: 14.5,
    fontWeight: "800",
    color: colors.ink,
  },
  uniFullName: {
    marginTop: 2,
    fontSize: 12.5,
    color: colors.slate700,
  },
  uniCity: {
    marginTop: 2,
    fontSize: 11.5,
    color: colors.slate500,
  },
  uniActions: {
    flexDirection: "row",
    gap: 8,
  },
  actionChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.slate200,
    backgroundColor: colors.soft,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  actionChipWarn: {
    borderColor: "#f3c7c2",
    backgroundColor: colors.coralSoft,
  },
  actionChipMint: {
    borderColor: "#cce3dd",
    backgroundColor: colors.mintSoft,
  },
  actionChipText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.slate700,
  },
  actionChipWarnText: {
    color: colors.coralDeep,
  },
  actionChipMintText: {
    color: colors.mintDark,
  },
  disabledInput: {
    backgroundColor: colors.slate100,
    color: colors.slate500,
  },
  btnStack: {
    gap: 10,
  },
  prefCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
  },
  prefRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    gap: 12,
  },
  prefRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  prefTextCol: {
    flex: 1,
  },
  prefTitle: {
    fontSize: 13.5,
    fontWeight: "700",
    color: colors.ink,
  },
  prefSubtitle: {
    marginTop: 2,
    fontSize: 12,
    color: colors.slate500,
    lineHeight: 17,
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.ink,
    marginBottom: 10,
  },
  faqCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    padding: 14,
  },
  faqHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },
  faqQuestion: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: "700",
    color: colors.ink,
  },
  faqAnswer: {
    marginTop: 8,
    fontSize: 12.5,
    color: colors.slate600,
    lineHeight: 18,
  },
  textArea: {
    minHeight: 78,
    textAlignVertical: "top",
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
    right: 12,
    padding: 6,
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
  adminLoadingBox: {
    paddingVertical: 24,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  adminLoadingText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.slate600,
  },
  adminEmptyCard: {
    padding: 22,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.soft,
    alignItems: "center",
    gap: 8,
    marginBottom: 14,
  },
  adminBadgeCol: {
    alignItems: "flex-end",
    gap: 6,
  },
});

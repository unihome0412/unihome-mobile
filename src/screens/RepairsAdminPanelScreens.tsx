import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import {
  Button,
  Field,
  Icon,
  inputStyle,
  Note,
  PageHeader,
  Tag,
} from "../components/ui";
import { money } from "../data/listingsCatalog";
import {
  ApiError,
  authApi,
  type AdminCuentaResponse,
  type EstadoReparacion,
  type ReparacionResponse,
  type ResumenPanelResponse,
} from "../services/authApi";
import { colors, fonts } from "../theme/tokens";
import { RootStackParamList } from "../../App";

const REPAIR_STATUS_OPTIONS: { val: EstadoReparacion; label: string }[] = [
  { val: "Pendiente", label: "Pendiente" },
  { val: "EnProceso", label: "En proceso" },
  { val: "Atendido", label: "Resuelto" },
];

function formatRepairStatus(estado: EstadoReparacion): {
  label: string;
  tone: "mint" | "gold" | "coral" | "slate";
} {
  if (estado === "Atendido") return { label: "Resuelto", tone: "mint" };
  if (estado === "EnProceso") return { label: "En proceso", tone: "gold" };
  if (estado === "Pendiente") return { label: "Pendiente", tone: "coral" };
  return { label: String(estado), tone: "slate" };
}

function resolveRepairStatusError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 403) {
      return "Solo el arrendador titular de este espacio puede cambiar el estado del reporte.";
    }
    const fieldMsg = err.getFieldError("estado") || err.getFieldError("Estado");
    if (fieldMsg && !/JSON value could not be converted/i.test(fieldMsg)) {
      return fieldMsg;
    }
    if (
      err.detail &&
      err.detail.trim() !== "Revise los campos indicados en errors." &&
      !/JSON value could not be converted/i.test(err.detail)
    ) {
      return err.detail;
    }
    return "No pudimos actualizar el estado del reporte. Inténtalo nuevamente.";
  }
  return "No pudimos actualizar el estado de la reparación.";
}

function formatDateShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${String(date.getDate()).padStart(2, "0")}/${String(
    date.getMonth() + 1
  ).padStart(2, "0")}/${date.getFullYear()}`;
}

type LandlordPanelProps = NativeStackScreenProps<RootStackParamList, "LandlordPanel">;

/**
 * Pantalla "Panel de arrendador" ("/panel" en Figma) conectada a:
 * - GET /api/v1/mi-resumen
 */
export const LandlordPanelScreen: React.FC<LandlordPanelProps> = ({ navigation }) => {
  const [summary, setSummary] = useState<ResumenPanelResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    authApi
      .obtenerMiResumen()
      .then((data) => {
        if (!active) return;
        setSummary(data);
        setErrorMsg(null);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError) {
          setErrorMsg(err.detail || err.message);
        } else {
          setErrorMsg("No pudimos cargar el resumen de tu panel.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const data = await authApi.obtenerMiResumen();
      setSummary(data);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg("No pudimos actualizar tu resumen.");
      }
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <View style={styles.screen}>
      <PageHeader
        title="Panel de arrendador"
        subtitle="Resumen operativo de propiedades, rentas y reparaciones"
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.body}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={colors.coral}
          />
        }
      >
        {errorMsg ? (
          <View style={styles.mb12}>
            <Note tone="danger" title="Error al cargar resumen">
              {errorMsg}
            </Note>
          </View>
        ) : null}

        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={colors.coral} />
            <Text style={styles.loadingText}>Cargando resumen...</Text>
          </View>
        ) : summary ? (
          <View style={styles.listGap}>
            <View style={styles.heroCard}>
              <Text style={styles.heroOverline}>
                RENTAS REGISTRADAS · {summary.periodo}
              </Text>
              <Text style={styles.heroAmount}>
                {money(summary.rentasRegistradasDelMesMxn)}
              </Text>
              <Text style={styles.heroSub}>
                Cifras informativas registradas por el arrendador.
              </Text>
            </View>

            <View style={styles.kpiRow}>
              <View style={styles.kpiCard}>
                <Icon name="building" size={20} color={colors.coralDark} />
                <Text style={styles.kpiNum}>{summary.numeroPropiedades}</Text>
                <Text style={styles.kpiLabel}>Propiedades</Text>
              </View>
              <View style={styles.kpiCard}>
                <Icon name="tools" size={20} color={colors.goldDark} />
                <Text style={styles.kpiNum}>{summary.reparacionesAbiertas}</Text>
                <Text style={styles.kpiLabel}>Reparaciones abiertas</Text>
              </View>
            </View>

            <View style={styles.actionsCol}>
              <Button
                onPress={() => navigation.navigate("MyProperties")}
                icon={<Icon name="building" size={16} color={colors.white} />}
              >
                Ver mis propiedades y habitaciones
              </Button>
              <Button
                variant="secondary"
                onPress={() =>
                  navigation.navigate("RentSummary", {
                    isApprovedLandlord: true,
                  })
                }
                icon={<Icon name="wallet" size={16} color={colors.ink} />}
              >
                Ir a rentas y pagos
              </Button>
            </View>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
};

type UnitRepairsProps = NativeStackScreenProps<RootStackParamList, "UnitRepairs">;

/**
 * Pantalla "Reparaciones de la unidad" ("/reparaciones" en Figma) conectada a:
 * - GET /api/v1/unidades/{unitId}/reparaciones
 * - PUT /api/v1/unidades/{unitId}/reparaciones/{reparacionId}/estado
 */
export const UnitRepairsScreen: React.FC<UnitRepairsProps> = ({
  navigation,
  route,
}) => {
  const { unitId, title, canUpdateStatus } = route.params;
  const [repairs, setRepairs] = useState<ReparacionResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const hasMountedFocusRef = useRef(false);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const data = await authApi.listarReparacionesUnidad(unitId);
      setRepairs(Array.isArray(data) ? data : []);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg("No pudimos actualizar la lista de reparaciones.");
      }
    } finally {
      setRefreshing(false);
    }
  }, [unitId]);

  useEffect(() => {
    let active = true;
    authApi
      .listarReparacionesUnidad(unitId)
      .then((data) => {
        if (!active) return;
        setRepairs(Array.isArray(data) ? data : []);
        setErrorMsg(null);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError) {
          setErrorMsg(err.detail || err.message);
        } else {
          setErrorMsg("No pudimos consultar las reparaciones de la unidad.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [unitId]);

  useEffect(() => {
    if (typeof navigation.addListener !== "function") return;
    const unsubscribe = navigation.addListener("focus", () => {
      if (!hasMountedFocusRef.current) {
        hasMountedFocusRef.current = true;
        return;
      }
      void handleRefresh();
    });
    return unsubscribe;
  }, [handleRefresh, navigation]);

  const handleStatusChange = async (rep: ReparacionResponse, nextEstado: EstadoReparacion) => {
    if (updatingId || rep.estado === nextEstado) return;
    setUpdatingId(rep.id);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const updated = await authApi.cambiarEstadoReparacionUnidad(
        unitId,
        rep.id,
        nextEstado
      );
      setRepairs((prev) =>
        prev.map((item) => (item.id === rep.id ? updated : item))
      );
      const nextLabel = formatRepairStatus(updated.estado).label;
      setStatusNotice(`Reporte actualizado a "${nextLabel}".`);
    } catch (err) {
      setErrorMsg(resolveRepairStatusError(err));
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <View style={styles.screen}>
      <PageHeader
        title="Reparaciones"
        subtitle={title || "Seguimiento de reportes de mantenimiento"}
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.body}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={colors.coral}
          />
        }
      >
        {!canUpdateStatus ? (
          <View style={styles.mb12}>
            <Button
              onPress={() =>
                navigation.navigate("CreateRepair", {
                  unitId,
                  title,
                })
              }
              icon={<Icon name="plus" size={16} color={colors.white} />}
            >
              Crear reporte de reparación
            </Button>
          </View>
        ) : null}

        {statusNotice ? (
          <View style={styles.mb12}>
            <Note tone="mint">{statusNotice}</Note>
          </View>
        ) : null}

        {errorMsg ? (
          <View style={[styles.mb12, { gap: 10 }]}>
            <Note tone="danger">{errorMsg}</Note>
            <Button
              variant="secondary"
              size="sm"
              full={false}
              onPress={() => void handleRefresh()}
            >
              Reintentar
            </Button>
          </View>
        ) : null}

        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={colors.coral} />
            <Text style={styles.loadingText}>Cargando reportes...</Text>
          </View>
        ) : repairs.length === 0 ? (
          <View style={styles.emptyCard}>
            <Icon name="tools" size={28} color={colors.coralDark} />
            <Text style={styles.emptyTitle}>
              {canUpdateStatus ? "Sin reparaciones pendientes" : "Sin reportes de reparación"}
            </Text>
            <Text style={styles.emptySub}>
              {canUpdateStatus
                ? "Cuando alguno de tus inquilinos reporte una falla en esta unidad, aparecerá aquí para que actualices su estado."
                : "Cuando exista algún desperfecto en tu unidad, repórtalo aquí para que tu arrendador le dé seguimiento."}
            </Text>
          </View>
        ) : (
          <View style={styles.listGap}>
            {repairs.map((rep) => {
              const badge = formatRepairStatus(rep.estado);
              const isBusy = updatingId === rep.id;
              return (
                <View key={rep.id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.cardTitle, { flex: 1 }]}>{rep.titulo}</Text>
                    <Tag tone={badge.tone}>{badge.label}</Tag>
                  </View>
                  <Text style={styles.cardMeta}>{rep.descripcion}</Text>
                  <Text style={styles.mutedMeta}>
                    Reportó: {rep.reportadoPorNombreCompleto || "Usuario"} ·{" "}
                    {formatDateShort(rep.creadoEn)}
                  </Text>

                  {canUpdateStatus ? (
                    <View style={styles.statusBtnsRow}>
                      {REPAIR_STATUS_OPTIONS.map((opt) => {
                        const isCurrent = rep.estado === opt.val;
                        return (
                          <Pressable
                            key={opt.val}
                            accessibilityRole="button"
                            accessibilityState={{
                              selected: isCurrent,
                              disabled: isBusy || isCurrent,
                            }}
                            disabled={isBusy || isCurrent}
                            onPress={() => void handleStatusChange(rep, opt.val)}
                            style={[
                              styles.statusChip,
                              isCurrent
                                ? opt.val === "Atendido"
                                  ? styles.statusChipActiveMint
                                  : opt.val === "EnProceso"
                                    ? styles.statusChipActiveGold
                                    : styles.statusChipActive
                                : null,
                            ]}
                          >
                            {isCurrent ? (
                              <Icon
                                name="check"
                                size={12}
                                color={
                                  opt.val === "Atendido"
                                    ? colors.mintDark
                                    : opt.val === "EnProceso"
                                      ? colors.goldDark
                                      : colors.coralDark
                                }
                              />
                            ) : null}
                            <Text
                              style={[
                                styles.statusChipText,
                                isCurrent
                                  ? opt.val === "Atendido"
                                    ? styles.statusChipTextActiveMint
                                    : opt.val === "EnProceso"
                                      ? styles.statusChipTextActiveGold
                                      : styles.statusChipTextActive
                                  : null,
                              ]}
                            >
                              {opt.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
};

type CreateRepairProps = NativeStackScreenProps<RootStackParamList, "CreateRepair">;

/**
 * Pantalla "Crear reporte de reparación" ("/crear-reporte" en Figma) conectada a:
 * - POST /api/v1/unidades/{unitId}/reparaciones (multipart/form-data)
 */
export const CreateRepairScreen: React.FC<CreateRepairProps> = ({
  navigation,
  route,
}) => {
  const { unitId, title } = route.params;
  const [titulo, setTitulo] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "mint" | "danger";
    text: string;
  } | null>(null);

  const handleSubmit = async () => {
    if (submitting) return;
    if (titulo.trim().length < 3) {
      setFeedback({
        tone: "danger",
        text: "Escribe un título breve de al menos 3 caracteres.",
      });
      return;
    }
    if (descripcion.trim().length < 5) {
      setFeedback({
        tone: "danger",
        text: "Describe el problema con un poco más de detalle.",
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      await authApi.crearReparacionUnidad(unitId, {
        titulo,
        descripcion,
      });
      setTitulo("");
      setDescripcion("");
      setFeedback({
        tone: "mint",
        text: "Reporte de reparación enviado correctamente.",
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setFeedback({ tone: "danger", text: err.detail || err.message });
      } else {
        setFeedback({
          tone: "danger",
          text: "No pudimos enviar el reporte en este momento.",
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <PageHeader
        title="Crear reporte"
        subtitle={title || "Reporta un desperfecto en tu unidad"}
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        {feedback ? (
          <View style={styles.mb12}>
            <Note tone={feedback.tone}>{feedback.text}</Note>
          </View>
        ) : null}

        <View style={styles.card}>
          <Field label="Título del problema">
            <TextInput
              value={titulo}
              onChangeText={setTitulo}
              placeholder="Ej. Fuga en la llave de cocina"
              placeholderTextColor={colors.slate400}
              style={inputStyle(false)}
              maxLength={100}
              accessibilityLabel="Título del problema"
            />
          </Field>

          <Field label="Descripción detallada">
            <TextInput
              value={descripcion}
              onChangeText={setDescripcion}
              placeholder="Explica dónde ocurre y desde cuándo lo notaste..."
              placeholderTextColor={colors.slate400}
              multiline
              numberOfLines={4}
              style={[inputStyle(false), { minHeight: 96, textAlignVertical: "top" }]}
              maxLength={500}
              accessibilityLabel="Descripción detallada"
            />
          </Field>

          <Button
            loading={submitting}
            disabled={submitting}
            onPress={handleSubmit}
            icon={<Icon name="check" size={16} color={colors.white} />}
          >
            Enviar reporte
          </Button>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

type AdminUsersProps = NativeStackScreenProps<RootStackParamList, "AdminUsers">;

/**
 * Pantalla "Gestión de usuarios" ("/usuarios" en Figma) conectada a:
 * - GET /api/v1/admin/cuentas
 */
export const AdminUsersScreen: React.FC<AdminUsersProps> = ({ navigation }) => {
  const [buscar, setBuscar] = useState("");
  const [items, setItems] = useState<AdminCuentaResponse[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    authApi
      .listarCuentasAdminConMeta({
        buscar: buscar.trim() || undefined,
        page: 1,
        pageSize: 50,
      })
      .then(({ items: data, pagination }) => {
        if (!active) return;
        const safe = Array.isArray(data) ? data : [];
        setItems(safe);
        setTotalCount(pagination.totalCount ?? safe.length);
        setErrorMsg(null);
      })
      .catch((err) => {
        if (!active) return;
        setItems([]);
        setTotalCount(0);
        if (err instanceof ApiError) {
          setErrorMsg(err.detail || err.message);
        } else {
          setErrorMsg("No pudimos consultar el listado de usuarios.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [buscar]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const { items: data, pagination } = await authApi.listarCuentasAdminConMeta({
        buscar: buscar.trim() || undefined,
        page: 1,
        pageSize: 50,
      });
      const safe = Array.isArray(data) ? data : [];
      setItems(safe);
      setTotalCount(pagination.totalCount ?? safe.length);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg("No pudimos actualizar las cuentas.");
      }
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <View style={styles.screen}>
      <PageHeader
        title="Usuarios"
        subtitle={`Cuentas registradas (${totalCount})`}
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.body}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={colors.coral}
          />
        }
      >
        <View style={styles.mb12}>
          <TextInput
            value={buscar}
            onChangeText={(val) => {
              setLoading(true);
              setBuscar(val);
            }}
            placeholder="Buscar por nombre o correo..."
            placeholderTextColor={colors.slate400}
            style={inputStyle(false)}
            accessibilityLabel="Buscar usuario"
          />
        </View>

        {errorMsg ? (
          <View style={styles.mb12}>
            <Note tone="danger" title="Acceso administrativo">
              {errorMsg}
            </Note>
          </View>
        ) : null}

        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={colors.coral} />
            <Text style={styles.loadingText}>Consultando cuentas...</Text>
          </View>
        ) : items.length === 0 ? (
          <View style={styles.emptyCard}>
            <Icon name="users" size={28} color={colors.coralDark} />
            <Text style={styles.emptyTitle}>Sin cuentas coincidentes</Text>
            <Text style={styles.emptySub}>
              Prueba con otro nombre o correo en la barra de búsqueda.
            </Text>
          </View>
        ) : (
          <View style={styles.listGap}>
            {items.map((acc) => {
              const isSuspended = acc.estado === 1 || acc.estado === "Suspended";
              const isDeleted = acc.estado === "Deleted";
              return (
                <Pressable
                  key={acc.id}
                  accessibilityRole="button"
                  onPress={() =>
                    navigation.navigate("AdminEditUser", { account: acc })
                  }
                  style={styles.card}
                >
                  <View style={styles.rowBetween}>
                    <Text style={[styles.cardTitle, { flex: 1 }]}>
                      {acc.nombreCompleto}
                    </Text>
                    <Tag tone={isDeleted ? "slate" : isSuspended ? "coral" : "mint"}>
                      {isDeleted ? "Eliminada" : isSuspended ? "Suspendida" : "Activa"}
                    </Tag>
                  </View>
                  <Text style={styles.cardMeta}>{acc.correo}</Text>
                  <Text style={styles.mutedMeta}>
                    Alta: {formatDateShort(acc.creadaEn)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
};

type AdminEditUserProps = NativeStackScreenProps<
  RootStackParamList,
  "AdminEditUser"
>;

/**
 * Pantalla "Editar usuario" ("/editar-usuario" en Figma) conectada a:
 * - PUT /api/v1/admin/cuentas/{accountId}
 * - PUT /api/v1/admin/cuentas/{accountId}/estado
 */
export const AdminEditUserScreen: React.FC<AdminEditUserProps> = ({
  navigation,
  route,
}) => {
  const [account, setAccount] = useState<AdminCuentaResponse>(route.params.account);
  const [nombre, setNombre] = useState(route.params.account.nombreCompleto);
  const [correo, setCorreo] = useState(route.params.account.correo);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "mint" | "danger";
    text: string;
  } | null>(null);

  const isSuspended = account.estado === 1 || account.estado === "Suspended";
  const isDeleted = account.estado === "Deleted";

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await authApi.editarCuentaAdmin(account.id, {
        nombreCompleto: nombre,
        correo,
      });
      setAccount(updated);
      setFeedback({ tone: "mint", text: "Datos de la cuenta actualizados." });
    } catch (err) {
      if (err instanceof ApiError) {
        setFeedback({ tone: "danger", text: err.detail || err.message });
      } else {
        setFeedback({
          tone: "danger",
          text: "No pudimos actualizar esta cuenta.",
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const confirmToggleStatus = () => {
    if (toggling) return;
    const nextSuspended = !isSuspended;
    Alert.alert(
      nextSuspended ? "Suspender cuenta" : "Reactivar cuenta",
      nextSuspended
        ? `¿Confirmas suspender el acceso a ${account.nombreCompleto}?`
        : `¿Confirmas reactivar el acceso a ${account.nombreCompleto}?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: nextSuspended ? "Sí, suspender" : "Sí, reactivar",
          style: nextSuspended ? "destructive" : "default",
          onPress: () => {
            void (async () => {
              setToggling(true);
              setFeedback(null);
              try {
                const updated = await authApi.cambiarEstadoCuentaAdmin(
                  account.id,
                  nextSuspended
                );
                setAccount(updated);
                setFeedback({
                  tone: "mint",
                  text: nextSuspended
                    ? "La cuenta fue suspendida."
                    : "La cuenta fue reactivada.",
                });
              } catch (err) {
                if (err instanceof ApiError) {
                  setFeedback({ tone: "danger", text: err.detail || err.message });
                } else {
                  setFeedback({
                    tone: "danger",
                    text: "No pudimos cambiar el estado de la cuenta.",
                  });
                }
              } finally {
                setToggling(false);
              }
            })();
          },
        },
      ]
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <PageHeader
        title="Editar usuario"
        subtitle="Administración de cuenta"
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        {feedback ? (
          <View style={styles.mb12}>
            <Note tone={feedback.tone}>{feedback.text}</Note>
          </View>
        ) : null}

        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>Estado actual</Text>
            <Tag tone={isDeleted ? "slate" : isSuspended ? "coral" : "mint"}>
              {isDeleted ? "Eliminada" : isSuspended ? "Suspendida" : "Activa"}
            </Tag>
          </View>

          <Field label="Nombre completo">
            <TextInput
              value={nombre}
              onChangeText={setNombre}
              style={inputStyle(false)}
              accessibilityLabel="Nombre completo"
            />
          </Field>

          <Field label="Correo electrónico">
            <TextInput
              value={correo}
              onChangeText={setCorreo}
              autoCapitalize="none"
              keyboardType="email-address"
              style={inputStyle(false)}
              accessibilityLabel="Correo electrónico"
            />
          </Field>

          <Button loading={saving} disabled={saving} onPress={handleSave}>
            Guardar cambios
          </Button>

          <Button
            variant={isSuspended ? "secondary" : "danger"}
            loading={toggling}
            disabled={toggling}
            onPress={confirmToggleStatus}
          >
            {isSuspended ? "Reactivar cuenta" : "Suspender cuenta"}
          </Button>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.paper,
  },
  flex: {
    flex: 1,
  },
  body: {
    padding: 16,
    paddingBottom: 32,
  },
  mb12: {
    marginBottom: 12,
  },
  listGap: {
    gap: 14,
  },
  loadingWrap: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 40,
    gap: 10,
  },
  loadingText: {
    fontSize: 13.5,
    color: colors.slate600,
  },
  emptyCard: {
    backgroundColor: colors.slate50,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 18,
    padding: 24,
    alignItems: "center",
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15.5,
    fontWeight: "700",
    color: colors.ink,
    textAlign: "center",
    fontFamily: fonts.display,
  },
  emptySub: {
    fontSize: 13,
    color: colors.slate600,
    textAlign: "center",
    lineHeight: 19,
  },
  heroCard: {
    backgroundColor: colors.coralDark,
    borderRadius: 18,
    padding: 18,
    gap: 6,
  },
  heroOverline: {
    fontSize: 11.5,
    fontWeight: "700",
    letterSpacing: 1.2,
    color: colors.coralSoft,
  },
  heroAmount: {
    fontSize: 30,
    fontWeight: "800",
    color: colors.white,
    fontFamily: fonts.display,
  },
  heroSub: {
    fontSize: 12.5,
    color: colors.coralSoft,
  },
  kpiRow: {
    flexDirection: "row",
    gap: 12,
  },
  kpiCard: {
    flex: 1,
    backgroundColor: colors.slate50,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    padding: 16,
    alignItems: "center",
    gap: 4,
  },
  kpiNum: {
    fontSize: 24,
    fontWeight: "800",
    color: colors.ink,
    fontFamily: fonts.display,
  },
  kpiLabel: {
    fontSize: 12,
    color: colors.slate600,
    textAlign: "center",
  },
  actionsCol: {
    gap: 10,
  },
  card: {
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.ink,
    fontFamily: fonts.display,
  },
  cardMeta: {
    fontSize: 13.5,
    color: colors.slate600,
    lineHeight: 19,
  },
  mutedMeta: {
    fontSize: 12,
    color: colors.slate500,
  },
  statusBtnsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 4,
  },
  statusChip: {
    flexDirection: "row",
    gap: 5,
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.slate50,
    alignItems: "center",
    justifyContent: "center",
  },
  statusChipActive: {
    borderWidth: 1.5,
    borderColor: colors.coralDark,
    backgroundColor: colors.coralSoft,
  },
  statusChipActiveGold: {
    borderWidth: 1.5,
    borderColor: colors.goldDark,
    backgroundColor: colors.goldSoft,
  },
  statusChipActiveMint: {
    borderWidth: 1.5,
    borderColor: colors.mintDark,
    backgroundColor: colors.mintSoft,
  },
  statusChipText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.slate700,
  },
  statusChipTextActive: {
    fontWeight: "700",
    color: colors.coralDark,
  },
  statusChipTextActiveGold: {
    fontWeight: "700",
    color: colors.goldDark,
  },
  statusChipTextActiveMint: {
    fontWeight: "700",
    color: colors.mintDark,
  },
});

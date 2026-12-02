import React, { useEffect, useState } from "react";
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
  Choice,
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
  type ConceptoRentaInput,
  type EstadoPagoRenta,
  type EstadoPagosRentaResponse,
  type InquilinoResponse,
  type MiRentaResponse,
  type MiResumenRentaResponse,
  type MisPagosResponse,
} from "../services/authApi";
import { colors, fonts } from "../theme/tokens";
import { RootStackParamList } from "../../App";

function getCurrentPeriodo(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function shiftPeriodo(periodo: string, deltaMonths: number): string {
  const parts = periodo.split("-");
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  if (!Number.isFinite(year) || !Number.isFinite(month)) {
    return getCurrentPeriodo();
  }
  const date = new Date(year, month - 1 + deltaMonths, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function formatPaymentState(estado: EstadoPagoRenta): {
  label: string;
  tone: "mint" | "gold" | "coral" | "slate";
} {
  if (estado === 2) {
    return { label: "Pagado", tone: "mint" };
  }
  if (estado === 1) {
    return { label: "Parcial", tone: "gold" };
  }
  if (estado === 0) {
    return { label: "Pendiente", tone: "coral" };
  }
  return { label: `Estado #${estado}`, tone: "slate" };
}

const PeriodSelector: React.FC<{
  periodo: string;
  onChange: (next: string) => void;
}> = ({ periodo, onChange }) => (
  <View style={styles.periodBar}>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Mes anterior"
      onPress={() => onChange(shiftPeriodo(periodo, -1))}
      style={styles.periodBtn}
    >
      <Icon name="arrow" size={16} color={colors.ink} />
    </Pressable>
    <View style={styles.periodCenter}>
      <Text style={styles.periodLabel}>PERIODO</Text>
      <Text style={styles.periodValue}>{periodo}</Text>
    </View>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Mes siguiente"
      onPress={() => onChange(shiftPeriodo(periodo, 1))}
      style={styles.periodBtn}
    >
      <Icon name="arrowRight" size={16} color={colors.ink} />
    </Pressable>
  </View>
);

type RentSummaryProps = NativeStackScreenProps<RootStackParamList, "RentSummary">;

export interface RentSummaryContentProps {
  navigation: {
    navigate: RentSummaryProps["navigation"]["navigate"];
    goBack?: () => void;
  };
  isApprovedLandlord: boolean;
  isLinkedTenant: boolean;
  embedded?: boolean;
  onOpenSpaces?: () => void;
}

/**
 * Vista reutilizable "Cobros / Mi renta" (usada como pestaña principal con tabBar visible
 * y también como ruta de stack RentSummaryScreen).
 * Conectada a: GET /api/v1/mi-resumen-renta/{periodo}
 */
export const RentSummaryContent: React.FC<RentSummaryContentProps> = ({
  navigation,
  isApprovedLandlord,
  isLinkedTenant,
  embedded = false,
  onOpenSpaces,
}) => {
  const [periodo, setPeriodo] = useState(getCurrentPeriodo);
  const [summary, setSummary] = useState<MiResumenRentaResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    authApi
      .obtenerMiResumenRenta(periodo)
      .then((data) => {
        if (!active) return;
        setSummary(data);
        setErrorMsg(null);
      })
      .catch((err) => {
        if (!active) return;
        setSummary(null);
        if (err instanceof ApiError) {
          setErrorMsg(err.detail || err.message);
        } else {
          setErrorMsg("No pudimos consultar tu resumen de rentas.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [periodo]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const data = await authApi.obtenerMiResumenRenta(periodo);
      setSummary(data);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg("No pudimos actualizar tu resumen de rentas.");
      }
    } finally {
      setRefreshing(false);
    }
  };

  const ownerItems = summary?.comoPropietario ?? [];
  const tenantItems = summary?.comoInquilino ?? [];
  const isEmpty = !loading && ownerItems.length === 0 && tenantItems.length === 0;
  const headerTitle =
    isLinkedTenant && !isApprovedLandlord
      ? "Mi renta"
      : isApprovedLandlord && !isLinkedTenant
        ? "Cobros"
        : "Rentas y pagos";
  const headerSubtitle =
    isApprovedLandlord && !isLinkedTenant
      ? "Resumen mensual y control de rentas de tus espacios"
      : isLinkedTenant && !isApprovedLandlord
        ? "Tu cuota mensual e historial de pagos"
        : "Resumen mensual de rentas y pagos";

  return (
    <View style={embedded ? styles.flex : styles.screen}>
      {!embedded ? (
        <PageHeader
          title={headerTitle}
          subtitle={headerSubtitle}
          onBack={() => navigation.goBack?.()}
        />
      ) : null}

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
        {embedded ? (
          <View style={styles.embeddedHeader}>
            <View style={styles.embeddedHeroIcon}>
              <Icon name="wallet" size={20} color={colors.goldDark} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.embeddedTitle} numberOfLines={1}>
                {headerTitle}
              </Text>
              <Text style={styles.embeddedSub}>{headerSubtitle}</Text>
            </View>
          </View>
        ) : null}
        <PeriodSelector
          periodo={periodo}
          onChange={(next) => {
            setLoading(true);
            setPeriodo(next);
          }}
        />

        {summary?.aviso ? (
          <View style={styles.mb12}>
            <Note tone="slate">{summary.aviso}</Note>
          </View>
        ) : null}

        {errorMsg ? (
          <View style={styles.mb12}>
            <Note tone="danger" title="Error al consultar rentas">
              {errorMsg}
            </Note>
          </View>
        ) : null}

        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={colors.coral} />
            <Text style={styles.loadingText}>Consultando resumen de {periodo}...</Text>
          </View>
        ) : isEmpty ? (
          <View style={styles.emptyCard}>
            <Icon name="wallet" size={28} color={colors.coralDark} />
            <Text style={styles.emptyTitle}>Sin movimientos en {periodo}</Text>
            <Text style={styles.emptySub}>
              {isApprovedLandlord && !isLinkedTenant
                ? "Configura la renta mensual de tus unidades desde Mis espacios para ver tu resumen aquí."
                : isLinkedTenant && !isApprovedLandlord
                  ? "Aún no hay cuotas registradas para este periodo. Cuando tu arrendador configure la renta, la verás aquí."
                  : "No hay movimientos de renta registrados para este periodo."}
            </Text>
            {isApprovedLandlord || !isLinkedTenant ? (
              <View style={styles.emptyActions}>
                {isApprovedLandlord ? (
                  <Button
                    size="sm"
                    full={false}
                    onPress={() => {
                      if (onOpenSpaces) {
                        onOpenSpaces();
                      } else {
                        navigation.navigate("MyProperties");
                      }
                    }}
                  >
                    Mis espacios
                  </Button>
                ) : null}
                {!isApprovedLandlord && !isLinkedTenant ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    full={false}
                    onPress={() => navigation.navigate("JoinUnit")}
                  >
                    Unirme con código
                  </Button>
                ) : null}
              </View>
            ) : null}
          </View>
        ) : (
          <View style={styles.listGap}>
            {ownerItems.length > 0 ? (
              <View style={styles.listGap}>
                <Text style={styles.sectionTitle}>Como propietario</Text>
                {ownerItems.map((item) => (
                  <View key={`owner-${item.unitId}`} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.cardTitle}>
                        Unidad {item.unitId.slice(0, 8)}
                      </Text>
                      <Tag tone={item.divisionPendiente ? "gold" : "mint"}>
                        {item.divisionPendiente ? "División pendiente" : "División lista"}
                      </Tag>
                    </View>
                    <Text style={styles.bigAmount}>
                      {money(item.recaudadoMxn)} / {money(item.rentaTotalMxn)}
                    </Text>
                    <Text style={styles.cardMeta}>
                      Pendiente por cobrar: {money(item.pendienteMxn)}
                    </Text>
                    <View style={styles.inlineBtns}>
                      <View style={{ flex: 1 }}>
                        <Button
                          size="sm"
                          onPress={() =>
                            navigation.navigate("RentControl", {
                              unitId: item.unitId,
                              periodo,
                            })
                          }
                        >
                          Ver pagos
                        </Button>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Button
                          variant="secondary"
                          size="sm"
                          onPress={() =>
                            navigation.navigate("ConfigureRent", {
                              unitId: item.unitId,
                              periodo,
                            })
                          }
                        >
                          Configurar
                        </Button>
                      </View>
                    </View>
                  </View>
                ))}
              </View>
            ) : null}

            {tenantItems.length > 0 ? (
              <View style={styles.listGap}>
                <Text style={styles.sectionTitle}>Como inquilino</Text>
                {tenantItems.map((item) => {
                  const badge = formatPaymentState(item.estado);
                  return (
                    <Pressable
                      key={`tenant-${item.unitId}`}
                      accessibilityRole="button"
                      onPress={() =>
                        navigation.navigate("MyRent", {
                          unitId: item.unitId,
                          periodo,
                        })
                      }
                      style={styles.card}
                    >
                      <View style={styles.rowBetween}>
                        <Text style={styles.cardTitle}>
                          Mi alojamiento ({item.unitId.slice(0, 8)})
                        </Text>
                        <Tag tone={badge.tone}>{badge.label}</Tag>
                      </View>
                      <Text style={styles.bigAmount}>{money(item.cuotaMxn)}</Text>
                      <Text style={styles.cardMeta}>
                        Pagado: {money(item.pagadoMxn)} · Saldo: {money(item.saldoMxn)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>
        )}
      </ScrollView>
    </View>
  );
};

export const RentSummaryScreen: React.FC<RentSummaryProps> = ({
  navigation,
  route,
}) => (
  <RentSummaryContent
    navigation={navigation}
    isApprovedLandlord={route.params?.isApprovedLandlord === true}
    isLinkedTenant={route.params?.isLinkedTenant === true}
  />
);

type MyRentProps = NativeStackScreenProps<RootStackParamList, "MyRent">;

/**
 * Pantalla "Mi renta" (inquilino) conectada a:
 * - GET /api/v1/unidades/{unitId}/renta/{periodo}/mi-renta
 * - GET /api/v1/unidades/{unitId}/renta/mis-pagos
 * - DELETE /api/v1/unidades/{unitId}/mi-vinculo
 */
export const MyRentScreen: React.FC<MyRentProps> = ({ navigation, route }) => {
  const { unitId, title } = route.params;
  const [periodo, setPeriodo] = useState(route.params.periodo || getCurrentPeriodo());
  const [miRenta, setMiRenta] = useState<MiRentaResponse | null>(null);
  const [misPagos, setMisPagos] = useState<MisPagosResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      authApi.obtenerMiRentaPeriodo(unitId, periodo),
      authApi.listarMisPagosRenta(unitId),
    ])
      .then(([rentaData, pagosData]) => {
        if (!active) return;
        setMiRenta(rentaData);
        setMisPagos(pagosData);
        setErrorMsg(null);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError) {
          setErrorMsg(err.detail || err.message);
        } else {
          setErrorMsg("No pudimos consultar tu información de renta.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [unitId, periodo]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const [rentaData, pagosData] = await Promise.all([
        authApi.obtenerMiRentaPeriodo(unitId, periodo),
        authApi.listarMisPagosRenta(unitId),
      ]);
      setMiRenta(rentaData);
      setMisPagos(pagosData);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg("No pudimos actualizar tu renta.");
      }
    } finally {
      setRefreshing(false);
    }
  };

  const confirmLeave = () => {
    if (leaving) return;
    Alert.alert(
      "Salir de la unidad",
      "¿Confirmas que deseas finalizar tu vínculo con esta unidad?",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Sí, salir",
          style: "destructive",
          onPress: () => {
            void (async () => {
              setLeaving(true);
              try {
                await authApi.salirDeUnidad(unitId, true);
                navigation.goBack();
              } catch (err) {
                if (err instanceof ApiError) {
                  setErrorMsg(err.detail || err.message);
                } else {
                  setErrorMsg("No pudimos finalizar tu vínculo.");
                }
              } finally {
                setLeaving(false);
              }
            })();
          },
        },
      ]
    );
  };

  const badge = miRenta ? formatPaymentState(miRenta.estado) : null;

  return (
    <View style={styles.screen}>
      <PageHeader
        title={title || "Mi renta"}
        subtitle="Solo tu cuota e historial de pagos registrados"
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
        <PeriodSelector
          periodo={periodo}
          onChange={(next) => {
            setLoading(true);
            setPeriodo(next);
          }}
        />

        {errorMsg ? (
          <View style={styles.mb12}>
            <Note tone="gold" title="Aviso de renta">
              {errorMsg}
            </Note>
          </View>
        ) : null}

        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={colors.coral} />
            <Text style={styles.loadingText}>Cargando tu cuota de {periodo}...</Text>
          </View>
        ) : (
          <View style={styles.listGap}>
            {miRenta ? (
              <View style={styles.heroRentCard}>
                <View style={styles.rowBetween}>
                  <Text style={styles.heroOverline}>TU CUOTA · {miRenta.periodo}</Text>
                  {badge ? <Tag tone={badge.tone}>{badge.label}</Tag> : null}
                </View>
                <Text style={styles.heroAmount}>{money(miRenta.cuotaMxn)}</Text>
                <Text style={styles.heroSub}>
                  Pagado: {money(miRenta.pagadoMxn)} · Saldo pendiente:{" "}
                  {money(miRenta.saldoMxn)}
                </Text>
                <Text style={styles.heroSub}>Fecha de corte: {miRenta.fechaCorte}</Text>
              </View>
            ) : null}

            {miRenta?.aviso ? <Note tone="slate">{miRenta.aviso}</Note> : null}

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Historial de mis pagos</Text>
              {!misPagos || misPagos.pagos.length === 0 ? (
                <Text style={styles.cardMeta}>
                  Aún no hay pagos registrados para tu cuenta en esta unidad.
                </Text>
              ) : (
                <View style={styles.historyList}>
                  {misPagos.pagos.map((pago, idx) => (
                    <View
                      key={`${pago.periodo}-${pago.registradoEnUtc}-${idx}`}
                      style={styles.historyRow}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.historyTitle}>
                          Periodo {pago.periodo} · {money(pago.montoMxn)}
                        </Text>
                        <Text style={styles.cardMeta}>
                          Recibido: {pago.fechaRecepcion}
                        </Text>
                      </View>
                      <Tag tone="mint">Registrado</Tag>
                    </View>
                  ))}
                </View>
              )}
            </View>

            <Button
              variant="secondary"
              onPress={() =>
                navigation.navigate("UnitRepairs", {
                  unitId,
                  title,
                  canUpdateStatus: false,
                })
              }
              icon={<Icon name="tools" size={16} color={colors.ink} />}
            >
              Reparaciones de mi unidad
            </Button>

            <Button
              variant="danger"
              loading={leaving}
              disabled={leaving}
              onPress={confirmLeave}
              icon={<Icon name="logout" size={16} color={colors.white} />}
            >
              Salir de esta unidad
            </Button>
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const DEFAULT_CONCEPTS: { id: number; label: string; esFijo: boolean }[] = [
  { id: 0, label: "Renta base", esFijo: true },
  { id: 1, label: "Mantenimiento", esFijo: true },
  { id: 2, label: "Luz", esFijo: false },
  { id: 3, label: "Gas", esFijo: false },
];

type ConfigureRentProps = NativeStackScreenProps<
  RootStackParamList,
  "ConfigureRent"
>;

/**
 * Pantalla "Configurar renta y división" conectada a:
 * - PUT /api/v1/unidades/{unitId}/renta/{periodo}
 * - PUT /api/v1/unidades/{unitId}/renta/{periodo}/division
 * - GET /api/v1/unidades/{unitId}/inquilinos
 */
export const ConfigureRentScreen: React.FC<ConfigureRentProps> = ({
  navigation,
  route,
}) => {
  const { unitId, title } = route.params;
  const [periodo, setPeriodo] = useState(route.params.periodo || getCurrentPeriodo());
  const [rentaTotal, setRentaTotal] = useState("6000");
  const [diaCorte, setDiaCorte] = useState("5");
  const [concepts, setConcepts] = useState(DEFAULT_CONCEPTS);

  const [tenants, setTenants] = useState<InquilinoResponse[]>([]);
  const [splitMethodLabel, setSplitMethodLabel] = useState<"Partes iguales" | "Personalizado">(
    "Partes iguales"
  );
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>({});

  const [savingConfig, setSavingConfig] = useState(false);
  const [savingSplit, setSavingSplit] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "mint" | "danger" | "gold";
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    authApi
      .listarInquilinosUnidad(unitId)
      .then((list) => {
        if (!active) return;
        setTenants(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (!active) return;
        setTenants([]);
      });
    return () => {
      active = false;
    };
  }, [unitId]);

  const handleSaveConfig = async () => {
    if (savingConfig) return;
    const totalNum = Number(rentaTotal);
    const dayNum = Number(diaCorte);
    if (!Number.isFinite(totalNum) || totalNum <= 0) {
      setFeedback({ tone: "danger", text: "Ingresa una renta mensual válida mayor a 0." });
      return;
    }
    if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 28) {
      setFeedback({ tone: "danger", text: "El día de corte debe estar entre 1 y 28." });
      return;
    }

    setSavingConfig(true);
    setFeedback(null);
    try {
      const payloadConceptos: ConceptoRentaInput[] = concepts.map((c) => ({
        nombre: c.id,
        esFijo: c.esFijo,
      }));
      const res = await authApi.configurarRentaPeriodo(unitId, periodo, {
        rentaTotalMxn: totalNum,
        diaCorte: dayNum,
        conceptos: payloadConceptos,
      });
      setFeedback({
        tone: "mint",
        text: res.aviso || `Configuración de ${periodo} guardada correctamente.`,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setFeedback({ tone: "danger", text: err.detail || err.message });
      } else {
        setFeedback({
          tone: "danger",
          text: "No pudimos guardar la configuración de renta.",
        });
      }
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveSplit = async () => {
    if (savingSplit) return;
    if (tenants.length === 0) {
      setFeedback({
        tone: "gold",
        text: "Primero vincula al menos un inquilino para dividir la renta.",
      });
      return;
    }
    const totalNum = Number(rentaTotal) || 0;
    const isEqual = splitMethodLabel === "Partes iguales";
    const equalShare =
      tenants.length > 0 ? Math.round((totalNum / tenants.length) * 100) / 100 : 0;

    const cuotas = tenants.map((t) => ({
      inquilinoAccountId: t.accountId,
      montoMxn: isEqual ? equalShare : Number(customAmounts[t.accountId] || "0"),
    }));

    setSavingSplit(true);
    setFeedback(null);
    try {
      const res = await authApi.dividirRentaPeriodo(unitId, periodo, {
        metodo: isEqual ? "Igual" : "Personalizada",
        cuotas,
      });
      setFeedback({
        tone: "mint",
        text: res.aviso || `División de renta para ${periodo} guardada.`,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setFeedback({ tone: "danger", text: err.detail || err.message });
      } else {
        setFeedback({
          tone: "danger",
          text: "No pudimos guardar la división de renta.",
        });
      }
    } finally {
      setSavingSplit(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <PageHeader
        title={title || "Configurar renta"}
        subtitle="Define monto total, día de corte y división"
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        <PeriodSelector periodo={periodo} onChange={setPeriodo} />

        {feedback ? (
          <View style={styles.mb12}>
            <Note tone={feedback.tone}>{feedback.text}</Note>
          </View>
        ) : null}

        <View style={styles.listGap}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>1. Datos del periodo ({periodo})</Text>

            <Field label="Renta mensual total (MXN)">
              <TextInput
                value={rentaTotal}
                onChangeText={setRentaTotal}
                keyboardType="numeric"
                style={inputStyle(false)}
                accessibilityLabel="Renta mensual total"
              />
            </Field>

            <Field label="Día de corte (1 a 28)">
              <TextInput
                value={diaCorte}
                onChangeText={setDiaCorte}
                keyboardType="numeric"
                maxLength={2}
                style={inputStyle(false)}
                accessibilityLabel="Día de corte"
              />
            </Field>

            <Text style={styles.filterLabel}>Conceptos incluidos (toca para alternar Fijo / Variable)</Text>
            <View style={styles.conceptsWrap}>
              {concepts.map((c) => (
                <Pressable
                  key={c.id}
                  accessibilityRole="button"
                  onPress={() =>
                    setConcepts((prev) =>
                      prev.map((item) =>
                        item.id === c.id ? { ...item, esFijo: !item.esFijo } : item
                      )
                    )
                  }
                  style={styles.conceptChip}
                >
                  <Text style={styles.conceptChipText}>
                    {c.label}: {c.esFijo ? "Fijo" : "Variable"}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Button
              loading={savingConfig}
              disabled={savingConfig}
              onPress={handleSaveConfig}
            >
              Guardar configuración de renta
            </Button>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              2. División entre inquilinos ({tenants.length})
            </Text>

            <Choice
              options={["Partes iguales", "Personalizado"]}
              value={splitMethodLabel}
              onChange={(opt) =>
                setSplitMethodLabel(opt as "Partes iguales" | "Personalizado")
              }
            />

            {tenants.length === 0 ? (
              <Text style={styles.cardMeta}>
                No hay inquilinos vinculados en esta unidad todavía.
              </Text>
            ) : (
              <View style={styles.historyList}>
                {tenants.map((t) => (
                  <View key={t.accountId} style={styles.splitRow}>
                    <Text style={[styles.historyTitle, { flex: 1 }]}>
                      {t.nombreCompleto}
                    </Text>
                    {splitMethodLabel === "Personalizado" ? (
                      <TextInput
                        value={customAmounts[t.accountId] ?? ""}
                        onChangeText={(val) =>
                          setCustomAmounts((prev) => ({
                            ...prev,
                            [t.accountId]: val,
                          }))
                        }
                        placeholder="MXN"
                        keyboardType="numeric"
                        style={[inputStyle(false), { width: 110 }]}
                      />
                    ) : (
                      <Tag tone="mint">
                        {money(
                          Math.round(((Number(rentaTotal) || 0) / tenants.length) * 100) /
                            100
                        )}
                      </Tag>
                    )}
                  </View>
                ))}
              </View>
            )}

            <Button
              variant="secondary"
              loading={savingSplit}
              disabled={savingSplit}
              onPress={handleSaveSplit}
            >
              Guardar división de renta
            </Button>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

type RentControlProps = NativeStackScreenProps<RootStackParamList, "RentControl">;

/**
 * Pantalla "Control de rentas" (arrendador) conectada a:
 * - GET /api/v1/unidades/{unitId}/renta/{periodo}/pagos
 * - GET /api/v1/unidades/{unitId}/inquilinos
 */
export const RentControlScreen: React.FC<RentControlProps> = ({
  navigation,
  route,
}) => {
  const { unitId, title } = route.params;
  const [periodo, setPeriodo] = useState(route.params.periodo || getCurrentPeriodo());
  const [payments, setPayments] = useState<EstadoPagosRentaResponse | null>(null);
  const [tenantNames, setTenantNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      authApi.listarPagosRentaUnidad(unitId, periodo),
      authApi.listarInquilinosUnidad(unitId).catch(() => [] as InquilinoResponse[]),
    ])
      .then(([pagosData, tenantsList]) => {
        if (!active) return;
        setPayments(pagosData);
        const map: Record<string, string> = {};
        for (const t of tenantsList) {
          map[t.accountId] = t.nombreCompleto;
        }
        setTenantNames(map);
        setErrorMsg(null);
      })
      .catch((err) => {
        if (!active) return;
        setPayments(null);
        if (err instanceof ApiError) {
          setErrorMsg(err.detail || err.message);
        } else {
          setErrorMsg("No pudimos consultar el control de pagos.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [unitId, periodo]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const [pagosData, tenantsList] = await Promise.all([
        authApi.listarPagosRentaUnidad(unitId, periodo),
        authApi.listarInquilinosUnidad(unitId).catch(() => [] as InquilinoResponse[]),
      ]);
      setPayments(pagosData);
      const map: Record<string, string> = {};
      for (const t of tenantsList) {
        map[t.accountId] = t.nombreCompleto;
      }
      setTenantNames(map);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg("No pudimos actualizar el control de pagos.");
      }
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <View style={styles.screen}>
      <PageHeader
        title={title || "Control de rentas"}
        subtitle={`Pagos registrados · ${periodo}`}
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
        <PeriodSelector
          periodo={periodo}
          onChange={(next) => {
            setLoading(true);
            setPeriodo(next);
          }}
        />

        <View style={styles.mb12}>
          <Button
            variant="secondary"
            size="sm"
            onPress={() =>
              navigation.navigate("ConfigureRent", {
                unitId,
                periodo,
                title,
              })
            }
            icon={<Icon name="sliders" size={16} color={colors.ink} />}
          >
            Configurar renta y división del periodo
          </Button>
        </View>

        {payments?.aviso ? (
          <View style={styles.mb12}>
            <Note tone="slate">{payments.aviso}</Note>
          </View>
        ) : null}

        {errorMsg ? (
          <View style={styles.mb12}>
            <Note tone="gold" title="Periodo sin configurar o no disponible">
              {errorMsg}
            </Note>
          </View>
        ) : null}

        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={colors.coral} />
            <Text style={styles.loadingText}>Cargando pagos de {periodo}...</Text>
          </View>
        ) : !payments || payments.inquilinos.length === 0 ? (
          <View style={styles.emptyCard}>
            <Icon name="wallet" size={28} color={colors.coralDark} />
            <Text style={styles.emptyTitle}>Sin cuotas asignadas en {periodo}</Text>
            <Text style={styles.emptySub}>
              Configura el monto mensual y la división entre inquilinos para llevar el control de pagos.
            </Text>
          </View>
        ) : (
          <View style={styles.listGap}>
            <Text style={styles.cardMeta}>Fecha de corte: {payments.fechaCorte}</Text>
            {payments.inquilinos.map((inq) => {
              const badge = formatPaymentState(inq.estado);
              const name =
                tenantNames[inq.inquilinoAccountId] ||
                `Inquilino ${inq.inquilinoAccountId.slice(0, 8)}`;
              return (
                <View key={inq.inquilinoAccountId} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{name}</Text>
                    <Tag tone={badge.tone}>{badge.label}</Tag>
                  </View>
                  <Text style={styles.cardMeta}>
                    Cuota: {money(inq.cuotaMxn)} · Pagado: {money(inq.pagadoMxn)} · Saldo:{" "}
                    {money(inq.saldoMxn)}
                  </Text>
                  <Button
                    size="sm"
                    onPress={() =>
                      navigation.navigate("RegisterPayment", {
                        unitId,
                        periodo,
                        tenantAccountId: inq.inquilinoAccountId,
                        tenantName: name,
                        suggestedAmount: inq.saldoMxn > 0 ? inq.saldoMxn : inq.cuotaMxn,
                      })
                    }
                  >
                    Registrar pago recibido
                  </Button>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
};

type RegisterPaymentProps = NativeStackScreenProps<
  RootStackParamList,
  "RegisterPayment"
>;

/**
 * Pantalla "Registrar pago recibido" conectada a:
 * - POST /api/v1/unidades/{unitId}/renta/{periodo}/pagos/{tenantAccountId}
 */
export const RegisterPaymentScreen: React.FC<RegisterPaymentProps> = ({
  navigation,
  route,
}) => {
  const { unitId, periodo, tenantAccountId, tenantName, suggestedAmount } =
    route.params;

  const [monto, setMonto] = useState(
    suggestedAmount ? String(suggestedAmount) : ""
  );
  const [fechaRecepcion, setFechaRecepcion] = useState(getTodayIsoDate);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "mint" | "danger";
    text: string;
  } | null>(null);

  const handleSubmit = async () => {
    if (submitting) return;
    const amountNum = Number(monto);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setFeedback({ tone: "danger", text: "Ingresa un monto válido mayor a 0." });
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaRecepcion.trim())) {
      setFeedback({
        tone: "danger",
        text: "Usa el formato de fecha YYYY-MM-DD (ejemplo: 2026-11-24).",
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await authApi.registrarPagoRenta(unitId, periodo, tenantAccountId, {
        montoMxn: amountNum,
        fechaRecepcion: fechaRecepcion.trim(),
      });
      setFeedback({
        tone: "mint",
        text:
          res.aviso ||
          `Pago de ${money(res.montoMxn)} registrado correctamente para ${periodo}.`,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setFeedback({ tone: "danger", text: err.detail || err.message });
      } else {
        setFeedback({
          tone: "danger",
          text: "No pudimos registrar el pago en este momento.",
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
        title="Registrar pago"
        subtitle={`${tenantName || "Inquilino"} · Periodo ${periodo}`}
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.mb12}>
          <Note tone="slate">
            Registro informativo del arrendador. UniHome no procesa cobros ni transferencias bancarias.
          </Note>
        </View>

        {feedback ? (
          <View style={styles.mb12}>
            <Note tone={feedback.tone}>{feedback.text}</Note>
          </View>
        ) : null}

        <View style={styles.card}>
          <Field label="Monto recibido (MXN)">
            <TextInput
              value={monto}
              onChangeText={setMonto}
              keyboardType="numeric"
              placeholder="Ej. 3200"
              placeholderTextColor={colors.slate400}
              style={inputStyle(false)}
              accessibilityLabel="Monto recibido"
            />
          </Field>

          <Field label="Fecha de recepción (YYYY-MM-DD)">
            <TextInput
              value={fechaRecepcion}
              onChangeText={setFechaRecepcion}
              placeholder="2026-11-24"
              placeholderTextColor={colors.slate400}
              style={inputStyle(false)}
              accessibilityLabel="Fecha de recepción"
            />
          </Field>

          <Button
            loading={submitting}
            disabled={submitting}
            onPress={handleSubmit}
            icon={<Icon name="check" size={16} color={colors.white} />}
          >
            Confirmar registro de pago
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
  periodBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.slate50,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    padding: 8,
    marginBottom: 14,
  },
  periodBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
  },
  periodCenter: {
    alignItems: "center",
  },
  periodLabel: {
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 1,
    color: colors.slate500,
  },
  periodValue: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
    fontFamily: fonts.display,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.ink,
    fontFamily: fonts.display,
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
  bigAmount: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.ink,
    fontFamily: fonts.display,
  },
  cardMeta: {
    fontSize: 13,
    color: colors.slate600,
    lineHeight: 18,
  },
  inlineBtns: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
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
    gap: 10,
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
  emptyActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },
  heroRentCard: {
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
    fontSize: 13,
    color: colors.coralSoft,
  },
  historyList: {
    gap: 8,
  },
  historyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.slate50,
    borderWidth: 1,
    borderColor: colors.line,
  },
  historyTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.ink,
  },
  filterLabel: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.slate700,
  },
  conceptsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  conceptChip: {
    minHeight: 40,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.slate100,
    borderWidth: 1,
    borderColor: colors.line,
    justifyContent: "center",
  },
  conceptChipText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.ink,
  },
  splitRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 6,
  },
  embeddedHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 14,
    padding: 15,
    borderRadius: 20,
    backgroundColor: colors.goldSoft,
    borderWidth: 1,
    borderColor: "#f4df9e",
  },
  embeddedHeroIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: "#faecc2",
    alignItems: "center",
    justifyContent: "center",
  },
  embeddedTitle: {
    fontSize: 21,
    fontWeight: "800",
    color: colors.ink,
    fontFamily: fonts.display,
  },
  embeddedSub: {
    fontSize: 12.5,
    color: colors.goldDark,
    marginTop: 2,
  },
});

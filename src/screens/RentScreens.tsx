import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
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
import { useOptionalAppData } from "../context/AppDataContext";
import { money } from "../data/listingsCatalog";
import {
  ApiError,
  authApi,
  type ConceptoRentaInput,
  type ConceptoRentaNombre,
  type EstadoOcupacionUnidad,
  type EstadoPagoRenta,
  type EstadoPagosRentaResponse,
  type InquilinoResponse,
  type MiPropiedadResponse,
  type MiRentaResponse,
  type MiResumenRentaResponse,
  type MisPagosResponse,
  type ServicioResponse,
  type UnidadFichaResponse,
  type UnidadResponse,
} from "../services/authApi";
import { normalizeAccountId, sessionStorage } from "../services/sessionStorage";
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

const MONTH_NAMES_SHORT = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];

const MONTH_NAMES_FULL = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

function formatReadableIsoDate(isoDate: string): string {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return isoDate;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const day = match[3];
  const monthLabel = MONTH_NAMES_SHORT[monthIdx] ?? match[2];
  return `${day} ${monthLabel} ${year}`;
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

export function formatPaymentState(estado: EstadoPagoRenta): {
  label: string;
  tone: "mint" | "gold" | "coral" | "slate";
} {
  if (estado === "Registrado" || estado === 2) {
    return { label: "Pagado", tone: "mint" };
  }
  if (estado === "Parcial" || estado === 1) {
    return { label: "Parcial", tone: "gold" };
  }
  if (estado === "Pendiente" || estado === 0) {
    return { label: "Pendiente", tone: "coral" };
  }
  return { label: String(estado), tone: "slate" };
}

/**
 * Normaliza el saldo pendiente del inquilino: en `GET /mi-resumen-renta/{periodo}`
 * el backend calcula `pagado - cuota` (negativo cuando hay adeudo), mientras que
 * en `GET .../mi-renta` devuelve el faltante positivo.
 */
export function resolvePendingBalanceMxn(
  cuotaMxn: number,
  pagadoMxn: number,
  rawSaldoMxn: number
): number {
  const fromDiff = Math.round(Math.max(0, cuotaMxn - pagadoMxn) * 100) / 100;
  if (fromDiff > 0 || pagadoMxn >= cuotaMxn) {
    return fromDiff;
  }
  return Math.round(Math.abs(rawSaldoMxn) * 100) / 100;
}

/**
 * Calcula las cuotas en partes iguales en centavos con el mismo orden ordinal
 * por `accountId` (formato Guid "N") que aplica `RentPeriod.ApplyEqualSplit` en backend.
 */
export function computeEqualSharesMxn(
  totalMxn: number,
  tenants: InquilinoResponse[]
): Record<string, number> {
  const result: Record<string, number> = {};
  if (tenants.length === 0 || !Number.isFinite(totalMxn) || totalMxn <= 0) {
    return result;
  }
  const totalCents = Math.round(totalMxn * 100);
  const count = tenants.length;
  const baseCents = Math.floor(totalCents / count);
  const remainder = totalCents % count;
  const ordered = [...tenants].sort((a, b) =>
    normalizeAccountId(a.accountId).localeCompare(normalizeAccountId(b.accountId))
  );
  ordered.forEach((tenant, idx) => {
    const cents = baseCents + (idx < remainder ? 1 : 0);
    result[tenant.accountId] = cents / 100;
  });
  return result;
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

interface UnitDirectoryEntry {
  unitId: string;
  propertyName: string;
  roomLabel: string;
  fullTitle: string;
  estado: EstadoOcupacionUnidad;
}

function buildUnitDirectory(
  properties: MiPropiedadResponse[]
): Record<string, UnitDirectoryEntry> {
  const map: Record<string, UnitDirectoryEntry> = {};
  for (const prop of properties) {
    prop.habitaciones.forEach((room, idx) => {
      const roomLabel = `${room.tipoUnidad} #${idx + 1}`;
      map[room.id] = {
        unitId: room.id,
        propertyName: prop.nombre,
        roomLabel,
        fullTitle: `${roomLabel} · ${prop.nombre}`,
        estado: room.estado,
      };
    });
  }
  return map;
}

type RentSummaryProps = NativeStackScreenProps<RootStackParamList, "RentSummary">;

export interface RentSummaryContentProps {
  navigation: {
    navigate: RentSummaryProps["navigation"]["navigate"];
    goBack?: () => void;
    addListener?: RentSummaryProps["navigation"]["addListener"];
  };
  isApprovedLandlord: boolean;
  isLinkedTenant: boolean;
  embedded?: boolean;
  onOpenSpaces?: () => void;
}

/**
 * Vista reutilizable "Cobros / Mi renta" (usada como pestaña principal con tabBar visible
 * y también como ruta de stack RentSummaryScreen).
 * Conectada a:
 * - GET /api/v1/mi-resumen-renta/{periodo}
 * - GET /api/v1/mis-propiedades (para resolver nombres reales de inmuebles/unidades y detectar espacios ocupados sin configurar)
 */
export const RentSummaryContent: React.FC<RentSummaryContentProps> = ({
  navigation,
  isApprovedLandlord,
  isLinkedTenant,
  embedded = false,
  onOpenSpaces,
}) => {
  const appData = useOptionalAppData();
  const [periodo, setPeriodo] = useState(getCurrentPeriodo);
  const [summary, setSummary] = useState<MiResumenRentaResponse | null>(null);
  const [unitDirectory, setUnitDirectory] = useState<Record<string, UnitDirectoryEntry>>({});
  const [tenantUnitLabels, setTenantUnitLabels] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const hasMountedFocusRef = useRef(false);

  const resolveTenantLabels = useCallback(
    async (tenantList: MiResumenRentaResponse["comoInquilino"]) => {
      if (!Array.isArray(tenantList) || tenantList.length === 0) return;
      const listings = appData?.listings ?? [];
      const convList =
        typeof authApi.listarConversaciones === "function"
          ? await Promise.resolve(authApi.listarConversaciones()).catch(() => [])
          : [];
      const safeConvs = Array.isArray(convList) ? convList : [];

      const entries = await Promise.all(
        tenantList.map(async (item) => {
          const listingMatch = listings.find((l) => l.id === item.unitId);
          if (listingMatch?.name) {
            return [item.unitId, listingMatch.name] as const;
          }
          const ficha =
            typeof authApi.obtenerFichaUnidad === "function"
              ? await Promise.resolve(authApi.obtenerFichaUnidad(item.unitId)).catch(
                  () => null
                )
              : null;
          if (ficha) {
            return [
              item.unitId,
              `${ficha.tipoUnidad} · ${ficha.tipoPropiedad}`,
            ] as const;
          }
          const convMatch = safeConvs.find((c) => c.unidadId === item.unitId);
          if (convMatch) {
            return [
              item.unitId,
              `${convMatch.tipoUnidad} · ${money(convMatch.precioMensualPorLugarMxn)}/mes`,
            ] as const;
          }
          return [item.unitId, "Mi alojamiento vinculado"] as const;
        })
      );
      setTenantUnitLabels((prev) => ({
        ...prev,
        ...Object.fromEntries(entries),
      }));
    },
    [appData?.listings]
  );

  const loadSummaryAndUnits = useCallback(
    async (targetPeriodo: string, isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMsg(null);
      try {
        const [summaryData, propsData] = await Promise.all([
          authApi.obtenerMiResumenRenta(targetPeriodo),
          isApprovedLandlord && typeof authApi.listarMisPropiedades === "function"
            ? Promise.resolve(authApi.listarMisPropiedades()).catch(
                () => [] as MiPropiedadResponse[]
              )
            : Promise.resolve([] as MiPropiedadResponse[]),
        ]);
        setSummary(summaryData);
        if (Array.isArray(propsData) && propsData.length > 0) {
          setUnitDirectory(buildUnitDirectory(propsData));
        }
        if (summaryData?.comoInquilino?.length) {
          void resolveTenantLabels(summaryData.comoInquilino);
        }
      } catch (err) {
        setSummary(null);
        if (err instanceof ApiError) {
          setErrorMsg(err.detail || err.message);
        } else {
          setErrorMsg("No pudimos consultar tu resumen de rentas.");
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isApprovedLandlord, resolveTenantLabels]
  );

  useEffect(() => {
    let active = true;
    Promise.all([
      authApi.obtenerMiResumenRenta(periodo),
      isApprovedLandlord && typeof authApi.listarMisPropiedades === "function"
        ? Promise.resolve(authApi.listarMisPropiedades()).catch(
            () => [] as MiPropiedadResponse[]
          )
        : Promise.resolve([] as MiPropiedadResponse[]),
    ])
      .then(([data, propsData]) => {
        if (!active) return;
        setSummary(data);
        if (Array.isArray(propsData) && propsData.length > 0) {
          setUnitDirectory(buildUnitDirectory(propsData));
        }
        if (data?.comoInquilino?.length) {
          void resolveTenantLabels(data.comoInquilino);
        }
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
  }, [isApprovedLandlord, periodo, resolveTenantLabels]);

  useEffect(() => {
    if (typeof navigation.addListener !== "function") return;
    const unsubscribe = navigation.addListener("focus", () => {
      void loadSummaryAndUnits(periodo, true);
    });
    return unsubscribe;
  }, [loadSummaryAndUnits, navigation, periodo]);

  useEffect(() => {
    if (typeof navigation.addListener !== "function") return;
    const unsubscribe = navigation.addListener("focus", () => {
      if (!hasMountedFocusRef.current) {
        hasMountedFocusRef.current = true;
        return;
      }
      void loadSummaryAndUnits(periodo, true);
    });
    return unsubscribe;
  }, [loadSummaryAndUnits, navigation, periodo]);

  const ownerItems = summary?.comoPropietario ?? [];
  const tenantItems = summary?.comoInquilino ?? [];
  const configuredUnitIds = new Set(ownerItems.map((i) => i.unitId));
  const unconfiguredOccupiedUnits = Object.values(unitDirectory).filter(
    (u) => u.estado === "Ocupado" && !configuredUnitIds.has(u.unitId)
  );

  const isEmpty =
    !loading &&
    ownerItems.length === 0 &&
    unconfiguredOccupiedUnits.length === 0 &&
    tenantItems.length === 0;

  const totalExpectedMxn = ownerItems.reduce((acc, i) => acc + i.rentaTotalMxn, 0);
  const totalCollectedMxn = ownerItems.reduce((acc, i) => acc + i.recaudadoMxn, 0);
  const totalPendingMxn = ownerItems.reduce(
    (acc, i) => acc + Math.max(0, i.pendienteMxn),
    0
  );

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
            onRefresh={() => void loadSummaryAndUnits(periodo, true)}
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
          <View style={[styles.mb12, { gap: 10 }]}>
            <Note tone="danger" title="Error al consultar rentas">
              {errorMsg}
            </Note>
            <Button
              variant="secondary"
              size="sm"
              full={false}
              onPress={() => void loadSummaryAndUnits(periodo, false)}
            >
              Reintentar
            </Button>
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
                ? "Vincula un inquilino y configura el cobro mensual desde Mis espacios para seguir tus rentas aquí."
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
              <View style={styles.kpiGrid}>
                <View style={styles.kpiItem}>
                  <Text style={styles.kpiLabel}>Esperado</Text>
                  <Text style={styles.kpiValue}>{money(totalExpectedMxn)}</Text>
                </View>
                <View style={styles.kpiItem}>
                  <Text style={styles.kpiLabel}>Recaudado</Text>
                  <Text style={[styles.kpiValue, { color: colors.mintDark }]}>
                    {money(totalCollectedMxn)}
                  </Text>
                </View>
                <View style={styles.kpiItem}>
                  <Text style={styles.kpiLabel}>Por cobrar</Text>
                  <Text
                    style={[
                      styles.kpiValue,
                      { color: totalPendingMxn > 0 ? colors.coralDark : colors.ink },
                    ]}
                  >
                    {money(totalPendingMxn)}
                  </Text>
                </View>
              </View>
            ) : null}

            {unconfiguredOccupiedUnits.length > 0 ? (
              <View style={styles.listGap}>
                <Text style={styles.sectionTitle}>
                  Unidades ocupadas sin cobro en {periodo}
                </Text>
                {unconfiguredOccupiedUnits.map((u) => (
                  <View key={`unconf-${u.unitId}`} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.cardTitle}>{u.roomLabel}</Text>
                        <Text style={styles.cardMeta}>{u.propertyName}</Text>
                      </View>
                      <Tag tone="coral">Sin configurar</Tag>
                    </View>
                    <Text style={styles.cardMeta}>
                      Esta unidad tiene ocupación activa pero aún no cuenta con renta configurada para {periodo}.
                    </Text>
                    <Button
                      size="sm"
                      onPress={() =>
                        navigation.navigate("ConfigureRent", {
                          unitId: u.unitId,
                          periodo,
                          title: u.fullTitle,
                        })
                      }
                      icon={<Icon name="sliders" size={14} color={colors.white} />}
                    >
                      Configurar cobro
                    </Button>
                  </View>
                ))}
              </View>
            ) : null}

            {ownerItems.length > 0 ? (
              <View style={styles.listGap}>
                <Text style={styles.sectionTitle}>Mis espacios en {periodo}</Text>
                {ownerItems.map((item) => {
                  const dirEntry = unitDirectory[item.unitId];
                  const unitDisplayTitle =
                    dirEntry?.fullTitle || `Unidad ${item.unitId.slice(0, 8)}`;
                  const statusTag: {
                    label: string;
                    tone: "mint" | "gold" | "coral";
                  } = item.divisionPendiente
                    ? { label: "División pendiente", tone: "gold" }
                    : item.pendienteMxn <= 0
                      ? { label: "Pagado", tone: "mint" }
                      : item.recaudadoMxn > 0
                        ? { label: "Pago parcial", tone: "gold" }
                        : { label: "Pendiente de cobro", tone: "coral" };

                  return (
                    <View key={`owner-${item.unitId}`} style={styles.card}>
                      <View style={styles.rowBetween}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.cardTitle}>
                            {dirEntry ? dirEntry.roomLabel : unitDisplayTitle}
                          </Text>
                          {dirEntry ? (
                            <Text style={styles.cardMeta}>{dirEntry.propertyName}</Text>
                          ) : null}
                        </View>
                        <Tag tone={statusTag.tone}>{statusTag.label}</Tag>
                      </View>
                      <Text style={styles.bigAmount}>
                        {money(item.recaudadoMxn)} / {money(item.rentaTotalMxn)}
                      </Text>
                      <Text style={styles.cardMeta}>
                        {item.pendienteMxn > 0
                          ? `Pendiente por cobrar: ${money(item.pendienteMxn)}`
                          : "Renta cubierta en su totalidad"}
                      </Text>
                      <View style={styles.inlineBtns}>
                        <View style={{ flex: 1 }}>
                          <Button
                            size="sm"
                            onPress={() =>
                              navigation.navigate("RentControl", {
                                unitId: item.unitId,
                                periodo,
                                title: unitDisplayTitle,
                              })
                            }
                          >
                            {item.divisionPendiente ? "Ver detalle" : "Registrar / Ver pagos"}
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
                                title: unitDisplayTitle,
                              })
                            }
                          >
                            {item.divisionPendiente ? "Asignar cuotas" : "Editar cobro"}
                          </Button>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : null}

            {tenantItems.length > 0 ? (
              <View style={styles.listGap}>
                <Text style={styles.sectionTitle}>Como inquilino</Text>
                {tenantItems.map((item) => {
                  const badge = formatPaymentState(item.estado);
                  const pendingBalance = resolvePendingBalanceMxn(
                    item.cuotaMxn,
                    item.pagadoMxn,
                    item.saldoMxn
                  );
                  const tenantLabel =
                    tenantUnitLabels[item.unitId] || "Mi alojamiento vinculado";
                  return (
                    <Pressable
                      key={`tenant-${item.unitId}`}
                      accessibilityRole="button"
                      onPress={() =>
                        navigation.navigate("MyRent", {
                          unitId: item.unitId,
                          periodo,
                          title: tenantLabel,
                        })
                      }
                      style={styles.card}
                    >
                      <View style={styles.rowBetween}>
                        <Text style={styles.cardTitle}>{tenantLabel}</Text>
                        <Tag tone={badge.tone}>{badge.label}</Tag>
                      </View>
                      <Text style={styles.bigAmount}>{money(item.cuotaMxn)}</Text>
                      <Text style={styles.cardMeta}>
                        Pagado: {money(item.pagadoMxn)} · Saldo pendiente:{" "}
                        {money(pendingBalance)}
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
  const appData = useOptionalAppData();
  const [periodo, setPeriodo] = useState(route.params.periodo || getCurrentPeriodo());
  const [miRenta, setMiRenta] = useState<MiRentaResponse | null>(null);
  const [misPagos, setMisPagos] = useState<MisPagosResponse | null>(null);
  const [unitFicha, setUnitFicha] = useState<UnidadFichaResponse | null>(null);
  const [convUnitLabel, setConvUnitLabel] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [openingChat, setOpeningChat] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    sessionStorage.addLinkedUnitId?.(unitId);
    const fichaPromise =
      typeof authApi.obtenerFichaUnidad === "function"
        ? Promise.resolve(authApi.obtenerFichaUnidad(unitId)).catch(() => null)
        : Promise.resolve(null);
    const convsPromise =
      typeof authApi.listarConversaciones === "function"
        ? Promise.resolve(authApi.listarConversaciones()).catch(() => [])
        : Promise.resolve([]);

    Promise.all([
      authApi.obtenerMiRentaPeriodo(unitId, periodo),
      authApi.listarMisPagosRenta(unitId),
      fichaPromise,
      convsPromise,
    ])
      .then(([rentaData, pagosData, fichaData, convList]) => {
        if (!active) return;
        setMiRenta(rentaData);
        setMisPagos(pagosData);
        if (fichaData) setUnitFicha(fichaData);
        const convMatch = Array.isArray(convList)
          ? convList.find((c) => c.unidadId === unitId)
          : undefined;
        if (convMatch) {
          setConvUnitLabel(
            `${convMatch.tipoUnidad} · ${money(convMatch.precioMensualPorLugarMxn)}/mes`
          );
        }
        setErrorMsg(null);
      })
      .catch((err) => {
        if (!active) return;
        fichaPromise.then((f) => {
          if (active && f) setUnitFicha(f);
        });
        convsPromise.then((convList) => {
          if (!active) return;
          const convMatch = Array.isArray(convList)
            ? convList.find((c) => c.unidadId === unitId)
            : undefined;
          if (convMatch) {
            setConvUnitLabel(
              `${convMatch.tipoUnidad} · ${money(convMatch.precioMensualPorLugarMxn)}/mes`
            );
          }
        });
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
      const fichaPromise =
        typeof authApi.obtenerFichaUnidad === "function"
          ? Promise.resolve(authApi.obtenerFichaUnidad(unitId)).catch(() => null)
          : Promise.resolve(null);
      const [rentaData, pagosData, fichaData] = await Promise.all([
        authApi.obtenerMiRentaPeriodo(unitId, periodo),
        authApi.listarMisPagosRenta(unitId),
        fichaPromise,
      ]);
      setMiRenta(rentaData);
      setMisPagos(pagosData);
      if (fichaData) setUnitFicha(fichaData);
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

  const listingMatch = appData?.listings?.find((l) => l.id === unitId);
  const cleanPassedTitle =
    title &&
    !/^Mi alojamiento(\s*\([0-9a-f]{8}\)|\s+vinculado)?$/i.test(title.trim())
      ? title
      : null;
  const effectiveUnitTitle =
    cleanPassedTitle ||
    listingMatch?.name ||
    (unitFicha ? `${unitFicha.tipoUnidad} · ${unitFicha.tipoPropiedad}` : null) ||
    convUnitLabel ||
    "Mi alojamiento vinculado";

  const badge = miRenta ? formatPaymentState(miRenta.estado) : null;
  const pendingBalance = miRenta
    ? resolvePendingBalanceMxn(miRenta.cuotaMxn, miRenta.pagadoMxn, miRenta.saldoMxn)
    : 0;
  const isPaid =
    miRenta?.estado === "Registrado" ||
    miRenta?.estado === 2 ||
    (miRenta ? pendingBalance <= 0 : false);

  const handleOpenLandlordChat = async (withPaymentNotice: boolean) => {
    if (openingChat) return;
    setOpeningChat(true);
    setErrorMsg(null);
    const amountToReport =
      pendingBalance > 0 ? pendingBalance : (miRenta?.cuotaMxn ?? 0);
    const draftMessage = withPaymentNotice
      ? `Hola, ya realicé el pago de ${money(amountToReport)} correspondiente a ${miRenta?.periodo ?? periodo}. Referencia/nota: `
      : undefined;

    try {
      const convList =
        typeof authApi.listarConversaciones === "function"
          ? await Promise.resolve(authApi.listarConversaciones()).catch(() => [])
          : [];
      const existing = Array.isArray(convList)
        ? convList.find((c) => c.unidadId === unitId)
        : undefined;

      if (existing) {
        navigation.navigate("ChatThread", {
          conversationId: existing.conversacionId,
          otherName: existing.otroNombreCompleto,
          unitTitle: effectiveUnitTitle,
          otherAccountId: existing.otroAccountId,
          unitId,
          initialDraft: draftMessage,
        });
        return;
      }

      const created = await authApi.iniciarConversacion(unitId);
      void sessionStorage.markConversationRead(created.conversacionId, created.creadaEn);
      navigation.navigate("ChatThread", {
        conversationId: created.conversacionId,
        otherName: created.otroNombreCompleto || "Arrendador",
        unitTitle: effectiveUnitTitle,
        otherAccountId: created.otroAccountId,
        unitId,
        initialDraft: draftMessage,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg("No pudimos abrir el chat con tu arrendador en este momento.");
      }
    } finally {
      setOpeningChat(false);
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
                sessionStorage.removeLinkedUnitId?.(unitId);
                void appData?.refreshProfile();
                void appData?.refreshExploration();
                void appData?.refreshVisits?.();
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

  return (
    <View style={styles.screen}>
      <PageHeader
        title={effectiveUnitTitle}
        subtitle="Tu cuota mensual, avisos de pago e historial"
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
          <View style={[styles.mb12, { gap: 10 }]}>
            <Note tone="gold" title="Aviso de renta">
              {errorMsg}
            </Note>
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
            <Text style={styles.loadingText}>Cargando tu cuota de {periodo}...</Text>
          </View>
        ) : (
          <View style={styles.listGap}>
            {miRenta ? (
              <View
                testID="hero-rent-card"
                style={[
                  styles.heroRentCard,
                  isPaid
                    ? styles.heroRentCardPaid
                    : miRenta.estado === "Parcial" || miRenta.estado === 1
                      ? styles.heroRentCardPartial
                      : styles.heroRentCardPending,
                ]}
              >
                <View style={styles.rowBetween}>
                  <Text
                    style={[
                      styles.heroOverline,
                      isPaid
                        ? styles.heroOverlinePaid
                        : miRenta.estado === "Parcial" || miRenta.estado === 1
                          ? styles.heroOverlinePartial
                          : null,
                    ]}
                  >
                    TU CUOTA · {miRenta.periodo}
                  </Text>
                  {badge ? <Tag tone={badge.tone}>{badge.label}</Tag> : null}
                </View>
                <Text
                  style={[
                    styles.heroAmount,
                    !isPaid && (miRenta.estado === "Parcial" || miRenta.estado === 1)
                      ? styles.heroAmountPartial
                      : null,
                  ]}
                >
                  {money(miRenta.cuotaMxn)}
                </Text>
                <Text
                  style={[
                    styles.heroSub,
                    isPaid
                      ? styles.heroSubPaid
                      : miRenta.estado === "Parcial" || miRenta.estado === 1
                        ? styles.heroSubPartial
                        : null,
                  ]}
                >
                  Pagado: {money(miRenta.pagadoMxn)} · Saldo pendiente:{" "}
                  {money(pendingBalance)}
                </Text>
                <Text
                  style={[
                    styles.heroSub,
                    isPaid
                      ? styles.heroSubPaid
                      : miRenta.estado === "Parcial" || miRenta.estado === 1
                        ? styles.heroSubPartial
                        : null,
                  ]}
                >
                  Fecha de corte: {miRenta.fechaCorte}
                </Text>
              </View>
            ) : null}

            {miRenta && !isPaid ? (
              <View style={styles.paymentNoticeCard}>
                <Button
                  loading={openingChat}
                  disabled={openingChat}
                  onPress={() => void handleOpenLandlordChat(true)}
                  icon={<Icon name="wallet" size={16} color={colors.white} />}
                >
                  Avisar pago al arrendador
                </Button>
                <Text style={styles.paymentNoticeSub}>
                  El estado cambiará a Pagado únicamente cuando tu arrendador confirme y registre el pago.
                </Text>
              </View>
            ) : null}

            {miRenta?.aviso ? <Note tone="slate">{miRenta.aviso}</Note> : null}

            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={[styles.cardTitle, { flex: 1 }]}>
                  {effectiveUnitTitle}
                </Text>
                <Tag tone="mint">Vinculado</Tag>
              </View>
              {unitFicha ? (
                <>
                  <Text style={styles.cardMeta}>
                    {unitFicha.ocupacion} · {unitFicha.tamanoM2} m² · Baño{" "}
                    {unitFicha.bano.toLowerCase()}
                  </Text>
                  {unitFicha.serviciosIncluidos.length > 0 ? (
                    <Text style={styles.cardMeta}>
                      Servicios incluidos: {unitFicha.serviciosIncluidos.join(", ")}
                    </Text>
                  ) : null}
                </>
              ) : (
                <Text style={styles.cardMeta}>
                  Espacio vinculado activamente a tu cuenta de estudiante.
                </Text>
              )}
              <Button
                variant="secondary"
                size="sm"
                loading={openingChat}
                disabled={openingChat}
                onPress={() => void handleOpenLandlordChat(false)}
                style={styles.chatActionBtn}
                textStyle={styles.chatActionBtnText}
                icon={<Icon name="chat" size={15} color={colors.mintDark} />}
              >
                Mensaje al arrendador
              </Button>
            </View>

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

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Reparaciones y mantenimiento</Text>
              <Text style={styles.cardMeta}>
                Reporta fallas en tu habitación o consulta el avance de tus solicitudes.
              </Text>
              <Button
                variant="secondary"
                size="sm"
                onPress={() =>
                  navigation.navigate("UnitRepairs", {
                    unitId,
                    title: effectiveUnitTitle,
                    canUpdateStatus: false,
                  })
                }
                style={styles.repairsActionBtn}
                textStyle={styles.repairsActionBtnText}
                icon={<Icon name="tools" size={15} color={colors.goldDark} />}
              >
                Reparaciones de mi unidad
              </Button>
            </View>

            <View style={styles.leaveFooterWrap}>
              <Button
                variant="secondary"
                size="sm"
                loading={leaving}
                disabled={leaving}
                onPress={confirmLeave}
                style={styles.discreteLeaveBtn}
                textStyle={styles.discreteLeaveBtnText}
                icon={<Icon name="logout" size={15} color={colors.danger} />}
              >
                Salir de esta unidad
              </Button>
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
};

interface ConceptConfigItem {
  nombre: ConceptoRentaNombre;
  label: string;
  esFijo: boolean;
}

function buildConceptsFromUnitServices(
  servicios?: ServicioResponse[]
): ConceptConfigItem[] {
  const safe = Array.isArray(servicios) ? servicios : [];
  const luz = safe.find((s) => s.nombre === "Luz");
  const gas = safe.find((s) => s.nombre === "Gas");
  const limpieza = safe.find((s) => s.nombre === "LimpiezaAreasComunes");

  return [
    { nombre: "Renta", label: "Renta base", esFijo: true },
    {
      nombre: "Mantenimiento",
      label: "Mantenimiento",
      esFijo: limpieza?.modalidad !== "Aparte",
    },
    {
      nombre: "Luz",
      label: "Luz",
      esFijo: luz ? luz.modalidad !== "Aparte" : true,
    },
    {
      nombre: "Gas",
      label: "Gas",
      esFijo: gas ? gas.modalidad !== "Aparte" : true,
    },
  ];
}

function formatUnitServicesSummary(servicios: ServicioResponse[]): string {
  if (servicios.length === 0) {
    return "Sin servicios adicionales registrados";
  }
  return servicios
    .map((s) => {
      const label =
        s.nombre === "LimpiezaAreasComunes"
          ? "Limpieza"
          : s.nombre.replace(/([a-z])([A-Z])/g, "$1 $2");
      if (s.modalidad === "Incluido") {
        return `${label} (Incluido)`;
      }
      return s.montoMensualMxn
        ? `${label} (+${money(s.montoMensualMxn)})`
        : `${label} (Variable aparte)`;
    })
    .join(" · ");
}

function computeSuggestedRentFromUnit(
  unit: UnidadResponse,
  tenantsCount: number
): { totalMxn: number; explanation: string } {
  const basePerPlace = unit.precioMensualPorLugarMxn;
  const fixedExtras = (unit.servicios ?? []).reduce((sum, s) => {
    if (s.modalidad === "Aparte" && s.montoMensualMxn && s.montoMensualMxn > 0) {
      return sum + s.montoMensualMxn;
    }
    return sum;
  }, 0);

  if (unit.ocupacion === "Compartida" && tenantsCount >= 2) {
    const baseTotal = basePerPlace * tenantsCount + fixedExtras;
    return {
      totalMxn: baseTotal,
      explanation:
        fixedExtras > 0
          ? `${money(basePerPlace)} por lugar × ${tenantsCount} inquilinos + ${money(fixedExtras)} de servicios fijos aparte`
          : `${money(basePerPlace)} por lugar × ${tenantsCount} inquilinos vinculados`,
    };
  }

  const singleTotal = basePerPlace + fixedExtras;
  return {
    totalMxn: singleTotal,
    explanation:
      fixedExtras > 0
        ? `${money(basePerPlace)} base + ${money(fixedExtras)} de servicios fijos aparte`
        : `Precio publicado de la unidad (${money(basePerPlace)} / mes)`,
  };
}

function parseCutoffDayFromIso(fechaCorte?: string | null): number | null {
  if (!fechaCorte) return null;
  const parts = fechaCorte.split("-");
  if (parts.length < 3) return null;
  const day = Number(parts[2]);
  return Number.isInteger(day) && day >= 1 && day <= 31 ? day : null;
}

interface PreviousPeriodSnapshot {
  periodo: string;
  totalMxn: number;
  cutoffDay: number;
  customAmounts: Record<string, string> | null;
}

type ConfigureRentProps = NativeStackScreenProps<
  RootStackParamList,
  "ConfigureRent"
>;

/**
 * Pantalla "Configurar renta y cobro" conectada a:
 * - GET /api/v1/unidades/{unitId}/detalle (prellenado real de precio y servicios)
 * - GET /api/v1/unidades/{unitId}/inquilinos
 * - GET /api/v1/mi-resumen-renta/{periodo} + GET .../pagos (estado actual y mes anterior)
 * - PUT /api/v1/unidades/{unitId}/renta/{periodo}
 * - PUT /api/v1/unidades/{unitId}/renta/{periodo}/division
 */
export const ConfigureRentScreen: React.FC<ConfigureRentProps> = ({
  navigation,
  route,
}) => {
  const { unitId, title } = route.params;
  const [periodo, setPeriodo] = useState(route.params.periodo || getCurrentPeriodo());
  const [unitDetail, setUnitDetail] = useState<UnidadResponse | null>(null);
  const [suggestedExplanation, setSuggestedExplanation] = useState<string | null>(null);
  const [rentaTotal, setRentaTotal] = useState("");
  const [diaCorte, setDiaCorte] = useState("5");
  const [concepts, setConcepts] = useState<ConceptConfigItem[]>(() =>
    buildConceptsFromUnitServices()
  );

  const [tenants, setTenants] = useState<InquilinoResponse[]>([]);
  const [splitMethodLabel, setSplitMethodLabel] = useState<"Partes iguales" | "Personalizado">(
    "Partes iguales"
  );
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>({});
  const [prevSnapshot, setPrevSnapshot] = useState<PreviousPeriodSnapshot | null>(null);
  const [alreadyConfiguredBanner, setAlreadyConfiguredBanner] = useState<string | null>(null);

  const [loadingContext, setLoadingContext] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pendingSplitRetry, setPendingSplitRetry] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "mint" | "danger" | "gold";
    title?: string;
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const prevPer = shiftPeriodo(periodo, -1);

    const safeUnitPromise =
      typeof authApi.obtenerDetalleUnidad === "function"
        ? Promise.resolve(authApi.obtenerDetalleUnidad(unitId)).catch(() => null)
        : Promise.resolve(null);
    const safeTenantsPromise =
      typeof authApi.listarInquilinosUnidad === "function"
        ? Promise.resolve(authApi.listarInquilinosUnidad(unitId)).catch(
            () => [] as InquilinoResponse[]
          )
        : Promise.resolve([] as InquilinoResponse[]);
    const safeSummaryPromise =
      typeof authApi.obtenerMiResumenRenta === "function"
        ? Promise.resolve(authApi.obtenerMiResumenRenta(periodo)).catch(() => null)
        : Promise.resolve(null);
    const safeCurrentPaymentsPromise =
      typeof authApi.listarPagosRentaUnidad === "function"
        ? Promise.resolve(authApi.listarPagosRentaUnidad(unitId, periodo)).catch(
            () => null
          )
        : Promise.resolve(null);
    const safePrevPaymentsPromise =
      typeof authApi.listarPagosRentaUnidad === "function"
        ? Promise.resolve(authApi.listarPagosRentaUnidad(unitId, prevPer)).catch(
            () => null
          )
        : Promise.resolve(null);

    Promise.all([
      safeUnitPromise,
      safeTenantsPromise,
      safeSummaryPromise,
      safeCurrentPaymentsPromise,
      safePrevPaymentsPromise,
    ])
      .then(([detail, tenantsData, summaryData, currentPagos, prevPagos]) => {
        if (!active) return;
        const safeTenants = Array.isArray(tenantsData) ? tenantsData : [];
        setTenants(safeTenants);
        setUnitDetail(detail ?? null);
        setConcepts(buildConceptsFromUnitServices(detail?.servicios));
        setPendingSplitRetry(false);
        setFeedback(null);

        // Snapshot del mes anterior para botón de 1 toque (Escenario D)
        if (prevPagos && Array.isArray(prevPagos.inquilinos) && prevPagos.inquilinos.length > 0) {
          const prevSum = prevPagos.inquilinos.reduce((s, i) => s + i.cuotaMxn, 0);
          const prevCutoff = parseCutoffDayFromIso(prevPagos.fechaCorte) ?? 5;
          const prevCustom: Record<string, string> = {};
          for (const inq of prevPagos.inquilinos) {
            prevCustom[inq.inquilinoAccountId] = String(inq.cuotaMxn);
          }
          setPrevSnapshot({
            periodo: prevPer,
            totalMxn: Math.round(prevSum * 100) / 100,
            cutoffDay: prevCutoff,
            customAmounts: prevCustom,
          });
        } else {
          setPrevSnapshot(null);
        }

        // 1. Si el periodo actual ya tiene pagos/cuotas o resumen configurado, usar esos datos reales
        const ownerEntry = summaryData?.comoPropietario?.find((i) => i.unitId === unitId);
        if (currentPagos && Array.isArray(currentPagos.inquilinos) && currentPagos.inquilinos.length > 0) {
          const configuredTotal =
            Math.round(
              currentPagos.inquilinos.reduce((s, i) => s + i.cuotaMxn, 0) * 100
            ) / 100;
          const cutoff = parseCutoffDayFromIso(currentPagos.fechaCorte) ?? 5;
          setRentaTotal(String(configuredTotal));
          setDiaCorte(String(cutoff));
          setAlreadyConfiguredBanner(
            `Periodo ${periodo} activo (${money(configuredTotal)} · corte día ${cutoff}). Puedes ajustar valores si pactaste un cambio.`
          );
          setSuggestedExplanation(null);

          const eqMap = computeEqualSharesMxn(configuredTotal, safeTenants);
          const differsFromEqual =
            safeTenants.length >= 2 &&
            currentPagos.inquilinos.some(
              (i) => Math.abs((eqMap[i.inquilinoAccountId] ?? 0) - i.cuotaMxn) >= 0.02
            );
          if (differsFromEqual) {
            setSplitMethodLabel("Personalizado");
            const nextCustom: Record<string, string> = {};
            for (const i of currentPagos.inquilinos) {
              nextCustom[i.inquilinoAccountId] = String(i.cuotaMxn);
            }
            setCustomAmounts(nextCustom);
          } else {
            setSplitMethodLabel("Partes iguales");
          }
          return;
        }

        if (ownerEntry && ownerEntry.rentaTotalMxn > 0) {
          setRentaTotal(String(ownerEntry.rentaTotalMxn));
          setAlreadyConfiguredBanner(
            ownerEntry.divisionPendiente
              ? `La renta base (${money(ownerEntry.rentaTotalMxn)}) ya está guardada; falta confirmar la asignación de cuotas.`
              : `Periodo ${periodo} configurado por ${money(ownerEntry.rentaTotalMxn)}.`
          );
          setSuggestedExplanation(null);
          return;
        }

        setAlreadyConfiguredBanner(null);

        // 2. Periodo nuevo: prellenar desde el precio real publicado de la unidad
        if (detail && detail.precioMensualPorLugarMxn > 0) {
          const suggested = computeSuggestedRentFromUnit(detail, safeTenants.length);
          setRentaTotal(String(suggested.totalMxn));
          setSuggestedExplanation(suggested.explanation);
        } else {
          setRentaTotal("");
          setSuggestedExplanation(null);
        }
      })
      .finally(() => {
        if (active) setLoadingContext(false);
      });

    return () => {
      active = false;
    };
  }, [periodo, unitId]);

  const parsedTotal = Number(rentaTotal);
  const validTotalMxn = Number.isFinite(parsedTotal) && parsedTotal > 0 ? parsedTotal : 0;
  const equalSharesMap = computeEqualSharesMxn(validTotalMxn, tenants);

  const customTotalAssigned =
    Math.round(
      tenants.reduce((sum, t) => {
        const val = Number(customAmounts[t.accountId] || "0");
        return sum + (Number.isFinite(val) && val > 0 ? val : 0);
      }, 0) * 100
    ) / 100;

  const customDiffCents = Math.round((validTotalMxn - customTotalAssigned) * 100);
  const hasInvalidCustomEntry =
    tenants.length >= 2 &&
    splitMethodLabel === "Personalizado" &&
    tenants.some((t) => {
      const val = Number(customAmounts[t.accountId] || "0");
      return !Number.isFinite(val) || val <= 0;
    });
  const isCustomBalanced =
    tenants.length < 2 ||
    splitMethodLabel !== "Personalizado" ||
    (customDiffCents === 0 && !hasInvalidCustomEntry && validTotalMxn > 0);

  const handleApplyPreviousPeriod = () => {
    if (!prevSnapshot) return;
    setPendingSplitRetry(false);
    setRentaTotal(String(prevSnapshot.totalMxn));
    setDiaCorte(String(prevSnapshot.cutoffDay));
    if (prevSnapshot.customAmounts && tenants.length >= 2) {
      const eq = computeEqualSharesMxn(prevSnapshot.totalMxn, tenants);
      const isCustom = tenants.some((t) => {
        const prevVal = Number(prevSnapshot.customAmounts?.[t.accountId] || "0");
        return prevVal > 0 && Math.abs((eq[t.accountId] ?? 0) - prevVal) >= 0.02;
      });
      if (isCustom) {
        setSplitMethodLabel("Personalizado");
        setCustomAmounts(prevSnapshot.customAmounts);
      } else {
        setSplitMethodLabel("Partes iguales");
      }
    }
    setFeedback({
      tone: "mint",
      text: `Se copiaron los datos de ${prevSnapshot.periodo} (${money(prevSnapshot.totalMxn)} · corte día ${prevSnapshot.cutoffDay}). Revisa y confirma para guardar.`,
    });
  };

  const handleSaveAndAssign = async () => {
    if (saving) return;
    const totalNum = Number(rentaTotal);
    const dayNum = Number(diaCorte);

    if (!Number.isFinite(totalNum) || totalNum <= 0) {
      setFeedback({
        tone: "danger",
        text: "Ingresa una renta mensual válida mayor a 0.",
      });
      return;
    }
    if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 31) {
      setFeedback({
        tone: "danger",
        text: "El día de corte debe ser un número entero entre 1 y 31.",
      });
      return;
    }

    const isMultiTenant = tenants.length >= 2;
    const useCustomSplit = isMultiTenant && splitMethodLabel === "Personalizado";

    if (useCustomSplit && !isCustomBalanced) {
      setFeedback({
        tone: "danger",
        text: "En división personalizada cada inquilino debe tener una cuota mayor a $0 y la suma exacta debe coincidir con la renta mensual total.",
      });
      return;
    }

    setSaving(true);
    setFeedback(null);

    let configSavedOk = pendingSplitRetry;

    try {
      if (!configSavedOk) {
        const payloadConceptos: ConceptoRentaInput[] = concepts.map((c) => ({
          nombre: c.nombre,
          esFijo: c.esFijo,
        }));
        const configRes = await authApi.configurarRentaPeriodo(unitId, periodo, {
          rentaTotalMxn: totalNum,
          diaCorte: dayNum,
          conceptos: payloadConceptos,
        });
        configSavedOk = true;

        // Caso límite #2: si hay 0 inquilinos vinculados, NO disparar PUT .../division
        if (tenants.length === 0) {
          setPendingSplitRetry(false);
          setFeedback({
            tone: "mint",
            title: "Configuración base guardada",
            text:
              configRes.aviso ||
              `Se guardó la renta base de ${periodo} (${money(totalNum)}). Cuando vincules al menos un inquilino podrás asignarle su cuota.`,
          });
          return;
        }
      }

      // Asignar cuotas automáticamente (1 inquilino = 100% vía "Igual"; 2+ inquilinos = "Igual" o "Personalizada")
      const splitPayload = useCustomSplit
        ? {
            metodo: "Personalizada" as const,
            cuotas: tenants.map((t) => ({
              inquilinoAccountId: t.accountId,
              montoMxn: Number(customAmounts[t.accountId] || "0"),
            })),
          }
        : {
            metodo: "Igual" as const,
            cuotas: tenants.map((t) => ({
              inquilinoAccountId: t.accountId,
              montoMxn: equalSharesMap[t.accountId] ?? totalNum,
            })),
          };

      const splitRes = await authApi.dividirRentaPeriodo(unitId, periodo, splitPayload);
      setPendingSplitRetry(false);
      setFeedback({
        tone: "mint",
        title:
          tenants.length === 1
            ? "Cobro generado correctamente"
            : "Renta y cuotas guardadas",
        text:
          splitRes.aviso ||
          (tenants.length === 1
            ? `Se asignó la cuota de ${money(totalNum)} a ${tenants[0].nombreCompleto} para ${periodo}.`
            : `La renta de ${periodo} (${money(totalNum)}) quedó dividida entre ${tenants.length} inquilinos.`),
      });
    } catch (err) {
      const detail =
        err instanceof ApiError
          ? err.detail || err.message
          : "Ocurrió un problema de conexión con el servidor.";

      // Caso límite #1: si PUT .../renta tuvo éxito pero PUT .../division falló, permitir reintento limpio
      if (configSavedOk && tenants.length > 0) {
        setPendingSplitRetry(true);
        setFeedback({
          tone: "gold",
          title: "Renta guardada · Faltó asignar cuotas",
          text: `La configuración base de ${periodo} se guardó correctamente, pero no se pudieron asignar las cuotas (${detail}). Tus datos siguen intactos: toca "Reintentar asignación de cuotas".`,
        });
      } else {
        setFeedback({
          tone: "danger",
          title: "No se pudo guardar la configuración",
          text: detail,
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const singleTenant = tenants.length === 1 ? tenants[0] : null;
  const isMultiTenant = tenants.length >= 2;

  const primaryButtonLabel = pendingSplitRetry
    ? "Reintentar asignación de cuotas"
    : tenants.length === 0
      ? "Guardar configuración base"
      : singleTenant
        ? "Guardar y generar cobro"
        : "Guardar renta y asignar cuotas";

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <PageHeader
        title={title || unitDetail?.tipoUnidad || "Configurar renta"}
        subtitle={
          singleTenant
            ? `Monto mensual y corte · ${periodo}`
            : `Define monto total, corte y cuotas · ${periodo}`
        }
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        <PeriodSelector
          periodo={periodo}
          onChange={(next) => {
            setLoadingContext(true);
            setPeriodo(next);
          }}
        />

        {feedback ? (
          <View style={styles.mb12}>
            <Note tone={feedback.tone} title={feedback.title}>
              {feedback.text}
            </Note>
          </View>
        ) : null}

        {loadingContext ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={colors.coral} />
            <Text style={styles.loadingText}>
              Cargando datos reales de la unidad para {periodo}...
            </Text>
          </View>
        ) : (
          <View style={styles.listGap}>
            {unitDetail ? (
              <View style={styles.unitContextCard}>
                <View style={styles.rowBetween}>
                  <Text style={styles.unitContextTitle}>Referencia de tu unidad</Text>
                  <Tag tone="mint">
                    {unitDetail.ocupacion} · {unitDetail.lugares}{" "}
                    {unitDetail.lugares === 1 ? "lugar" : "lugares"}
                  </Tag>
                </View>
                <Text style={styles.unitContextPrice}>
                  {money(unitDetail.precioMensualPorLugarMxn)} / mes por lugar
                </Text>
                <Text style={styles.cardMeta}>
                  {formatUnitServicesSummary(unitDetail.servicios)}
                </Text>
              </View>
            ) : null}

            {alreadyConfiguredBanner ? (
              <Note tone="slate">{alreadyConfiguredBanner}</Note>
            ) : null}

            {prevSnapshot && !alreadyConfiguredBanner ? (
              <View style={styles.prevPeriodCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.historyTitle}>
                    Mes anterior ({prevSnapshot.periodo}): {money(prevSnapshot.totalMxn)}
                  </Text>
                  <Text style={styles.cardMeta}>
                    Día de corte {prevSnapshot.cutoffDay} · Reutiliza la misma configuración en un toque
                  </Text>
                </View>
                <Button
                  variant="secondary"
                  size="sm"
                  full={false}
                  onPress={handleApplyPreviousPeriod}
                >
                  Usar mes pasado
                </Button>
              </View>
            ) : null}

            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                {isMultiTenant
                  ? `1. Monto y corte del periodo (${periodo})`
                  : `Cobro del periodo (${periodo})`}
              </Text>

              <Field
                label={
                  isMultiTenant
                    ? "Renta mensual total de la unidad (MXN)"
                    : "Monto mensual a cobrar (MXN)"
                }
                hint={
                  suggestedExplanation
                    ? `Prellenado automático: ${suggestedExplanation}. Puedes ajustarlo si acordaste otro monto este mes.`
                    : "Modifica el monto únicamente si pactaste un ajuste para este periodo."
                }
              >
                <TextInput
                  value={rentaTotal}
                  onChangeText={(val) => {
                    setRentaTotal(val);
                    if (pendingSplitRetry) setPendingSplitRetry(false);
                  }}
                  placeholder="Ej. 2200"
                  placeholderTextColor={colors.slate400}
                  keyboardType="numeric"
                  style={inputStyle(false)}
                  accessibilityLabel="Renta mensual total"
                />
              </Field>

              <Field
                label="Día límite de pago / corte (1 a 31)"
                hint="En meses cortos (como febrero) se ajusta automáticamente al último día del mes."
              >
                <TextInput
                  value={diaCorte}
                  onChangeText={(val) => {
                    setDiaCorte(val);
                    if (pendingSplitRetry) setPendingSplitRetry(false);
                  }}
                  keyboardType="numeric"
                  maxLength={2}
                  style={inputStyle(false)}
                  accessibilityLabel="Día de corte"
                />
              </Field>

              <Text style={styles.filterLabel}>
                Modalidad de conceptos del periodo (toca para cambiar Incluido / Variable)
              </Text>
              <View style={styles.conceptsWrap}>
                {concepts.map((c) => (
                  <Pressable
                    key={c.nombre}
                    accessibilityRole="button"
                    onPress={() => {
                      if (pendingSplitRetry) setPendingSplitRetry(false);
                      setConcepts((prev) =>
                        prev.map((item) =>
                          item.nombre === c.nombre
                            ? { ...item, esFijo: !item.esFijo }
                            : item
                        )
                      );
                    }}
                    style={[
                      styles.conceptChip,
                      c.esFijo ? styles.conceptChipFixed : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.conceptChipText,
                        c.esFijo ? styles.conceptChipTextFixed : null,
                      ]}
                    >
                      {c.label}:{" "}
                      {c.nombre === "Renta"
                        ? c.esFijo
                          ? "Fijo"
                          : "Variable"
                        : c.esFijo
                          ? "Incluido / Fijo"
                          : "Variable (aparte)"}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {/* Escenario 0 inquilinos */}
              {tenants.length === 0 ? (
                <Note tone="gold" title="Sin inquilinos vinculados todavía">
                  Aún no hay estudiantes vinculados a esta unidad. Se guardará únicamente la configuración base y podrás asignar cuotas en cuanto se vincule un inquilino.
                </Note>
              ) : null}

              {/* Escenario A: 1 solo inquilino vinculado (sin bloque redundante de división) */}
              {singleTenant ? (
                <View style={styles.singleTenantAssignBox}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.singleTenantOverline}>
                      CUOTA DIRECTA (100% ASIGNADA)
                    </Text>
                    <Text style={styles.historyTitle}>
                      Cuota asignada a {singleTenant.nombreCompleto}
                    </Text>
                  </View>
                  <Tag tone="mint">{money(validTotalMxn)}</Tag>
                </View>
              ) : null}

              {!isMultiTenant ? (
                <Button
                  loading={saving}
                  disabled={saving}
                  onPress={() => void handleSaveAndAssign()}
                  icon={<Icon name="check" size={16} color={colors.white} />}
                >
                  {primaryButtonLabel}
                </Button>
              ) : null}
            </View>

            {/* Escenario B: 2 o más inquilinos vinculados */}
            {isMultiTenant ? (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>
                  2. División entre inquilinos ({tenants.length})
                </Text>
                <Text style={styles.cardMeta}>
                  El monto total del periodo ({money(validTotalMxn)}) se reparte entre los{" "}
                  {tenants.length} inquilinos activos de esta unidad.
                </Text>

                <Choice
                  options={["Partes iguales", "Personalizado"]}
                  value={splitMethodLabel}
                  onChange={(opt) =>
                    setSplitMethodLabel(opt as "Partes iguales" | "Personalizado")
                  }
                />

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
                          placeholderTextColor={colors.slate400}
                          keyboardType="numeric"
                          accessibilityLabel={`Cuota de ${t.nombreCompleto}`}
                          style={[inputStyle(false), { width: 120 }]}
                        />
                      ) : (
                        <Tag tone="mint">{money(equalSharesMap[t.accountId] ?? 0)}</Tag>
                      )}
                    </View>
                  ))}
                </View>

                {splitMethodLabel === "Personalizado" ? (
                  <Note
                    tone={
                      customDiffCents === 0 && !hasInvalidCustomEntry ? "mint" : "gold"
                    }
                  >
                    {customDiffCents === 0 && !hasInvalidCustomEntry
                      ? `Suma exacta: ${money(customTotalAssigned)} de ${money(validTotalMxn)} (100% cuadrado).`
                      : customDiffCents > 0
                        ? `Suma actual: ${money(customTotalAssigned)} de ${money(validTotalMxn)} · Faltan ${money(customDiffCents / 100)} por asignar.`
                        : `Suma actual: ${money(customTotalAssigned)} de ${money(validTotalMxn)} · Excede por ${money(Math.abs(customDiffCents) / 100)}.`}
                  </Note>
                ) : null}

                <Button
                  loading={saving}
                  disabled={saving || !isCustomBalanced}
                  onPress={() => void handleSaveAndAssign()}
                  icon={<Icon name="check" size={16} color={colors.white} />}
                >
                  {primaryButtonLabel}
                </Button>
              </View>
            ) : null}
          </View>
        )}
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
  const hasMountedFocusRef = useRef(false);

  const handleRefresh = useCallback(async () => {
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
      setPayments(null);
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg("No pudimos actualizar el control de pagos.");
      }
    } finally {
      setRefreshing(false);
    }
  }, [periodo, unitId]);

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

  const hasAssignedQuotas = Boolean(payments && payments.inquilinos.length > 0);
  const unitTotalMxn = payments
    ? payments.inquilinos.reduce((acc, item) => acc + item.cuotaMxn, 0)
    : 0;
  const paymentNotice = route.params.paymentNotice;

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

        {paymentNotice ? (
          <View style={styles.mb12}>
            <Note tone="mint" title="Pago registrado">
              {paymentNotice}
            </Note>
          </View>
        ) : null}

        <View style={styles.mb12}>
          <Button
            variant={hasAssignedQuotas ? "secondary" : "primary"}
            size="sm"
            onPress={() =>
              navigation.navigate("ConfigureRent", {
                unitId,
                periodo,
                title,
              })
            }
            icon={
              <Icon
                name="sliders"
                size={16}
                color={hasAssignedQuotas ? colors.ink : colors.white}
              />
            }
          >
            {hasAssignedQuotas
              ? "Editar renta o cuotas del periodo"
              : "Configurar cobro del periodo"}
          </Button>
        </View>

        {payments?.aviso ? (
          <View style={styles.mb12}>
            <Note tone="slate">{payments.aviso}</Note>
          </View>
        ) : null}

        {errorMsg ? (
          <View style={[styles.mb12, { gap: 10 }]}>
            <Note tone="gold" title="Periodo sin configurar o pendiente">
              {errorMsg}
            </Note>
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
            <Text style={styles.loadingText}>Cargando pagos de {periodo}...</Text>
          </View>
        ) : !payments || payments.inquilinos.length === 0 ? (
          <View style={styles.emptyCard}>
            <Icon name="wallet" size={28} color={colors.coralDark} />
            <Text style={styles.emptyTitle}>Sin cuotas activas en {periodo}</Text>
            <Text style={styles.emptySub}>
              Toca "Configurar cobro del periodo" para generar la cuota con el precio real de tu unidad en un solo paso.
            </Text>
          </View>
        ) : (
          <View style={styles.listGap}>
            <Text style={styles.cardMeta}>Fecha límite / corte: {payments.fechaCorte}</Text>
            {payments.inquilinos.map((inq) => {
              const badge = formatPaymentState(inq.estado);
              const pendingBalance = resolvePendingBalanceMxn(
                inq.cuotaMxn,
                inq.pagadoMxn,
                inq.saldoMxn
              );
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
                    {money(pendingBalance)}
                  </Text>
                  <Button
                    size="sm"
                    variant={pendingBalance <= 0 ? "secondary" : "primary"}
                    onPress={() =>
                      navigation.navigate("RegisterPayment", {
                        unitId,
                        periodo,
                        tenantAccountId: inq.inquilinoAccountId,
                        tenantName: name,
                        suggestedAmount:
                          pendingBalance > 0 ? pendingBalance : inq.cuotaMxn,
                        title,
                        quotaMxn: inq.cuotaMxn,
                        paidMxn: inq.pagadoMxn,
                        pendingMxn: pendingBalance,
                        unitTotalMxn,
                        tenantCount: payments.inquilinos.length,
                      })
                    }
                  >
                    {pendingBalance <= 0
                      ? "Registrar pago adicional"
                      : "Registrar pago recibido"}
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
  const {
    unitId,
    periodo,
    tenantAccountId,
    tenantName,
    suggestedAmount,
    title,
    quotaMxn,
    paidMxn,
    pendingMxn,
    unitTotalMxn,
    tenantCount,
  } = route.params;

  const effectiveQuota = quotaMxn ?? suggestedAmount ?? 0;
  const effectivePaid = paidMxn ?? 0;
  const effectivePending =
    pendingMxn ?? Math.max(0, Math.round((effectiveQuota - effectivePaid) * 100) / 100);
  const initialAmount =
    effectivePending > 0
      ? String(effectivePending)
      : suggestedAmount
        ? String(suggestedAmount)
        : "";

  const todayIso = getTodayIsoDate();
  const [todayYear, todayMonth] = todayIso.split("-").map(Number);

  const [monto, setMonto] = useState(initialAmount);
  const [fechaRecepcion, setFechaRecepcion] = useState(todayIso);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [viewYear, setViewYear] = useState(todayYear);
  const [viewMonth, setViewMonth] = useState(todayMonth);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const parsedAmount = Number(monto);
  const isPartialPreview =
    effectivePending > 0 &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0 &&
    parsedAmount < effectivePending;
  const remainingAfterPartial = isPartialPreview
    ? Math.max(0, Math.round((effectivePending - parsedAmount) * 100) / 100)
    : 0;

  const isSharedUnit = (tenantCount ?? 1) >= 2 && Boolean(unitTotalMxn && unitTotalMxn > 0);

  const canGoNextMonth =
    viewYear < todayYear || (viewYear === todayYear && viewMonth < todayMonth);

  const shiftCalendarMonth = (delta: number) => {
    const nextDate = new Date(viewYear, viewMonth - 1 + delta, 1);
    const nextY = nextDate.getFullYear();
    const nextM = nextDate.getMonth() + 1;
    if (nextY > todayYear || (nextY === todayYear && nextM > todayMonth)) {
      return;
    }
    setViewYear(nextY);
    setViewMonth(nextM);
  };

  const daysInViewMonth = new Date(viewYear, viewMonth, 0).getDate();
  const firstWeekdayMon = (new Date(viewYear, viewMonth - 1, 1).getDay() + 6) % 7;
  const calendarCells: (number | null)[] = [
    ...Array.from({ length: firstWeekdayMon }, () => null),
    ...Array.from({ length: daysInViewMonth }, (_, i) => i + 1),
  ];

  const handleSubmit = async () => {
    if (submitting) return;
    const amountNum = Number(monto);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setErrorMsg("Ingresa un monto válido mayor a 0.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaRecepcion.trim())) {
      setErrorMsg("Selecciona una fecha de recepción válida.");
      return;
    }
    if (fechaRecepcion.trim() > todayIso) {
      setErrorMsg("La fecha de recepción no puede ser futura.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await authApi.registrarPagoRenta(unitId, periodo, tenantAccountId, {
        montoMxn: amountNum,
        fechaRecepcion: fechaRecepcion.trim(),
      });
      navigation.navigate("RentControl", {
        unitId,
        periodo,
        title,
        paymentNotice: `Pago de ${money(res.montoMxn)} registrado correctamente.`,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg("No pudimos registrar el pago en este momento.");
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

        {effectiveQuota > 0 || effectivePending > 0 ? (
          <View style={[styles.card, styles.mb12]}>
            <Text style={styles.cardTitle}>Resumen del periodo {periodo}</Text>
            {isSharedUnit && unitTotalMxn ? (
              <Text style={styles.cardMeta}>
                Cuota de {tenantName || "este inquilino"}: {money(effectiveQuota)} de{" "}
                {money(unitTotalMxn)} de la unidad ({tenantCount} inquilinos)
              </Text>
            ) : null}
            <View style={styles.kpiGrid}>
              <View style={styles.kpiItem}>
                <Text style={styles.kpiLabel}>Cuota</Text>
                <Text style={styles.kpiValue}>{money(effectiveQuota)}</Text>
              </View>
              <View style={styles.kpiItem}>
                <Text style={styles.kpiLabel}>Pagado</Text>
                <Text style={[styles.kpiValue, { color: colors.mintDark }]}>
                  {money(effectivePaid)}
                </Text>
              </View>
              <View style={styles.kpiItem}>
                <Text style={styles.kpiLabel}>Pendiente</Text>
                <Text
                  style={[
                    styles.kpiValue,
                    { color: effectivePending > 0 ? colors.coralDark : colors.ink },
                  ]}
                >
                  {money(effectivePending)}
                </Text>
              </View>
            </View>
          </View>
        ) : null}

        {errorMsg ? (
          <View style={styles.mb12}>
            <Note tone="danger">{errorMsg}</Note>
          </View>
        ) : null}

        <View style={styles.card}>
          <Field
            label="Monto recibido (MXN)"
            hint={
              isPartialPreview
                ? `Quedará como pago parcial · Restarán ${money(remainingAfterPartial)}`
                : "Puedes editar el monto si recibiste un abono parcial."
            }
          >
            <TextInput
              value={monto}
              onChangeText={(val) => {
                setMonto(val);
                if (errorMsg) setErrorMsg(null);
              }}
              keyboardType="numeric"
              placeholder="Ej. 3200"
              placeholderTextColor={colors.slate400}
              style={inputStyle(false)}
              accessibilityLabel="Monto recibido"
            />
          </Field>

          <Field
            label="Fecha de recepción"
            hint="Solo puedes seleccionar fechas hasta hoy."
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Seleccionar fecha de recepción"
              onPress={() => {
                const [y, m] = fechaRecepcion.split("-").map(Number);
                if (Number.isFinite(y) && Number.isFinite(m)) {
                  setViewYear(y);
                  setViewMonth(m);
                }
                setCalendarOpen(true);
              }}
              style={styles.datePickerTrigger}
            >
              <Icon name="calendar" size={18} color={colors.coralDark} />
              <Text style={styles.datePickerTriggerText}>
                {formatReadableIsoDate(fechaRecepcion)}
              </Text>
              <Text style={styles.datePickerIsoHint}>{fechaRecepcion}</Text>
            </Pressable>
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

      <Modal
        visible={calendarOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCalendarOpen(false)}
      >
        <View style={styles.calendarBackdrop}>
          <View style={styles.calendarCard}>
            <View style={styles.calendarHeader}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Mes anterior"
                onPress={() => shiftCalendarMonth(-1)}
                style={styles.calendarNavBtn}
              >
                <Icon name="arrow" size={16} color={colors.ink} />
              </Pressable>
              <Text style={styles.calendarMonthTitle}>
                {MONTH_NAMES_FULL[viewMonth - 1]} {viewYear}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Mes siguiente"
                disabled={!canGoNextMonth}
                onPress={() => shiftCalendarMonth(1)}
                style={[
                  styles.calendarNavBtn,
                  !canGoNextMonth ? styles.calendarNavBtnDisabled : null,
                ]}
              >
                <Icon
                  name="arrowRight"
                  size={16}
                  color={canGoNextMonth ? colors.ink : colors.slate400}
                />
              </Pressable>
            </View>

            <View style={styles.calendarWeekRow}>
              {["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"].map((d) => (
                <Text key={d} style={styles.calendarWeekLabel}>
                  {d}
                </Text>
              ))}
            </View>

            <View style={styles.calendarGrid}>
              {calendarCells.map((dayNum, idx) => {
                if (dayNum === null) {
                  return <View key={`empty-${idx}`} style={styles.calendarDayCell} />;
                }
                const iso = `${viewYear}-${String(viewMonth).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
                const isFuture = iso > todayIso;
                const isSelected = iso === fechaRecepcion;
                const isToday = iso === todayIso;
                return (
                  <Pressable
                    key={iso}
                    accessibilityRole="button"
                    accessibilityLabel={`Elegir ${iso}`}
                    disabled={isFuture}
                    onPress={() => {
                      setFechaRecepcion(iso);
                      setErrorMsg(null);
                      setCalendarOpen(false);
                    }}
                    style={[
                      styles.calendarDayCell,
                      isToday && !isSelected ? styles.calendarDayToday : null,
                      isSelected ? styles.calendarDaySelected : null,
                      isFuture ? styles.calendarDayDisabled : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.calendarDayText,
                        isSelected ? styles.calendarDayTextSelected : null,
                        isFuture ? styles.calendarDayTextDisabled : null,
                      ]}
                    >
                      {dayNum}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.calendarFooter}>
              <Button
                variant="secondary"
                size="sm"
                full={false}
                onPress={() => {
                  setFechaRecepcion(todayIso);
                  setViewYear(todayYear);
                  setViewMonth(todayMonth);
                  setErrorMsg(null);
                  setCalendarOpen(false);
                }}
              >
                {`Hoy (${formatReadableIsoDate(todayIso)})`}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                full={false}
                onPress={() => setCalendarOpen(false)}
              >
                Cerrar
              </Button>
            </View>
          </View>
        </View>
      </Modal>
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
    marginTop: 4,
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
  kpiGrid: {
    flexDirection: "row",
    gap: 8,
  },
  kpiItem: {
    flex: 1,
    backgroundColor: colors.slate50,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    padding: 11,
    gap: 3,
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.slate500,
    textTransform: "uppercase",
  },
  kpiValue: {
    fontSize: 14.5,
    fontWeight: "800",
    color: colors.ink,
    fontFamily: fonts.display,
  },
  unitContextCard: {
    backgroundColor: colors.mintSoft,
    borderWidth: 1,
    borderColor: "#c2e4dd",
    borderRadius: 16,
    padding: 14,
    gap: 4,
  },
  unitContextTitle: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.mintDark,
  },
  unitContextPrice: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.ink,
    fontFamily: fonts.display,
  },
  prevPeriodCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.goldSoft,
    borderWidth: 1,
    borderColor: "#f4df9e",
    borderRadius: 16,
    padding: 13,
  },
  singleTenantAssignBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    backgroundColor: colors.slate50,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    padding: 13,
  },
  singleTenantOverline: {
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 0.8,
    color: colors.slate500,
    marginBottom: 2,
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
  heroRentCardPaid: {
    backgroundColor: colors.mintDark,
  },
  heroRentCardPartial: {
    backgroundColor: colors.goldSoft,
    borderWidth: 1,
    borderColor: "#f4df9e",
  },
  heroRentCardPending: {
    backgroundColor: colors.coralDark,
  },
  heroOverline: {
    fontSize: 11.5,
    fontWeight: "700",
    letterSpacing: 1.2,
    color: colors.coralSoft,
  },
  heroOverlinePaid: {
    color: colors.mintSoft,
  },
  heroOverlinePartial: {
    color: colors.goldDark,
  },
  heroAmount: {
    fontSize: 30,
    fontWeight: "800",
    color: colors.white,
    fontFamily: fonts.display,
  },
  heroAmountPartial: {
    color: colors.ink,
  },
  heroSub: {
    fontSize: 13,
    color: colors.coralSoft,
  },
  heroSubPaid: {
    color: colors.mintSoft,
  },
  heroSubPartial: {
    color: colors.goldDark,
  },
  chatActionBtn: {
    backgroundColor: colors.mintSoft,
    borderColor: "#b8dfd6",
  },
  chatActionBtnText: {
    color: colors.mintDark,
    fontWeight: "700",
  },
  repairsActionBtn: {
    backgroundColor: colors.goldSoft,
    borderColor: "#f4df9e",
  },
  repairsActionBtnText: {
    color: colors.goldDark,
    fontWeight: "700",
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
  conceptChipFixed: {
    backgroundColor: colors.mintSoft,
    borderColor: "#c2e4dd",
  },
  conceptChipText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.ink,
  },
  conceptChipTextFixed: {
    color: colors.mintDark,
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
  paymentNoticeCard: {
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    padding: 14,
    gap: 8,
  },
  paymentNoticeSub: {
    fontSize: 12.5,
    color: colors.slate600,
    lineHeight: 18,
  },
  leaveFooterWrap: {
    marginTop: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  discreteLeaveBtn: {
    borderColor: colors.coralSoft,
    backgroundColor: colors.paper,
  },
  discreteLeaveBtnText: {
    color: colors.danger,
    fontWeight: "600",
  },
  datePickerTrigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.slate200,
    backgroundColor: colors.paper,
  },
  datePickerTriggerText: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: "600",
    color: colors.ink,
  },
  datePickerIsoHint: {
    fontSize: 12,
    color: colors.slate500,
  },
  calendarBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "center",
    padding: 20,
  },
  calendarCard: {
    backgroundColor: colors.paper,
    borderRadius: 20,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: colors.line,
  },
  calendarHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  calendarNavBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: colors.slate50,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
  },
  calendarNavBtnDisabled: {
    opacity: 0.45,
  },
  calendarMonthTitle: {
    fontSize: 15.5,
    fontWeight: "700",
    color: colors.ink,
    fontFamily: fonts.display,
  },
  calendarWeekRow: {
    flexDirection: "row",
  },
  calendarWeekLabel: {
    width: "14.2857%",
    textAlign: "center",
    fontSize: 11.5,
    fontWeight: "700",
    color: colors.slate500,
  },
  calendarGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  calendarDayCell: {
    width: "14.2857%",
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
  },
  calendarDayToday: {
    borderWidth: 1,
    borderColor: colors.coral,
  },
  calendarDaySelected: {
    backgroundColor: colors.coralDark,
  },
  calendarDayDisabled: {
    opacity: 0.35,
  },
  calendarDayText: {
    fontSize: 13.5,
    fontWeight: "600",
    color: colors.ink,
  },
  calendarDayTextSelected: {
    color: colors.white,
    fontWeight: "700",
  },
  calendarDayTextDisabled: {
    color: colors.slate400,
  },
  calendarFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
});

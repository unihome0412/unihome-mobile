import React, { useCallback, useEffect, useState } from "react";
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
  type EstadoOcupacionUnidad,
  type InquilinoResponse,
  type InvitacionUnidadResponse,
  type MiPropiedadResponse,
  type TipoPropiedad,
  type UnidadResponse,
  type VinculoOcupacionResponse,
} from "../services/authApi";
import { colors, fonts } from "../theme/tokens";
import { RootStackParamList } from "../../App";

const TIPO_PROPIEDAD_OPTIONS = ["Todas", "Casa", "Departamento", "Edificio"] as const;
type TipoPropiedadFilter = (typeof TIPO_PROPIEDAD_OPTIONS)[number];

const ESTADO_HABITACION_OPTIONS = [
  "Todos",
  "Disponible",
  "Ocupado",
  "Mantenimiento",
] as const;
type EstadoHabitacionFilter = (typeof ESTADO_HABITACION_OPTIONS)[number];

function formatDateTimeShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, "0");
  const mins = String(date.getMinutes()).padStart(2, "0");
  return `${day}/${month}/${year} · ${hours}:${mins}`;
}

function occupancyTagTone(estado?: EstadoOcupacionUnidad): "mint" | "gold" | "coral" | "slate" {
  if (estado === "Disponible") return "mint";
  if (estado === "Mantenimiento") return "gold";
  if (estado === "Ocupado") return "coral";
  return "slate";
}

function publicationTagTone(
  estado: UnidadResponse["estadoPublicacion"]
): "mint" | "gold" | "coral" | "slate" {
  if (estado === "Aprobada") return "mint";
  if (estado === "EnRevision") return "gold";
  if (estado === "Rechazada") return "coral";
  return "slate";
}

type MyPropertiesProps = NativeStackScreenProps<RootStackParamList, "MyProperties">;

export interface MyPropertiesContentProps {
  navigation: {
    navigate: MyPropertiesProps["navigation"]["navigate"];
    goBack?: () => void;
  };
  embedded?: boolean;
}

/**
 * Vista reutilizable "Mis espacios" (usada como pestaña principal con tabBar visible
 * y también como ruta de stack MyPropertiesScreen).
 * Conectada a: GET /api/v1/mis-propiedades?tipoPropiedad=&estadoHabitacion=
 */
export const MyPropertiesContent: React.FC<MyPropertiesContentProps> = ({
  navigation,
  embedded = false,
}) => {
  const [tipoFilter, setTipoFilter] = useState<TipoPropiedadFilter>("Todas");
  const [estadoFilter, setEstadoFilter] = useState<EstadoHabitacionFilter>("Todos");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [unfilteredCount, setUnfilteredCount] = useState(0);
  const [properties, setProperties] = useState<MiPropiedadResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const buildFiltros = useCallback(
    (tipo: TipoPropiedadFilter, estado: EstadoHabitacionFilter) => ({
      tipoPropiedad: tipo === "Todas" ? undefined : (tipo as TipoPropiedad),
      estadoHabitacion:
        estado === "Todos" ? undefined : (estado as EstadoOcupacionUnidad),
    }),
    []
  );

  useEffect(() => {
    let active = true;
    const filtros = buildFiltros(tipoFilter, estadoFilter);
    authApi
      .listarMisPropiedades(filtros)
      .then((data) => {
        if (!active) return;
        const safe = Array.isArray(data) ? data : [];
        setProperties(safe);
        if (tipoFilter === "Todas" && estadoFilter === "Todos") {
          setUnfilteredCount(safe.length);
        }
        setErrorMsg(null);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError) {
          setErrorMsg(err.detail || err.message);
        } else {
          setErrorMsg("No pudimos cargar tus espacios en este momento.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tipoFilter, estadoFilter, buildFiltros]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const data = await authApi.listarMisPropiedades(
        buildFiltros(tipoFilter, estadoFilter)
      );
      const safe = Array.isArray(data) ? data : [];
      setProperties(safe);
      if (tipoFilter === "Todas" && estadoFilter === "Todos") {
        setUnfilteredCount(safe.length);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg("No pudimos actualizar tus espacios.");
      }
    } finally {
      setRefreshing(false);
    }
  };

  const activeFiltersCount =
    (tipoFilter !== "Todas" ? 1 : 0) + (estadoFilter !== "Todos" ? 1 : 0);
  const showFiltersControl =
    !loading && (unfilteredCount > 2 || activeFiltersCount > 0);

  return (
    <View style={embedded ? styles.flex : styles.screen}>
      {!embedded ? (
        <PageHeader
          title="Mis espacios"
          subtitle="Administra tus inmuebles, habitaciones e inquilinos"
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
              <Icon name="building" size={20} color={colors.mintDark} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.embeddedTitle} numberOfLines={1}>
                Mis espacios
              </Text>
              <Text style={styles.embeddedSub}>
                Administra tus inmuebles, habitaciones e inquilinos
              </Text>
            </View>
            {showFiltersControl ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Mostrar u ocultar filtros de espacios"
                onPress={() => setFiltersOpen((prev) => !prev)}
                style={[
                  styles.filterToggleBtn,
                  filtersOpen || activeFiltersCount > 0
                    ? styles.filterToggleBtnActive
                    : null,
                ]}
              >
                <Icon
                  name="sliders"
                  size={15}
                  color={
                    filtersOpen || activeFiltersCount > 0
                      ? colors.coralDark
                      : colors.slate700
                  }
                />
                <Text
                  style={[
                    styles.filterToggleText,
                    filtersOpen || activeFiltersCount > 0
                      ? styles.filterToggleTextActive
                      : null,
                  ]}
                >
                  {activeFiltersCount > 0 ? `Filtros (${activeFiltersCount})` : "Filtros"}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : showFiltersControl ? (
          <View style={styles.filterBarRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mostrar u ocultar filtros de espacios"
              onPress={() => setFiltersOpen((prev) => !prev)}
              style={[
                styles.filterToggleBtn,
                filtersOpen || activeFiltersCount > 0
                  ? styles.filterToggleBtnActive
                  : null,
              ]}
            >
              <Icon
                name="sliders"
                size={15}
                color={
                  filtersOpen || activeFiltersCount > 0
                    ? colors.coralDark
                    : colors.slate700
                }
              />
              <Text
                style={[
                  styles.filterToggleText,
                  filtersOpen || activeFiltersCount > 0
                    ? styles.filterToggleTextActive
                    : null,
                ]}
              >
                {activeFiltersCount > 0 ? `Filtros (${activeFiltersCount})` : "Filtros"}
              </Text>
            </Pressable>
            {activeFiltersCount > 0 ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setLoading(true);
                  setTipoFilter("Todas");
                  setEstadoFilter("Todos");
                }}
              >
                <Text style={styles.clearFiltersLink}>Limpiar</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {showFiltersControl && filtersOpen ? (
          <View style={styles.filtersCard}>
            <Text style={styles.filterLabel}>Tipo de propiedad</Text>
            <Choice
              options={[...TIPO_PROPIEDAD_OPTIONS]}
              value={tipoFilter}
              onChange={(opt) => {
                setLoading(true);
                setTipoFilter(opt as TipoPropiedadFilter);
              }}
            />

            <Text style={[styles.filterLabel, { marginTop: 12 }]}>
              Estado de habitación
            </Text>
            <Choice
              options={[...ESTADO_HABITACION_OPTIONS]}
              value={estadoFilter}
              onChange={(opt) => {
                setLoading(true);
                setEstadoFilter(opt as EstadoHabitacionFilter);
              }}
            />

            {activeFiltersCount > 0 ? (
              <View style={{ marginTop: 12 }}>
                <Button
                  variant="secondary"
                  size="sm"
                  onPress={() => {
                    setLoading(true);
                    setTipoFilter("Todas");
                    setEstadoFilter("Todos");
                  }}
                >
                  Limpiar filtros
                </Button>
              </View>
            ) : null}
          </View>
        ) : null}

        {errorMsg ? (
          <View style={styles.mb12}>
            <Note tone="danger" title="Error al cargar propiedades">
              {errorMsg}
            </Note>
          </View>
        ) : null}

        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={colors.coral} />
            <Text style={styles.loadingText}>Consultando tus propiedades...</Text>
          </View>
        ) : properties.length === 0 ? (
          <View style={styles.emptyCard}>
            <Icon name="building" size={28} color={colors.coralDark} />
            <Text style={styles.emptyTitle}>Aún no tienes propiedades aquí</Text>
            <Text style={styles.emptySub}>
              {tipoFilter === "Todas" && estadoFilter === "Todos"
                ? "Publica tu primer espacio universitario para gestionarlo desde este panel."
                : "No encontramos propiedades que coincidan con los filtros seleccionados."}
            </Text>
            <Button
              size="sm"
              full={false}
              onPress={() => navigation.navigate("PublishTerms")}
            >
              Publicar un espacio
            </Button>
          </View>
        ) : (
          <View style={styles.listGap}>
            {properties.map((prop) => (
              <View key={prop.id} style={styles.propCard}>
                <View style={styles.propHeader}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.propTitle} numberOfLines={2}>
                      {prop.nombre}
                    </Text>
                    <Text style={styles.propMeta} numberOfLines={1}>
                      {prop.tipoPropiedad} · {prop.habitacionesDisponibles} de{" "}
                      {prop.totalHabitaciones} disponibles
                    </Text>
                  </View>
                  <Tag tone="slate">{prop.tipoPropiedad}</Tag>
                </View>

                {prop.habitaciones.length === 0 ? (
                  <Text style={styles.mutedLine}>
                    Sin habitaciones registradas con este filtro.
                  </Text>
                ) : (
                  <View style={styles.roomsList}>
                    {prop.habitaciones.map((room, idx) => {
                      const roomTitle = `${room.tipoUnidad} #${idx + 1} · ${prop.nombre}`;
                      return (
                        <Pressable
                          key={room.id}
                          accessibilityRole="button"
                          onPress={() =>
                            navigation.navigate("UnitManagement", {
                              unitId: room.id,
                              title: roomTitle,
                            })
                          }
                          style={styles.roomRow}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={styles.roomTitle}>
                              {room.tipoUnidad} #{idx + 1}
                            </Text>
                            <Text style={styles.roomSub}>
                              Toca para ver detalle, inquilinos o código de invitación
                            </Text>
                          </View>
                          <Tag tone={occupancyTagTone(room.estado)}>
                            {room.estado}
                          </Tag>
                          <Icon name="chevRight" size={16} color={colors.slate400} />
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
};

export const MyPropertiesScreen: React.FC<MyPropertiesProps> = ({ navigation }) => (
  <MyPropertiesContent navigation={navigation} />
);

type UnitManagementProps = NativeStackScreenProps<
  RootStackParamList,
  "UnitManagement"
>;

/**
 * Pantalla de Gestión Interna de Unidad conectada a:
 * - GET /api/v1/unidades/{unitId}/detalle
 * - GET /api/v1/unidades/{unitId}/inquilinos
 * - PUT /api/v1/unidades/{unitId}/mantenimiento
 * - DELETE /api/v1/unidades/{unitId}/inquilinos/{tenantAccountId}
 */
export const UnitManagementScreen: React.FC<UnitManagementProps> = ({
  navigation,
  route,
}) => {
  const { unitId, title } = route.params;

  const [unit, setUnit] = useState<UnidadResponse | null>(null);
  const [tenants, setTenants] = useState<InquilinoResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [togglingMaint, setTogglingMaint] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      authApi.obtenerDetalleUnidad(unitId),
      authApi.listarInquilinosUnidad(unitId),
    ])
      .then(([detailData, tenantsData]) => {
        if (!active) return;
        setUnit(detailData);
        setTenants(Array.isArray(tenantsData) ? tenantsData : []);
        setErrorMsg(null);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError) {
          setErrorMsg(err.detail || err.message);
        } else {
          setErrorMsg("No pudimos cargar el detalle de la unidad.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [unitId]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const [detailData, tenantsData] = await Promise.all([
        authApi.obtenerDetalleUnidad(unitId),
        authApi.listarInquilinosUnidad(unitId),
      ]);
      setUnit(detailData);
      setTenants(Array.isArray(tenantsData) ? tenantsData : []);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg("No pudimos actualizar la información de la unidad.");
      }
    } finally {
      setRefreshing(false);
    }
  };

  const handleToggleMaintenance = async () => {
    if (!unit || togglingMaint) {
      return;
    }
    const nextMaint = unit.estadoOcupacion !== "Mantenimiento";
    setTogglingMaint(true);
    setActionNotice(null);
    setErrorMsg(null);
    try {
      const updated = await authApi.actualizarMantenimientoUnidad(unitId, nextMaint);
      setUnit(updated);
      setActionNotice(
        nextMaint
          ? "La unidad se marcó en mantenimiento."
          : "La unidad salió de mantenimiento."
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg("No pudimos actualizar el estado de mantenimiento.");
      }
    } finally {
      setTogglingMaint(false);
    }
  };

  const confirmRemoveTenant = (tenant: InquilinoResponse) => {
    Alert.alert(
      "Desvincular inquilino",
      `¿Confirmas que deseas desvincular a ${tenant.nombreCompleto} de esta unidad?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Sí, desvincular",
          style: "destructive",
          onPress: () => {
            void (async () => {
              setRemovingId(tenant.accountId);
              setErrorMsg(null);
              setActionNotice(null);
              try {
                await authApi.desvincularInquilinoUnidad(
                  unitId,
                  tenant.accountId,
                  true
                );
                setTenants((prev) =>
                  prev.filter((item) => item.accountId !== tenant.accountId)
                );
                setActionNotice(
                  `${tenant.nombreCompleto} fue desvinculado de la unidad.`
                );
              } catch (err) {
                if (err instanceof ApiError) {
                  setErrorMsg(err.detail || err.message);
                } else {
                  setErrorMsg("No pudimos desvincular al inquilino.");
                }
              } finally {
                setRemovingId(null);
              }
            })();
          },
        },
      ]
    );
  };

  const isMaintenance = unit?.estadoOcupacion === "Mantenimiento";

  return (
    <View style={styles.screen}>
      <PageHeader
        title={title || unit?.tipoUnidad || "Gestión de unidad"}
        subtitle="Detalle interno, mantenimiento e inquilinos"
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
        {actionNotice ? (
          <View style={styles.mb12}>
            <Note tone="mint">{actionNotice}</Note>
          </View>
        ) : null}

        {errorMsg ? (
          <View style={styles.mb12}>
            <Note tone="danger" title="Aviso del servidor">
              {errorMsg}
            </Note>
          </View>
        ) : null}

        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={colors.coral} />
            <Text style={styles.loadingText}>Cargando detalle de unidad...</Text>
          </View>
        ) : unit ? (
          <View style={styles.listGap}>
            {/* Resumen interno */}
            <View style={styles.propCard}>
              <View style={styles.badgeRow}>
                <Tag tone={publicationTagTone(unit.estadoPublicacion)}>
                  Publicación: {unit.estadoPublicacion}
                </Tag>
                {unit.estadoOcupacion ? (
                  <Tag tone={occupancyTagTone(unit.estadoOcupacion)}>
                    Ocupación: {unit.estadoOcupacion}
                  </Tag>
                ) : null}
              </View>

              <Text style={styles.unitPrice}>
                {money(unit.precioMensualPorLugarMxn)} / mes por lugar
              </Text>
              <Text style={styles.propMeta}>
                {unit.tipoUnidad} · {unit.ocupacion} ({unit.lugares}{" "}
                {unit.lugares === 1 ? "lugar" : "lugares"}) · {unit.tamanoM2} m² ·
                Baño {unit.bano.toLowerCase()}
              </Text>

              {unit.servicios.length > 0 ? (
                <View style={styles.subBlock}>
                  <Text style={styles.subBlockTitle}>Servicios registrados</Text>
                  <Text style={styles.subBlockText}>
                    {unit.servicios
                      .map((s) => {
                        const label =
                          s.nombre === "LimpiezaAreasComunes"
                            ? "Limpieza de áreas comunes"
                            : s.nombre.replace(/([a-z])([A-Z])/g, "$1 $2");
                        return s.modalidad === "Incluido"
                          ? `${label} (Incluido)`
                          : `${label} (Aparte${
                              s.montoMensualMxn ? ` $${s.montoMensualMxn}` : ""
                            })`;
                      })
                      .join(" · ")}
                  </Text>
                </View>
              ) : null}

              {unit.reglasConvivencia ? (
                <View style={styles.subBlock}>
                  <Text style={styles.subBlockTitle}>Reglas de convivencia</Text>
                  <Text style={styles.subBlockText}>{unit.reglasConvivencia}</Text>
                </View>
              ) : null}
            </View>

            {/* Acciones principales */}
            <View style={styles.actionsCol}>
              <Button
                onPress={() =>
                  navigation.navigate("InviteTenant", {
                    unitId,
                    title: title || unit.tipoUnidad,
                  })
                }
                icon={<Icon name="key" size={16} color={colors.white} />}
              >
                Ver código de invitación
              </Button>

              <Button
                variant="secondary"
                onPress={() =>
                  navigation.navigate("RentControl", {
                    unitId,
                    title: title || unit.tipoUnidad,
                  })
                }
                icon={<Icon name="wallet" size={16} color={colors.ink} />}
              >
                Control de rentas y pagos
              </Button>

              <Button
                variant="secondary"
                onPress={() =>
                  navigation.navigate("UnitRepairs", {
                    unitId,
                    title: title || unit.tipoUnidad,
                    canUpdateStatus: true,
                  })
                }
                icon={<Icon name="tools" size={16} color={colors.ink} />}
              >
                Reparaciones de la unidad
              </Button>

              <Button
                variant="secondary"
                loading={togglingMaint}
                disabled={togglingMaint}
                onPress={handleToggleMaintenance}
                icon={<Icon name="tools" size={16} color={colors.ink} />}
              >
                {isMaintenance
                  ? "Quitar estado de mantenimiento"
                  : "Marcar unidad en mantenimiento"}
              </Button>
            </View>

            {/* Inquilinos vinculados */}
            <View style={styles.propCard}>
              <View style={styles.propHeader}>
                <Text style={styles.propTitle}>
                  Inquilinos vinculados ({tenants.length})
                </Text>
              </View>

              {tenants.length === 0 ? (
                <Text style={styles.mutedLine}>
                  Aún no hay estudiantes vinculados a esta unidad. Comparte el código de invitación para vincularlos.
                </Text>
              ) : (
                <View style={styles.roomsList}>
                  {tenants.map((tenant) => {
                    const isRemoving = removingId === tenant.accountId;
                    return (
                      <View key={tenant.accountId} style={styles.tenantRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.roomTitle}>
                            {tenant.nombreCompleto}
                          </Text>
                          <Text style={styles.roomSub}>
                            Vinculado: {formatDateTimeShort(tenant.fechaVinculo)}
                          </Text>
                        </View>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Desvincular a ${tenant.nombreCompleto}`}
                          disabled={isRemoving}
                          onPress={() => confirmRemoveTenant(tenant)}
                          style={styles.removeTenantBtn}
                        >
                          {isRemoving ? (
                            <ActivityIndicator size="small" color={colors.danger} />
                          ) : (
                            <Text style={styles.removeTenantText}>Desvincular</Text>
                          )}
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
};

type InviteTenantProps = NativeStackScreenProps<RootStackParamList, "InviteTenant">;

/**
 * Pantalla "Código de invitación" conectada a:
 * - GET /api/v1/unidades/{unitId}/invitacion
 */
export const InviteTenantScreen: React.FC<InviteTenantProps> = ({
  navigation,
  route,
}) => {
  const { unitId, title } = route.params;
  const [invite, setInvite] = useState<InvitacionUnidadResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    authApi
      .obtenerInvitacionUnidad(unitId)
      .then((data) => {
        if (!active) return;
        setInvite(data);
        setErrorMsg(null);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError) {
          setErrorMsg(err.detail || err.message);
        } else {
          setErrorMsg("No pudimos obtener el código de invitación.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [unitId]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const data = await authApi.obtenerInvitacionUnidad(unitId);
      setInvite(data);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg("No pudimos actualizar el código de invitación.");
      }
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <View style={styles.screen}>
      <PageHeader
        title="Invitar inquilino"
        subtitle={title || "Código temporal de vinculación"}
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
        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={colors.coral} />
            <Text style={styles.loadingText}>Generando código de invitación...</Text>
          </View>
        ) : errorMsg ? (
          <View style={styles.listGap}>
            <Note tone="gold" title="No se pudo obtener el código">
              {errorMsg}
            </Note>
            <Button
              variant="secondary"
              onPress={() => void handleRefresh()}
            >
              Reintentar
            </Button>
          </View>
        ) : invite ? (
          <View style={styles.listGap}>
            <View style={styles.codeCard}>
              <Text style={styles.codeLabel}>CÓDIGO DE INVITACIÓN</Text>
              <Text selectable style={styles.codeValue}>
                {invite.codigo}
              </Text>
              <Tag tone="mint">
                Vigente hasta: {formatDateTimeShort(invite.vigenciaHasta)}
              </Tag>
            </View>

            <Note tone="slate" title="¿Cómo compartirlo?">
              Envía este código al estudiante desde el chat o en persona. El alumno deberá abrir "Perfil → Unirme a un alojamiento con código" e ingresarlo antes de la fecha de vigencia.
            </Note>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
};

type JoinUnitProps = NativeStackScreenProps<RootStackParamList, "JoinUnit">;

/**
 * Pantalla "Unirse a un alojamiento con código" conectada a:
 * - POST /api/v1/unidades/unirse (manejo explícito 409 / 410)
 * - DELETE /api/v1/unidades/{unitId}/mi-vinculo ({ confirmacion: true })
 */
export const JoinUnitScreen: React.FC<JoinUnitProps> = ({ navigation }) => {
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [linked, setLinked] = useState<VinculoOcupacionResponse | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "mint" | "gold" | "danger";
    title?: string;
    text: string;
  } | null>(null);

  const handleJoin = async () => {
    const trimmed = code.trim();
    if (!trimmed || submitting) {
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await authApi.unirseAUnidad(trimmed);
      setLinked(res);
      setCode("");
      setFeedback({
        tone: "mint",
        title: "¡Te vinculaste correctamente!",
        text: `Estado del vínculo: ${res.estado} · Fecha: ${formatDateTimeShort(
          res.fechaVinculo
        )}.`,
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setFeedback({
          tone: "gold",
          title: "Sin lugares disponibles (409)",
          text:
            err.detail ||
            "Esta unidad ya no tiene cupo disponible o ya te encuentras vinculado.",
        });
      } else if (err instanceof ApiError && err.status === 410) {
        setFeedback({
          tone: "gold",
          title: "Código expirado (410)",
          text:
            err.detail ||
            "El código de invitación venció. Pide a tu arrendador que genere uno nuevo.",
        });
      } else if (err instanceof ApiError) {
        setFeedback({
          tone: "danger",
          title: "No pudimos completar la vinculación",
          text: err.detail || err.message,
        });
      } else {
        setFeedback({
          tone: "danger",
          text: "Ocurrió un error al validar tu código. Inténtalo de nuevo.",
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const confirmLeaveUnit = () => {
    if (!linked || leaving) {
      return;
    }
    Alert.alert(
      "Salir de la unidad",
      "¿Confirmas que deseas terminar tu vínculo actual con este alojamiento?",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Sí, salir",
          style: "destructive",
          onPress: () => {
            void (async () => {
              setLeaving(true);
              setFeedback(null);
              try {
                await authApi.salirDeUnidad(linked.unidadId, true);
                setLinked(null);
                setFeedback({
                  tone: "mint",
                  title: "Vínculo finalizado",
                  text: "Has salido correctamente de la unidad.",
                });
              } catch (err) {
                if (err instanceof ApiError) {
                  setFeedback({
                    tone: "danger",
                    text: err.detail || err.message,
                  });
                } else {
                  setFeedback({
                    tone: "danger",
                    text: "No pudimos finalizar tu vínculo en este momento.",
                  });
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
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <PageHeader
        title="Unirme con código"
        subtitle="Vincula tu cuenta al alojamiento de tu arrendador"
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        {feedback ? (
          <View style={styles.mb12}>
            <Note tone={feedback.tone} title={feedback.title}>
              {feedback.text}
            </Note>
          </View>
        ) : null}

        <View style={styles.propCard}>
          <Field
            label="Código de invitación"
            hint="Pide el código temporal a tu arrendador e ingrésalo tal como aparece."
          >
            <TextInput
              value={code}
              onChangeText={(value) => {
                setCode(value);
                if (feedback) setFeedback(null);
              }}
              placeholder="Ej. UH302-2026"
              placeholderTextColor={colors.slate400}
              autoCapitalize="characters"
              autoCorrect={false}
              style={inputStyle(false)}
              editable={!submitting}
              accessibilityLabel="Código de invitación"
            />
          </Field>

          <Button
            loading={submitting}
            disabled={submitting || code.trim().length === 0}
            onPress={handleJoin}
            icon={<Icon name="check" size={16} color={colors.white} />}
          >
            Unirme a la unidad
          </Button>
        </View>

        {linked ? (
          <View style={[styles.propCard, { marginTop: 14 }]}>
            <Text style={styles.propTitle}>Tu vínculo activo</Text>
            <Text style={styles.propMeta}>
              Estado: {linked.estado} · Desde:{" "}
              {formatDateTimeShort(linked.fechaVinculo)}
            </Text>
            <View style={{ marginTop: 10 }}>
              <Button
                variant="danger"
                loading={leaving}
                disabled={leaving}
                onPress={confirmLeaveUnit}
                icon={<Icon name="logout" size={16} color={colors.white} />}
              >
                Salir de esta unidad
              </Button>
            </View>
          </View>
        ) : null}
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
  filtersCard: {
    backgroundColor: colors.slate50,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
  },
  filterLabel: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.slate700,
    marginBottom: 6,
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
    fontFamily: fonts.sans,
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
  propCard: {
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  propHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  propTitle: {
    fontSize: 15.5,
    fontWeight: "700",
    color: colors.ink,
    fontFamily: fonts.display,
  },
  propMeta: {
    fontSize: 13,
    color: colors.slate600,
    lineHeight: 18,
  },
  mutedLine: {
    fontSize: 13,
    color: colors.slate500,
    lineHeight: 18,
  },
  roomsList: {
    gap: 8,
  },
  roomRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.slate50,
    borderWidth: 1,
    borderColor: colors.line,
    minHeight: 56,
  },
  roomTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.ink,
  },
  roomSub: {
    fontSize: 12,
    color: colors.slate500,
    marginTop: 2,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  unitPrice: {
    fontSize: 20,
    fontWeight: "800",
    color: colors.ink,
    fontFamily: fonts.display,
  },
  subBlock: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    gap: 4,
  },
  subBlockTitle: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.slate700,
  },
  subBlockText: {
    fontSize: 13,
    color: colors.slate600,
    lineHeight: 19,
  },
  actionsCol: {
    gap: 10,
  },
  tenantRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.slate50,
    borderWidth: 1,
    borderColor: colors.line,
  },
  removeTenantBtn: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.coralSoft,
    backgroundColor: colors.coralSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  removeTenantText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.danger,
  },
  codeCard: {
    backgroundColor: colors.slate50,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 18,
    padding: 24,
    alignItems: "center",
    gap: 12,
  },
  codeLabel: {
    fontSize: 11.5,
    fontWeight: "700",
    letterSpacing: 1.2,
    color: colors.slate500,
  },
  codeValue: {
    fontSize: 30,
    fontWeight: "800",
    letterSpacing: 3,
    color: colors.ink,
    fontFamily: fonts.display,
  },
  embeddedHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 14,
    padding: 15,
    borderRadius: 20,
    backgroundColor: colors.mintSoft,
    borderWidth: 1,
    borderColor: "#c2e4dd",
  },
  embeddedHeroIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: "#ccebe4",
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
    color: colors.mintDark,
    marginTop: 2,
  },
  filterBarRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  filterToggleBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.paper,
  },
  filterToggleBtnActive: {
    borderColor: colors.coral,
    backgroundColor: colors.coralSoft,
  },
  filterToggleText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.slate700,
  },
  filterToggleTextActive: {
    color: colors.coralDark,
  },
  clearFiltersLink: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.coralDark,
  },
});

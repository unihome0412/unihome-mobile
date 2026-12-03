import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { ListingCard } from "../components/ListingCard";
import {
  Button,
  CampusMap,
  Choice,
  Field,
  Icon,
  inputStyle,
  Note,
  PageHeader,
  Row,
  Tag,
} from "../components/ui";
import { useAppData } from "../context/AppDataContext";
import { SelectedUniversity, useAuth } from "../context/AuthContext";
import {
  ACCOUNT_LABEL_TO_UI,
  getListingImageSource,
  initialsOf,
  kmText,
  type ListingItem,
  mapTarjetaResponseToListing,
  money,
  toParaQuienEnum,
  type UniversityCatalogItem,
} from "../data/listingsCatalog";
import {
  ApiError,
  authApi,
  type ConversacionResumenResponse,
  type MiExpedienteResponse,
  PRIVACY_NOTICE_VERSION,
} from "../services/authApi";
import { isAdminToken, sessionStorage } from "../services/sessionStorage";
import { colors, fonts } from "../theme/tokens";
import { RootStackParamList } from "../../App";
import { MyPropertiesContent } from "./PropertiesOccupancyScreens";
import { RentSummaryContent } from "./RentScreens";
import { FavoritesContent } from "./ListingDetailScreens";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function latLngToMapPercent(
  latitud: number,
  longitud: number,
  index = 0
): [number, number] {
  const rawLeft = Math.round(50 + (longitud - -99.342) / 0.0004);
  const rawTop = Math.round(50 + (latitud - 20.056) / 0.0004);
  if (rawLeft >= 12 && rawLeft <= 86 && rawTop >= 14 && rawTop <= 84) {
    return [rawLeft, rawTop];
  }
  const fallbackPositions: [number, number][] = [
    [28, 36],
    [64, 32],
    [42, 66],
    [72, 62],
    [24, 70],
    [56, 46],
  ];
  return fallbackPositions[Math.abs(index) % fallbackPositions.length];
}

type FirstEntryProps = NativeStackScreenProps<
  RootStackParamList,
  "FirstEntry" | "GuestExplore"
>;

type ExploreViewMode = "mapa" | "lista";
type PriceFilterOption = 0 | 3500 | 4200 | 5000;
type DistanceFilterOption = 0 | 1 | 2 | 5;
type SortOption = "Recomendados" | "Menor precio" | "Más cerca";

/**
 * Recorrido principal posterior al inicio de sesión (FT-06 + M02 + M03 + M04 + M07):
 * - Selección de universidad ("/universidad" en Figma/src/App.tsx líneas 1797-1872).
 * - Explorar ("/explorar" Mapa interactivo + Lista + Filtros conectada a M04/M07).
 * - Mensajes ("/mensajes" solicitudes de visita + aviso de chat F09).
 * - Mi Perfil ("/perfil" conectada a M02 y subpantallas).
 */
export const FirstEntryScreen: React.FC<FirstEntryProps> = ({ navigation, route }) => {
  const {
    status,
    userEmail,
    selectedUniversity,
    setSelectedUniversity,
    logout,
  } = useAuth();
  const {
    profile,
    profileFromServer,
    phone,
    universities,
    universitiesFromServer,
    isLoadingUniversities,
    refreshUniversities,
    listings,
    mapPins,
    myMapPin,
    refreshMyMapPin,
    explorationFromServer,
    isLoadingExploration,
    refreshExploration,
    favoriteIds,
    toggleFavorite,
    ensureFavorite,
    visitRequests,
    termsAccepted,
  } = useAppData();

  const isGuest = status !== "ConSesion" && status !== "Renovando";
  const isAdmin = !isGuest && isAdminToken(sessionStorage.getAccessToken());
  const isApprovedLandlord =
    !isAdmin &&
    (profile?.etiquetaCuenta === "ConEspaciosPublicados" ||
      profile?.estadoPrimeraPublicacion === "Aprobada");
  const isReviewLandlord =
    !isAdmin &&
    (profile?.etiquetaCuenta === "PublicacionEnRevision" ||
      profile?.estadoPrimeraPublicacion === "EnRevision" ||
      profile?.estadoPrimeraPublicacion === "Rechazada" ||
      profile?.estadoPrimeraPublicacion === "Borrador");
  const isLinkedTenant = !isAdmin && profile?.vinculadoAUnidad === true;
  const canPublishNewSpace =
    !isAdmin &&
    !isApprovedLandlord &&
    !isReviewLandlord &&
    profile?.puedePublicar !== false;
  const [activeTab, setActiveTab] = useState<
    "explorar" | "favoritos" | "espacios" | "cobros" | "mensajes" | "perfil"
  >(isAdmin ? "perfil" : "explorar");
  const [tabFadeAnim] = useState(() => new Animated.Value(1));
  const [tabSlideAnim] = useState(() => new Animated.Value(0));
  const isFirstTabRender = useRef(true);

  useEffect(() => {
    if (isFirstTabRender.current) {
      isFirstTabRender.current = false;
      return;
    }
    if (process.env.NODE_ENV === "test") {
      return;
    }
    tabFadeAnim.setValue(0);
    tabSlideAnim.setValue(8);
    Animated.parallel([
      Animated.timing(tabFadeAnim, {
        toValue: 1,
        duration: 190,
        useNativeDriver: true,
      }),
      Animated.spring(tabSlideAnim, {
        toValue: 0,
        friction: 9,
        tension: 110,
        useNativeDriver: true,
      }),
    ]).start();
  }, [activeTab, tabFadeAnim, tabSlideAnim]);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);
  const lastSeenNotifTsRef = useRef<number>(0);
  const [changingUni, setChangingUni] = useState(false);
  const [searchUni, setSearchUni] = useState("");
  const [uniDropdownOpen, setUniDropdownOpen] = useState(!selectedUniversity && !isGuest);
  const [loggingOut, setLoggingOut] = useState(false);

  // Estado de Exploración (Mapa / Lista / Filtros)
  const [viewMode, setViewMode] = useState<ExploreViewMode>("mapa");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [showMyLocation, setShowMyLocation] = useState(false);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [selectedPinCardListing, setSelectedPinCardListing] =
    useState<ListingItem | null>(null);
  const [loadingPinCard, setLoadingPinCard] = useState(false);
  const [maxPrice, setMaxPrice] = useState<PriceFilterOption>(0);
  const [maxKm, setMaxKm] = useState<DistanceFilterOption>(0);
  const [occupancyFilter, setOccupancyFilter] = useState("Todas");
  const [genderFilter, setGenderFilter] = useState("Todos");
  const [sortBy, setSortBy] = useState<SortOption>("Recomendados");

  // Estado del Buscador Inteligente con IA (POST /api/v1/exploracion/busqueda-ia)
  const [aiQuery, setAiQuery] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResults, setAiResults] = useState<ListingItem[] | null>(null);

  // Estado de Bandeja de Chat Real (GET /api/v1/conversaciones)
  const [conversations, setConversations] = useState<ConversacionResumenResponse[]>([]);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [refreshingConversations, setRefreshingConversations] = useState(false);
  const [conversationsError, setConversationsError] = useState<string | null>(null);

  const loadConversations = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshingConversations(true);
    } else {
      setLoadingConversations(true);
    }
    setConversationsError(null);
    try {
      const data = await authApi.listarConversaciones();
      setConversations(Array.isArray(data) ? data : []);
    } catch (err) {
      if (err instanceof ApiError) {
        setConversationsError(err.detail || err.message);
      } else {
        setConversationsError("No pudimos cargar tus conversaciones.");
      }
    } finally {
      setLoadingConversations(false);
      setRefreshingConversations(false);
    }
  }, []);

  // Alertas y badge de mensajes/notificaciones nuevos en tiempo real (persistencia por conversación)
  const checkUnreadAlerts = useCallback(async () => {
    if (isAdmin || isGuest) return;
    try {
      const [convs, notifs, readMap] = await Promise.all([
        authApi.listarConversaciones().catch(() => [] as ConversacionResumenResponse[]),
        authApi.listarNotificaciones().catch(() => []),
        sessionStorage.getReadConversations(),
      ]);
      const safeConvs = Array.isArray(convs) ? convs : [];
      const safeNotifs = Array.isArray(notifs) ? notifs : [];

      const unreadMsgs = safeConvs.filter((c) => {
        if (!c.ultimoMensaje) return false;
        if (
          sessionStorage.isOwnLastMessage(
            c.conversacionId,
            c.ultimoMensaje,
            c.ultimaActividad
          )
        ) {
          return false;
        }
        const ts = Date.parse(c.ultimaActividad);
        const lastReadTs = readMap[c.conversacionId] ?? 0;
        return Number.isNaN(ts) ? lastReadTs === 0 : ts > lastReadTs + 1500;
      }).length;
      setUnreadMessagesCount(unreadMsgs);

      const unreadNotifs = safeNotifs.filter((n) => {
        const ts = Date.parse(n.creadoEn);
        return Number.isNaN(ts) ? lastSeenNotifTsRef.current === 0 : ts > lastSeenNotifTsRef.current;
      }).length;
      setUnreadNotificationsCount(unreadNotifs);
    } catch {
      // Silencioso en polling en segundo plano
    }
  }, [isAdmin, isGuest]);

  useEffect(() => {
    if (isAdmin || isGuest) return;
    const timer = setTimeout(() => {
      void checkUnreadAlerts();
    }, 0);
    const interval =
      process.env.NODE_ENV === "test"
        ? null
        : setInterval(() => {
            void checkUnreadAlerts();
          }, 25000);
    const unsubscribeFocus =
      typeof navigation.addListener === "function"
        ? navigation.addListener("focus", () => {
            void checkUnreadAlerts();
          })
        : undefined;
    return () => {
      clearTimeout(timer);
      if (interval !== null) {
        clearInterval(interval);
      }
      if (typeof unsubscribeFocus === "function") {
        unsubscribeFocus();
      }
    };
  }, [checkUnreadAlerts, isAdmin, isGuest, navigation]);

  // Al iniciar sesión viniendo desde exploración como invitado, retoma automáticamente su acción (Figma finishLogin)
  useEffect(() => {
    if (isGuest) return;
    if (isAdmin) {
      sessionStorage.setPendingGuestIntent(null);
      return;
    }
    const pending = sessionStorage.consumePendingGuestIntent();
    if (!pending) return;
    if (
      pending.universityId &&
      UUID_REGEX.test(pending.universityId) &&
      typeof authApi.actualizarMiUniversidad === "function"
    ) {
      void authApi.actualizarMiUniversidad(pending.universityId).catch(() => {});
    }
    if (pending.action === "favorite") {
      const saveAction = ensureFavorite ?? toggleFavorite;
      void saveAction(pending.unitId);
      navigation.navigate("ListingDetail", {
        unitId: pending.unitId,
        universityName: pending.universityName,
        initialNotice: "Alojamiento guardado en favoritos",
      });
      return;
    }
    navigation.navigate("ListingDetail", {
      unitId: pending.unitId,
      universityName: pending.universityName,
    });
  }, [ensureFavorite, isAdmin, isGuest, navigation, toggleFavorite]);

  useEffect(() => {
    if (activeTab !== "mensajes") {
      return;
    }
    let active = true;
    Promise.all([
      authApi.listarConversaciones(),
      sessionStorage.getReadConversations(),
    ])
      .then(([data, readMap]) => {
        if (!active) return;
        const safe = Array.isArray(data) ? data : [];
        setConversations(safe);
        setConversationsError(null);
        const unreadMsgs = safe.filter((c) => {
          if (!c.ultimoMensaje) return false;
          if (
            sessionStorage.isOwnLastMessage(
              c.conversacionId,
              c.ultimoMensaje,
              c.ultimaActividad
            )
          ) {
            return false;
          }
          const ts = Date.parse(c.ultimaActividad);
          const lastReadTs = readMap[c.conversacionId] ?? 0;
          return Number.isNaN(ts) ? lastReadTs === 0 : ts > lastReadTs + 1500;
        }).length;
        setUnreadMessagesCount(unreadMsgs);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError) {
          setConversationsError(err.detail || err.message);
        } else {
          setConversationsError("No pudimos cargar tus conversaciones.");
        }
      })
      .finally(() => {
        if (active) setLoadingConversations(false);
      });
    return () => {
      active = false;
    };
  }, [activeTab]);

  useEffect(() => {
    const unsubscribe = navigation.addListener("focus", () => {
      const params = route.params as { initialTab?: "Explorar" | "Mensajes" | "Perfil" } | undefined;
      const reqTab = params?.initialTab;
      if (reqTab === "Explorar") {
        setActiveTab("explorar");
      } else if (reqTab === "Mensajes" && !isGuest) {
        setActiveTab("mensajes");
      } else if (reqTab === "Perfil" && !isGuest) {
        setActiveTab("perfil");
      }
      if (!isGuest) {
        void refreshMyMapPin();
      }
    });
    return unsubscribe;
  }, [isGuest, navigation, refreshMyMapPin, route.params]);

  useEffect(() => {
    refreshUniversities(searchUni);
  }, [searchUni, refreshUniversities]);

  // En modo invitado preselecciona la primera universidad activa para abrir el mapa directo (Figma App.tsx L1400),
  // y si la universidad aún tenía un id demo (ej. "uttt"), actualiza automáticamente al UUID real de MongoDB.
  useEffect(() => {
    if (universities.length === 0) return;
    if (isGuest && !selectedUniversity) {
      const firstActive =
        universities.find((u) => u.activa && UUID_REGEX.test(u.id)) ??
        universities.find((u) => u.activa) ??
        universities[0];
      if (firstActive) {
        setSelectedUniversity({
          id: firstActive.id,
          siglas: firstActive.siglas,
          nombre: firstActive.nombre,
          ciudad: firstActive.ciudad,
        });
      }
      return;
    }
    if (!universitiesFromServer) return;
    if (selectedUniversity && !UUID_REGEX.test(selectedUniversity.id)) {
      const firstReal = universities.find((u) => u.activa && UUID_REGEX.test(u.id));
      if (firstReal) {
        setSelectedUniversity({
          id: firstReal.id,
          siglas: firstReal.siglas,
          nombre: firstReal.nombre,
          ciudad: firstReal.ciudad,
        });
      }
    }
  }, [isGuest, selectedUniversity, setSelectedUniversity, universities, universitiesFromServer]);

  // Al contar con un UUID válido de universidad, carga automáticamente los alojamientos reales en vivo.
  const selectedUniId = selectedUniversity?.id;
  useEffect(() => {
    if (selectedUniId && UUID_REGEX.test(selectedUniId)) {
      void refreshExploration({ universidadId: selectedUniId });
    }
  }, [selectedUniId, refreshExploration]);

  const collapseUniversityDropdown = () => {
    setUniDropdownOpen(false);
    Keyboard.dismiss();
  };

  const handleSelectUni = (uni: UniversityCatalogItem) => {
    const selected: SelectedUniversity = {
      id: uni.id,
      siglas: uni.siglas,
      nombre: uni.nombre,
      ciudad: uni.ciudad,
    };
    setSelectedUniversity(selected);
    setChangingUni(false);
    setUniDropdownOpen(false);
    Keyboard.dismiss();
    if (!isGuest && UUID_REGEX.test(uni.id)) {
      void authApi.actualizarMiUniversidad(uni.id).catch(() => {});
    }
    refreshExploration({ universidadId: uni.id });
    if (!isGuest) {
      void refreshMyMapPin();
    }
  };

  const handleSelectPin = async (unitId: string, fallbackIndex = 0) => {
    collapseUniversityDropdown();
    setSelectedPinId(unitId);

    const localMatch = listings.find((item) => item.id === unitId);
    if (localMatch) {
      setSelectedPinCardListing(localMatch);
    }

    if (UUID_REGEX.test(unitId)) {
      setLoadingPinCard(true);
      try {
        const cardDto = await authApi.obtenerTarjetaUnidad(unitId);
        const mapped = mapTarjetaResponseToListing(cardDto, fallbackIndex);
        setSelectedPinCardListing(mapped);
      } catch {
        // Conserva la coincidencia local si falla la red
      } finally {
        setLoadingPinCard(false);
      }
    }
  };

  const applyServerFilters = (
    nextPrice = maxPrice,
    nextKm = maxKm,
    nextOcc = occupancyFilter,
    nextGender = genderFilter
  ) => {
    refreshExploration({
      universidadId: selectedUniversity?.id,
      precioMaxMxn: nextPrice > 0 ? nextPrice : undefined,
      distanciaMaxKm: nextKm > 0 ? nextKm : undefined,
      soloIndividual: nextOcc === "Individual" ? true : undefined,
      paraQuien: nextGender !== "Todos" ? toParaQuienEnum(nextGender) : undefined,
    });
  };

  const clearFilters = () => {
    setMaxPrice(0);
    setMaxKm(0);
    setOccupancyFilter("Todas");
    setGenderFilter("Todos");
    setSortBy("Recomendados");
    setAiQuery("");
    setAiSummary(null);
    setAiError(null);
    setAiResults(null);
    applyServerFilters(0, 0, "Todas", "Todos");
  };

  const handleAiSearch = async () => {
    const trimmed = aiQuery.trim();
    if (trimmed.length < 3) {
      setAiError("Escribe al menos 3 caracteres describiendo qué alojamiento buscas.");
      return;
    }

    Keyboard.dismiss();
    setAiLoading(true);
    setAiError(null);
    try {
      const defaultUniId =
        selectedUniversity && UUID_REGEX.test(selectedUniversity.id)
          ? selectedUniversity.id
          : undefined;
      const res = await authApi.buscarConIa({
        consulta: trimmed,
        universidadId: defaultUniId ?? null,
        page: 1,
        pageSize: 10,
      });
      const mapped = (Array.isArray(res.resultados) ? res.resultados : []).map((dto, idx) =>
        mapTarjetaResponseToListing(dto, idx)
      );
      setAiSummary(res.resumen);
      setAiResults(mapped);
      setViewMode("lista");
      setFiltersOpen(false);
    } catch (err) {
      if (err instanceof ApiError) {
        setAiError(err.detail || err.message);
      } else {
        setAiError("No pudimos completar la búsqueda con IA. Intenta de nuevo.");
      }
    } finally {
      setAiLoading(false);
    }
  };

  const clearAiSearch = () => {
    setAiQuery("");
    setAiSummary(null);
    setAiError(null);
    setAiResults(null);
  };

  const activeFilterCount =
    (maxPrice > 0 ? 1 : 0) +
    (maxKm > 0 ? 1 : 0) +
    (occupancyFilter !== "Todas" ? 1 : 0) +
    (genderFilter !== "Todos" ? 1 : 0);

  const filteredListings = useMemo(() => {
    const copy = listings.filter((item) => {
      if (maxPrice > 0 && item.price > maxPrice) return false;
      if (maxKm > 0 && item.km > maxKm) return false;
      if (occupancyFilter !== "Todas" && item.type !== occupancyFilter) return false;
      if (genderFilter !== "Todos" && item.gender !== genderFilter) return false;
      return true;
    });

    if (sortBy === "Menor precio") {
      return [...copy].sort((a, b) => a.price - b.price);
    }
    if (sortBy === "Más cerca") {
      return [...copy].sort((a, b) => a.km - b.km);
    }
    return copy;
  }, [listings, maxPrice, maxKm, occupancyFilter, genderFilter, sortBy]);

  const selectedPinListing: ListingItem | undefined =
    (selectedPinCardListing && selectedPinCardListing.id === selectedPinId
      ? selectedPinCardListing
      : undefined) ??
    filteredListings.find((item) => item.id === selectedPinId) ??
    filteredListings[0];

  const query = searchUni.trim().toLowerCase();
  const filteredUnis = universities.filter(
    (u) =>
      u.activa &&
      (!query ||
        u.siglas.toLowerCase().includes(query) ||
        u.nombre.toLowerCase().includes(query) ||
        u.ciudad.toLowerCase().includes(query) ||
        u.nombreYCampus.toLowerCase().includes(query))
  );

  const renderUniversitySearchDropdown = () => (
    <View style={styles.uniSearchContainer}>
      <View style={styles.searchWrap}>
        <Icon name="search" size={18} color={colors.slate} />
        <TextInput
          style={styles.searchInput}
          placeholder="Busca tu universidad por siglas, nombre o ciudad..."
          placeholderTextColor="#94a3b8"
          maxLength={100}
          value={searchUni}
          onFocus={() => setUniDropdownOpen(true)}
          onPressIn={() => setUniDropdownOpen(true)}
          onChangeText={(v) => {
            setSearchUni(v.slice(0, 100));
            setUniDropdownOpen(true);
          }}
        />
        {searchUni.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Limpiar búsqueda de universidad"
            onPress={() => {
              setSearchUni("");
              setUniDropdownOpen(true);
            }}
            style={styles.clearSearchBtn}
          >
            <Icon name="x" size={14} color={colors.slate600} />
          </Pressable>
        ) : null}
      </View>

      {uniDropdownOpen ? (
        <View style={styles.uniDropdownPanel}>
          {isLoadingUniversities ? (
            <View style={styles.uniDropdownLoading}>
              <ActivityIndicator size="small" color={colors.coral} />
              <Text style={styles.uniDropdownLoadingText}>
                Buscando universidades...
              </Text>
            </View>
          ) : null}

          {filteredUnis.length === 0 ? (
            <View style={styles.uniEmptyBox}>
              <Text style={styles.emptyTitle}>
                No encontramos universidades con ese nombre
              </Text>
              <Text style={styles.emptySub}>
                Intenta con otras siglas o limpia el filtro para ver todas las opciones.
              </Text>
              <Button
                size="sm"
                variant="secondary"
                full={false}
                onPress={() => setSearchUni("")}
              >
                Limpiar búsqueda
              </Button>
            </View>
          ) : (
            <ScrollView
              style={styles.uniDropdownScroll}
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
            >
              {filteredUnis.map((uni) => (
                <TouchableOpacity
                  key={uni.id}
                  activeOpacity={0.8}
                  onPress={() => handleSelectUni(uni)}
                  style={styles.uniCard}
                >
                  <View style={styles.uniBadge}>
                    <Icon name="school" size={18} color={colors.coralDark} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.uniSiglas} numberOfLines={1} ellipsizeMode="tail">
                      {uni.siglas}
                    </Text>
                    {uni.nombre !== uni.siglas ? (
                      <Text style={styles.uniName} numberOfLines={1} ellipsizeMode="tail">
                        {uni.nombre}
                      </Text>
                    ) : null}
                    {uni.ciudad ? (
                      <Text style={styles.uniCitySub} numberOfLines={1} ellipsizeMode="tail">
                        {uni.ciudad}
                      </Text>
                    ) : null}
                  </View>
                  <Icon name="chevRight" size={18} color={colors.muted} />
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}
        </View>
      ) : null}
    </View>
  );

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
    }
  };

  const ensureSelectedUniversity = () => {
    if (!selectedUniversity) {
      const firstActive =
        universities.find((u) => u.activa) ?? universities[0];
      if (firstActive) {
        setSelectedUniversity({
          id: firstActive.id,
          siglas: firstActive.siglas,
          nombre: firstActive.nombre,
          ciudad: firstActive.ciudad,
        });
      }
    }
    setChangingUni(false);
  };

  const renderBottomTabBar = () => {
    if (isAdmin || isGuest) {
      return null;
    }
    return (
    <View style={styles.tabBar} accessibilityRole="tablist">
      <TouchableOpacity
        accessibilityRole="tab"
        accessibilityState={{
          selected: activeTab === "explorar" && !changingUni && Boolean(selectedUniversity),
        }}
        style={styles.tabItem}
        onPress={() => {
          ensureSelectedUniversity();
          setActiveTab("explorar");
        }}
      >
        <View
          style={[
            styles.tabActivePill,
            activeTab === "explorar" && !changingUni && Boolean(selectedUniversity)
              ? styles.tabActivePillVisible
              : null,
          ]}
        />
        <Icon
          name="compass"
          size={20}
          color={
            activeTab === "explorar" && !changingUni && Boolean(selectedUniversity)
              ? colors.coralDark
              : colors.slate
          }
        />
        <Text
          style={[
            styles.tabLabel,
            activeTab === "explorar" && !changingUni && Boolean(selectedUniversity)
              ? styles.tabLabelActive
              : null,
          ]}
        >
          Explorar
        </Text>
      </TouchableOpacity>

      {isApprovedLandlord ? (
        <>
          <TouchableOpacity
            accessibilityRole="tab"
            accessibilityLabel="Espacios"
            accessibilityState={{
              selected: activeTab === "espacios" && !changingUni,
            }}
            style={styles.tabItem}
            onPress={() => {
              ensureSelectedUniversity();
              setActiveTab("espacios");
            }}
          >
            <View
              style={[
                styles.tabActivePill,
                activeTab === "espacios" && !changingUni
                  ? styles.tabActivePillVisible
                  : null,
              ]}
            />
            <Icon
              name="building"
              size={20}
              color={
                activeTab === "espacios" && !changingUni
                  ? colors.coralDark
                  : colors.slate
              }
            />
            <Text
              style={[
                styles.tabLabel,
                activeTab === "espacios" && !changingUni
                  ? styles.tabLabelActive
                  : null,
              ]}
              numberOfLines={1}
            >
              Espacios
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="tab"
            accessibilityLabel="Cobros"
            accessibilityState={{
              selected: activeTab === "cobros" && !changingUni,
            }}
            style={styles.tabItem}
            onPress={() => {
              ensureSelectedUniversity();
              setActiveTab("cobros");
            }}
          >
            <View
              style={[
                styles.tabActivePill,
                activeTab === "cobros" && !changingUni
                  ? styles.tabActivePillVisible
                  : null,
              ]}
            />
            <Icon
              name="wallet"
              size={20}
              color={
                activeTab === "cobros" && !changingUni
                  ? colors.coralDark
                  : colors.slate
              }
            />
            <Text
              style={[
                styles.tabLabel,
                activeTab === "cobros" && !changingUni
                  ? styles.tabLabelActive
                  : null,
              ]}
              numberOfLines={1}
            >
              Cobros
            </Text>
          </TouchableOpacity>
        </>
      ) : (
        <>
          <TouchableOpacity
            accessibilityRole="tab"
            accessibilityLabel="Favoritos"
            accessibilityState={{
              selected: activeTab === "favoritos" && !changingUni,
            }}
            style={styles.tabItem}
            onPress={() => {
              ensureSelectedUniversity();
              setActiveTab("favoritos");
            }}
          >
            <View
              style={[
                styles.tabActivePill,
                activeTab === "favoritos" && !changingUni
                  ? styles.tabActivePillVisible
                  : null,
              ]}
            />
            <Icon
              name="heart"
              size={20}
              color={
                activeTab === "favoritos" && !changingUni
                  ? colors.coralDark
                  : colors.slate
              }
            />
            <Text
              style={[
                styles.tabLabel,
                activeTab === "favoritos" && !changingUni
                  ? styles.tabLabelActive
                  : null,
              ]}
              numberOfLines={1}
            >
              Favoritos
            </Text>
          </TouchableOpacity>

          {isLinkedTenant ? (
            <TouchableOpacity
              accessibilityRole="tab"
              accessibilityLabel="Mi renta"
              accessibilityState={{
                selected: activeTab === "cobros" && !changingUni,
              }}
              style={styles.tabItem}
              onPress={() => {
                ensureSelectedUniversity();
                setActiveTab("cobros");
              }}
            >
              <View
                style={[
                  styles.tabActivePill,
                  activeTab === "cobros" && !changingUni
                    ? styles.tabActivePillVisible
                    : null,
                ]}
              />
              <Icon
                name="wallet"
                size={20}
                color={
                  activeTab === "cobros" && !changingUni
                    ? colors.coralDark
                    : colors.slate
                }
              />
              <Text
                style={[
                  styles.tabLabel,
                  activeTab === "cobros" && !changingUni
                    ? styles.tabLabelActive
                    : null,
                ]}
                numberOfLines={1}
              >
                Mi renta
              </Text>
            </TouchableOpacity>
          ) : null}
        </>
      )}

      <TouchableOpacity
        accessibilityRole="tab"
        accessibilityLabel={
          unreadMessagesCount > 0
            ? `Mensajes, ${unreadMessagesCount} nuevos`
            : "Mensajes"
        }
        accessibilityState={{
          selected: activeTab === "mensajes" && !changingUni && Boolean(selectedUniversity),
        }}
        style={styles.tabItem}
        onPress={() => {
          ensureSelectedUniversity();
          setActiveTab("mensajes");
        }}
      >
        <View
          style={[
            styles.tabActivePill,
            activeTab === "mensajes" && !changingUni && Boolean(selectedUniversity)
              ? styles.tabActivePillVisible
              : null,
          ]}
        />
        <View style={styles.tabIconWrap}>
          <Icon
            name="chat"
            size={20}
            color={
              activeTab === "mensajes" && !changingUni && Boolean(selectedUniversity)
                ? colors.coralDark
                : colors.slate
            }
          />
          {unreadMessagesCount > 0 ? (
            <View style={styles.tabUnreadBadge}>
              <Text style={styles.tabUnreadBadgeText}>
                {unreadMessagesCount > 9 ? "9+" : String(unreadMessagesCount)}
              </Text>
            </View>
          ) : null}
        </View>
        <Text
          style={[
            styles.tabLabel,
            activeTab === "mensajes" && !changingUni && Boolean(selectedUniversity)
              ? styles.tabLabelActive
              : null,
          ]}
          numberOfLines={1}
        >
          Mensajes
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        accessibilityRole="tab"
        accessibilityState={{
          selected: activeTab === "perfil" && !changingUni && Boolean(selectedUniversity),
        }}
        style={styles.tabItem}
        onPress={() => {
          ensureSelectedUniversity();
          setActiveTab("perfil");
        }}
      >
        <View
          style={[
            styles.tabActivePill,
            activeTab === "perfil" && !changingUni && Boolean(selectedUniversity)
              ? styles.tabActivePillVisible
              : null,
          ]}
        />
        <Icon
          name="user"
          size={20}
          color={
            activeTab === "perfil" && !changingUni && Boolean(selectedUniversity)
              ? colors.coralDark
              : colors.slate
          }
        />
        <Text
          style={[
            styles.tabLabel,
            activeTab === "perfil" && !changingUni && Boolean(selectedUniversity)
              ? styles.tabLabelActive
              : null,
          ]}
        >
          Perfil
        </Text>
      </TouchableOpacity>
    </View>
    );
  };

  // Pantalla de Selección de Universidad ("/universidad")
  if (!isAdmin && ((!selectedUniversity && !isGuest) || changingUni)) {
    const previewCampusName =
      selectedUniversity?.nombre ||
      filteredUnis[0]?.nombreYCampus ||
      "UTTT · Campus Tula-Tepeji";
    const previewCoord = filteredUnis[0] ?? {
      latitud: 20.056,
      longitud: -99.342,
    };

    return (
      <View style={styles.screen}>
        <PageHeader
          title="¿Dónde vas a estudiar?"
          subtitle="Busca tu universidad o toca el mapa para explorar el campus."
          onBack={
            changingUni && (selectedUniversity || isGuest)
              ? () => setChangingUni(false)
              : isGuest
                ? () => navigation.navigate("Welcome")
                : undefined
          }
        />
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
        >
          {renderUniversitySearchDropdown()}

          <View style={styles.uniMapWrap}>
            <CampusMap
              university={previewCampusName}
              height={240}
              centerCoord={previewCoord}
              onMapInteract={collapseUniversityDropdown}
              universityMarkers={filteredUnis.map((u, idx) => ({
                id: u.id,
                siglas: u.siglas,
                nombre: u.nombre,
                latitud: u.latitud,
                longitud: u.longitud,
                selected: idx === 0,
              }))}
              onSelectUniversityMarker={(marker) => {
                const found = universities.find((u) => u.id === marker.id);
                if (found) {
                  handleSelectUni(found);
                }
              }}
            />
            <Text style={styles.uniMapCaption}>
              {universitiesFromServer
                ? "Catálogo conectado al servidor UniHome · Pellizca con 2 dedos o toca un marcador."
                : "Vista referencial del campus seleccionado · Pellizca con 2 dedos o toca un marcador."}
            </Text>
          </View>
        </ScrollView>
        {renderBottomTabBar()}
      </View>
    );
  }

  const displayName =
    profile?.nombreCompleto || userEmail || "Estudiante UniHome";
  const accountLabel = isAdmin
    ? "Administrador"
    : profile?.etiquetaCuenta
    ? ACCOUNT_LABEL_TO_UI[profile.etiquetaCuenta]
    : "Usuario UniHome";
  const activeUniversity = selectedUniversity ?? {
    id: universities[0]?.id ?? "uttt",
    siglas: universities[0]?.siglas ?? "UTTT",
    nombre: universities[0]?.nombre ?? "Universidad Tecnológica de Tula-Tepeji",
    ciudad: universities[0]?.ciudad ?? "Tula de Allende, Hgo.",
  };

  const handleOpenListing = (unitId: string) => {
    if (isGuest) {
      sessionStorage.setPendingGuestIntent({
        action: "detail",
        unitId,
        universityId: activeUniversity.id,
        universityName: activeUniversity.nombre,
      });
      navigation.navigate("Login", { guestIntent: "detail" });
      return;
    }
    navigation.navigate("ListingDetail", {
      unitId,
      universityName: activeUniversity.nombre,
    });
  };

  const handleToggleFavoriteAction = (unitId: string) => {
    if (isGuest) {
      sessionStorage.setPendingGuestIntent({
        action: "favorite",
        unitId,
        universityId: activeUniversity.id,
        universityName: activeUniversity.nombre,
      });
      navigation.navigate("Login", { guestIntent: "favorite" });
      return Promise.resolve({ saved: false, notice: "" });
    }
    return toggleFavorite(unitId);
  };

  return (
    <View style={styles.screen}>
      <Animated.View
        style={[
          styles.flex,
          {
            opacity: tabFadeAnim,
            transform: [{ translateY: tabSlideAnim }],
          },
        ]}
      >
      {/* Contenido de Explorar ("/explorar") — Opción C (Minimalista Editorial) */}
      {activeTab === "explorar" ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
        >
          {isGuest ? (
            <View style={styles.guestTopBar}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Volver a bienvenida"
                onPress={() => navigation.navigate("Welcome")}
                style={styles.guestBackBtn}
              >
                <Icon name="arrow" size={17} color={colors.ink} />
                <Text style={styles.guestBackText}>Inicio</Text>
              </Pressable>
              <Button
                size="sm"
                full={false}
                onPress={() => {
                  sessionStorage.setPendingGuestIntent(null);
                  navigation.navigate("Login");
                }}
              >
                Iniciar sesión
              </Button>
            </View>
          ) : null}

          <View style={styles.exploreHeaderEditorial}>
            <View style={styles.exploreAccentBar} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.eyebrow}>CERCA DE TU CAMPUS</Text>
              <Text style={styles.campusTitle} numberOfLines={1}>
                {activeUniversity.siglas}
              </Text>
              <Text style={styles.campusSub} numberOfLines={1}>
                {activeUniversity.nombre}
              </Text>
            </View>
            <Button
              variant="secondary"
              size="sm"
              full={false}
              onPress={() => {
                setChangingUni(true);
                setUniDropdownOpen(true);
              }}
            >
              Cambiar
            </Button>
          </View>

          <View style={{ marginTop: 12 }}>
            {renderUniversitySearchDropdown()}
          </View>

          {/* Buscador inteligente en lenguaje natural (IA en servidor) */}
          <View style={styles.aiSearchCard}>
            <View style={styles.aiSearchHeader}>
              <Icon name="search" size={14} color={colors.mintDark} />
              <Text style={styles.aiSearchLabel}>Buscar alojamiento con IA</Text>
            </View>
            <View style={styles.aiSearchRow}>
              <TextInput
                style={styles.aiSearchInput}
                placeholder="Ej. Cuarto individual cerca, máx $4,000, solo mujeres"
                placeholderTextColor="#94a3b8"
                maxLength={300}
                value={aiQuery}
                returnKeyType="search"
                onSubmitEditing={() => void handleAiSearch()}
                onChangeText={(text) => {
                  setAiQuery(text.slice(0, 300));
                  if (aiError) setAiError(null);
                }}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Buscar con IA"
                disabled={aiLoading}
                onPress={() => void handleAiSearch()}
                style={[styles.aiSearchBtn, aiLoading ? { opacity: 0.65 } : null]}
              >
                {aiLoading ? (
                  <ActivityIndicator size="small" color={colors.white} />
                ) : (
                  <Text style={styles.aiSearchBtnText}>Buscar</Text>
                )}
              </Pressable>
            </View>
            {aiError ? (
              <Text style={styles.aiSearchError}>{aiError}</Text>
            ) : null}
            {aiSummary ? (
              <View style={styles.aiSummaryWrap}>
                <Note tone="mint" title="Resultado del asistente IA">
                  {aiSummary}
                </Note>
                <Pressable
                  accessibilityRole="button"
                  onPress={clearAiSearch}
                  style={styles.aiClearLink}
                >
                  <Text style={styles.aiClearLinkText}>Limpiar búsqueda IA</Text>
                </Pressable>
              </View>
            ) : null}
          </View>

          {/* Barra superior Mapa / Lista + Filtros */}
          <View style={styles.exploreControls}>
            <View style={styles.segmented}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setViewMode("mapa")}
                style={[
                  styles.segmentBtn,
                  viewMode === "mapa" ? styles.segmentBtnActive : null,
                ]}
              >
                <Icon
                  name="map"
                  size={15}
                  color={viewMode === "mapa" ? colors.white : colors.slate600}
                />
                <Text
                  style={[
                    styles.segmentText,
                    viewMode === "mapa" ? styles.segmentTextActive : null,
                  ]}
                >
                  Mapa
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={() => setViewMode("lista")}
                style={[
                  styles.segmentBtn,
                  viewMode === "lista" ? styles.segmentBtnActive : null,
                ]}
              >
                <Icon
                  name="list"
                  size={15}
                  color={viewMode === "lista" ? colors.white : colors.slate600}
                />
                <Text
                  style={[
                    styles.segmentText,
                    viewMode === "lista" ? styles.segmentTextActive : null,
                  ]}
                >
                  Lista ({(aiResults ?? filteredListings).length})
                </Text>
              </Pressable>
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={() => setFiltersOpen((prev) => !prev)}
              style={[
                styles.filterToggleBtn,
                activeFilterCount > 0 || filtersOpen
                  ? styles.filterToggleBtnActive
                  : null,
              ]}
            >
              <Icon
                name="sliders"
                size={15}
                color={
                  activeFilterCount > 0 || filtersOpen
                    ? colors.coralDark
                    : colors.slate700
                }
              />
              <Text
                style={[
                  styles.filterToggleText,
                  activeFilterCount > 0 || filtersOpen
                    ? styles.filterToggleTextActive
                    : null,
                ]}
              >
                {activeFilterCount > 0 ? `Filtros (${activeFilterCount})` : "Filtros"}
              </Text>
            </Pressable>
          </View>

          {/* Panel de filtros */}
          {filtersOpen ? (
            <View style={styles.filterPanel}>
              <Field label="Precio máximo mensual">
                <Choice
                  options={["Sin límite", "$3,500", "$4,200", "$5,000"]}
                  value={
                    maxPrice === 3500
                      ? "$3,500"
                      : maxPrice === 4200
                        ? "$4,200"
                        : maxPrice === 5000
                          ? "$5,000"
                          : "Sin límite"
                  }
                  onChange={(opt) => {
                    const next: PriceFilterOption =
                      opt === "$3,500"
                        ? 3500
                        : opt === "$4,200"
                          ? 4200
                          : opt === "$5,000"
                            ? 5000
                            : 0;
                    setMaxPrice(next);
                    applyServerFilters(next, maxKm, occupancyFilter, genderFilter);
                  }}
                />
              </Field>

              <Field label="Distancia máxima al campus">
                <Choice
                  options={["Todas", "1 km", "2 km", "5 km"]}
                  value={maxKm > 0 ? `${maxKm} km` : "Todas"}
                  onChange={(opt) => {
                    const next: DistanceFilterOption =
                      opt === "1 km" ? 1 : opt === "2 km" ? 2 : opt === "5 km" ? 5 : 0;
                    setMaxKm(next);
                    applyServerFilters(maxPrice, next, occupancyFilter, genderFilter);
                  }}
                />
              </Field>

              <Field label="Ocupación">
                <Choice
                  options={["Todas", "Individual", "Compartido"]}
                  value={occupancyFilter}
                  onChange={(opt) => {
                    setOccupancyFilter(opt);
                    applyServerFilters(maxPrice, maxKm, opt, genderFilter);
                  }}
                />
              </Field>

              <Field label="¿Para quién?">
                <Choice
                  options={["Todos", "Mixto", "Solo mujeres", "Solo hombres"]}
                  value={genderFilter}
                  onChange={(opt) => {
                    setGenderFilter(opt);
                    applyServerFilters(maxPrice, maxKm, occupancyFilter, opt);
                  }}
                />
              </Field>

              <Field label="Ordenar resultados">
                <Choice
                  options={["Recomendados", "Menor precio", "Más cerca"]}
                  value={sortBy}
                  onChange={(opt) => setSortBy(opt as SortOption)}
                />
              </Field>

              <Button variant="secondary" size="sm" onPress={clearFilters}>
                Limpiar filtros
              </Button>
            </View>
          ) : null}

          <View style={styles.sourceHintRow}>
            <Tag tone={explorationFromServer ? "mint" : "slate"}>
              {explorationFromServer
                ? "Conectado al catálogo en vivo"
                : "Catálogo de referencia UniHome"}
            </Tag>
            {!isAdmin && !isApprovedLandlord && !isGuest ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setActiveTab("favoritos")}
                style={styles.favShortcut}
              >
                <Icon name="heart" size={14} color={colors.coralDark} filled />
                <Text style={styles.favShortcutText}>
                  Favoritos ({favoriteIds.length})
                </Text>
              </Pressable>
            ) : null}
          </View>

          {!explorationFromServer ? (
            <View style={{ marginBottom: 12 }}>
              <Note tone="gold">
                Mostrando espacios de ejemplo · Cuando se aprueben arrendadores reales aparecerán aquí automáticamente.
              </Note>
            </View>
          ) : null}

          {isLoadingExploration ? (
            <View style={styles.uniDropdownLoading}>
              <ActivityIndicator size="small" color={colors.coral} />
              <Text style={styles.uniDropdownLoadingText}>
                Actualizando alojamientos y mapa...
              </Text>
            </View>
          ) : null}

          {filteredListings.length === 0 && !myMapPin ? (
            <View style={styles.emptyCard}>
              <Icon name="search" size={28} color={colors.coralDark} />
              <Text style={styles.emptyTitle}>Sin espacios con estos filtros</Text>
              <Text style={styles.emptySub}>
                Prueba ampliando el presupuesto o la distancia para descubrir más opciones cercanas a tu campus.
              </Text>
              <Button size="sm" full={false} onPress={clearFilters}>
                Limpiar filtros
              </Button>
            </View>
          ) : viewMode === "mapa" ? (
            <View>
              <View>
                <CampusMap
                  university={activeUniversity.nombre}
                  height={316}
                  onMapInteract={collapseUniversityDropdown}
                  centerCoord={
                    universities.find((u) => u.id === activeUniversity.id) ?? {
                      latitud: 20.056,
                      longitud: -99.342,
                    }
                  }
                  universityMarkers={universities
                    .filter((u) => u.activa)
                    .map((u) => ({
                      id: u.id,
                      siglas: u.siglas,
                      nombre: u.nombre,
                      latitud: u.latitud,
                      longitud: u.longitud,
                      selected: u.id === activeUniversity.id,
                    }))}
                  onSelectUniversityMarker={(marker) => {
                    const found = universities.find((u) => u.id === marker.id);
                    if (found) {
                      handleSelectUni(found);
                    }
                  }}
                >
                  {(mapPins.length > 0
                    ? mapPins.map((pin, idx) => ({
                        id: pin.id,
                        price: pin.precioMensualMxn,
                        pin: latLngToMapPercent(pin.latitud, pin.longitud, idx),
                      }))
                    : filteredListings.map((item) => ({
                        id: item.id,
                        price: item.price,
                        pin: item.pin,
                      }))
                  ).map((item, idx) => {
                    const isSelected = selectedPinListing?.id === item.id;
                    return (
                      <Pressable
                        key={item.id}
                        accessibilityRole="button"
                        onPress={() => void handleSelectPin(item.id, idx)}
                        style={[
                          styles.pricePin,
                          {
                            left: `${item.pin[0]}%`,
                            top: `${item.pin[1]}%`,
                          },
                          isSelected ? styles.pricePinActive : null,
                        ]}
                      >
                        <Text
                          style={[
                            styles.pricePinText,
                            isSelected ? styles.pricePinTextActive : null,
                          ]}
                        >
                          ${item.price.toLocaleString("en-US")}
                        </Text>
                      </Pressable>
                    );
                  })}

                  {!isGuest && myMapPin ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() =>
                        navigation.navigate("UnitPreview", { unitId: myMapPin.id })
                      }
                      style={[
                        styles.myPrivatePin,
                        {
                          left: `${
                            latLngToMapPercent(myMapPin.latitud, myMapPin.longitud, 5)[0]
                          }%`,
                          top: `${
                            latLngToMapPercent(myMapPin.latitud, myMapPin.longitud, 5)[1]
                          }%`,
                        },
                      ]}
                    >
                      <Text style={styles.myPrivatePinBadge} numberOfLines={1}>
                        {myMapPin.etiqueta}
                      </Text>
                      <Text style={styles.myPrivatePinPrice}>
                        ${myMapPin.precioMensualMxn.toLocaleString("en-US")}
                      </Text>
                    </Pressable>
                  ) : null}

                  {showMyLocation ? (
                    <View style={styles.myLocDotWrap}>
                      <View style={styles.myLocDot} />
                      <Text style={styles.myLocLabel}>Tú</Text>
                    </View>
                  ) : null}
                </CampusMap>
              </View>

              <View style={styles.mapActionsRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setShowMyLocation((prev) => !prev)}
                  style={[
                    styles.locChip,
                    showMyLocation ? styles.locChipActive : null,
                  ]}
                >
                  <Icon
                    name="pin"
                    size={13}
                    color={showMyLocation ? colors.mintDark : colors.slate600}
                  />
                  <Text
                    style={[
                      styles.locChipText,
                      showMyLocation ? styles.locChipTextActive : null,
                    ]}
                  >
                    {showMyLocation ? "Ubicación visible" : "Mostrar mi ubicación"}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => setViewMode("lista")}
                >
                  <Text style={styles.switchListLink}>
                    Ver {filteredListings.length} en lista →
                  </Text>
                </Pressable>
              </View>

              {loadingPinCard ? (
                <View style={styles.uniDropdownLoading}>
                  <ActivityIndicator size="small" color={colors.coral} />
                  <Text style={styles.uniDropdownLoadingText}>
                    Consultando tarjeta de la unidad...
                  </Text>
                </View>
              ) : null}

              {selectedPinListing ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => handleOpenListing(selectedPinListing.id)}
                  style={styles.mapPreviewCard}
                >
                  <Image
                    source={getListingImageSource(selectedPinListing.photo)}
                    style={styles.mapPreviewImg}
                    resizeMode="cover"
                  />
                  <View style={styles.mapPreviewBody}>
                    <View style={styles.mapPreviewTop}>
                      <Text style={styles.mapPreviewPrice}>
                        {money(selectedPinListing.price)}/mes
                      </Text>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Guardar en favoritos"
                        style={styles.mapFavHitbox}
                        onPress={() => void handleToggleFavoriteAction(selectedPinListing.id)}
                      >
                        <Icon
                          name="heart"
                          size={18}
                          color={
                            favoriteIds.includes(selectedPinListing.id)
                              ? colors.coralDark
                              : colors.slate500
                          }
                          filled={favoriteIds.includes(selectedPinListing.id)}
                        />
                      </Pressable>
                    </View>
                    <Text style={styles.mapPreviewTitle} numberOfLines={1}>
                      {selectedPinListing.name}
                    </Text>
                    <Text style={styles.mapPreviewMeta} numberOfLines={1}>
                      {kmText(selectedPinListing.km)} · {selectedPinListing.distance} ·{" "}
                      {selectedPinListing.gender}
                    </Text>
                    <Text style={styles.mapPreviewCta}>Ver detalle completo →</Text>
                  </View>
                </Pressable>
              ) : null}
            </View>
          ) : (
            <View>
              {(aiResults ?? filteredListings).map((item) => (
                <ListingCard
                  key={item.id}
                  item={item}
                  isFavorite={favoriteIds.includes(item.id)}
                  onToggleFavorite={() => handleToggleFavoriteAction(item.id)}
                  onPress={() => handleOpenListing(item.id)}
                />
              ))}
            </View>
          )}
        </ScrollView>
      ) : null}

      {/* Pestaña Favoritos (Estudiante / No verificado, mantiene tabBar visible) */}
      {activeTab === "favoritos" && !isAdmin && !isApprovedLandlord ? (
        <FavoritesContent
          navigation={navigation}
          embedded
          onExplore={() => setActiveTab("explorar")}
        />
      ) : null}

      {/* Pestaña Espacios (Arrendador, mantiene tabBar visible) */}
      {activeTab === "espacios" && isApprovedLandlord ? (
        <MyPropertiesContent navigation={navigation} embedded />
      ) : null}

      {/* Pestaña Cobros (Arrendador) / Mi renta (Estudiante vinculado), mantiene tabBar visible */}
      {activeTab === "cobros" && (isApprovedLandlord || isLinkedTenant) ? (
        <RentSummaryContent
          navigation={navigation}
          isApprovedLandlord={isApprovedLandlord}
          isLinkedTenant={isLinkedTenant}
          embedded
          onOpenSpaces={() => setActiveTab("espacios")}
        />
      ) : null}

      {/* Pestaña de Mensajes y Solicitudes ("/mensajes") */}
      {activeTab === "mensajes" ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.body}
          refreshControl={
            <RefreshControl
              refreshing={refreshingConversations}
              onRefresh={() => void loadConversations(true)}
              tintColor={colors.coral}
            />
          }
        >
          <View style={styles.heroHeaderCoral}>
            <View style={styles.heroIconCoral}>
              <Icon name="chat" size={20} color={colors.coralDark} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.heroHeaderTitle} numberOfLines={1}>
                Mensajes y visitas
              </Text>
              <Text style={styles.heroHeaderSubCoral}>
                {isApprovedLandlord
                  ? "Conversaciones con estudiantes interesados y seguimiento de visitas."
                  : "Conversaciones directas con arrendadores y seguimiento de visitas."}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                unreadNotificationsCount > 0
                  ? `Abrir notificaciones, ${unreadNotificationsCount} nuevas`
                  : "Abrir notificaciones"
              }
              onPress={() => {
                lastSeenNotifTsRef.current = Date.now();
                setUnreadNotificationsCount(0);
                navigation.navigate("Notifications");
              }}
              style={styles.notifIconBtn}
            >
              <View style={styles.tabIconWrap}>
                <Icon name="bell" size={20} color={colors.ink} />
                {unreadNotificationsCount > 0 ? (
                  <View style={styles.tabUnreadBadge}>
                    <Text style={styles.tabUnreadBadgeText}>
                      {unreadNotificationsCount > 9
                        ? "9+"
                        : String(unreadNotificationsCount)}
                    </Text>
                  </View>
                ) : null}
              </View>
            </Pressable>
          </View>

          {conversationsError ? (
            <View style={{ marginBottom: 14 }}>
              <Note tone="danger" title="Error al cargar conversaciones">
                {conversationsError}
              </Note>
            </View>
          ) : null}

          {loadingConversations ? (
            <View style={styles.uniDropdownLoading}>
              <ActivityIndicator size="large" color={colors.coral} />
              <Text style={styles.uniDropdownLoadingText}>
                Cargando conversaciones...
              </Text>
            </View>
          ) : conversations.length === 0 ? (
            <View style={[styles.emptyCard, { marginBottom: 18 }]}>
              <Icon name="chat" size={28} color={colors.coralDark} />
              <Text style={styles.emptyTitle}>Aún no tienes conversaciones</Text>
              <Text style={styles.emptySub}>
                {isApprovedLandlord
                  ? "Cuando un estudiante te escriba desde alguno de tus alojamientos, la conversación aparecerá aquí."
                  : 'Explora un alojamiento cercano a tu universidad y toca "Mensaje al arrendador" para iniciar un chat directo.'}
              </Text>
              {!isApprovedLandlord ? (
                <Button
                  size="sm"
                  full={false}
                  onPress={() => setActiveTab("explorar")}
                >
                  Explorar alojamientos
                </Button>
              ) : null}
            </View>
          ) : (
            <View style={[styles.visitList, { marginBottom: 18 }]}>
              {conversations.map((conv) => {
                const activityDate = new Date(conv.ultimaActividad);
                const activityLabel = Number.isNaN(activityDate.getTime())
                  ? conv.ultimaActividad
                  : `${String(activityDate.getDate()).padStart(2, "0")}/${String(
                      activityDate.getMonth() + 1
                    ).padStart(2, "0")} · ${String(activityDate.getHours()).padStart(
                      2,
                      "0"
                    )}:${String(activityDate.getMinutes()).padStart(2, "0")}`;
                const unitSummary = `${conv.tipoUnidad} · ${money(
                  conv.precioMensualPorLugarMxn
                )}/mes`;

                return (
                  <Pressable
                    key={conv.conversacionId}
                    accessibilityRole="button"
                    onPress={() => {
                      void sessionStorage
                        .markConversationRead(conv.conversacionId, conv.ultimaActividad)
                        .then(() => {
                          void checkUnreadAlerts();
                        });
                      navigation.navigate("ChatThread", {
                        conversationId: conv.conversacionId,
                        otherName: conv.otroNombreCompleto,
                        unitTitle: unitSummary,
                        otherAccountId: conv.otroAccountId,
                      });
                    }}
                    style={styles.convCard}
                  >
                    <View style={styles.convAvatar}>
                      <Text style={styles.convAvatarText}>
                        {initialsOf(conv.otroNombreCompleto)}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.convTopRow}>
                        <Text
                          style={styles.convName}
                          numberOfLines={1}
                          ellipsizeMode="tail"
                        >
                          {conv.otroNombreCompleto}
                        </Text>
                        <Text style={styles.convTime}>{activityLabel}</Text>
                      </View>
                      <Text
                        style={styles.convUnit}
                        numberOfLines={1}
                        ellipsizeMode="tail"
                      >
                        {unitSummary}
                      </Text>
                      <Text
                        style={styles.convPreview}
                        numberOfLines={1}
                        ellipsizeMode="tail"
                      >
                        {conv.ultimoMensaje || "Conversación iniciada · Toca para escribir"}
                      </Text>
                    </View>
                    <Icon name="chevRight" size={16} color={colors.slate400} />
                  </Pressable>
                );
              })}
            </View>
          )}

          {visitRequests.length > 0 ? (
            <>
              <Text style={styles.convSectionSubTitle}>Solicitudes de visita</Text>
              <View style={styles.visitList}>
                {visitRequests.map((visit, index) => (
                  <Pressable
                    key={`${visit.id}-${index}`}
                    accessibilityRole="button"
                    onPress={() =>
                      navigation.navigate("ListingDetail", {
                        unitId: visit.id,
                        universityName: activeUniversity.nombre,
                      })
                    }
                    style={styles.visitCard}
                  >
                    <View style={styles.visitHeader}>
                      <Tag tone="mint">Visita solicitada</Tag>
                      <Text style={styles.visitWhen}>
                        {visit.day} · {visit.time}
                      </Text>
                    </View>
                    <Text style={styles.visitUnit}>{visit.unitName}</Text>
                    <Text style={styles.visitLandlord}>
                      Arrendador: {visit.landlord}
                    </Text>
                    {visit.note ? (
                      <Text style={styles.visitNote}>Nota: "{visit.note}"</Text>
                    ) : null}
                  </Pressable>
                ))}
              </View>
            </>
          ) : null}
        </ScrollView>
      ) : null}

      {/* Pestaña Mi Perfil ("/perfil" conectada a EP-M02-01) — Opción A (Hero cálido) */}
      {activeTab === "perfil" ? (
        <ScrollView style={styles.flex} contentContainerStyle={styles.body}>
          <View style={styles.heroHeaderWarm}>
            <View style={styles.heroIconCoral}>
              <Icon name="user" size={20} color={colors.coralDark} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.heroHeaderTitle} numberOfLines={1}>
                Mi perfil
              </Text>
              <Text style={styles.heroHeaderSubWarm}>
                Administra tu cuenta, favoritos, publicaciones y preferencias.
              </Text>
            </View>
          </View>

          <View style={styles.profileCard}>
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarInitial}>{initialsOf(displayName)}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <View style={styles.profileBadgesRow}>
                <Tag tone={profileFromServer ? "mint" : "slate"}>{accountLabel}</Tag>
                {isApprovedLandlord ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => navigation.navigate("LandlordPanel")}
                  >
                    <Tag tone="coral">Panel de arrendador</Tag>
                  </Pressable>
                ) : profile?.estadoPrimeraPublicacion ? (
                  <Tag
                    tone={
                      profile.estadoPrimeraPublicacion === "Aprobada"
                        ? "mint"
                        : profile.estadoPrimeraPublicacion === "Rechazada"
                        ? "coral"
                        : "gold"
                    }
                  >
                    Publicación: {profile.estadoPrimeraPublicacion}
                  </Tag>
                ) : null}
              </View>
              <Text
                style={styles.profileEmail}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {displayName}
              </Text>
              <Text
                style={styles.profileUni}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {profile?.correo ?? userEmail ?? "Correo autenticado"}
              </Text>
              {!isAdmin && selectedUniversity ? (
                <Text
                  style={styles.profileUni}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  Campus: {selectedUniversity.siglas} ({selectedUniversity.ciudad})
                  {phone ? ` · Tel. ${phone}` : ""}
                </Text>
              ) : phone ? (
                <Text
                  style={styles.profileUni}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  Tel. {phone}
                </Text>
              ) : null}
            </View>
          </View>

          {!isApprovedLandlord && !isReviewLandlord && profile?.puedePublicar === false ? (
            <View style={{ marginBottom: 14 }}>
              <Note tone="gold" title="Requisito de mayoría de edad (HU-012)">
                Puedes explorar y guardar alojamientos libremente. Para publicar un espacio como arrendador es requisito tener 18 años cumplidos o más.
              </Note>
            </View>
          ) : null}

          {/* CTA de Arrendador (solo visible para usuarios elegibles sin espacio publicado ni en revisión) */}
          {canPublishNewSpace ? (
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                navigation.navigate(termsAccepted ? "PublishProperty" : "PublishTerms")
              }
              style={styles.publishCtaCard}
            >
              <View style={styles.publishCtaIcon}>
                <Icon name="building" size={20} color={colors.coralDark} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.publishCtaTitle}>¿Tienes un espacio? Publícalo</Text>
                <Text style={styles.publishCtaSub}>
                  Registra tu propiedad, define renta, servicios y fotos en minutos.
                </Text>
              </View>
              <Icon name="chevRight" size={18} color={colors.coralDark} />
            </Pressable>
          ) : null}

          <View style={[styles.menuCard, { marginBottom: 14 }]}>
            {!isAdmin ? (
              <Row
                icon="school"
                title="Mi universidad"
                sub={`${activeUniversity.siglas} · ${activeUniversity.ciudad}`}
                onPress={() => {
                  setChangingUni(true);
                  setUniDropdownOpen(true);
                }}
              />
            ) : null}
            {!isAdmin && !isApprovedLandlord ? (
              <Row
                icon="heart"
                title="Mis favoritos"
                sub={`${favoriteIds.length} espacios guardados`}
                onPress={() => setActiveTab("favoritos")}
              />
            ) : null}
            {!isAdmin && !isLinkedTenant && !isApprovedLandlord ? (
              <Row
                icon="key"
                title="Unirme a un alojamiento con código"
                sub="Ingresa el código temporal de tu arrendador"
                onPress={() => navigation.navigate("JoinUnit")}
              />
            ) : null}
            {isLinkedTenant && !isApprovedLandlord ? (
              <Row
                icon="wallet"
                title="Mi renta"
                sub="Tu cuota mensual e historial de pagos"
                onPress={() =>
                  navigation.navigate("RentSummary", {
                    isApprovedLandlord: false,
                    isLinkedTenant: true,
                  })
                }
              />
            ) : null}
            {isReviewLandlord || isApprovedLandlord ? (
              <Row
                icon="shield"
                title="Estado de mi verificación"
                sub="Consulta tu folio, INE, comprobante y dictamen (M06)"
                onPress={() => navigation.navigate("MyVerification")}
              />
            ) : null}
            {isAdmin ? (
              <>
                <Row
                  icon="sliders"
                  title="Catálogo de universidades"
                  sub="Alta, edición y activación de campus (M03)"
                  onPress={() => navigation.navigate("AdminUniversities")}
                />
                <Row
                  icon="shield"
                  title="Bandeja de verificación (M06)"
                  sub="Revisión administrativa de expedientes, OCR y dictamen"
                  onPress={() => navigation.navigate("AdminVerificationList")}
                />
                <Row
                  icon="users"
                  title="Gestión de usuarios"
                  sub="Consulta, edición y suspensión de cuentas"
                  onPress={() => navigation.navigate("AdminUsers")}
                />
              </>
            ) : null}
          </View>

          <View style={styles.menuCard}>
            <Row
              icon="user"
              title="Editar datos personales"
              sub="Nombre completo y teléfono de contacto"
              onPress={() => navigation.navigate("EditProfile")}
            />
            <Row
              icon="lock"
              title="Cambiar contraseña"
              sub="Actualiza tu clave o restablece por correo"
              onPress={() => navigation.navigate("ChangePassword")}
            />
            <Row
              icon="bell"
              title="Notificaciones"
              sub="Avisos recientes de tus espacios, rentas y mensajes"
              onPress={() => navigation.navigate("Notifications")}
            />
            <Row
              icon="sliders"
              title="Preferencias de alertas"
              sub="Configura qué notificaciones deseas recibir"
              onPress={() => navigation.navigate("Preferences")}
            />
            <Row
              icon="help"
              title="Ayuda y soporte"
              sub="Preguntas frecuentes y contacto UniHome"
              onPress={() => navigation.navigate("HelpSupport")}
            />
            <Row
              icon="shield"
              title="Aviso de privacidad y términos"
              sub={`Versión vigente: v${PRIVACY_NOTICE_VERSION}`}
              onPress={() => navigation.navigate("Legal")}
            />
            {!isAdmin ? (
              <Row
                icon="trash"
                title="Eliminar mi cuenta"
                sub="Baja definitiva de tu cuenta y datos personales"
                danger
                onPress={() => navigation.navigate("DeleteAccount")}
              />
            ) : null}
          </View>

          <View style={{ marginTop: 18 }}>
            <Button
              variant="secondary"
              loading={loggingOut}
              onPress={handleLogout}
              icon={<Icon name="logout" size={16} color={colors.ink} />}
            >
              Cerrar sesión
            </Button>
          </View>
        </ScrollView>
      ) : null}

      </Animated.View>

      {/* Barra de navegación inferior siempre accesible */}
      {renderBottomTabBar()}
    </View>
  );
};

/**
 * Pantalla EP-M06-03: Estado de mi Verificación (`GET /api/v1/expedientes/mi-expediente`).
 */
type MyVerificationProps = NativeStackScreenProps<
  RootStackParamList,
  "MyVerification"
>;

export const MyVerificationScreen: React.FC<MyVerificationProps> = ({
  navigation,
}) => {
  const [expediente, setExpediente] = useState<MiExpedienteResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    authApi
      .obtenerMiExpediente()
      .then((data) => {
        if (active) setExpediente(data);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 404) {
          setExpediente(null);
        } else if (err instanceof ApiError) {
          setErrorMsg(err.detail || err.message);
        } else {
          setErrorMsg("No pudimos consultar el estado de tu verificación.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <View style={styles.screen}>
      <PageHeader
        title="Estado de mi verificación"
        subtitle="Seguimiento a tu expediente documental de arrendador (M06)"
        onBack={() => navigation.goBack()}
      />
      <ScrollView style={styles.flex} contentContainerStyle={styles.body}>
        {loading ? (
          <View style={styles.uniDropdownLoading}>
            <ActivityIndicator size="large" color={colors.coral} />
            <Text style={styles.uniDropdownLoadingText}>
              Consultando tu expediente...
            </Text>
          </View>
        ) : null}

        {errorMsg ? (
          <View style={{ marginBottom: 14 }}>
            <Note tone="coral">{errorMsg}</Note>
          </View>
        ) : null}

        {!loading && !expediente && !errorMsg ? (
          <View style={styles.emptyCard}>
            <Icon name="shield" size={28} color={colors.coralDark} />
            <Text style={styles.emptyTitle}>
              Todavía no tienes un expediente de verificación
            </Text>
            <Text style={styles.emptySub}>
              Sube tu identificación oficial (INE) y el comprobante de propiedad para iniciar la verificación como arrendador.
            </Text>
            <Button
              size="sm"
              full={false}
              onPress={() => navigation.navigate("VerificationUpload")}
            >
              Subir documentos
            </Button>
          </View>
        ) : null}

        {expediente ? (
          <View style={styles.visitList}>
            <Note tone="mint" title="Seguridad documental">
              {expediente.avisoAlmacenamiento}
            </Note>

            <View style={styles.visitCard}>
              <View style={styles.visitHeader}>
                <Text style={styles.visitUnit}>Folio {expediente.folio}</Text>
                <Tag
                  tone={
                    expediente.estado === "Aprobado"
                      ? "mint"
                      : expediente.estado === "Rechazado"
                      ? "coral"
                      : "gold"
                  }
                >
                  {expediente.estado}
                </Tag>
              </View>
              <Text style={styles.visitLandlord}>
                Fecha de solicitud:{" "}
                {new Date(expediente.fechaSolicitud).toLocaleDateString("es-MX")}
              </Text>
              <View style={styles.profileBadgesRow}>
                <Tag tone={expediente.documentosRecibidos.ine ? "mint" : "gold"}>
                  INE: {expediente.documentosRecibidos.ine ? "Recibida" : "Pendiente"}
                </Tag>
                <Tag
                  tone={
                    expediente.documentosRecibidos.comprobante ? "mint" : "gold"
                  }
                >
                  Comprobante:{" "}
                  {expediente.documentosRecibidos.comprobante
                    ? "Recibido"
                    : "Pendiente"}
                </Tag>
              </View>
            </View>

            {expediente.decision ? (
              <Note
                tone={expediente.decision.estado === "Aprobado" ? "mint" : "coral"}
                title={`Dictamen: ${expediente.decision.estado}`}
              >
                {expediente.decision.motivo ||
                  "Tu expediente fue revisado por el equipo administrativo de UniHome."}
              </Note>
            ) : null}

            <Button
              onPress={() => navigation.navigate("VerificationUpload")}
              icon={<Icon name="shield" size={16} color={colors.white} />}
            >
              Subir o actualizar documentos
            </Button>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
};

/**
 * Pantalla Legal ("/legal" en Figma/src/App.tsx + DEC-M05).
 * Muestra localmente el Aviso de Privacidad (versión 1.0) y los Términos de Uso.
 */
type LegalProps = NativeStackScreenProps<RootStackParamList, "Legal">;

export const LegalScreen: React.FC<LegalProps> = ({ navigation }) => {
  return (
    <View style={styles.screen}>
      <PageHeader
        title="Aviso de privacidad y términos"
        subtitle={`Versión vigente ${PRIVACY_NOTICE_VERSION} · UniHome`}
        onBack={() => navigation.goBack()}
      />
      <ScrollView style={styles.flex} contentContainerStyle={styles.body}>
        <Note tone="mint" title="Protección de tus datos personales">
          En UniHome tratamos tu información conforme a la Ley Federal de Protección de Datos Personales en Posesión de los Particulares (LFPDPPP).
        </Note>

        <View style={styles.legalCard}>
          <Text style={styles.legalHeading}>1. Responsable y datos recabados</Text>
          <Text style={styles.legalText}>
            UniHome recaba tu nombre completo, correo electrónico, fecha de nacimiento, género y, cuando lo proporciones, teléfono de contacto e identificación para verificación, con el único fin de operar la plataforma estudiantil y conectarte con arrendadores verificados.
          </Text>

          <Text style={styles.legalHeading}>2. Finalidades del tratamiento</Text>
          <Text style={styles.legalText}>
            Crear y autenticar tu cuenta, enviarte códigos de confirmación de seguridad, mostrar alojamientos cercanos a tu universidad y permitir la comunicación segura dentro de la aplicación.
          </Text>

          <Text style={styles.legalHeading}>3. Derechos ARCO y baja de cuenta</Text>
          <Text style={styles.legalText}>
            Puedes acceder, rectificar, cancelar u oponerte al tratamiento de tus datos personales, así como eliminar tu cuenta de forma definitiva desde la opción "Eliminar mi cuenta" en tu perfil.
          </Text>

          <Text style={styles.legalHeading}>4. Regla de mayoría de edad para publicar</Text>
          <Text style={styles.legalText}>
            Cualquier estudiante puede registrarse y explorar alojamientos con una fecha de nacimiento válida. Para publicar un inmueble como arrendador es requisito tener 18 años cumplidos o más y acreditar la verificación de identidad.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
};

/**
 * Pantalla de Eliminación de Cuenta ("/eliminar-cuenta" en Figma/src/App.tsx + SES-12..14).
 * Conectada a DELETE /api/v1/cuentas/mi-cuenta enviando contrasena y confirmacionPerdidaInformacion.
 */
type DeleteAccountProps = NativeStackScreenProps<RootStackParamList, "DeleteAccount">;

export const DeleteAccountScreen: React.FC<DeleteAccountProps> = ({ navigation }) => {
  const { deleteAccount } = useAuth();
  const [pwd, setPwd] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [confirmLoss, setConfirmLoss] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);

  const handleDelete = async () => {
    setPwdError(null);
    setGeneralError(null);

    if (!pwd) {
      setPwdError("Ingresa tu contraseña actual para confirmar.");
      return;
    }
    if (!confirmLoss) {
      setGeneralError("Debes confirmar que comprendes que esta acción es permanente.");
      return;
    }

    setLoading(true);
    try {
      await deleteAccount({
        contrasena: pwd,
        confirmacionPerdidaInformacion: confirmLoss,
      });
      // Al completarse (204 No Content), AuthContext limpia expo-secure-store y regresa a Welcome
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 400) {
          setPwdError(err.getFieldError("contrasena") || err.detail);
        } else if (err.status === 401) {
          setPwdError("La contraseña ingresada no es correcta.");
        } else if (err.status === 409) {
          // SES-14: Obligaciones activas que impiden eliminar la cuenta
          setGeneralError(err.detail);
        } else {
          setGeneralError(err.detail);
        }
      } else {
        setGeneralError("No pudimos procesar la solicitud. Verifica tu conexión.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        <PageHeader
          title="Eliminar mi cuenta"
          subtitle="Esta acción dará de baja tu cuenta de forma permanente."
          onBack={() => navigation.goBack()}
        />

        <View style={{ marginTop: 12, marginBottom: 16 }}>
          <Note tone="danger" title="Atención: acción irreversible">
            Al eliminar tu cuenta se revocarán todas tus sesiones activas y perderás el acceso a tu perfil e historial en UniHome.
          </Note>
        </View>

        {generalError ? (
          <View style={{ marginBottom: 14 }}>
            <Note tone="gold" title="No se pudo eliminar la cuenta">
              {generalError}
            </Note>
          </View>
        ) : null}

        <Field label="Confirma tu contraseña actual" error={pwdError}>
          <View style={styles.pwdInputWrap}>
            <TextInput
              style={[inputStyle(!!pwdError), styles.pwdInputInner]}
              placeholder="Ingresa tu contraseña"
              placeholderTextColor="#94a3b8"
              secureTextEntry={!showPwd}
              autoCapitalize="none"
              maxLength={30}
              value={pwd}
              onChangeText={(v) => {
                setPwd(v.slice(0, 30));
                setPwdError(null);
              }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                showPwd ? "Ocultar contraseña" : "Mostrar contraseña"
              }
              onPress={() => setShowPwd((prev) => !prev)}
              style={styles.pwdEyeBtn}
            >
              <Icon
                name={showPwd ? "eyeOff" : "eye"}
                size={18}
                color={colors.slate600}
              />
            </Pressable>
          </View>
        </Field>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => setConfirmLoss((prev) => !prev)}
          style={styles.consentRow}
        >
          <View style={[styles.checkbox, confirmLoss ? styles.checkboxDanger : null]}>
            {confirmLoss ? <Icon name="check" size={14} color="#ffffff" /> : null}
          </View>
          <Text style={styles.consentText}>
            Entiendo que se eliminará mi cuenta y que esta acción no se puede deshacer.
          </Text>
        </TouchableOpacity>

        <View style={styles.deleteActionsCol}>
          <Button
            variant="danger"
            disabled={!confirmLoss || !pwd}
            loading={loading}
            onPress={handleDelete}
            icon={<Icon name="trash" size={16} color="#ffffff" />}
          >
            Eliminar mi cuenta definitivamente
          </Button>
          <Button
            variant="secondary"
            disabled={loading}
            onPress={() => navigation.goBack()}
          >
            Cancelar y conservar mi cuenta
          </Button>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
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
    paddingHorizontal: 22,
    paddingTop: 16,
    paddingBottom: 32,
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.soft,
    marginBottom: 16,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: colors.ink,
    fontFamily: fonts.sans,
  },
  uniList: {
    gap: 10,
  },
  uniCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: "#ffffff",
  },
  uniBadge: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.coralSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  uniRowTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 3,
  },
  uniSiglas: {
    fontWeight: "800",
    fontSize: 15,
    color: colors.ink,
    fontFamily: fonts.display,
  },
  uniName: {
    fontSize: 12.5,
    color: colors.slate,
  },
  exploreHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: "800",
    color: colors.coralDark,
    letterSpacing: 0.7,
  },
  campusTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.ink,
    fontFamily: fonts.display,
  },
  campusSub: {
    fontSize: 12,
    color: colors.slate,
  },
  bold: {
    fontWeight: "700",
    color: colors.ink,
  },
  listingCard: {
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: "#ffffff",
    marginBottom: 12,
  },
  listingBadges: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 8,
  },
  listingTitle: {
    fontSize: 15.5,
    fontWeight: "800",
    color: colors.ink,
  },
  listingMeta: {
    fontSize: 12.5,
    color: colors.slate,
    marginTop: 4,
  },
  listingFooter: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  listingPrice: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.coralDeep,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.ink,
    fontFamily: fonts.display,
  },
  sectionSub: {
    fontSize: 13,
    color: colors.slate,
    marginTop: 3,
    marginBottom: 16,
  },
  emptyCard: {
    padding: 24,
    borderRadius: 18,
    backgroundColor: colors.soft,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.ink,
  },
  emptySub: {
    fontSize: 12.5,
    color: colors.slate,
    textAlign: "center",
    lineHeight: 18,
  },
  profileCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
    borderRadius: 18,
    backgroundColor: colors.coralSoft,
    borderWidth: 1,
    borderColor: "#fde2dc",
    marginBottom: 16,
  },
  avatarCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.coral,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitial: {
    color: "#ffffff",
    fontSize: 22,
    fontWeight: "800",
  },
  profileEmail: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.ink,
    marginTop: 4,
  },
  profileUni: {
    fontSize: 12,
    color: colors.slate,
    marginTop: 2,
  },
  menuCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 14,
    backgroundColor: "#ffffff",
  },
  tabBar: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: "#ffffff",
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  tabItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  tabLabel: {
    fontSize: 11.5,
    fontWeight: "600",
    color: colors.slate,
  },
  tabLabelActive: {
    color: colors.coralDark,
    fontWeight: "800",
  },
  legalCard: {
    marginTop: 14,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.soft,
    gap: 8,
  },
  legalHeading: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.ink,
    marginTop: 6,
  },
  legalText: {
    fontSize: 12.5,
    color: colors.inkSoft,
    lineHeight: 19,
  },
  consentRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginBottom: 18,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.8,
    borderColor: colors.line,
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  checkboxDanger: {
    backgroundColor: colors.danger,
    borderColor: colors.danger,
  },
  consentText: {
    flex: 1,
    fontSize: 12.5,
    color: colors.inkSoft,
    lineHeight: 18,
  },
  uniMapWrap: {
    marginTop: 18,
    gap: 8,
  },
  uniMapCaption: {
    fontSize: 11.5,
    color: colors.slate500,
    textAlign: "center",
  },
  exploreControls: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  segmented: {
    flex: 1,
    flexDirection: "row",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.slate200,
    backgroundColor: colors.soft,
    padding: 3,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 9,
    paddingVertical: 8,
  },
  segmentBtnActive: {
    backgroundColor: colors.coralDark,
  },
  segmentText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.slate600,
  },
  segmentTextActive: {
    color: colors.white,
  },
  filterToggleBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.slate200,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  filterToggleBtnActive: {
    borderColor: colors.coralDark,
    backgroundColor: colors.coralSoft,
  },
  filterToggleText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.slate700,
  },
  filterToggleTextActive: {
    color: colors.coralDark,
  },
  filterPanel: {
    marginTop: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.soft,
    padding: 14,
  },
  sourceHintRow: {
    marginTop: 12,
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  favShortcut: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#f3c7c2",
    backgroundColor: colors.coralSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  favShortcutText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: colors.coralDark,
  },
  pricePin: {
    position: "absolute",
    marginLeft: -28,
    marginTop: -14,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.coralDark,
    backgroundColor: colors.white,
    paddingHorizontal: 9,
    paddingVertical: 4,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 4,
    elevation: 3,
  },
  pricePinActive: {
    backgroundColor: colors.coralDark,
    borderColor: colors.white,
  },
  pricePinText: {
    fontSize: 11.5,
    fontWeight: "800",
    color: colors.ink,
  },
  pricePinTextActive: {
    color: colors.white,
  },
  myLocDotWrap: {
    position: "absolute",
    left: "34%",
    top: "52%",
    alignItems: "center",
  },
  myLocDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.mintDark,
    borderWidth: 2.5,
    borderColor: colors.white,
  },
  myLocLabel: {
    marginTop: 2,
    borderRadius: 6,
    backgroundColor: colors.mintDark,
    paddingHorizontal: 5,
    paddingVertical: 1,
    fontSize: 9.5,
    fontWeight: "800",
    color: colors.white,
  },
  mapActionsRow: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  locChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.slate200,
    backgroundColor: colors.white,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  locChipActive: {
    borderColor: colors.mint,
    backgroundColor: colors.mintSoft,
  },
  locChipText: {
    fontSize: 11.5,
    fontWeight: "600",
    color: colors.slate600,
  },
  locChipTextActive: {
    color: colors.mintDark,
    fontWeight: "700",
  },
  switchListLink: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.coralDark,
  },
  mapPreviewCard: {
    marginTop: 12,
    flexDirection: "row",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    overflow: "hidden",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  mapPreviewImg: {
    width: 106,
    height: 108,
  },
  mapPreviewBody: {
    flex: 1,
    padding: 10,
    justifyContent: "space-between",
  },
  mapPreviewTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  mapPreviewPrice: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.coralDeep,
  },
  mapPreviewTitle: {
    fontSize: 13.5,
    fontWeight: "800",
    color: colors.ink,
  },
  mapPreviewMeta: {
    fontSize: 11.5,
    color: colors.slate500,
  },
  mapPreviewCta: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.mintDark,
  },
  visitList: {
    gap: 10,
  },
  visitCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    padding: 14,
    gap: 4,
  },
  visitHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  visitWhen: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.slate600,
  },
  visitUnit: {
    fontSize: 14.5,
    fontWeight: "800",
    color: colors.ink,
  },
  visitLandlord: {
    fontSize: 12.5,
    color: colors.slate600,
  },
  visitNote: {
    marginTop: 2,
    fontSize: 12,
    fontStyle: "italic",
    color: colors.slate500,
  },
  publishCtaCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#f3c7c2",
    backgroundColor: colors.coralSoft,
    padding: 14,
    marginBottom: 16,
  },
  publishCtaIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  publishCtaTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.coralDeep,
  },
  publishCtaSub: {
    marginTop: 2,
    fontSize: 12,
    color: colors.slate700,
    lineHeight: 16,
  },
  uniSearchContainer: {
    marginBottom: 10,
  },
  clearSearchBtn: {
    minWidth: 36,
    minHeight: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  uniDropdownPanel: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    padding: 10,
    maxHeight: 204,
    marginBottom: 8,
  },
  uniDropdownScroll: {
    maxHeight: 184,
  },
  uniDropdownLoading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 10,
  },
  uniDropdownLoadingText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.slate600,
  },
  uniEmptyBox: {
    padding: 14,
    alignItems: "center",
    gap: 8,
  },
  initialUniFooter: {
    marginTop: 18,
  },
  myPrivatePin: {
    position: "absolute",
    marginLeft: -42,
    marginTop: -22,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.mintDark,
    backgroundColor: colors.mintSoft,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignItems: "center",
    elevation: 4,
  },
  myPrivatePinBadge: {
    fontSize: 9.5,
    fontWeight: "800",
    color: colors.mintDark,
  },
  myPrivatePinPrice: {
    fontSize: 11,
    fontWeight: "800",
    color: colors.ink,
  },
  mapFavHitbox: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    marginRight: -8,
  },
  profileBadgesRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  tabActivePill: {
    width: 28,
    height: 3,
    borderRadius: 999,
    backgroundColor: "transparent",
    marginBottom: 4,
  },
  tabActivePillVisible: {
    backgroundColor: colors.coralDark,
  },
  pwdInputWrap: {
    position: "relative",
    justifyContent: "center",
  },
  pwdInputInner: {
    paddingRight: 48,
  },
  pwdEyeBtn: {
    position: "absolute",
    right: 4,
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  deleteActionsCol: {
    gap: 10,
  },
  messagesHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  notifIconBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.slate50,
    alignItems: "center",
    justifyContent: "center",
  },
  convCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.paper,
    minHeight: 68,
  },
  convAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.coralSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  convAvatarText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.coralDark,
  },
  convTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  convName: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: "700",
    color: colors.ink,
  },
  convTime: {
    fontSize: 11.5,
    color: colors.slate500,
  },
  convUnit: {
    fontSize: 12,
    color: colors.mintDark,
    fontWeight: "600",
    marginTop: 1,
  },
  convPreview: {
    fontSize: 13,
    color: colors.slate600,
    marginTop: 2,
  },
  convSectionSubTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.ink,
    marginBottom: 10,
  },
  tabIconWrap: {
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
  },
  tabUnreadBadge: {
    position: "absolute",
    top: -6,
    right: -10,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    backgroundColor: colors.coralDeep,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: colors.white,
  },
  tabUnreadBadgeText: {
    fontSize: 9.5,
    fontWeight: "800",
    color: colors.white,
    lineHeight: 11,
  },
  uniCitySub: {
    fontSize: 12,
    color: colors.slate500,
    marginTop: 2,
  },
  exploreHeaderEditorial: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  exploreAccentBar: {
    width: 4,
    alignSelf: "stretch",
    borderRadius: 999,
    backgroundColor: colors.coral,
  },
  heroHeaderCoral: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 15,
    marginBottom: 16,
    borderRadius: 20,
    backgroundColor: colors.coralSoft,
    borderWidth: 1,
    borderColor: "#fbd5cf",
  },
  heroHeaderWarm: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 15,
    marginBottom: 16,
    borderRadius: 20,
    backgroundColor: colors.warmBg,
    borderWidth: 1,
    borderColor: "#eadfd1",
  },
  heroIconCoral: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: "#fde4df",
    alignItems: "center",
    justifyContent: "center",
  },
  heroHeaderTitle: {
    fontSize: 21,
    fontWeight: "800",
    color: colors.ink,
    fontFamily: fonts.display,
  },
  heroHeaderSubCoral: {
    fontSize: 12.5,
    color: colors.coralDeep,
    marginTop: 2,
  },
  heroHeaderSubWarm: {
    fontSize: 12.5,
    color: colors.slate600,
    marginTop: 2,
  },
  guestTopBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 14,
  },
  guestBackBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.slate50,
  },
  guestBackText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.ink,
  },
  aiSearchCard: {
    marginTop: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.mint,
    backgroundColor: colors.mintSoft,
    padding: 12,
    gap: 8,
  },
  aiSearchHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  aiSearchLabel: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.mintDark,
  },
  aiSearchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  aiSearchInput: {
    flex: 1,
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: colors.ink,
  },
  aiSearchBtn: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.mintDark,
    alignItems: "center",
    justifyContent: "center",
  },
  aiSearchBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.white,
  },
  aiSearchError: {
    fontSize: 12,
    color: colors.coralDeep,
    fontWeight: "600",
  },
  aiSummaryWrap: {
    gap: 6,
  },
  aiClearLink: {
    alignSelf: "flex-end",
    paddingVertical: 2,
  },
  aiClearLinkText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.mintDark,
  },
});

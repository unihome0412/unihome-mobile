import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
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
import logoWide from "../assets/unihome-logo-wide.png";
import { ListingCard } from "../components/ListingCard";
import {
  Button,
  CampusMap,
  CampusMapGeoPin,
  Choice,
  Field,
  Icon,
  inputStyle,
  Note,
  PageHeader,
  Row,
  Tag,
} from "../components/ui";
import {
  useAppData,
} from "../context/AppDataContext";
import {
  buildSlotsByDayFromLegacy,
  buildUpcomingVisitDates,
  formatVisitScheduleSummary,
  getSlotsForWeekday,
  isVisitDateTimePast,
  VISIT_AFTERNOON_SLOTS,
  VISIT_MORNING_SLOTS,
  VISIT_WEEKDAYS,
  type WeekdayCode,
} from "../utils/visitSchedule";
import { SelectedUniversity, useAuth } from "../context/AuthContext";
import {
  ACCOUNT_LABEL_TO_UI,
  calculateDistanceKm,
  getListingImageSource,
  initialsOf,
  kmText,
  type ListingItem,
  mapTarjetaResponseToListing,
  money,
  resolveUniversityCoords,
  toParaQuienEnum,
  travelText,
  type UniversityCatalogItem,
  unprojectMapToLatLng,
} from "../data/listingsCatalog";
import {
  DEFAULT_UTTT_COORD,
  type GeoCoord,
  type MapProjectionOptions,
  projectLatLngToMap,
} from "../utils/geoMap";
import {
  ApiError,
  authApi,
  type ConversacionResumenResponse,
  type FiltrosIaAplicadosResponse,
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
  center: GeoCoord = DEFAULT_UTTT_COORD,
  options?: MapProjectionOptions
): [number, number] {
  const projected = projectLatLngToMap(
    { latitud, longitud },
    center,
    options
  );
  return [projected.leftPercent, projected.topPercent];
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
function normalizeSearchText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9$\s.-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isWithinOneEdit(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1 || a.length < 4 || b.length < 4) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
    } else {
      edits += 1;
      if (edits > 1) return false;
      if (a.length > b.length) i += 1;
      else if (b.length > a.length) j += 1;
      else {
        i += 1;
        j += 1;
      }
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

function hasTextOrFuzzyToken(normalizedHaystack: string, queryWords: string[], stems: string[]): boolean {
  if (stems.some((stem) => normalizedHaystack.includes(stem))) return true;
  const hayWords = normalizedHaystack.split(/\s+/).filter((w) => w.length >= 4);
  return queryWords.some(
    (qw) =>
      stems.some((stem) => isWithinOneEdit(qw, stem) || qw.startsWith(stem)) &&
      hayWords.some((hw) => stems.some((stem) => hw.includes(stem) || isWithinOneEdit(hw, stem)))
  );
}

const SEARCH_STOPWORDS = new Set([
  "busco",
  "bueco",
  "quiero",
  "necesito",
  "para",
  "con",
  "sin",
  "menos",
  "maximo",
  "hasta",
  "entre",
  "cerca",
  "algo",
  "tenga",
  "acepten",
  "acepte",
  "incluido",
  "incluidos",
  "incluida",
  "incluidas",
  "barato",
  "economico",
  "economica",
  "solo",
  "sola",
]);

const AMENITY_GROUPS: { stems: string[]; itemStems: string[] }[] = [
  { stems: ["wifi", "wi-fi", "internet", "red"], itemStems: ["internet", "wifi", "wi-fi"] },
  { stems: ["amueblad", "muebles", "cama", "escritorio", "equipad"], itemStems: ["amueblad", "parcial", "cama", "escritorio", "closet", "mueble"] },
  { stems: ["bano privado", "sanitario privado", "bano propio"], itemStems: ["bano privado", "privado"] },
  { stems: ["cocina", "cocineta", "estufa", "refri"], itemStems: ["cocina", "cocineta", "estufa", "refri"] },
  { stems: ["agua"], itemStems: ["agua"] },
  { stems: ["luz", "electricidad"], itemStems: ["luz", "electric"] },
  { stems: ["gas"], itemStems: ["gas"] },
  { stems: ["lavadora", "lavanderia", "lavado"], itemStems: ["lavadora", "lavanderia"] },
  { stems: ["estacionamiento", "cochera", "cajon", "carro", "auto", "moto"], itemStems: ["estacionamiento", "cochera"] },
];

/**
 * Ordena opciones disponibles del campus cuando la búsqueda IA devuelve 0 coincidencias exactas,
 * evaluando tipo de espacio, género, presupuesto/rango, servicios, reglas, ubicación y palabras clave.
 */
export function rankPartialAiMatches(
  availableListings: ListingItem[],
  filtros: FiltrosIaAplicadosResponse | null,
  query: string
): ListingItem[] {
  const active = availableListings.filter((item) => item.status !== "Ocupada");
  if (active.length === 0) return [];

  const q = normalizeSearchText(query);
  const qWords = q.split(/\s+/).filter((w) => w.length >= 3);

  const targetGender: ListingItem["gender"] | undefined =
    filtros?.paraQuien === "SoloMujeres"
      ? "Solo mujeres"
      : filtros?.paraQuien === "SoloHombres"
        ? "Solo hombres"
        : filtros?.paraQuien === "Mixto"
          ? "Mixto"
          : /\b(solo\s+)?(mujeres|chicas|chavas|femenin[oa]s?|senoritas|damas)\b/.test(q)
            ? "Solo mujeres"
            : /\b(solo\s+)?(hombres|chicos|chavos|masculin[oa]s?|caballeros|varones)\b/.test(q)
              ? "Solo hombres"
              : /\bmixt[oa]s?\b/.test(q)
                ? "Mixto"
                : undefined;

  const targetOccupancy: ListingItem["type"] | undefined =
    filtros?.soloIndividual === true
      ? "Individual"
      : filtros?.soloIndividual === false
        ? "Compartido"
        : /\b(individual|privad[oa]|sol[oa])\b/.test(q)
          ? "Individual"
          : /\b(compartid[oa]|roomie|companer[oa])\b/.test(q)
            ? "Compartido"
            : undefined;

  const rangeMatch = q.match(/(?:entre|de)\s*\$?\s*(\d[\d,.]*)\s*(?:y|a|-)\s*\$?\s*(\d[\d,.]*)/);
  const rangeMin = rangeMatch ? Number(rangeMatch[1].replace(/[,.\s]/g, "")) : NaN;
  const rangeMax = rangeMatch ? Number(rangeMatch[2].replace(/[,.\s]/g, "")) : NaN;

  const priceMatch = q.match(/(?:menos\s+de|max(?:imo)?|hasta|bajo|presupuesto|no\s+mas\s+de|<=?)\s*\$?\s*(\d[\d,.]*)/);
  const parsedPrice = priceMatch ? Number(priceMatch[1].replace(/[,.\s]/g, "")) : NaN;
  const targetPrice =
    typeof filtros?.precioMaxMxn === "number" && filtros.precioMaxMxn > 0
      ? filtros.precioMaxMxn
      : Number.isFinite(rangeMax) && rangeMax > 0
        ? rangeMax
        : Number.isFinite(parsedPrice) && parsedPrice > 0
          ? parsedPrice
          : undefined;
  const minPriceHint = Number.isFinite(rangeMin) && rangeMin > 0 ? rangeMin : undefined;
  const wantsCheap = /\b(barat[oa]s?|economic[oa]s?|accesibles?|bajo\s+costo)\b/.test(q);

  const wantsNear = /\b(cerca|cercan[oa]|caminando|campus|a\s+pie)\b/.test(q);
  const targetKm =
    typeof filtros?.distanciaMaxKm === "number" && filtros.distanciaMaxKm > 0
      ? filtros.distanciaMaxKm
      : wantsNear
        ? 1.5
        : undefined;

  const wantsDepto = hasTextOrFuzzyToken(q, qWords, ["departament", "depa", "depto", "dpto"]);
  const wantsCuarto = hasTextOrFuzzyToken(q, qWords, ["cuart", "habitacion", "recamara", "pieza"]);
  const wantsEstudio = hasTextOrFuzzyToken(q, qWords, ["estudio", "loft"]);
  const wantsCasa = /\bcasa\b/.test(q);
  const wantsIncludedServices = /\b(incluid[oa]s?|servicios\s+incluidos)\b/.test(q);

  const wantsPets = /\b(mascota|mascotas|perro|perros|gato|gatos|pet)\b/.test(q) && !/\b(sin|no)\s+mascota/.test(q);
  const wantsNoSmoking = /\b(no\s+fumar|libre\s+de\s+humo)\b/.test(q);
  const wantsVisits = /\bvisitas?\b/.test(q) && !/\b(sin|no)\s+visitas?/.test(q);

  const requestedAmenities = AMENITY_GROUPS.filter((grp) =>
    hasTextOrFuzzyToken(q, qWords, grp.stems)
  );

  const freeKeywords = qWords.filter(
    (w) => w.length >= 4 && !SEARCH_STOPWORDS.has(w) && !/^\d+$/.test(w)
  );

  const scored = active.map((item) => {
    let score = 0;
    const normTitle = normalizeSearchText(`${item.title} ${item.name} ${item.property}`);
    const normServices = normalizeSearchText(
      item.services.map((s) => `${s.name} ${s.included ? "incluido" : "aparte"}`).join(" ")
    );
    const normRules = normalizeSearchText(item.rules);
    const normZone = normalizeSearchText(`${item.zone} ${item.address ?? ""} ${item.distance}`);
    const normEquip = normalizeSearchText(`${item.furniture} ${item.bath} ${item.items}`);
    const normFull = `${normTitle} ${normServices} ${normRules} ${normZone} ${normEquip}`;

    if (targetGender) {
      if (item.gender === targetGender) score += 3;
      else if (item.gender === "Mixto") score += 1;
    }
    if (wantsDepto && normTitle.includes("departamento")) score += 2;
    if (wantsCuarto && (normTitle.includes("habitacion") || normTitle.includes("cuarto"))) score += 2;
    if (wantsEstudio && normTitle.includes("estudio")) score += 2;
    if (wantsCasa && normTitle.includes("casa")) score += 2;
    if (targetOccupancy && item.type === targetOccupancy) score += 2;

    if (targetPrice !== undefined) {
      const withinMin = minPriceHint === undefined || item.price >= minPriceHint;
      if (item.price <= targetPrice && withinMin) score += 2;
      else if (item.price <= targetPrice * 1.4) score += 1;
    } else if (wantsCheap && item.price <= 3000) {
      score += 2;
    }

    if (targetKm !== undefined) {
      if (item.km <= targetKm) score += 2;
      else if (item.km <= targetKm * 1.5) score += 1;
    }

    for (const grp of requestedAmenities) {
      const hayAmenity = `${normServices} ${normEquip} ${normZone}`;
      if (grp.itemStems.some((st) => hayAmenity.includes(st))) {
        score += 2;
        if (
          wantsIncludedServices &&
          item.services.some(
            (s) => s.included && grp.itemStems.some((st) => normalizeSearchText(s.name).includes(st))
          )
        ) {
          score += 1;
        }
      }
    }

    if (wantsPets && /\b(aceptan?\s+mascotas?|pet\s*friendly|mascotas?\s+permitid)\b/.test(normRules) && !/\bno\s+(?:se\s+)?aceptan?\s+mascotas?\b/.test(normRules)) {
      score += 2;
    }
    if (wantsVisits && /\bvisitas?\b/.test(normRules) && !/\b(?:prohibid|no\s+(?:se\s+)?permiten?)\s+visitas?\b/.test(normRules)) {
      score += 1;
    }
    if (wantsNoSmoking && /\b(no\s+fumar|prohibido\s+fumar|libre\s+de\s+humo)\b/.test(normRules)) {
      score += 1;
    }

    const hayWords = normFull.split(/\s+/).filter((w) => w.length >= 4);
    for (const kw of freeKeywords) {
      if (normFull.includes(kw) || hayWords.some((hw) => isWithinOneEdit(kw, hw))) {
        score += 1;
      }
    }

    const priceDelta = targetPrice !== undefined ? Math.abs(item.price - targetPrice) : item.price;
    return { item, score, priceDelta };
  });

  const matching = scored.filter((entry) => entry.score > 0);
  const pool = matching.length > 0 ? matching : scored;
  return pool
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const prioritizePrice = (targetPrice !== undefined || wantsCheap) && !wantsNear;
      if (prioritizePrice && a.priceDelta !== b.priceDelta) {
        return a.priceDelta - b.priceDelta;
      }
      if (a.item.km !== b.item.km) return a.item.km - b.item.km;
      return a.priceDelta - b.priceDelta;
    })
    .slice(0, 6)
    .map((entry) => entry.item);
}

function formatCompactPinDistance(km: number): string {
  if (!Number.isFinite(km) || km < 0) return "";
  return km >= 10 ? `${Math.round(km)} km` : `${km.toFixed(1)} km`;
}

interface RawMapPinItem {
  id: string;
  price: number;
  latitud: number;
  longitud: number;
  distanceKm: number;
}

function computePinCollisionOffsets(
  pins: RawMapPinItem[],
  centerCoord: { latitud: number; longitud: number }
): (RawMapPinItem & { offsetX: number; offsetY: number })[] {
  const placed: { leftPct: number; topPct: number }[] = [];
  return pins.map((pin) => {
    const projected = projectLatLngToMap(
      { latitud: pin.latitud, longitud: pin.longitud },
      centerCoord
    );
    let offsetX = 0;
    let offsetY = 0;
    let effLeft = projected.leftPercent;
    let effTop = projected.topPercent;

    // Evitar tapar el pin y etiqueta de la universidad activa en el centro (50%, 50%)
    if (Math.abs(effLeft - 50) < 13 && effTop > 36 && effTop < 58) {
      const nudgeY = effTop < 48 ? -26 : 26;
      offsetY += nudgeY;
      effTop += nudgeY * 0.32;
    }

    // Separar pines cercanos entre sí para evitar encimamientos
    let collisionStep = 0;
    for (const prev of placed) {
      if (Math.abs(effLeft - prev.leftPct) < 18 && Math.abs(effTop - prev.topPct) < 9) {
        collisionStep += 1;
        const dirX = collisionStep % 2 === 1 ? 1 : -1;
        const dirY = effTop >= prev.topPct ? 1 : -1;
        const dxPx = dirX * 18;
        const dyPx = dirY * (18 + Math.floor((collisionStep - 1) / 2) * 14);
        offsetX += dxPx;
        offsetY += dyPx;
        effLeft += dxPx * 0.28;
        effTop += dyPx * 0.32;
      }
    }

    placed.push({ leftPct: effLeft, topPct: effTop });
    return { ...pin, offsetX, offsetY };
  });
}

function AnimatedMapPin({
  isSelected,
  offsetX,
  offsetY,
  pinLabel,
  onPress,
}: {
  isSelected: boolean;
  offsetX: number;
  offsetY: number;
  pinLabel: string;
  onPress: () => void;
}) {
  const [scaleAnim] = useState(() => new Animated.Value(isSelected ? 1.08 : 1));

  useEffect(() => {
    const anim = Animated.spring(scaleAnim, {
      toValue: isSelected ? 1.08 : 1,
      friction: 6,
      tension: 150,
      useNativeDriver: false,
    });
    anim.start();
    return () => anim.stop();
  }, [isSelected, scaleAnim]);

  return (
    <Animated.View
      style={{
        transform: [
          { translateX: offsetX },
          { translateY: offsetY },
          { scale: scaleAnim },
        ],
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Alojamiento ${pinLabel}`}
        onPress={onPress}
        style={[styles.pricePin, isSelected ? styles.pricePinActive : null]}
      >
        <Text
          numberOfLines={1}
          style={[
            styles.pricePinText,
            isSelected ? styles.pricePinTextActive : null,
          ]}
        >
          {pinLabel}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

function AnimatedMapPreviewCard({
  listing,
  universitySiglas,
  isFavorite,
  onPress,
  onToggleFavorite,
}: {
  listing: ListingItem;
  universitySiglas: string;
  isFavorite: boolean;
  onPress: () => void;
  onToggleFavorite: () => void;
}) {
  const [opacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(12));
  const [pressScale] = useState(() => new Animated.Value(1));

  useEffect(() => {
    opacity.setValue(0);
    translateY.setValue(12);
    const anim = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 210,
        useNativeDriver: false,
      }),
      Animated.spring(translateY, {
        toValue: 0,
        friction: 8,
        tension: 130,
        useNativeDriver: false,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [listing.id, opacity, translateY]);

  const animatePress = (toValue: number) => {
    Animated.spring(pressScale, {
      toValue,
      friction: 7,
      tension: 180,
      useNativeDriver: false,
    }).start();
  };

  return (
    <Animated.View
      style={{
        opacity,
        transform: [{ translateY }, { scale: pressScale }],
      }}
    >
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        onPressIn={() => animatePress(0.97)}
        onPressOut={() => animatePress(1)}
        style={styles.mapPreviewCard}
      >
        <Image
          source={getListingImageSource(listing.photo)}
          style={styles.mapPreviewImg}
          resizeMode="cover"
        />
        <View style={styles.mapPreviewBody}>
          <View style={styles.mapPreviewTop}>
            <Text style={styles.mapPreviewPrice}>{money(listing.price)}/mes</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Guardar en favoritos"
              style={styles.mapFavHitbox}
              onPress={onToggleFavorite}
            >
              <Icon
                name="heart"
                size={18}
                color={isFavorite ? colors.coralDark : colors.slate500}
                filled={isFavorite}
              />
            </Pressable>
          </View>
          <Text style={styles.mapPreviewTitle} numberOfLines={1}>
            {listing.name}
          </Text>
          <Text style={styles.mapPreviewMeta} numberOfLines={1}>
            {kmText(listing.km)} de {universitySiglas} · {listing.distance} ·{" "}
            {listing.gender}
          </Text>
          <Text style={styles.mapPreviewCta}>Ver detalle completo →</Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

function StaggeredListingCard({
  index,
  children,
}: {
  index: number;
  children: React.ReactNode;
}) {
  const [opacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(10));
  const [pressScale] = useState(() => new Animated.Value(1));

  useEffect(() => {
    const anim = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 210,
        delay: Math.min(index, 6) * 40,
        useNativeDriver: false,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 210,
        delay: Math.min(index, 6) * 40,
        useNativeDriver: false,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [index, opacity, translateY]);

  const animatePress = (toValue: number) => {
    Animated.spring(pressScale, {
      toValue,
      friction: 7,
      tension: 180,
      useNativeDriver: false,
    }).start();
  };

  return (
    <Animated.View
      onTouchStart={() => animatePress(0.97)}
      onTouchEnd={() => animatePress(1)}
      onTouchCancel={() => animatePress(1)}
      style={{
        opacity,
        transform: [{ translateY }, { scale: pressScale }],
      }}
    >
      {children}
    </Animated.View>
  );
}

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
    explorationError,
    isLoadingExploration,
    refreshExploration,
    favoriteIds,
    toggleFavorite,
    ensureFavorite,
    visitRequests,
    updateVisitRequestStatus,
    isVisitSlotOccupied,
    landlordVisitSchedule,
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
  >(() => {
    if (isAdmin) return "perfil";
    if (!isGuest && route.params?.initialTab === "Mensajes") return "mensajes";
    if (!isGuest && route.params?.initialTab === "Perfil") return "perfil";
    return "explorar";
  });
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
  const [openRepairsBadgeCount, setOpenRepairsBadgeCount] = useState(0);
  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);
  const skipAutoHydrateRef = useRef(false);
  const [previousUniversity, setPreviousUniversity] = useState<SelectedUniversity | null>(
    null
  );
  const [changingUni, setChangingUni] = useState(false);
  const [showNoCampusAiSearch, setShowNoCampusAiSearch] = useState(false);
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
  const [refreshingExploration, setRefreshingExploration] = useState(false);

  // Estado del Buscador Inteligente con IA (POST /api/v1/exploracion/busqueda-ia)
  const [aiQuery, setAiQuery] = useState("");
  const [aiInputFocused, setAiInputFocused] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResults, setAiResults] = useState<ListingItem[] | null>(null);
  const [aiIsPartialFallback, setAiIsPartialFallback] = useState(false);
  const [aiLastFilters, setAiLastFilters] = useState<FiltrosIaAplicadosResponse | null>(null);

  const [aiPulseAnim] = useState(() => new Animated.Value(1));
  const [viewModeAnim] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (!aiLoading) {
      aiPulseAnim.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(aiPulseAnim, {
          toValue: 0.62,
          duration: 520,
          useNativeDriver: false,
        }),
        Animated.timing(aiPulseAnim, {
          toValue: 1,
          duration: 520,
          useNativeDriver: false,
        }),
      ])
    );
    loop.start();
    return () => {
      loop.stop();
      aiPulseAnim.setValue(1);
    };
  }, [aiLoading, aiPulseAnim]);

  useEffect(() => {
    viewModeAnim.setValue(0.65);
    const anim = Animated.timing(viewModeAnim, {
      toValue: 1,
      duration: 200,
      useNativeDriver: false,
    });
    anim.start();
    return () => anim.stop();
  }, [viewMode, viewModeAnim]);

  const clearAiSearch = useCallback(() => {
    setAiQuery("");
    setAiSummary(null);
    setAiError(null);
    setAiResults(null);
    setAiIsPartialFallback(false);
    setAiLastFilters(null);
  }, []);

  const resetGuestExplorationFilters = useCallback(() => {
    clearAiSearch();
    setMaxPrice(0);
    setMaxKm(0);
    setOccupancyFilter("Todas");
    setGenderFilter("Todos");
    setSortBy("Recomendados");
    setFiltersOpen(false);
    setViewMode("mapa");
    setSearchUni("");
    setSelectedPinId(null);
  }, [clearAiSearch]);

  const handleRefreshExploration = useCallback(async () => {
    clearAiSearch();
    setRefreshingExploration(true);
    try {
      const uniId = selectedUniversity?.id;
      await Promise.all([
        refreshExploration(uniId ? { universidadId: uniId } : undefined),
        !isGuest ? refreshMyMapPin() : Promise.resolve(),
      ]);
    } finally {
      setRefreshingExploration(false);
    }
  }, [clearAiSearch, isGuest, refreshExploration, refreshMyMapPin, selectedUniversity?.id]);

  // Estado de Bandeja de Chat Real (GET /api/v1/conversaciones)
  const [conversations, setConversations] = useState<ConversacionResumenResponse[]>([]);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [refreshingConversations, setRefreshingConversations] = useState(false);
  const [conversationsError, setConversationsError] = useState<string | null>(null);
  const [messagesSegment, setMessagesSegment] = useState<"chats" | "visitas">(
    route.params?.initialSegment ?? "chats"
  );
  const [visitFilter, setVisitFilter] = useState<
    "todas" | "por_confirmar" | "proximas" | "pasadas"
  >("todas");
  const [ownedUnitIds, setOwnedUnitIds] = useState<string[] | null>(null);
  const [seenVisitSignatures, setSeenVisitSignatures] = useState<string[]>([]);
  const [cancelModalVisit, setCancelModalVisit] = useState<{
    reqKey: string;
    unitId: string;
    unitName: string;
    day: string;
    time: string;
    requesterName?: string;
    isLandlordVisit: boolean;
    matchingConv?: ConversacionResumenResponse;
  } | null>(null);
  const [cancelReasonPreset, setCancelReasonPreset] = useState<
    "Horario no disponible" | "Espacio ya ocupado" | "Otro"
  >("Horario no disponible");
  const [cancelReasonCustom, setCancelReasonCustom] = useState("");
  const [proposeSlotModalVisit, setProposeSlotModalVisit] = useState<{
    unitId: string;
    unitName: string;
    requesterName?: string;
    matchingConv?: ConversacionResumenResponse;
  } | null>(null);
  const [proposedFechaIso, setProposedFechaIso] = useState("");
  const [proposedSlot, setProposedSlot] = useState("");

  useEffect(() => {
    if (
      isGuest ||
      isAdmin ||
      !(isApprovedLandlord || isReviewLandlord) ||
      typeof authApi.listarMisPropiedades !== "function"
    ) {
      return;
    }
    let active = true;
    Promise.resolve(authApi.listarMisPropiedades())
      .then((propsList) => {
        if (!active || !Array.isArray(propsList)) return;
        const ids = propsList.flatMap((p) => p.habitaciones.map((r) => r.id));
        setOwnedUnitIds(ids);
      })
      .catch(() => {
        // Mantiene fallback si falla la red o en pruebas sin mock de mis-propiedades
      });
    return () => {
      active = false;
    };
  }, [isAdmin, isApprovedLandlord, isGuest, isReviewLandlord]);

  const normalizedUserEmail = (userEmail ?? "").trim().toLowerCase();
  const isLandlordView = isApprovedLandlord || isReviewLandlord;
  const visibleVisitRequests = visitRequests.filter((v) => {
    const reqEmail = (v.requesterEmail ?? "").trim().toLowerCase();
    const isMyOwnRequest = Boolean(reqEmail) && reqEmail === normalizedUserEmail;
    if (!isLandlordView) {
      return isMyOwnRequest;
    }
    if (ownedUnitIds !== null) {
      return ownedUnitIds.includes(v.id) || isMyOwnRequest;
    }
    return isMyOwnRequest;
  });

  useEffect(() => {
    if (isGuest || isAdmin || typeof sessionStorage.getSeenVisitSignatures !== "function") {
      return;
    }
    let active = true;
    void sessionStorage.getSeenVisitSignatures(userEmail).then((sigs) => {
      if (active) setSeenVisitSignatures(sigs);
    });
    return () => {
      active = false;
    };
  }, [isAdmin, isGuest, userEmail]);

  useEffect(() => {
    if (
      isGuest ||
      isAdmin ||
      isLandlordView ||
      activeTab !== "mensajes" ||
      messagesSegment !== "visitas"
    ) {
      return;
    }
    const updateSigs = visibleVisitRequests
      .filter(
        (v) =>
          v.status === "Confirmada" ||
          v.status === "Rechazada" ||
          v.status === "Cancelada"
      )
      .map((v, idx) => `${v.requestId || `${v.id}-${idx}`}:${v.status}`);
    if (updateSigs.length === 0) return;
    const hasUnseen = updateSigs.some((s) => !seenVisitSignatures.includes(s));
    if (!hasUnseen) return;
    let active = true;
    void sessionStorage.markVisitsSeen?.(updateSigs, userEmail).then(() => {
      if (active) {
        setSeenVisitSignatures((prev) => Array.from(new Set([...prev, ...updateSigs])));
      }
    });
    return () => {
      active = false;
    };
  }, [
    activeTab,
    isAdmin,
    isGuest,
    isLandlordView,
    messagesSegment,
    seenVisitSignatures,
    userEmail,
    visibleVisitRequests,
  ]);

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

  // Alertas y badge de mensajes/notificaciones/reparaciones en tiempo real
  const checkUnreadAlerts = useCallback(async () => {
    if (isAdmin || isGuest) return;
    try {
      const [convs, notifs, metaMap, lastSeenNotifTs, resumenPanel] = await Promise.all([
        Promise.resolve(authApi.listarConversaciones()).catch(
          () => [] as ConversacionResumenResponse[]
        ),
        Promise.resolve(authApi.listarNotificaciones()).catch(() => []),
        sessionStorage.getReadConversationsMeta(userEmail),
        sessionStorage.getLastSeenNotificationsTs(userEmail),
        isApprovedLandlord && typeof authApi.obtenerMiResumen === "function"
          ? Promise.resolve(authApi.obtenerMiResumen()).catch(() => null)
          : Promise.resolve(null),
      ]);
      const safeConvs = Array.isArray(convs) ? convs : [];
      const safeNotifs = Array.isArray(notifs) ? notifs : [];
      if (!isMountedRef.current) return;

      const unreadMsgs = safeConvs.filter((c) =>
        sessionStorage.isConversationUnread(c, metaMap, userEmail)
      ).length;
      setUnreadMessagesCount(unreadMsgs);

      const unreadNotifs = safeNotifs.filter((n) => {
        const ts = Date.parse(n.creadoEn);
        return Number.isNaN(ts) ? lastSeenNotifTs === 0 : ts > lastSeenNotifTs;
      }).length;
      setUnreadNotificationsCount(unreadNotifs);

      if (isApprovedLandlord) {
        setOpenRepairsBadgeCount(
          resumenPanel && typeof resumenPanel.reparacionesAbiertas === "number"
            ? Math.max(0, resumenPanel.reparacionesAbiertas)
            : 0
        );
      } else {
        setOpenRepairsBadgeCount(0);
      }
    } catch {
      // Silencioso en polling en segundo plano
    }
  }, [isAdmin, isApprovedLandlord, isGuest, userEmail]);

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
      sessionStorage.getReadConversationsMeta(userEmail),
    ])
      .then(([data, metaMap]) => {
        if (!active) return;
        const safe = Array.isArray(data) ? data : [];
        setConversations(safe);
        setConversationsError(null);
        const unreadMsgs = safe.filter((c) =>
          sessionStorage.isConversationUnread(c, metaMap, userEmail)
        ).length;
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
  }, [activeTab, userEmail]);

  useEffect(() => {
    const unsubscribe = navigation.addListener("focus", () => {
      const params = route.params as
        | {
            initialTab?: "Explorar" | "Mensajes" | "Perfil";
            initialSegment?: "chats" | "visitas";
          }
        | undefined;
      const reqTab = params?.initialTab;
      if (reqTab === "Explorar") {
        setActiveTab("explorar");
      } else if (reqTab === "Mensajes" && !isGuest) {
        setActiveTab("mensajes");
        if (params?.initialSegment) {
          setMessagesSegment(params.initialSegment);
        }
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
    const delay = searchUni.trim() ? 300 : 0;
    const timer = setTimeout(() => {
      refreshUniversities(searchUni);
    }, delay);
    return () => clearTimeout(timer);
  }, [searchUni, refreshUniversities]);

  // En ConSesion, restaura automáticamente la universidad desde el perfil del servidor o SecureStore (por correo),
  // salvo que el usuario haya tocado explícitamente "Cambiar" sin elegir otra universidad.
  // En modo invitado (SinSesion), nunca preselecciona universidad.
  useEffect(() => {
    if (isGuest || isAdmin || selectedUniversity || skipAutoHydrateRef.current) return;
    let active = true;
    const hydrateUniversity = async () => {
      const clearedByUser =
        typeof sessionStorage.isUniversityClearedByUser === "function"
          ? await sessionStorage.isUniversityClearedByUser(userEmail)
          : false;
      if (!active || clearedByUser || skipAutoHydrateRef.current) return;

      if (profile?.universidadActual?.id) {
        const match = universities.find((u) => u.id === profile.universidadActual?.id);
        const rawLabel = profile.universidadActual.nombreYCampus || "";
        const parts = rawLabel.split("·").map((s) => s.trim());
        const hydrated: SelectedUniversity = match
          ? {
              id: match.id,
              siglas: match.siglas,
              nombre: match.nombre,
              ciudad: match.ciudad,
            }
          : {
              id: profile.universidadActual.id,
              siglas: parts[0] || "Campus",
              nombre: rawLabel || "Mi universidad",
              ciudad: parts[1] || "",
            };
        if (!active || skipAutoHydrateRef.current) return;
        setSelectedUniversity(hydrated);
        setUniDropdownOpen(false);
        void sessionStorage.setSelectedUniversity?.(hydrated, userEmail);
        return;
      }
      if (typeof sessionStorage.getSelectedUniversity !== "function") return;
      const stored = await sessionStorage.getSelectedUniversity(userEmail);
      if (!active || !stored || skipAutoHydrateRef.current) return;
      setSelectedUniversity(stored);
      setUniDropdownOpen(false);
    };
    void hydrateUniversity();
    return () => {
      active = false;
    };
  }, [
    isAdmin,
    isGuest,
    profile?.universidadActual,
    selectedUniversity,
    setSelectedUniversity,
    universities,
    userEmail,
  ]);

  // Si la universidad seleccionada aún tenía un id demo (ej. "uttt"), actualiza automáticamente al UUID real de MongoDB.
  useEffect(() => {
    if (universities.length === 0 || !universitiesFromServer) return;
    if (selectedUniversity && !UUID_REGEX.test(selectedUniversity.id)) {
      const bySiglas = universities.find(
        (u) =>
          u.activa &&
          UUID_REGEX.test(u.id) &&
          u.siglas.toLowerCase() === selectedUniversity.siglas.toLowerCase()
      );
      const firstReal =
        bySiglas ?? universities.find((u) => u.activa && UUID_REGEX.test(u.id));
      if (firstReal) {
        const upgraded: SelectedUniversity = {
          id: firstReal.id,
          siglas: firstReal.siglas,
          nombre: firstReal.nombre,
          ciudad: firstReal.ciudad,
        };
        setSelectedUniversity(upgraded);
        if (!isGuest) {
          void sessionStorage.setSelectedUniversity?.(upgraded, userEmail);
        }
      }
    }
  }, [
    isGuest,
    selectedUniversity,
    setSelectedUniversity,
    universities,
    universitiesFromServer,
    userEmail,
  ]);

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
    skipAutoHydrateRef.current = false;
    setSelectedUniversity(selected);
    setPreviousUniversity(null);
    setChangingUni(false);
    setShowNoCampusAiSearch(false);
    setUniDropdownOpen(false);
    Keyboard.dismiss();
    if (!isGuest) {
      void sessionStorage.setSelectedUniversity?.(selected, userEmail);
      if (UUID_REGEX.test(uni.id)) {
        void authApi.actualizarMiUniversidad(uni.id).catch(() => {});
      }
    }
    refreshExploration({ universidadId: uni.id });
    if (!isGuest) {
      void refreshMyMapPin();
    }
  };

  const activeUniversity = selectedUniversity ?? {
    id: universities[0]?.id ?? "uttt",
    siglas: universities[0]?.siglas ?? "UTTT",
    nombre: universities[0]?.nombre ?? "Universidad Tecnológica de Tula-Tepeji",
    ciudad: universities[0]?.ciudad ?? "Tula de Allende, Hgo.",
  };

  const activeUniCoord: GeoCoord = useMemo(() => {
    const found = universities.find((u) => u.id === activeUniversity.id);
    if (found) {
      return { latitud: found.latitud, longitud: found.longitud };
    }
    return resolveUniversityCoords(activeUniversity.nombre, activeUniversity.id);
  }, [activeUniversity.id, activeUniversity.nombre, universities]);

  const mapPinById = useMemo(
    () => new Map(mapPins.map((p) => [p.id, p])),
    [mapPins]
  );

  const enrichListingWithRealDistance = useCallback(
    (item: ListingItem): ListingItem => {
      const serverPin = mapPinById.get(item.id);
      const lat =
        serverPin?.latitud ??
        item.latitud ??
        (!item.isFromBackend
          ? unprojectMapToLatLng(
              { leftPercent: item.pin[0], topPercent: item.pin[1] },
              activeUniCoord
            ).latitud
          : undefined);
      const lng =
        serverPin?.longitud ??
        item.longitud ??
        (!item.isFromBackend
          ? unprojectMapToLatLng(
              { leftPercent: item.pin[0], topPercent: item.pin[1] },
              activeUniCoord
            ).longitud
          : undefined);

      if (
        lat !== undefined &&
        lng !== undefined &&
        Number.isFinite(lat) &&
        Number.isFinite(lng)
      ) {
        const realKm = calculateDistanceKm(
          lat,
          lng,
          activeUniCoord.latitud,
          activeUniCoord.longitud
        );
        const projected = projectLatLngToMap(
          { latitud: lat, longitud: lng },
          activeUniCoord
        );
        return {
          ...item,
          latitud: lat,
          longitud: lng,
          km: realKm,
          distance: travelText(realKm),
          pin: [projected.leftPercent, projected.topPercent],
        };
      }
      return item;
    },
    [activeUniCoord, mapPinById]
  );

  const resolvedListings = useMemo(
    () => listings.map(enrichListingWithRealDistance),
    [enrichListingWithRealDistance, listings]
  );

  const handleSelectPin = async (unitId: string, fallbackIndex = 0) => {
    collapseUniversityDropdown();
    setSelectedPinId(unitId);

    const localMatch = resolvedListings.find((item) => item.id === unitId);
    if (localMatch) {
      setSelectedPinCardListing(localMatch);
    }

    if (UUID_REGEX.test(unitId)) {
      setLoadingPinCard(true);
      try {
        const cardDto = await authApi.obtenerTarjetaUnidad(unitId);
        const pin = mapPinById.get(unitId);
        const itemCoord = pin
          ? { latitud: pin.latitud, longitud: pin.longitud }
          : localMatch?.latitud !== undefined && localMatch?.longitud !== undefined
            ? { latitud: localMatch.latitud, longitud: localMatch.longitud }
            : null;
        const mapped = mapTarjetaResponseToListing(
          cardDto,
          fallbackIndex,
          itemCoord,
          activeUniCoord
        );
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
    if (aiLoading) return;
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
        !changingUni &&
        selectedUniversity &&
        UUID_REGEX.test(selectedUniversity.id)
          ? selectedUniversity.id
          : undefined;
      const res = await authApi.buscarConIa({
        consulta: trimmed,
        universidadId: defaultUniId ?? null,
        page: 1,
        pageSize: 10,
      });
      const mapped = (Array.isArray(res.resultados) ? res.resultados : [])
        .map((dto, idx) => {
          const pin = mapPinById.get(dto.id);
          const itemCoord = pin
            ? { latitud: pin.latitud, longitud: pin.longitud }
            : null;
          return mapTarjetaResponseToListing(dto, idx, itemCoord, activeUniCoord);
        })
        .filter((item) => item.status !== "Ocupada");
      setAiLastFilters(res.filtrosAplicados ?? null);
      if (mapped.length > 0) {
        setAiIsPartialFallback(false);
        setAiSummary(
          res.resumen ||
            `${mapped.length} ${mapped.length === 1 ? "coincidencia exacta" : "coincidencias exactas"} encontradas.`
        );
        setAiResults(mapped);
        setSelectedPinId(mapped[0].id);
      } else {
        const fallbackMatches = rankPartialAiMatches(
          resolvedListings,
          res.filtrosAplicados ?? null,
          trimmed
        );
        if (fallbackMatches.length > 0) {
          setAiIsPartialFallback(true);
          setAiResults(fallbackMatches);
          setSelectedPinId(fallbackMatches[0].id);
          setAiSummary(
            `Sin coincidencias exactas. Mostrando ${fallbackMatches.length} ${fallbackMatches.length === 1 ? "opción más parecida" : "opciones más parecidas"} a lo que pediste, ordenadas por coincidencia y cercanía.`
          );
        } else {
          setAiIsPartialFallback(false);
          setAiSummary(res.resumen);
          setAiResults([]);
          setSelectedPinId(null);
        }
      }
      if (!selectedUniversity || changingUni) {
        const appliedUniId = res.filtrosAplicados?.universidadId;
        const appliedUniName = res.filtrosAplicados?.universidadNombre?.trim().toLowerCase();
        const inferredUni =
          (appliedUniId ? universities.find((u) => u.id === appliedUniId) : undefined) ??
          (appliedUniName
            ? universities.find(
                (u) =>
                  u.siglas.toLowerCase() === appliedUniName ||
                  u.nombre.toLowerCase().includes(appliedUniName)
              )
            : undefined) ??
          (mapped.length > 0
            ? universities.find((u) => u.activa && UUID_REGEX.test(u.id)) ?? universities[0]
            : undefined);
        if (inferredUni || appliedUniId) {
          const nextUni: SelectedUniversity = inferredUni
            ? {
                id: inferredUni.id,
                siglas: inferredUni.siglas,
                nombre: inferredUni.nombre,
                ciudad: inferredUni.ciudad,
              }
            : {
                id: appliedUniId!,
                siglas: res.filtrosAplicados?.universidadNombre || "Campus",
                nombre: res.filtrosAplicados?.universidadNombre || "Campus",
                ciudad: "",
              };
          skipAutoHydrateRef.current = false;
          setSelectedUniversity(nextUni);
          setPreviousUniversity(null);
          setChangingUni(false);
          setShowNoCampusAiSearch(false);
          setUniDropdownOpen(false);
          if (!isGuest) {
            void sessionStorage.setSelectedUniversity?.(nextUni, userEmail);
          }
        }
      }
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

  const activeFilterCount =
    (maxPrice > 0 ? 1 : 0) +
    (maxKm > 0 ? 1 : 0) +
    (occupancyFilter !== "Todas" ? 1 : 0) +
    (genderFilter !== "Todos" ? 1 : 0);

  const filteredListings = useMemo(() => {
    const copy = resolvedListings.filter((item) => {
      if (item.status === "Ocupada") return false;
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
  }, [
    genderFilter,
    resolvedListings,
    maxKm,
    maxPrice,
    occupancyFilter,
    sortBy,
  ]);

  const resolvedAiResults = useMemo(
    () => (aiResults ? aiResults.map(enrichListingWithRealDistance) : null),
    [aiResults, enrichListingWithRealDistance]
  );

  const displayedListings = useMemo(() => {
    if (!resolvedAiResults) return filteredListings;
    if (sortBy === "Menor precio") {
      return [...resolvedAiResults].sort((a, b) => a.price - b.price);
    }
    if (sortBy === "Más cerca") {
      return [...resolvedAiResults].sort((a, b) => a.km - b.km);
    }
    return resolvedAiResults;
  }, [resolvedAiResults, filteredListings, sortBy]);

  const aiPartialMatches = useMemo(() => {
    if (resolvedAiResults === null || resolvedAiResults.length > 0) return [];
    return rankPartialAiMatches(resolvedListings, aiLastFilters, aiQuery);
  }, [aiLastFilters, aiQuery, resolvedAiResults, resolvedListings]);
  const selectedPinListing: ListingItem | undefined =
    (selectedPinCardListing &&
    selectedPinCardListing.id === selectedPinId &&
    displayedListings.some((item) => item.id === selectedPinCardListing.id)
      ? enrichListingWithRealDistance(selectedPinCardListing)
      : undefined) ??
    displayedListings.find((item) => item.id === selectedPinId) ??
    displayedListings[0];

  const handleStartChangeUniversity = useCallback(() => {
    setActiveTab("explorar");
    skipAutoHydrateRef.current = true;
    clearAiSearch();
    setPreviousUniversity(selectedUniversity);
    setSelectedUniversity(null);
    setChangingUni(true);
    setShowNoCampusAiSearch(false);
    setUniDropdownOpen(true);
    setSearchUni("");
    if (!isGuest) {
      if (typeof sessionStorage.markUniversityClearedByUser === "function") {
        void sessionStorage.markUniversityClearedByUser(userEmail);
      } else {
        void sessionStorage.setSelectedUniversity?.(null, userEmail);
      }
    }
  }, [clearAiSearch, isGuest, selectedUniversity, setSelectedUniversity, userEmail]);

  const handleRestorePreviousUniversity = useCallback(() => {
    if (!previousUniversity) return;
    skipAutoHydrateRef.current = false;
    setSelectedUniversity(previousUniversity);
    setPreviousUniversity(null);
    setChangingUni(false);
    setShowNoCampusAiSearch(false);
    setUniDropdownOpen(false);
    if (!isGuest) {
      void sessionStorage.setSelectedUniversity?.(previousUniversity, userEmail);
    }
  }, [isGuest, previousUniversity, setSelectedUniversity, userEmail]);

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
      <View
        style={[
          styles.searchWrap,
          showNoCampusAiSearch ? styles.searchWrapAiActive : null,
        ]}
      >
        <Icon
          name="search"
          size={18}
          color={showNoCampusAiSearch ? colors.mintDark : colors.slate}
        />
        {showNoCampusAiSearch ? (
          <>
            <TextInput
              style={styles.searchInput}
              placeholder="Ej. cuarto cerca, máx $4,000..."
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
              style={[styles.uniAiSearchBtn, aiLoading ? { opacity: 0.65 } : null]}
            >
              {aiLoading ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <Text style={styles.uniAiSearchBtnText}>Buscar</Text>
              )}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Volver a búsqueda de universidades"
              onPress={() => {
                setShowNoCampusAiSearch(false);
                clearAiSearch();
                setUniDropdownOpen(true);
              }}
              style={[styles.uniAiToggleChip, styles.uniAiToggleChipActive]}
            >
              <Icon name="search" size={12} color={colors.white} />
              <Text style={[styles.uniAiToggleChipText, styles.uniAiToggleChipTextActive]}>
                IA
              </Text>
            </Pressable>
          </>
        ) : (
          <>
            <TextInput
              style={styles.searchInput}
              placeholder="Busca tu universidad por siglas, nombre o ciudad..."
              placeholderTextColor="#94a3b8"
              maxLength={100}
              value={searchUni}
              onFocus={() => setUniDropdownOpen(true)}
              onPressIn={() => setUniDropdownOpen(true)}
              onBlur={() => setUniDropdownOpen(false)}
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
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Activar búsqueda con IA"
              onPress={() => {
                setShowNoCampusAiSearch(true);
                setUniDropdownOpen(false);
                setAiError(null);
              }}
              style={styles.uniAiToggleChip}
            >
              <Icon name="search" size={12} color={colors.mintDark} />
              <Text style={styles.uniAiToggleChipText}>IA</Text>
            </Pressable>
          </>
        )}
      </View>

      {showNoCampusAiSearch && aiError ? (
        <Text style={[styles.aiSearchError, { marginTop: 6 }]}>{aiError}</Text>
      ) : null}
      {showNoCampusAiSearch && aiResults !== null && aiResults.length === 0 ? (
        <View style={{ marginTop: 8 }}>
          <Note tone="mint" title="Sin coincidencias exactas">
            0 coincidencias exactas. Intenta con otro texto o elige un campus.
          </Note>
        </View>
      ) : null}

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
    setChangingUni(false);
  };

  const pendingVisitsBadgeCount = isLandlordView
    ? visibleVisitRequests.filter((v) => {
        const isOwned = ownedUnitIds !== null && ownedUnitIds.includes(v.id);
        return (
          isOwned &&
          (v.status ?? "Pendiente") === "Pendiente" &&
          !isVisitDateTimePast(v.fechaIso, v.time)
        );
      }).length
    : visibleVisitRequests.filter((v, idx) => {
        const st = v.status ?? "Pendiente";
        if (st !== "Confirmada" && st !== "Rechazada" && st !== "Cancelada") {
          return false;
        }
        const sig = `${v.requestId || `${v.id}-${idx}`}:${st}`;
        return !seenVisitSignatures.includes(sig);
      }).length;
  const totalMessagesBadgeCount = unreadMessagesCount + pendingVisitsBadgeCount;

  const renderNotificationsBellBtn = () => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        unreadNotificationsCount > 0
          ? `Abrir notificaciones, ${unreadNotificationsCount} nuevas`
          : "Abrir notificaciones"
      }
      onPress={() => {
        void sessionStorage.markNotificationsSeen(Date.now(), userEmail);
        setUnreadNotificationsCount(0);
        navigation.navigate("Notifications");
      }}
      style={styles.notifIconBtn}
    >
      <View style={styles.tabIconWrap}>
        <Icon name="bell" size={19} color={colors.ink} />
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
  );

  const renderBottomTabBar = () => {
    if (isAdmin || isGuest) {
      return null;
    }
    return (
    <View style={styles.tabBar} accessibilityRole="tablist">
      <TouchableOpacity
        accessibilityRole="tab"
        accessibilityState={{
          selected: activeTab === "explorar" && !changingUni,
        }}
        style={[
          styles.tabItem,
          activeTab === "explorar" && !changingUni ? styles.tabItemActive : null,
        ]}
        onPress={() => {
          ensureSelectedUniversity();
          setActiveTab("explorar");
        }}
      >
        <View
          style={[
            styles.tabActivePill,
            activeTab === "explorar" && !changingUni
              ? styles.tabActivePillVisible
              : null,
          ]}
        />
        <Icon
          name="compass"
          size={20}
          color={
            activeTab === "explorar" && !changingUni
              ? colors.coralDark
              : colors.slate
          }
        />
        <Text
          style={[
            styles.tabLabel,
            activeTab === "explorar" && !changingUni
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
            accessibilityLabel={
              openRepairsBadgeCount > 0
                ? `Espacios, ${openRepairsBadgeCount} reportes abiertos`
                : "Espacios"
            }
            accessibilityState={{
              selected: activeTab === "espacios",
            }}
            style={[
              styles.tabItem,
              activeTab === "espacios" ? styles.tabItemActive : null,
            ]}
            onPress={() => {
              ensureSelectedUniversity();
              setChangingUni(false);
              setActiveTab("espacios");
              void checkUnreadAlerts();
            }}
          >
            <View
              style={[
                styles.tabActivePill,
                activeTab === "espacios"
                  ? styles.tabActivePillVisible
                  : null,
              ]}
            />
            <View style={styles.tabIconWrap}>
              <Icon
                name="building"
                size={20}
                color={
                  activeTab === "espacios"
                    ? colors.coralDark
                    : colors.slate
                }
              />
              {openRepairsBadgeCount > 0 ? (
                <View style={styles.tabUnreadBadge}>
                  <Text style={styles.tabUnreadBadgeText}>
                    {openRepairsBadgeCount > 9 ? "9+" : String(openRepairsBadgeCount)}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text
              style={[
                styles.tabLabel,
                activeTab === "espacios"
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
              selected: activeTab === "cobros",
            }}
            style={[
              styles.tabItem,
              activeTab === "cobros" ? styles.tabItemActive : null,
            ]}
            onPress={() => {
              ensureSelectedUniversity();
              setChangingUni(false);
              setActiveTab("cobros");
            }}
          >
            <View
              style={[
                styles.tabActivePill,
                activeTab === "cobros"
                  ? styles.tabActivePillVisible
                  : null,
              ]}
            />
            <Icon
              name="wallet"
              size={20}
              color={
                activeTab === "cobros"
                  ? colors.coralDark
                  : colors.slate
              }
            />
            <Text
              style={[
                styles.tabLabel,
                activeTab === "cobros"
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
              selected: activeTab === "favoritos",
            }}
            style={[
              styles.tabItem,
              activeTab === "favoritos" ? styles.tabItemActive : null,
            ]}
            onPress={() => {
              ensureSelectedUniversity();
              setChangingUni(false);
              setActiveTab("favoritos");
            }}
          >
            <View
              style={[
                styles.tabActivePill,
                activeTab === "favoritos"
                  ? styles.tabActivePillVisible
                  : null,
              ]}
            />
            <Icon
              name="heart"
              size={20}
              color={
                activeTab === "favoritos"
                  ? colors.coralDark
                  : colors.slate
              }
            />
            <Text
              style={[
                styles.tabLabel,
                activeTab === "favoritos"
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
                selected: activeTab === "cobros",
              }}
              style={[
                styles.tabItem,
                activeTab === "cobros" ? styles.tabItemActive : null,
              ]}
              onPress={() => {
                ensureSelectedUniversity();
                setChangingUni(false);
                setActiveTab("cobros");
              }}
            >
              <View
                style={[
                  styles.tabActivePill,
                  activeTab === "cobros"
                    ? styles.tabActivePillVisible
                    : null,
                ]}
              />
              <Icon
                name="wallet"
                size={20}
                color={
                  activeTab === "cobros"
                    ? colors.coralDark
                    : colors.slate
                }
              />
              <Text
                style={[
                  styles.tabLabel,
                  activeTab === "cobros"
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
          totalMessagesBadgeCount > 0
            ? `Mensajes, ${totalMessagesBadgeCount} pendientes`
            : "Mensajes"
        }
        accessibilityState={{
          selected: activeTab === "mensajes",
        }}
        style={[
          styles.tabItem,
          activeTab === "mensajes" ? styles.tabItemActive : null,
        ]}
        onPress={() => {
          ensureSelectedUniversity();
          setChangingUni(false);
          setActiveTab("mensajes");
        }}
      >
        <View
          style={[
            styles.tabActivePill,
            activeTab === "mensajes"
              ? styles.tabActivePillVisible
              : null,
          ]}
        />
        <View style={styles.tabIconWrap}>
          <Icon
            name="chat"
            size={20}
            color={
              activeTab === "mensajes"
                ? colors.coralDark
                : colors.slate
            }
          />
          {totalMessagesBadgeCount > 0 ? (
            <View style={styles.tabUnreadBadge}>
              <Text style={styles.tabUnreadBadgeText}>
                {totalMessagesBadgeCount > 9 ? "9+" : String(totalMessagesBadgeCount)}
              </Text>
            </View>
          ) : null}
        </View>
        <Text
          style={[
            styles.tabLabel,
            activeTab === "mensajes"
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
          selected: activeTab === "perfil",
        }}
        style={[
          styles.tabItem,
          activeTab === "perfil" ? styles.tabItemActive : null,
        ]}
        onPress={() => {
          ensureSelectedUniversity();
          setChangingUni(false);
          setActiveTab("perfil");
        }}
      >
        <View
          style={[
            styles.tabActivePill,
            activeTab === "perfil"
              ? styles.tabActivePillVisible
              : null,
          ]}
        />
        <Icon
          name="user"
          size={20}
          color={
            activeTab === "perfil"
              ? colors.coralDark
              : colors.slate
          }
        />
        <Text
          style={[
            styles.tabLabel,
            activeTab === "perfil"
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
  if (!isAdmin && activeTab === "explorar" && (!selectedUniversity || changingUni)) {
    const previewCampusName =
      selectedUniversity?.nombre ||
      filteredUnis[0]?.nombreYCampus ||
      "UTTT · Campus Tula-Tepeji";
    const previewCoord = filteredUnis[0] ?? DEFAULT_UTTT_COORD;

    return (
      <View style={styles.screen}>
        {!isGuest ? (
          <View style={styles.globalTopBar}>
            <Image
              source={logoWide}
              style={styles.globalTopLogo}
              resizeMode="contain"
            />
            {renderNotificationsBellBtn()}
          </View>
        ) : null}
        <PageHeader
          showBrandBar={isGuest}
          title="¿Dónde vas a estudiar?"
          subtitle={
            isGuest
              ? "Selecciona tu universidad para ver espacios cercanos."
              : "Busca tu universidad o toca el mapa para explorar el campus."
          }
          onBack={
            changingUni && selectedUniversity
              ? () => setChangingUni(false)
              : isGuest
                ? () => {
                    resetGuestExplorationFilters();
                    setPreviousUniversity(null);
                    setShowNoCampusAiSearch(false);
                    setSelectedUniversity(null);
                    setChangingUni(false);
                    navigation.navigate("Welcome");
                  }
                : undefined
          }
        />
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
        >
          {previousUniversity ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Volver a ${previousUniversity.siglas}`}
              onPress={handleRestorePreviousUniversity}
              style={styles.restorePrevUniBtn}
            >
              <Icon name="arrow" size={15} color={colors.ink} />
              <Text style={styles.restorePrevUniBtnText}>
                Volver a {previousUniversity.siglas}
              </Text>
            </Pressable>
          ) : null}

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
      {!isGuest ? (
        <View style={styles.globalTopBar}>
          {activeTab === "explorar" ? (
            <Image
              source={logoWide}
              style={styles.globalTopLogo}
              resizeMode="contain"
            />
          ) : (
            <Text style={styles.compactTopTitle} numberOfLines={1}>
              {activeTab === "mensajes"
                ? "Mensajes y visitas"
                : activeTab === "perfil"
                  ? "Mi perfil"
                  : activeTab === "favoritos"
                    ? "Favoritos"
                    : activeTab === "espacios"
                      ? "Mis espacios"
                      : isApprovedLandlord
                        ? "Cobros"
                        : "Mi renta"}
            </Text>
          )}
          {renderNotificationsBellBtn()}
        </View>
      ) : null}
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
          refreshControl={
            <RefreshControl
              refreshing={refreshingExploration}
              onRefresh={() => void handleRefreshExploration()}
              tintColor={colors.coral}
            />
          }
        >
          {isGuest ? (
            <View style={styles.guestTopBar}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Volver a bienvenida"
                onPress={() => {
                  resetGuestExplorationFilters();
                  setSelectedUniversity(null);
                  setChangingUni(false);
                  navigation.navigate("Welcome");
                }}
                style={styles.guestBackBtn}
              >
                <Icon name="arrow" size={17} color={colors.ink} />
                <Text style={styles.guestBackText}>Inicio</Text>
              </Pressable>
              <Button
                size="sm"
                full={false}
                onPress={() => {
                  resetGuestExplorationFilters();
                  setSelectedUniversity(null);
                  setChangingUni(false);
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
              style={styles.changeCampusBtn}
              textStyle={styles.changeCampusBtnText}
              onPress={handleStartChangeUniversity}
            >
              Cambiar
            </Button>
          </View>

          {/* Buscador único inteligente con IA (al haber universidad seleccionada) */}
          {(() => {
            const aiActive =
              aiInputFocused || aiQuery.trim().length > 0 || aiResults !== null;
            return (
              <Animated.View
                style={[
                  styles.aiSearchCard,
                  aiActive ? styles.aiSearchCardActive : null,
                  { opacity: aiPulseAnim },
                ]}
              >
                <View style={styles.aiSearchHeader}>
                  <View style={styles.aiHeaderLeft}>
                    <Icon
                      name="search"
                      size={14}
                      color={aiActive ? colors.mintDark : colors.slate600}
                    />
                    <Text
                      style={[
                        styles.aiSearchLabel,
                        !aiActive ? styles.aiSearchLabelIdle : null,
                      ]}
                    >
                      Buscar alojamiento
                    </Text>
                    <View
                      style={[
                        styles.aiBadgePill,
                        aiActive ? styles.aiBadgePillActive : null,
                      ]}
                    >
                      <Text
                        style={[
                          styles.aiBadgeText,
                          aiActive ? styles.aiBadgeTextActive : null,
                        ]}
                      >
                        IA
                      </Text>
                    </View>
                  </View>
                  {aiQuery.trim().length > 0 || aiResults !== null ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Limpiar búsqueda IA"
                      onPress={clearAiSearch}
                      style={styles.aiClearLink}
                    >
                      <Text style={styles.aiClearLinkText}>Limpiar</Text>
                    </Pressable>
                  ) : null}
                </View>
                <View style={styles.aiSearchRow}>
                  <TextInput
                    style={styles.aiSearchInput}
                    placeholder="Busca con IA: ej. cuarto cerca, máx $4,000..."
                    placeholderTextColor="#94a3b8"
                    maxLength={300}
                    value={aiQuery}
                    returnKeyType="search"
                    onFocus={() => setAiInputFocused(true)}
                    onBlur={() => setAiInputFocused(false)}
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
                    style={({ pressed }) => [
                      styles.aiSearchBtn,
                      aiLoading ? { opacity: 0.65 } : null,
                      pressed && !aiLoading ? styles.pressScaleDown : null,
                    ]}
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
                {aiIsPartialFallback && aiResults && aiResults.length > 0 ? (
                  <View style={styles.aiSummaryWrap}>
                    <Note tone="mint" title="Opciones más parecidas">
                      {aiSummary ||
                        `Mostrando ${aiResults.length} opciones más parecidas a tu búsqueda.`}
                    </Note>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                      <Button
                        variant="secondary"
                        size="sm"
                        full={false}
                        onPress={clearAiSearch}
                      >
                        Ver opciones disponibles
                      </Button>
                    </View>
                  </View>
                ) : aiResults !== null && aiResults.length === 0 ? (
                  <View style={styles.aiSummaryWrap}>
                    <Note tone="mint" title="Sin coincidencias exactas">
                      {`0 coincidencias exactas. Hay ${filteredListings.length} ${filteredListings.length === 1 ? "alojamiento disponible" : "alojamientos disponibles"} cerca de ${activeUniversity.siglas}.`}
                    </Note>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                      {aiPartialMatches.length > 0 ? (
                        <Button
                          variant="primary"
                          size="sm"
                          full={false}
                          onPress={() => {
                            setAiIsPartialFallback(true);
                            setAiResults(aiPartialMatches);
                            setSelectedPinId(aiPartialMatches[0].id);
                            setAiSummary(
                              `Mostrando ${aiPartialMatches.length} opciones disponibles que cumplen la mayoría de tus criterios.`
                            );
                          }}
                        >
                          {`Ver ${aiPartialMatches.length} similares`}
                        </Button>
                      ) : null}
                      <Button
                        variant="secondary"
                        size="sm"
                        full={false}
                        onPress={clearAiSearch}
                      >
                        Ver opciones disponibles
                      </Button>
                    </View>
                  </View>
                ) : aiSummary ? (
                  <View style={styles.aiSummaryWrap}>
                    <Note tone="mint" title="Resultado del asistente IA">
                      {aiSummary}
                    </Note>
                  </View>
                ) : null}
              </Animated.View>
            );
          })()}

          {/* Barra superior Mapa / Lista + Filtros */}
          <View style={styles.exploreControls}>
            <View style={styles.segmented}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setViewMode("mapa")}
                style={({ pressed }) => [
                  styles.segmentBtn,
                  viewMode === "mapa" ? styles.segmentBtnActive : null,
                  pressed ? styles.pressScaleDown : null,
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
                style={({ pressed }) => [
                  styles.segmentBtn,
                  viewMode === "lista" ? styles.segmentBtnActive : null,
                  pressed ? styles.pressScaleDown : null,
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
              style={({ pressed }) => [
                styles.filterToggleBtn,
                activeFilterCount > 0 || filtersOpen
                  ? styles.filterToggleBtnActive
                  : null,
                pressed ? styles.pressScaleDown : null,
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

          {explorationError ? (
            <View style={{ marginBottom: 12, gap: 10 }}>
              <Note tone="danger" title="Error al cargar alojamientos">
                {explorationError}
              </Note>
              <Button
                variant="secondary"
                size="sm"
                full={false}
                onPress={() => void handleRefreshExploration()}
              >
                Reintentar
              </Button>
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

          {!explorationError &&
          displayedListings.length === 0 &&
          aiResults === null &&
          !myMapPin &&
          !isLoadingExploration ? (
            <View style={styles.emptyCard}>
              <Icon name="search" size={28} color={colors.coralDark} />
              <Text style={styles.emptyTitle}>
                {activeFilterCount > 0
                  ? "Sin espacios con estos filtros"
                  : "Aún no hay espacios publicados en este campus"}
              </Text>
              <Text style={styles.emptySub}>
                {activeFilterCount > 0
                  ? "Prueba ampliando el presupuesto o la distancia para descubrir más opciones cercanas a tu campus."
                  : "Puedes cambiar de universidad o reintentar la carga para ver nuevos alojamientos."}
              </Text>
              <Button
                size="sm"
                full={false}
                onPress={
                  activeFilterCount > 0
                    ? clearFilters
                    : () => void handleRefreshExploration()
                }
              >
                {activeFilterCount > 0 ? "Limpiar filtros" : "Reintentar"}
              </Button>
            </View>
          ) : viewMode === "mapa" ? (
            <Animated.View style={{ opacity: viewModeAnim }}>
              <View>
                <CampusMap
                  university={activeUniversity.nombre}
                  height={316}
                  onMapInteract={collapseUniversityDropdown}
                  centerCoord={activeUniCoord}
                >
                  {computePinCollisionOffsets(
                    resolvedAiResults !== null
                      ? resolvedAiResults
                          .filter(
                            (item) =>
                              item.latitud !== undefined && item.longitud !== undefined
                          )
                          .map((item) => ({
                            id: item.id,
                            price: item.price,
                            latitud: item.latitud!,
                            longitud: item.longitud!,
                            distanceKm: calculateDistanceKm(
                              item.latitud!,
                              item.longitud!,
                              activeUniCoord.latitud,
                              activeUniCoord.longitud
                            ),
                          }))
                      : mapPins.length > 0
                        ? mapPins
                            .filter(
                              (pin) =>
                                activeFilterCount === 0 ||
                                filteredListings.some((item) => item.id === pin.id)
                            )
                            .map((pin) => ({
                              id: pin.id,
                              price: pin.precioMensualMxn,
                              latitud: pin.latitud,
                              longitud: pin.longitud,
                              distanceKm: calculateDistanceKm(
                                pin.latitud,
                                pin.longitud,
                                activeUniCoord.latitud,
                                activeUniCoord.longitud
                              ),
                            }))
                        : filteredListings
                            .filter(
                              (item) =>
                                item.latitud !== undefined && item.longitud !== undefined
                            )
                            .map((item) => ({
                              id: item.id,
                              price: item.price,
                              latitud: item.latitud!,
                              longitud: item.longitud!,
                              distanceKm: calculateDistanceKm(
                                item.latitud!,
                                item.longitud!,
                                activeUniCoord.latitud,
                                activeUniCoord.longitud
                              ),
                            })),
                    activeUniCoord
                  ).map((item, idx) => {
                    const isSelected = selectedPinListing?.id === item.id;
                    const distLabel = formatCompactPinDistance(item.distanceKm);
                    const pinLabel = distLabel
                      ? `$${item.price.toLocaleString("en-US")} · ${distLabel}`
                      : `$${item.price.toLocaleString("en-US")}`;
                    return (
                      <CampusMapGeoPin
                        key={item.id}
                        latitud={item.latitud}
                        longitud={item.longitud}
                        style={isSelected ? { zIndex: 20 } : undefined}
                      >
                        <AnimatedMapPin
                          isSelected={isSelected}
                          offsetX={item.offsetX}
                          offsetY={item.offsetY}
                          pinLabel={pinLabel}
                          onPress={() => void handleSelectPin(item.id, idx)}
                        />
                      </CampusMapGeoPin>
                    );
                  })}

                  {!isGuest && myMapPin ? (
                    <CampusMapGeoPin
                      latitud={myMapPin.latitud}
                      longitud={myMapPin.longitud}
                    >
                      <Pressable
                        accessibilityRole="button"
                        onPress={() =>
                          navigation.navigate("UnitPreview", { unitId: myMapPin.id })
                        }
                        style={styles.myPrivatePin}
                      >
                        <Text style={styles.myPrivatePinBadge} numberOfLines={1}>
                          {myMapPin.etiqueta}
                        </Text>
                        <Text style={styles.myPrivatePinPrice} numberOfLines={1}>
                          {`$${myMapPin.precioMensualMxn.toLocaleString("en-US")} · ${formatCompactPinDistance(
                            calculateDistanceKm(
                              myMapPin.latitud,
                              myMapPin.longitud,
                              activeUniCoord.latitud,
                              activeUniCoord.longitud
                            )
                          )}`}
                        </Text>
                      </Pressable>
                    </CampusMapGeoPin>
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
                  style={({ pressed }) => [
                    styles.locChip,
                    showMyLocation ? styles.locChipActive : null,
                    pressed ? styles.pressScaleDown : null,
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
                    Ver {displayedListings.length} en lista →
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
                <AnimatedMapPreviewCard
                  listing={selectedPinListing}
                  universitySiglas={activeUniversity.siglas}
                  isFavorite={favoriteIds.includes(selectedPinListing.id)}
                  onPress={() => handleOpenListing(selectedPinListing.id)}
                  onToggleFavorite={() =>
                    void handleToggleFavoriteAction(selectedPinListing.id)
                  }
                />
              ) : null}
            </Animated.View>
          ) : (
            <Animated.View style={{ opacity: viewModeAnim }}>
              {(resolvedAiResults ?? filteredListings).map((item, idx) => (
                <StaggeredListingCard key={item.id} index={idx}>
                  <ListingCard
                    item={item}
                    isFavorite={favoriteIds.includes(item.id)}
                    onToggleFavorite={() => handleToggleFavoriteAction(item.id)}
                    onPress={() => handleOpenListing(item.id)}
                  />
                </StaggeredListingCard>
              ))}
            </Animated.View>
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
          </View>

          {/* Segmented Control Chats | Visitas */}
          <View style={[styles.segmented, { marginBottom: 14 }]}>
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: messagesSegment === "chats" }}
              onPress={() => setMessagesSegment("chats")}
              style={[
                styles.segmentBtn,
                messagesSegment === "chats" ? styles.segmentBtnActive : null,
              ]}
            >
              <Icon
                name="chat"
                size={15}
                color={messagesSegment === "chats" ? colors.white : colors.slate600}
              />
              <Text
                style={[
                  styles.segmentText,
                  messagesSegment === "chats" ? styles.segmentTextActive : null,
                ]}
              >
                Chats ({conversations.length})
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: messagesSegment === "visitas" }}
              onPress={() => setMessagesSegment("visitas")}
              style={[
                styles.segmentBtn,
                messagesSegment === "visitas" ? styles.segmentBtnActive : null,
              ]}
            >
              <Icon
                name="calendar"
                size={15}
                color={messagesSegment === "visitas" ? colors.white : colors.slate600}
              />
              <Text
                style={[
                  styles.segmentText,
                  messagesSegment === "visitas" ? styles.segmentTextActive : null,
                ]}
              >
                Visitas ({visibleVisitRequests.length})
              </Text>
              {pendingVisitsBadgeCount > 0 ? (
                <View
                  style={{
                    minWidth: 18,
                    height: 18,
                    borderRadius: 9,
                    paddingHorizontal: 5,
                    backgroundColor:
                      messagesSegment === "visitas" ? colors.white : colors.coral,
                    alignItems: "center",
                    justifyContent: "center",
                    marginLeft: 4,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 10.5,
                      fontWeight: "800",
                      color:
                        messagesSegment === "visitas" ? colors.coralDark : colors.white,
                    }}
                  >
                    {String(pendingVisitsBadgeCount)}
                  </Text>
                </View>
              ) : null}
            </Pressable>
          </View>

          {messagesSegment === "chats" ? (
            <>
              {conversationsError ? (
                <View style={{ marginBottom: 14, gap: 10 }}>
                  <Note tone="danger" title="Error al cargar conversaciones">
                    {conversationsError}
                  </Note>
                  <Button
                    variant="secondary"
                    size="sm"
                    full={false}
                    onPress={() => void loadConversations(false)}
                  >
                    Reintentar
                  </Button>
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
                </View>
              ) : (
                <View style={styles.visitList}>
                  {conversations.map((conv) => {
                    const actDate = new Date(conv.ultimaActividad);
                    const activityLabel = Number.isNaN(actDate.getTime())
                      ? ""
                      : actDate.toLocaleDateString("es-MX", {
                          day: "2-digit",
                          month: "2-digit",
                        }) +
                        " · " +
                        actDate.toLocaleTimeString("es-MX", {
                          hour: "2-digit",
                          minute: "2-digit",
                        });
                    const unitSummary = `${conv.tipoUnidad} · ${money(
                      conv.precioMensualPorLugarMxn
                    )}/mes`;

                    return (
                      <Pressable
                        key={conv.conversacionId}
                        accessibilityRole="button"
                        onPress={() => {
                          void sessionStorage
                            .markConversationRead(
                              conv.conversacionId,
                              conv.ultimaActividad,
                              conv.ultimoMensaje,
                              userEmail
                            )
                            .then(() => {
                              void checkUnreadAlerts();
                            });
                          navigation.navigate("ChatThread", {
                            conversationId: conv.conversacionId,
                            otherName: conv.otroNombreCompleto,
                            unitTitle: unitSummary,
                            otherAccountId: conv.otroAccountId,
                            unitId: conv.unidadId,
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
            </>
          ) : (
            <>
              {isApprovedLandlord || isReviewLandlord ? (
                <View style={{ marginBottom: 14 }}>
                  <Row
                    icon="calendar"
                    title="Configurar mis horarios"
                    sub={formatVisitScheduleSummary(landlordVisitSchedule)}
                    onPress={() => navigation.navigate("VisitScheduleSettings")}
                  />
                </View>
              ) : null}

              <View style={styles.visitFilterRow}>
                {[
                  { key: "todas", label: "Todas" },
                  { key: "por_confirmar", label: "Por confirmar" },
                  { key: "proximas", label: "Próximas" },
                  { key: "pasadas", label: "Pasadas" },
                ].map((opt) => {
                  const active = visitFilter === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      accessibilityRole="button"
                      onPress={() =>
                        setVisitFilter(
                          opt.key as "todas" | "por_confirmar" | "proximas" | "pasadas"
                        )
                      }
                      style={[
                        styles.scheduleChip,
                        active ? styles.scheduleChipActive : null,
                      ]}
                    >
                      <Text
                        style={[
                          styles.scheduleChipText,
                          active ? styles.scheduleChipTextActive : null,
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {(() => {
                const filteredVisits = visibleVisitRequests.filter((v) => {
                  if (visitFilter === "todas") return true;
                  const st = v.status ?? "Pendiente";
                  const isPast = isVisitDateTimePast(v.fechaIso, v.time);
                  if (visitFilter === "pasadas") {
                    return isPast || st === "Rechazada" || st === "Cancelada";
                  }
                  if (isPast) return false;
                  if (visitFilter === "por_confirmar") return st === "Pendiente";
                  return st === "Confirmada";
                });

                if (filteredVisits.length === 0) {
                  return (
                    <View style={[styles.emptyCard, { marginTop: 8 }]}>
                      <Icon name="calendar" size={28} color={colors.coralDark} />
                      <Text style={styles.emptyTitle}>
                        {visitFilter === "todas"
                          ? "Sin visitas agendadas"
                          : visitFilter === "por_confirmar"
                            ? "Sin visitas por confirmar"
                            : visitFilter === "proximas"
                              ? "Sin visitas próximas"
                              : "Sin visitas pasadas"}
                      </Text>
                      <Text style={styles.emptySub}>
                        {isLandlordView
                          ? "Cuando un estudiante solicite una cita dentro de tus horarios habilitados, aparecerá aquí."
                          : "Agenda una visita desde el detalle de cualquier alojamiento disponible."}
                      </Text>
                    </View>
                  );
                }

                return (
                  <View style={styles.visitList}>
                    {filteredVisits.map((visit, index) => {
                      const reqKey = visit.requestId || `${visit.id}-${index}`;
                      const visitStatus = visit.status ?? "Pendiente";
                      const isVisitForMyOwnedUnit =
                        isLandlordView &&
                        ownedUnitIds !== null &&
                        ownedUnitIds.includes(visit.id);
                      const requesterNorm = (visit.requesterName ?? "").trim().toLowerCase();
                      const findMatchingConv = (list: ConversacionResumenResponse[]) =>
                        list.find(
                          (c) =>
                            c.unidadId === visit.id &&
                            (!requesterNorm ||
                              c.otroNombreCompleto
                                .trim()
                                .toLowerCase()
                                .includes(requesterNorm))
                        ) ?? list.find((c) => c.unidadId === visit.id);
                      const matchingConv = findMatchingConv(conversations);

                      const handleOpenChatWithOptionalDraft = async (
                        draftText?: string
                      ) => {
                        let resolvedConv = matchingConv;
                        if (!resolvedConv && isVisitForMyOwnedUnit) {
                          try {
                            const freshConvs = await authApi.listarConversaciones();
                            if (Array.isArray(freshConvs)) {
                              setConversations(freshConvs);
                              resolvedConv = findMatchingConv(freshConvs);
                            }
                          } catch {
                            // Ignorar error de red y usar fallback
                          }
                        }
                        if (resolvedConv) {
                          navigation.navigate("ChatThread", {
                            conversationId: resolvedConv.conversacionId,
                            otherName: resolvedConv.otroNombreCompleto,
                            unitTitle: visit.unitName,
                            otherAccountId: resolvedConv.otroAccountId,
                            unitId: resolvedConv.unidadId,
                            ...(draftText ? { initialDraft: draftText } : {}),
                          });
                          return;
                        }
                        if (!isVisitForMyOwnedUnit && UUID_REGEX.test(visit.id)) {
                          try {
                            const created = await authApi.iniciarConversacion(visit.id);
                            navigation.navigate("ChatThread", {
                              conversationId: created.conversacionId,
                              otherName: created.otroNombreCompleto || visit.landlord,
                              unitTitle: visit.unitName,
                              otherAccountId: created.otroAccountId,
                              unitId: created.unidadId,
                              ...(draftText ? { initialDraft: draftText } : {}),
                            });
                            return;
                          } catch {
                            // Fallback al detalle de la unidad si no hay conversación
                          }
                        }
                        navigation.navigate("ListingDetail", {
                          unitId: visit.id,
                          universityName: activeUniversity.nombre,
                        });
                      };

                      const openCancelModal = () => {
                        setCancelReasonPreset("Horario no disponible");
                        setCancelReasonCustom("");
                        setCancelModalVisit({
                          reqKey,
                          unitId: visit.id,
                          unitName: visit.unitName,
                          day: visit.day,
                          time: visit.time,
                          requesterName: visit.requesterName,
                          isLandlordVisit: isVisitForMyOwnedUnit,
                          matchingConv,
                        });
                      };

                      return (
                        <View key={reqKey} style={styles.visitCard}>
                          <Pressable
                            accessibilityRole="button"
                            onPress={() =>
                              navigation.navigate("ListingDetail", {
                                unitId: visit.id,
                                universityName: activeUniversity.nombre,
                              })
                            }
                          >
                            <View style={styles.visitHeader}>
                              <Tag
                                tone={
                                  visitStatus === "Confirmada"
                                    ? "mint"
                                    : visitStatus === "Rechazada" ||
                                        visitStatus === "Cancelada"
                                      ? "coral"
                                      : "gold"
                                }
                              >
                                {visitStatus === "Confirmada"
                                  ? "Confirmada"
                                  : visitStatus === "Rechazada"
                                    ? "Rechazada"
                                    : visitStatus === "Cancelada"
                                      ? "Cancelada"
                                      : "Por confirmar"}
                              </Tag>
                              <Text style={styles.visitWhen}>
                                {visit.day} · {visit.time}
                              </Text>
                            </View>
                            <Text style={styles.visitUnit}>{visit.unitName}</Text>
                            <Text style={styles.visitLandlord}>
                              {isVisitForMyOwnedUnit
                                ? `Estudiante: ${visit.requesterName || "Estudiante UniHome"}`
                                : `Arrendador: ${visit.landlord}`}
                            </Text>
                            {visit.note ? (
                              <Text style={styles.visitNote}>Nota: "{visit.note}"</Text>
                            ) : null}
                            {visit.cancelReason ? (
                              <Text style={styles.visitCancelReason}>
                                Motivo de cancelación: {visit.cancelReason}
                              </Text>
                            ) : null}
                          </Pressable>

                          <View style={styles.visitActionsRow}>
                            {visitStatus === "Cancelada" ? (
                              isVisitForMyOwnedUnit ? (
                                <View style={{ flex: 1, gap: 8 }}>
                                  <Button
                                    size="sm"
                                    onPress={() => {
                                      const availDates = buildUpcomingVisitDates(
                                        landlordVisitSchedule,
                                        7
                                      ).filter((d) => d.slots.length > 0);
                                      const firstDate = availDates[0];
                                      const firstFree = firstDate
                                        ? firstDate.slots.find(
                                            (s) =>
                                              !isVisitSlotOccupied(
                                                visit.id,
                                                firstDate.fechaIso,
                                                s
                                              )
                                          ) ?? firstDate.slots[0]
                                        : "";
                                      setProposedFechaIso(firstDate?.fechaIso ?? "");
                                      setProposedSlot(firstFree ?? "");
                                      setProposeSlotModalVisit({
                                        unitId: visit.id,
                                        unitName: visit.unitName,
                                        requesterName: visit.requesterName,
                                        matchingConv,
                                      });
                                    }}
                                    icon={<Icon name="calendar" size={14} color={colors.white} />}
                                  >
                                    Proponer horario
                                  </Button>
                                  <View style={styles.visitActionsRow}>
                                    <View style={{ flex: 1 }}>
                                      <Button
                                        size="sm"
                                        secondary
                                        onPress={() => {
                                          const targetName =
                                            visit.requesterName?.trim() || "estudiante";
                                          const reasonPart = visit.cancelReason?.trim()
                                            ? `por ${visit.cancelReason.trim()}`
                                            : "por un imprevisto";
                                          const draft = `Hola ${targetName}, ${reasonPart} necesito reagendar tu visita de ${visit.unitName} (${visit.day} · ${visit.time}). ¿Qué otro horario disponible te funciona?`;
                                          void handleOpenChatWithOptionalDraft(draft);
                                        }}
                                        icon={<Icon name="chat" size={14} color={colors.ink} />}
                                      >
                                        Enviar mensaje
                                      </Button>
                                    </View>
                                    <View style={{ flex: 1 }}>
                                      <Button
                                        size="sm"
                                        secondary
                                        onPress={() =>
                                          navigation.navigate("VisitScheduleSettings")
                                        }
                                        icon={<Icon name="sliders" size={14} color={colors.ink} />}
                                      >
                                        Mis horarios
                                      </Button>
                                    </View>
                                  </View>
                                </View>
                              ) : (
                                <>
                                  <View style={{ flex: 1 }}>
                                    <Button
                                      size="sm"
                                      onPress={() =>
                                        navigation.navigate("ScheduleVisit", {
                                          unitId: visit.id,
                                          unitName: visit.unitName,
                                          landlordName: visit.landlord,
                                          isReschedule: true,
                                        })
                                      }
                                      icon={<Icon name="calendar" size={14} color={colors.white} />}
                                    >
                                      Reagendar visita
                                    </Button>
                                  </View>
                                  <View style={{ flex: 1 }}>
                                    <Button
                                      size="sm"
                                      secondary
                                      onPress={() =>
                                        void handleOpenChatWithOptionalDraft()
                                      }
                                      icon={<Icon name="chat" size={14} color={colors.ink} />}
                                    >
                                      Mensaje al arrendador
                                    </Button>
                                  </View>
                                </>
                              )
                            ) : (
                              <>
                                {isVisitForMyOwnedUnit ? (
                                  <>
                                    {visitStatus === "Pendiente" ? (
                                      <>
                                        <View style={{ flex: 1 }}>
                                          <Button
                                            size="sm"
                                            onPress={() =>
                                              updateVisitRequestStatus(reqKey, "Confirmada")
                                            }
                                            icon={<Icon name="check" size={14} color={colors.white} />}
                                          >
                                            Confirmar
                                          </Button>
                                        </View>
                                        <View style={{ flex: 1 }}>
                                          <Button
                                            size="sm"
                                            secondary
                                            onPress={() =>
                                              updateVisitRequestStatus(reqKey, "Rechazada")
                                            }
                                          >
                                            Rechazar
                                          </Button>
                                        </View>
                                      </>
                                    ) : null}

                                    {visitStatus === "Confirmada" ? (
                                      <View style={{ flex: 1 }}>
                                        <Button
                                          size="sm"
                                          secondary
                                          onPress={openCancelModal}
                                        >
                                          Cancelar
                                        </Button>
                                      </View>
                                    ) : null}
                                  </>
                                ) : visitStatus === "Pendiente" ||
                                  visitStatus === "Confirmada" ? (
                                  <View style={{ flex: 1 }}>
                                    <Button
                                      size="sm"
                                      secondary
                                      onPress={openCancelModal}
                                    >
                                      Cancelar cita
                                    </Button>
                                  </View>
                                ) : visitStatus === "Rechazada" ? (
                                  <View style={{ flex: 1 }}>
                                    <Button
                                      size="sm"
                                      onPress={() =>
                                        navigation.navigate("ScheduleVisit", {
                                          unitId: visit.id,
                                          unitName: visit.unitName,
                                          landlordName: visit.landlord,
                                          isReschedule: true,
                                        })
                                      }
                                      icon={<Icon name="calendar" size={14} color={colors.white} />}
                                    >
                                      Reagendar visita
                                    </Button>
                                  </View>
                                ) : null}

                                <View style={{ flex: 1 }}>
                                  <Button
                                    size="sm"
                                    secondary
                                    onPress={() => void handleOpenChatWithOptionalDraft()}
                                    icon={
                                      <Icon
                                        name={matchingConv ? "chat" : "home"}
                                        size={14}
                                        color={colors.ink}
                                      />
                                    }
                                  >
                                    {matchingConv ? "Ir al chat" : "Ver espacio"}
                                  </Button>
                                </View>
                              </>
                            )}
                          </View>
                        </View>
                      );
                    })}
                  </View>
                );
              })()}
            </>
          )}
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

          {/* CTA de Arrendador (para nuevos arrendadores o verificados que deseen agregar más espacios) */}
          {canPublishNewSpace || isApprovedLandlord ? (
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                navigation.navigate(
                  termsAccepted || isApprovedLandlord ? "PublishProperty" : "PublishTerms"
                )
              }
              style={styles.publishCtaCard}
            >
              <View style={styles.publishCtaIcon}>
                <Icon name="building" size={20} color={colors.coralDark} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.publishCtaTitle}>
                  {isApprovedLandlord
                    ? "¿Tienes otro espacio? Publícalo"
                    : "¿Tienes un espacio? Publícalo"}
                </Text>
                <Text style={styles.publishCtaSub}>
                  {isApprovedLandlord
                    ? "Agrega otra propiedad o habitación desde tu cuenta verificada."
                    : "Registra tu propiedad, define renta, servicios y fotos en minutos."}
                </Text>
              </View>
              <Icon name="chevRight" size={18} color={colors.coralDark} />
            </Pressable>
          ) : null}

          <View style={[styles.menuCard, { marginBottom: 14 }]}>
            {!isAdmin && !isApprovedLandlord ? (
              <Row
                icon="school"
                title="Mi universidad"
                sub={`${activeUniversity.siglas} · ${activeUniversity.ciudad}`}
                onPress={handleStartChangeUniversity}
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

      <Modal
        visible={Boolean(cancelModalVisit)}
        transparent
        animationType="fade"
        onRequestClose={() => setCancelModalVisit(null)}
      >
        <View style={styles.cancelModalBackdrop}>
          <View style={styles.cancelModalCard}>
            <Text style={styles.cancelModalTitle}>Cancelar visita</Text>
            <Text style={styles.cancelModalSub}>
              {cancelModalVisit?.unitName} · Indica un motivo breve para mantener una buena comunicación.
            </Text>
            <Choice
              options={["Horario no disponible", "Espacio ya ocupado", "Otro"]}
              value={cancelReasonPreset}
              onChange={(opt) =>
                setCancelReasonPreset(
                  opt as "Horario no disponible" | "Espacio ya ocupado" | "Otro"
                )
              }
            />
            {cancelReasonPreset === "Otro" ? (
              <TextInput
                value={cancelReasonCustom}
                onChangeText={(val) => setCancelReasonCustom(val.slice(0, 120))}
                placeholder="Escribe un motivo breve (opcional)..."
                placeholderTextColor={colors.slate400}
                style={inputStyle(false)}
                accessibilityLabel="Motivo de cancelación"
              />
            ) : null}
            {cancelModalVisit?.isLandlordVisit ? (
              <Button
                size="sm"
                onPress={async () => {
                  if (!cancelModalVisit) return;
                  const finalReason =
                    cancelReasonPreset === "Otro"
                      ? cancelReasonCustom.trim() || "Otro motivo"
                      : cancelReasonPreset;
                  updateVisitRequestStatus(
                    cancelModalVisit.reqKey,
                    "Cancelada",
                    finalReason
                  );
                  const targetName =
                    cancelModalVisit.requesterName?.trim() || "estudiante";
                  const draft = `Hola ${targetName}, por ${finalReason} necesito reagendar tu visita de ${cancelModalVisit.unitName} (${cancelModalVisit.day} · ${cancelModalVisit.time}). ¿Qué otro horario disponible te funciona?`;
                  let conv = cancelModalVisit.matchingConv;
                  if (!conv) {
                    try {
                      const fresh = await authApi.listarConversaciones();
                      if (Array.isArray(fresh)) {
                        setConversations(fresh);
                        const reqNorm = targetName.toLowerCase();
                        conv =
                          fresh.find(
                            (c) =>
                              c.unidadId === cancelModalVisit.unitId &&
                              c.otroNombreCompleto.trim().toLowerCase().includes(reqNorm)
                          ) ?? fresh.find((c) => c.unidadId === cancelModalVisit.unitId);
                      }
                    } catch {
                      // Sin conversación disponible
                    }
                  }
                  const unitIdForFallback = cancelModalVisit.unitId;
                  const unitTitleForChat = cancelModalVisit.unitName;
                  setCancelModalVisit(null);
                  if (conv) {
                    navigation.navigate("ChatThread", {
                      conversationId: conv.conversacionId,
                      otherName: conv.otroNombreCompleto,
                      unitTitle: unitTitleForChat,
                      otherAccountId: conv.otroAccountId,
                      unitId: conv.unidadId,
                      initialDraft: draft,
                    });
                  } else if (unitIdForFallback) {
                    navigation.navigate("ListingDetail", {
                      unitId: unitIdForFallback,
                      universityName: activeUniversity.nombre,
                    });
                  }
                }}
                icon={<Icon name="chat" size={14} color={colors.white} />}
              >
                Cancelar y avisar por chat
              </Button>
            ) : null}
            <View style={styles.visitActionsRow}>
              <View style={{ flex: 1 }}>
                <Button
                  size="sm"
                  secondary
                  onPress={() => setCancelModalVisit(null)}
                >
                  Volver
                </Button>
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  size="sm"
                  secondary={Boolean(cancelModalVisit?.isLandlordVisit)}
                  onPress={() => {
                    if (!cancelModalVisit) return;
                    const finalReason =
                      cancelReasonPreset === "Otro"
                        ? cancelReasonCustom.trim() || "Otro motivo"
                        : cancelReasonPreset;
                    updateVisitRequestStatus(
                      cancelModalVisit.reqKey,
                      "Cancelada",
                      finalReason
                    );
                    setCancelModalVisit(null);
                  }}
                >
                  Confirmar cancelación
                </Button>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={Boolean(proposeSlotModalVisit)}
        transparent
        animationType="fade"
        onRequestClose={() => setProposeSlotModalVisit(null)}
      >
        <View style={styles.cancelModalBackdrop}>
          <View style={styles.cancelModalCard}>
            <Text style={styles.cancelModalTitle}>Proponer nuevo horario</Text>
            <Text style={styles.cancelModalSub}>
              {proposeSlotModalVisit?.unitName} · Elige uno de tus días y horas disponibles para sugerirlo por chat al estudiante.
            </Text>
            {(() => {
              const availDates = buildUpcomingVisitDates(landlordVisitSchedule, 7).filter(
                (d) => d.slots.length > 0
              );
              if (availDates.length === 0) {
                return (
                  <Note tone="coral">
                    No tienes horarios activos configurados. Activa al menos un día y horario en Mis horarios.
                  </Note>
                );
              }
              const activeDate =
                availDates.find((d) => d.fechaIso === proposedFechaIso) ?? availDates[0];
              const freeSlots = activeDate.slots.filter(
                (s) =>
                  !proposeSlotModalVisit ||
                  !isVisitSlotOccupied(proposeSlotModalVisit.unitId, activeDate.fechaIso, s)
              );
              const activeSlot = freeSlots.includes(proposedSlot)
                ? proposedSlot
                : freeSlots[0] ?? "";
              return (
                <View style={{ gap: 10 }}>
                  <Text style={styles.scheduleLabel}>Día disponible</Text>
                  <View style={styles.scheduleChipWrap}>
                    {availDates.map((d) => {
                      const active = d.fechaIso === activeDate.fechaIso;
                      return (
                        <Pressable
                          key={d.fechaIso}
                          accessibilityRole="button"
                          onPress={() => {
                            setProposedFechaIso(d.fechaIso);
                            const nextFree = d.slots.find(
                              (s) =>
                                !proposeSlotModalVisit ||
                                !isVisitSlotOccupied(
                                  proposeSlotModalVisit.unitId,
                                  d.fechaIso,
                                  s
                                )
                            );
                            setProposedSlot(nextFree ?? "");
                          }}
                          style={[
                            styles.scheduleChip,
                            active ? styles.scheduleChipActive : null,
                          ]}
                        >
                          <Text
                            style={[
                              styles.scheduleChipText,
                              active ? styles.scheduleChipTextActive : null,
                            ]}
                          >
                            {d.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <Text style={styles.scheduleLabel}>Hora disponible</Text>
                  {freeSlots.length === 0 ? (
                    <Note tone="gold">
                      Todos tus horarios de ese día ya tienen una cita activa. Elige otro día.
                    </Note>
                  ) : (
                    <View style={styles.scheduleChipWrap}>
                      {freeSlots.map((s) => {
                        const active = s === activeSlot;
                        return (
                          <Pressable
                            key={s}
                            accessibilityRole="button"
                            onPress={() => setProposedSlot(s)}
                            style={[
                              styles.scheduleChip,
                              active ? styles.scheduleChipActive : null,
                            ]}
                          >
                            <Text
                              style={[
                                styles.scheduleChipText,
                                active ? styles.scheduleChipTextActive : null,
                              ]}
                            >
                              {s}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  )}

                  <View style={styles.visitActionsRow}>
                    <View style={{ flex: 1 }}>
                      <Button
                        size="sm"
                        secondary
                        onPress={() => setProposeSlotModalVisit(null)}
                      >
                        Volver
                      </Button>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Button
                        size="sm"
                        disabled={!activeSlot}
                        onPress={async () => {
                          if (!proposeSlotModalVisit || !activeSlot) return;
                          const targetName =
                            proposeSlotModalVisit.requesterName?.trim() || "estudiante";
                          const draft = `Hola ${targetName}, tuve que cancelar tu visita de ${proposeSlotModalVisit.unitName}. ¿Te funciona reagendar para el ${activeDate.label} a las ${activeSlot}?`;
                          let conv = proposeSlotModalVisit.matchingConv;
                          if (!conv) {
                            try {
                              const fresh = await authApi.listarConversaciones();
                              if (Array.isArray(fresh)) {
                                setConversations(fresh);
                                const reqNorm = targetName.toLowerCase();
                                conv =
                                  fresh.find(
                                    (c) =>
                                      c.unidadId === proposeSlotModalVisit.unitId &&
                                      c.otroNombreCompleto
                                        .trim()
                                        .toLowerCase()
                                        .includes(reqNorm)
                                  ) ??
                                  fresh.find(
                                    (c) => c.unidadId === proposeSlotModalVisit.unitId
                                  );
                              }
                            } catch {
                              // Sin conversación disponible
                            }
                          }
                          const fallbackUnitId = proposeSlotModalVisit.unitId;
                          const unitTitle = proposeSlotModalVisit.unitName;
                          setProposeSlotModalVisit(null);
                          if (conv) {
                            navigation.navigate("ChatThread", {
                              conversationId: conv.conversacionId,
                              otherName: conv.otroNombreCompleto,
                              unitTitle,
                              otherAccountId: conv.otroAccountId,
                              unitId: conv.unidadId,
                              initialDraft: draft,
                            });
                          } else {
                            navigation.navigate("ListingDetail", {
                              unitId: fallbackUnitId,
                              universityName: activeUniversity.nombre,
                            });
                          }
                        }}
                        icon={<Icon name="chat" size={14} color={colors.white} />}
                      >
                        Enviar propuesta
                      </Button>
                    </View>
                  </View>
                </View>
              );
            })()}
          </View>
        </View>
      </Modal>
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
type VisitScheduleSettingsProps = NativeStackScreenProps<
  RootStackParamList,
  "VisitScheduleSettings"
>;

/**
 * Pantalla secundaria "Configurar mis horarios" (sin tabBar, PageHeader estándar).
 * Disponibilidad semanal recurrente (Lun–Dom) + bloques discretos en Mañana (09:00–12:00) y Tarde (12:00–19:00).
 */
export const VisitScheduleSettingsScreen: React.FC<VisitScheduleSettingsProps> = ({
  navigation,
}) => {
  const { landlordVisitSchedule, setLandlordVisitSchedule } = useAppData();
  const [selectedDay, setSelectedDay] = useState<WeekdayCode>(
    landlordVisitSchedule.days[0] ?? "Lun"
  );
  const [appliedNotice, setAppliedNotice] = useState<string | null>(null);

  const daySlots = getSlotsForWeekday(landlordVisitSchedule, selectedDay);
  const isSelectedDayActive = landlordVisitSchedule.days.includes(selectedDay);

  const toggleDayActive = (day: WeekdayCode) => {
    setAppliedNotice(null);
    setLandlordVisitSchedule((prev) => {
      const baseMap =
        prev.slotsByDay && typeof prev.slotsByDay === "object"
          ? { ...prev.slotsByDay }
          : buildSlotsByDayFromLegacy(prev.days, prev.slots);
      const isCurrentlyActive = prev.days.includes(day);
      const nextDays = isCurrentlyActive
        ? prev.days.filter((d) => d !== day)
        : [...prev.days, day];
      if (!isCurrentlyActive && (!baseMap[day] || baseMap[day]!.length === 0)) {
        baseMap[day] = prev.slots.length > 0 ? [...prev.slots] : ["10:00", "11:00"];
      } else if (isCurrentlyActive) {
        baseMap[day] = [];
      }
      const unionSlots = Array.from(
        new Set(nextDays.flatMap((d) => baseMap[d] ?? []))
      );
      return {
        days: nextDays,
        slots: unionSlots,
        slotsByDay: baseMap,
      };
    });
  };

  const toggleSlotForSelectedDay = (slot: string) => {
    setAppliedNotice(null);
    setLandlordVisitSchedule((prev) => {
      const baseMap =
        prev.slotsByDay && typeof prev.slotsByDay === "object"
          ? { ...prev.slotsByDay }
          : buildSlotsByDayFromLegacy(prev.days, prev.slots);
      const currentForDay = baseMap[selectedDay] ?? [];
      const nextForDay = currentForDay.includes(slot)
        ? currentForDay.filter((s) => s !== slot)
        : [...currentForDay, slot];
      baseMap[selectedDay] = nextForDay;
      const nextDays =
        nextForDay.length > 0
          ? Array.from(new Set([...prev.days, selectedDay]))
          : prev.days.filter((d) => d !== selectedDay);
      const unionSlots = Array.from(
        new Set(nextDays.flatMap((d) => baseMap[d] ?? []))
      );
      return {
        days: nextDays,
        slots: unionSlots,
        slotsByDay: baseMap,
      };
    });
  };

  const applySelectedDayToAllActive = () => {
    setLandlordVisitSchedule((prev) => {
      const baseMap =
        prev.slotsByDay && typeof prev.slotsByDay === "object"
          ? { ...prev.slotsByDay }
          : buildSlotsByDayFromLegacy(prev.days, prev.slots);
      const template = [...(baseMap[selectedDay] ?? [])];
      const nextDays =
        template.length > 0
          ? Array.from(new Set([...prev.days, selectedDay]))
          : prev.days;
      for (const d of nextDays) {
        baseMap[d] = [...template];
      }
      return {
        days: nextDays,
        slots: template,
        slotsByDay: baseMap,
      };
    });
    setAppliedNotice(
      `Horario de ${selectedDay} aplicado a todos los días activos.`
    );
  };

  return (
    <View style={styles.screen}>
      <PageHeader
        title="Configurar mis horarios"
        subtitle="Define horarios independientes por día de la semana."
        onBack={() => navigation.goBack()}
      />
      <ScrollView style={styles.flex} contentContainerStyle={styles.body}>
        <View style={{ marginBottom: 14 }}>
          <Note tone="mint" title="Disponibilidad por día">
            Selecciona un día para personalizar sus horas disponibles. Los estudiantes solo verán los turnos activos de cada fecha.
          </Note>
        </View>

        <View style={styles.scheduleEditorCard}>
          <Text style={styles.scheduleLabel}>Selecciona un día</Text>
          <View style={styles.scheduleChipWrap}>
            {VISIT_WEEKDAYS.map((day) => {
              const isSelected = selectedDay === day;
              const count = getSlotsForWeekday(landlordVisitSchedule, day).length;
              const dayActive = landlordVisitSchedule.days.includes(day) && count > 0;
              return (
                <Pressable
                  key={day}
                  accessibilityRole="button"
                  accessibilityLabel={`Configurar ${day}`}
                  onPress={() => {
                    setSelectedDay(day);
                    setAppliedNotice(null);
                  }}
                  style={[
                    styles.scheduleChip,
                    isSelected ? styles.scheduleChipActive : null,
                  ]}
                >
                  <Text
                    style={[
                      styles.scheduleChipText,
                      isSelected ? styles.scheduleChipTextActive : null,
                    ]}
                  >
                    {dayActive ? `${day} (${count})` : `${day} · Off`}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View
            style={{
              marginTop: 14,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <Text style={styles.scheduleLabel}>
              Horario para {selectedDay}
            </Text>
            <Button
              size="sm"
              full={false}
              secondary={!isSelectedDayActive}
              onPress={() => toggleDayActive(selectedDay)}
            >
              {isSelectedDayActive ? "Día activo" : "Activar día"}
            </Button>
          </View>

          <Text style={[styles.scheduleLabel, { marginTop: 14 }]}>
            Mañana (09:00–12:00)
          </Text>
          <View style={styles.scheduleChipWrap}>
            {VISIT_MORNING_SLOTS.map((slot) => {
              const active = daySlots.includes(slot);
              return (
                <Pressable
                  key={slot}
                  accessibilityRole="button"
                  onPress={() => toggleSlotForSelectedDay(slot)}
                  style={[
                    styles.scheduleChip,
                    active ? styles.scheduleChipActive : null,
                  ]}
                >
                  <Text
                    style={[
                      styles.scheduleChipText,
                      active ? styles.scheduleChipTextActive : null,
                    ]}
                  >
                    {slot}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.scheduleLabel, { marginTop: 16 }]}>
            Tarde (12:00–19:00)
          </Text>
          <View style={styles.scheduleChipWrap}>
            {VISIT_AFTERNOON_SLOTS.map((slot) => {
              const active = daySlots.includes(slot);
              return (
                <Pressable
                  key={slot}
                  accessibilityRole="button"
                  onPress={() => toggleSlotForSelectedDay(slot)}
                  style={[
                    styles.scheduleChip,
                    active ? styles.scheduleChipActive : null,
                  ]}
                >
                  <Text
                    style={[
                      styles.scheduleChipText,
                      active ? styles.scheduleChipTextActive : null,
                    ]}
                  >
                    {slot}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={{ marginTop: 16 }}>
            <Button
              size="sm"
              secondary
              onPress={applySelectedDayToAllActive}
              icon={<Icon name="check" size={14} color={colors.ink} />}
            >
              Aplicar este horario a todos los días activos
            </Button>
          </View>

          {appliedNotice ? (
            <View style={{ marginTop: 10 }}>
              <Note tone="mint">{appliedNotice}</Note>
            </View>
          ) : null}
        </View>

        <View style={{ marginTop: 18 }}>
          <Button
            onPress={() => navigation.goBack()}
            icon={<Icon name="check" size={16} color={colors.white} />}
          >
            Guardar horarios
          </Button>
        </View>
      </ScrollView>
    </View>
  );
};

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
    paddingVertical: 8,
    paddingHorizontal: 10,
    gap: 4,
  },
  tabItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 5,
    borderRadius: 12,
    gap: 3,
  },
  tabItemActive: {
    backgroundColor: colors.coralSoft,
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
  compactTopTitle: {
    flex: 1,
    fontSize: 19,
    fontWeight: "800",
    color: colors.ink,
    marginRight: 12,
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
  restorePrevUniBtn: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: "#fff7df",
  },
  restorePrevUniBtnText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.ink,
  },
  searchWrapAiActive: {
    borderColor: colors.mint,
    backgroundColor: colors.mintSoft,
  },
  uniAiToggleChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.mint,
    backgroundColor: colors.mintSoft,
  },
  uniAiToggleChipActive: {
    backgroundColor: colors.mintDark,
    borderColor: colors.mintDark,
  },
  uniAiToggleChipText: {
    fontSize: 11.5,
    fontWeight: "800",
    color: colors.mintDark,
  },
  uniAiToggleChipTextActive: {
    color: colors.white,
  },
  uniAiSearchBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: colors.mintDark,
    alignItems: "center",
    justifyContent: "center",
  },
  uniAiSearchBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.white,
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
    marginLeft: -44,
    marginTop: -14,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.coralDark,
    backgroundColor: colors.white,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 4,
    elevation: 3,
    zIndex: 5,
  },
  pricePinActive: {
    backgroundColor: colors.coralDark,
    borderColor: colors.white,
    elevation: 6,
    zIndex: 20,
  },
  pricePinText: {
    fontSize: 10.5,
    fontWeight: "800",
    color: colors.ink,
  },
  pricePinTextActive: {
    color: colors.white,
  },
  pressScaleDown: {
    transform: [{ scale: 0.97 }],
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
  visitCancelReason: {
    fontSize: 12.5,
    color: colors.coralDark,
    marginTop: 4,
    fontWeight: "600",
  },
  globalTopBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: colors.paper,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  globalTopLogo: {
    width: 112,
    height: 30,
  },
  cancelModalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "center",
    padding: 20,
  },
  cancelModalCard: {
    backgroundColor: colors.paper,
    borderRadius: 20,
    padding: 18,
    gap: 12,
    borderWidth: 1,
    borderColor: colors.line,
  },
  cancelModalTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: colors.ink,
    fontFamily: fonts.display,
  },
  cancelModalSub: {
    fontSize: 13,
    color: colors.slate600,
    lineHeight: 18,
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
    width: 32,
    height: 3.5,
    borderRadius: 999,
    backgroundColor: "transparent",
    marginBottom: 3,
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
  scheduleSectionWrap: {
    marginTop: 14,
  },
  scheduleToggleBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.soft,
  },
  scheduleToggleTitle: {
    fontSize: 13.5,
    fontWeight: "700",
    color: colors.ink,
  },
  scheduleToggleSub: {
    fontSize: 11.5,
    color: colors.slate600,
    marginTop: 2,
  },
  scheduleEditorCard: {
    marginTop: 8,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
  },
  scheduleLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.slate700,
    marginBottom: 8,
  },
  scheduleChipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  scheduleChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.soft,
  },
  scheduleChipActive: {
    borderColor: colors.coralDark,
    backgroundColor: colors.coralSoft,
  },
  scheduleChipText: {
    fontSize: 11.5,
    fontWeight: "600",
    color: colors.slate700,
  },
  scheduleChipTextActive: {
    color: colors.coralDark,
    fontWeight: "700",
  },
  visitActionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  visitFilterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 14,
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
  changeCampusBtn: {
    backgroundColor: colors.goldSoft,
    borderColor: "#f0d386",
  },
  changeCampusBtnText: {
    color: colors.goldDark,
    fontWeight: "700",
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
    borderColor: colors.line,
    backgroundColor: colors.white,
    padding: 12,
    gap: 8,
  },
  aiSearchCardActive: {
    borderColor: colors.mint,
    backgroundColor: colors.mintSoft,
  },
  aiSearchHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  aiHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  aiSearchLabel: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.mintDark,
  },
  aiSearchLabelIdle: {
    color: colors.inkSoft,
  },
  aiBadgePill: {
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
    backgroundColor: colors.slate100,
  },
  aiBadgePillActive: {
    backgroundColor: colors.mintDark,
  },
  aiBadgeText: {
    fontSize: 10.5,
    fontWeight: "800",
    color: colors.mintDark,
  },
  aiBadgeTextActive: {
    color: colors.white,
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

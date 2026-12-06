import React, { useEffect, useState } from "react";
import {
  Dimensions,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { ListingCard } from "../components/ListingCard";
import {
  Button,
  Field,
  Icon,
  inputStyle,
  Note,
  PageHeader,
  Tag,
} from "../components/ui";
import { useAppData } from "../context/AppDataContext";
import {
  buildUpcomingVisitDates,
  isVisitDateTimePast,
  VISIT_AFTERNOON_SLOTS,
  VISIT_MORNING_SLOTS,
  type WeekdayCode,
} from "../utils/visitSchedule";
import { useAuth } from "../context/AuthContext";
import {
  formatDateEs,
  getListingImageSource,
  initialsOf,
  kmText,
  type ListingItem,
  mapFichaResponseToListing,
  money,
  ratingOf,
  resolveUniversityCoords,
} from "../data/listingsCatalog";
import { ApiError, authApi } from "../services/authApi";
import { isAdminToken, sessionStorage } from "../services/sessionStorage";
import { colors } from "../theme/tokens";
import { RootStackParamList } from "../../App";

type UpcomingVisitDate = ReturnType<typeof buildUpcomingVisitDates>[number];

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DETAIL_TABS = ["Espacio", "Servicios", "Zona y reglas", "Opiniones"] as const;
type DetailTab = (typeof DETAIL_TABS)[number];

/**
 * Pantalla de Detalle de Alojamiento ("/alojamiento" en Figma/src/App.tsx líneas 2094-2358).
 * Conectada a EP-M04-04 (GET /api/v1/unidades/{unitId}/ficha) y EP-M07-01/02 (Favoritos).
 */
type ListingDetailProps = NativeStackScreenProps<RootStackParamList, "ListingDetail">;

export const ListingDetailScreen: React.FC<ListingDetailProps> = ({ navigation, route }) => {
  const { unitId, universityName, initialNotice } = route.params;
  const { selectedUniversity, userEmail } = useAuth();
  const {
    listings,
    favoriteIds,
    toggleFavorite,
    visitRequests,
    profile,
    myMapPin,
  } = useAppData();

  const fallbackListing =
    listings.find((item) => item.id === unitId) ?? listings[0];
  const [serverListing, setServerListing] = useState<ListingItem | null>(null);
  const [unavailable404, setUnavailable404] = useState(false);
  const [activeTab, setActiveTab] = useState<DetailTab>("Espacio");
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [notice, setNotice] = useState<string | null>(initialNotice ?? null);
  const [startingChat, setStartingChat] = useState(false);
  const [isOwnUnit, setIsOwnUnit] = useState(() => myMapPin?.id === unitId);
  const [chatNotice, setChatNotice] = useState<{
    tone: "gold" | "danger";
    text: string;
  } | null>(null);

  useEffect(() => {
    const isLandlordAccount =
      profile?.etiquetaCuenta === "ConEspaciosPublicados" ||
      profile?.etiquetaCuenta === "PublicacionEnRevision" ||
      profile?.estadoPrimeraPublicacion === "Aprobada" ||
      profile?.estadoPrimeraPublicacion === "EnRevision";
    if (
      !isLandlordAccount ||
      !UUID_REGEX.test(unitId) ||
      typeof authApi.listarMisPropiedades !== "function"
    ) {
      return;
    }
    let active = true;
    Promise.resolve(authApi.listarMisPropiedades())
      .then((propsList) => {
        if (!active || !Array.isArray(propsList)) return;
        const owns = propsList.some((p) =>
          p.habitaciones.some((h) => h.id === unitId)
        );
        if (owns) {
          setIsOwnUnit(true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [profile?.estadoPrimeraPublicacion, profile?.etiquetaCuenta, unitId]);

  useEffect(() => {
    let active = true;
    const loadDetail = async () => {
      if (!UUID_REGEX.test(unitId)) {
        return;
      }
      try {
        const ficha = await authApi.obtenerFichaUnidad(unitId);
        if (active) {
          const campusRef = resolveUniversityCoords(
            universityName || selectedUniversity?.nombre || "UTTT",
            selectedUniversity?.id
          );
          setUnavailable404(false);
          setServerListing(
            mapFichaResponseToListing(ficha, fallbackListing, campusRef)
          );
        }
      } catch (err) {
        if (active && err instanceof ApiError && err.status === 404) {
          setUnavailable404(true);
        }
      }
    };
    void loadDetail();
    return () => {
      active = false;
    };
  }, [
    fallbackListing,
    selectedUniversity?.id,
    selectedUniversity?.nombre,
    unitId,
    universityName,
  ]);

  if (unavailable404) {
    const isSavedFav = favoriteIds.includes(unitId);
    return (
      <View style={styles.screen}>
        <PageHeader
          title="Alojamiento"
          subtitle="Publicación no disponible"
          onBack={() => navigation.goBack()}
        />
        <View style={[styles.scrollBody, { gap: 12 }]}>
          <Note tone="gold" title="Esta publicación ya no está disponible">
            El espacio fue retirado o la cuenta del propietario dejó de estar activa.
          </Note>
          {isSavedFav ? (
            <Button
              onPress={async () => {
                await toggleFavorite(unitId);
                navigation.goBack();
              }}
              icon={<Icon name="trash" size={16} color={colors.white} />}
            >
              Quitar de favoritos
            </Button>
          ) : null}
          <Button secondary onPress={() => navigation.goBack()}>
            Volver
          </Button>
        </View>
      </View>
    );
  }

  const listing = serverListing ?? fallbackListing;
  const isUnitRented = listing.status === "Ocupada";
  const effectiveStatus = isUnitRented ? "Ocupada" : listing.status;
  const isFav = favoriteIds.includes(listing.id);
  const uniLabel =
    universityName ||
    selectedUniversity?.siglas ||
    "tu universidad";
  const normalizedUserEmail = (userEmail ?? "").trim().toLowerCase();
  const matchingVisits = visitRequests.filter(
    (v) =>
      v.id === listing.id &&
      Boolean(v.requesterEmail) &&
      Boolean(normalizedUserEmail) &&
      v.requesterEmail!.trim().toLowerCase() === normalizedUserEmail
  );
  const latestVisit = matchingVisits.at(-1);
  const gallery = listing.gallery.length > 0 ? listing.gallery : [listing.photo];
  const slideWidth = Math.max(260, Dimensions.get("window").width - 44);

  const handleGalleryScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetX = event.nativeEvent.contentOffset.x;
    const idx = Math.round(offsetX / slideWidth);
    setGalleryIndex(Math.min(Math.max(idx, 0), gallery.length - 1));
  };

  const handleToggleFav = async () => {
    const res = await toggleFavorite(listing.id);
    setNotice(res.notice);
  };

  const handleStartChat = async () => {
    if (startingChat) {
      return;
    }
    setChatNotice(null);
    if (!UUID_REGEX.test(listing.id)) {
      setChatNotice({
        tone: "gold",
        text: "Este es un espacio de ejemplo. El chat directo está disponible en alojamientos reales publicados en UniHome.",
      });
      return;
    }
    setStartingChat(true);
    try {
      const conv = await authApi.iniciarConversacion(listing.id);
      void sessionStorage.markConversationRead(conv.conversacionId, conv.creadaEn);
      navigation.navigate("ChatThread", {
        conversationId: conv.conversacionId,
        otherName: conv.otroNombreCompleto || listing.landlord,
        unitTitle: listing.name,
        otherAccountId: conv.otroAccountId,
        unitId: conv.unidadId,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setChatNotice({
          tone: err.status === 403 || err.status === 404 ? "gold" : "danger",
          text:
            err.detail ||
            err.message ||
            "No pudimos iniciar la conversación con el arrendador.",
        });
      } else {
        setChatNotice({
          tone: "danger",
          text: "No pudimos iniciar el chat en este momento. Inténtalo de nuevo.",
        });
      }
    } finally {
      setStartingChat(false);
    }
  };

  const includedServices = listing.services.filter((s) => s.included);
  const extraServices = listing.services.filter((s) => !s.included);
  const avgRating = ratingOf(listing.reviews);

  return (
    <View style={styles.screen}>
      <PageHeader
        title="Alojamiento"
        subtitle={listing.name}
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.scrollBody}
        showsVerticalScrollIndicator={false}
      >
        {notice ? (
          <View style={styles.mb12}>
            <Note tone="mint">{notice}</Note>
          </View>
        ) : null}

        {/* Galería horizontal con paginación */}
        <View style={styles.galleryContainer}>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={handleGalleryScroll}
          >
            {gallery.map((photo, idx) => (
              <Image
                key={`${listing.id}-photo-${idx}`}
                source={getListingImageSource(photo)}
                style={[styles.galleryPhoto, { width: slideWidth }]}
                resizeMode="cover"
                accessibilityLabel={`${listing.name}, foto ${idx + 1}`}
              />
            ))}
          </ScrollView>
          <View style={styles.photoCounter}>
            <Text style={styles.photoCounterText}>
              Foto {galleryIndex + 1} de {gallery.length}
            </Text>
          </View>
        </View>

        {gallery.length > 1 ? (
          <View style={styles.dotsRow}>
            {gallery.map((_, idx) => (
              <View
                key={`dot-${idx}`}
                style={[
                  styles.dot,
                  galleryIndex === idx ? styles.dotActive : styles.dotInactive,
                ]}
              />
            ))}
          </View>
        ) : null}

        {/* Precio y distancia */}
        <View style={styles.priceBlock}>
          <View style={styles.priceHeaderRow}>
            <View style={styles.priceInline}>
              <Text style={styles.priceBig}>{money(listing.price)}</Text>
              <Text style={styles.priceMonth}> / mes</Text>
            </View>
            <Tag
              tone={
                isUnitRented
                  ? "coral"
                  : effectiveStatus === "En revisión"
                    ? "gold"
                    : "mint"
              }
            >
              {effectiveStatus}
            </Tag>
          </View>
          <Text style={styles.distanceSub}>
            {kmText(listing.km)} de {uniLabel} · {listing.distance}
          </Text>
        </View>

        {/* Resumen de condiciones (cuadrícula 2x2 #f6faf9) */}
        <View style={styles.summaryGrid}>
          <View style={styles.summaryCell}>
            <Text style={styles.summaryLabel}>Disponible desde</Text>
            <Text style={styles.summaryValue}>{formatDateEs(listing.availableFrom)}</Text>
          </View>
          <View style={styles.summaryCell}>
            <Text style={styles.summaryLabel}>Depósito</Text>
            <Text style={styles.summaryValue}>
              {listing.deposit > 0 ? money(listing.deposit) : "Sin depósito"}
            </Text>
          </View>
          <View style={styles.summaryCell}>
            <Text style={styles.summaryLabel}>Plazo mínimo</Text>
            <Text style={styles.summaryValue}>{listing.minTerm}</Text>
          </View>
          <View style={styles.summaryCell}>
            <Text style={styles.summaryLabel}>Contrato</Text>
            <Text style={styles.summaryValue}>{listing.contract}</Text>
          </View>
        </View>

        {/* Estado de visita solicitada (solo visible para estudiantes interesados) */}
        {latestVisit && !isOwnUnit ? (
          <View style={styles.mb12}>
            <Note
              tone={
                latestVisit.status === "Confirmada"
                  ? "mint"
                  : latestVisit.status === "Rechazada" ||
                      latestVisit.status === "Cancelada"
                    ? "coral"
                    : "gold"
              }
              title={
                latestVisit.status === "Confirmada"
                  ? "Visita confirmada"
                  : latestVisit.status === "Rechazada"
                    ? "Horario no disponible"
                    : latestVisit.status === "Cancelada"
                      ? "Visita cancelada"
                      : "Visita solicitada"
              }
            >
              {latestVisit.day} · {latestVisit.time}.{" "}
              {latestVisit.status === "Confirmada"
                ? `${listing.landlord} confirmó tu cita.`
                : latestVisit.status === "Rechazada"
                  ? `${listing.landlord} indicó que ese horario no está disponible.`
                  : latestVisit.status === "Cancelada"
                    ? `${latestVisit.cancelReason ? `Motivo: ${latestVisit.cancelReason}. ` : ""}Puedes reagendar otro horario en Mensajes → Visitas.`
                    : `${listing.landlord} te confirmará la cita.`}
            </Note>
          </View>
        ) : null}

        {/* Tarjeta del arrendador verificado */}
        <View style={styles.landlordBox}>
          <View style={styles.avatarPill}>
            <Text style={styles.avatarInitials}>{initialsOf(listing.landlord)}</Text>
          </View>
          <Text style={styles.landlordTitle}>{listing.landlord}</Text>
          {listing.verifiedLandlord ? (
            <Tag tone="mint" icon={<Icon name="shield" size={12} color={colors.mintDark} />}>
              Arrendador verificado
            </Tag>
          ) : null}
        </View>

        {/* Barra de 4 pestañas */}
        <View style={styles.tabBar}>
          {DETAIL_TABS.map((tab) => {
            const active = activeTab === tab;
            return (
              <Pressable
                key={tab}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setActiveTab(tab)}
                style={[styles.tabPill, active ? styles.tabPillActive : null]}
              >
                <Text style={[styles.tabText, active ? styles.tabTextActive : null]}>
                  {tab}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Contenido según pestaña */}
        {activeTab === "Espacio" ? (
          <View style={styles.panelCard}>
            <Text style={styles.panelTitle}>Tu espacio</Text>
            <View style={styles.spaceGrid}>
              <View style={styles.spaceCell}>
                <Text style={styles.summaryLabel}>Ocupación</Text>
                <Text style={styles.summaryValue}>{listing.type}</Text>
                <Text style={styles.cellHint}>{listing.places}</Text>
              </View>
              <View style={styles.spaceCell}>
                <Text style={styles.summaryLabel}>Para quién</Text>
                <Text style={styles.summaryValue}>{listing.gender}</Text>
                <Text style={styles.cellHint}>{listing.property}</Text>
              </View>
              <View style={styles.spaceCell}>
                <Text style={styles.summaryLabel}>Baño y tamaño</Text>
                <Text style={styles.summaryValue}>
                  {listing.bath} · {listing.size}
                </Text>
                <Text style={styles.cellHint}>Tamaño aproximado</Text>
              </View>
            </View>

            <View style={styles.panelDivider}>
              <Text style={styles.subHeading}>Mobiliario · {listing.furniture}</Text>
              <Text style={styles.bodyCopy}>{listing.items}.</Text>
            </View>
          </View>
        ) : null}

        {activeTab === "Servicios" ? (
          <View style={styles.panelCard}>
            <Text style={styles.panelTitle}>Servicios de tu alojamiento</Text>
            <View style={styles.mb12}>
              <Tag tone="mint">Incluidos en la renta</Tag>
              <Text style={styles.servicesText}>
                {includedServices.length > 0
                  ? includedServices.map((s) => s.name).join(" · ")
                  : "No hay servicios incluidos."}
              </Text>
            </View>

            <View style={styles.panelDivider}>
              <Tag tone="gold">Se cobran aparte</Tag>
              {extraServices.length > 0 ? (
                extraServices.map((srv) => (
                  <View key={srv.name} style={styles.extraServiceRow}>
                    <Text style={styles.bodyCopy}>{srv.name}</Text>
                    <Text style={styles.extraPrice}>
                      {srv.amount ? `${money(Number(srv.amount))} / mes` : "Según consumo"}
                    </Text>
                  </View>
                ))
              ) : (
                <Text style={styles.servicesText}>
                  No hay servicios que se cobren aparte.
                </Text>
              )}
            </View>
          </View>
        ) : null}

        {activeTab === "Zona y reglas" ? (
          <View style={styles.panelCard}>
            <Text style={styles.panelTitle}>La vida en la zona</Text>
            <Text style={styles.cellHint}>Informado por el arrendador</Text>
            <View style={styles.zoneBlock}>
              {listing.address ? (
                <Text style={styles.bodyCopy}>Dirección: {listing.address}</Text>
              ) : null}
              {listing.university ? (
                <Text style={styles.bodyCopy}>Universidad cercana: {listing.university}</Text>
              ) : null}
              <Text style={styles.bodyCopy}>{listing.zone}</Text>
            </View>

            <View style={styles.panelDivider}>
              <Text style={styles.subHeading}>Reglas de convivencia</Text>
              <Text style={styles.bodyCopy}>{listing.rules}</Text>
            </View>
          </View>
        ) : null}

        {activeTab === "Opiniones" ? (
          <View style={styles.panelCard}>
            <View style={styles.reviewsHeader}>
              <Text style={styles.panelTitle}>Opiniones de inquilinos</Text>
              {listing.reviews.length > 0 ? (
                <Text style={styles.avgRating}>
                  ★ {avgRating}{" "}
                  <Text style={styles.cellHint}>({listing.reviews.length})</Text>
                </Text>
              ) : null}
            </View>
            {listing.reviews.length > 0 ? (
              listing.reviews.map((rev, idx) => (
                <View key={`rev-${idx}`} style={styles.reviewItem}>
                  <View style={styles.reviewsHeader}>
                    <Text style={styles.summaryValue}>{rev.name}</Text>
                    <Text style={styles.stars}>
                      {"★".repeat(rev.rating)}
                      {"☆".repeat(5 - rev.rating)}
                    </Text>
                  </View>
                  <Text style={styles.cellHint}>{rev.date}</Text>
                  <Text style={styles.bodyCopy}>{rev.text}</Text>
                </View>
              ))
            ) : (
              <Text style={styles.servicesText}>
                Este alojamiento aún no tiene opiniones. Solo pueden opinar quienes vivieron aquí.
              </Text>
            )}
          </View>
        ) : null}

        {/* Barra de acciones */}
        {!isAdminToken(sessionStorage.getAccessToken()) ? (
          isOwnUnit ? (
            <View style={styles.actionsSection}>
              <Note tone="mint" title="Tu espacio publicado">
                Estás viendo la ficha pública de tu propiedad. Administra código de invitación, inquilinos, rentas y reparaciones desde tu panel.
              </Note>
              <Button
                onPress={() =>
                  navigation.navigate("UnitManagement", {
                    unitId: listing.id,
                    title: listing.name,
                  })
                }
                icon={<Icon name="sliders" size={16} color={colors.white} />}
              >
                Administrar mi espacio
              </Button>
            </View>
          ) : (
        <View style={styles.actionsSection}>
          {isUnitRented ? (
            <Note tone="coral" title="Espacio ya rentado">
              Este alojamiento ya fue marcado como ocupado y no acepta nuevas solicitudes de visita.
            </Note>
          ) : null}
          <View style={styles.actionRow}>
            <View style={{ flex: 1 }}>
              <Button
                disabled={isUnitRented}
                onPress={() =>
                  navigation.navigate("ScheduleVisit", {
                    unitId: listing.id,
                    unitName: listing.name,
                    landlordName: listing.landlord,
                  })
                }
                icon={<Icon name="calendar" size={16} color="#ffffff" />}
              >
                {isUnitRented ? "Ya rentado" : "Agendar visita"}
              </Button>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isFav ? "Quitar de favoritos" : "Guardar en favoritos"}
              onPress={handleToggleFav}
              style={[styles.favSquareBtn, isFav ? styles.favSquareBtnActive : null]}
            >
              <Icon
                name="heart"
                size={20}
                color={isFav ? colors.coralDark : colors.slate600}
                filled={isFav}
              />
            </Pressable>
          </View>

          <Button
            secondary
            loading={startingChat}
            disabled={startingChat}
            onPress={handleStartChat}
            icon={<Icon name="chat" size={16} color={colors.ink} />}
          >
            Mensaje al arrendador
          </Button>

          {chatNotice ? (
            <Note tone={chatNotice.tone}>{chatNotice.text}</Note>
          ) : null}

          <Note>
            UniHome no procesa pagos ni interviene en transacciones económicas entre las partes.
          </Note>

          <Pressable
            accessibilityRole="button"
            onPress={() =>
              navigation.navigate("ReportListing", {
                targetType: "Anuncio",
                targetLabel: listing.name,
              })
            }
            style={styles.reportBtn}
          >
            <Icon name="flag" size={14} color={colors.slate500} />
            <Text style={styles.reportText}>Reportar este anuncio</Text>
          </Pressable>
        </View>
          )
        ) : null}
      </ScrollView>
    </View>
  );
};

/**
 * Pantalla de Mis Favoritos ("/favoritos" en Figma/src/App.tsx líneas 1873-1937).
 * Conectada a EP-M07-01..03.
 */
type FavoritesProps = NativeStackScreenProps<RootStackParamList, "Favorites">;

export interface FavoritesContentProps {
  navigation: {
    navigate: FavoritesProps["navigation"]["navigate"];
    goBack?: () => void;
  };
  embedded?: boolean;
  onExplore?: () => void;
  headerRight?: React.ReactNode;
}

export const FavoritesContent: React.FC<FavoritesContentProps> = ({
  navigation,
  embedded = false,
  onExplore,
  headerRight,
}) => {
  const { listings, favoriteIds, toggleFavorite, refreshFavorites } = useAppData();
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    void refreshFavorites();
  }, [refreshFavorites]);

  const savedListings = listings.filter((item) => favoriteIds.includes(item.id));

  return (
    <View style={embedded ? styles.flex : styles.screen}>
      {!embedded ? (
        <PageHeader
          title="Tus favoritos"
          subtitle="Espacios que te imaginas como hogar."
          onBack={() => navigation.goBack?.()}
        />
      ) : null}

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.scrollBody}
        showsVerticalScrollIndicator={false}
      >
        {embedded ? (
          <View style={styles.favHeroHeader}>
            <View style={styles.favHeroIcon}>
              <Icon name="heart" size={20} color={colors.coralDark} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.favHeroTitle} numberOfLines={1}>
                Tus favoritos
              </Text>
              <Text style={styles.favHeroSub}>
                Espacios que te imaginas como hogar.
              </Text>
            </View>
            {headerRight ?? null}
          </View>
        ) : null}

        {notice ? (
          <View style={styles.mb12}>
            <Note tone="mint">{notice}</Note>
          </View>
        ) : null}

        <Text style={styles.countText}>
          {savedListings.length}{" "}
          {savedListings.length === 1 ? "alojamiento guardado" : "alojamientos guardados"}
        </Text>

        {savedListings.length > 0 ? (
          savedListings.map((item) => (
            <ListingCard
              key={item.id}
              item={item}
              isFavorite={favoriteIds.includes(item.id)}
              onPress={() => navigation.navigate("ListingDetail", { unitId: item.id })}
              onToggleFavorite={async () => {
                const res = await toggleFavorite(item.id);
                setNotice(res.notice);
              }}
            />
          ))
        ) : (
          <View style={styles.emptyCard}>
            <Icon name="heart" size={28} color={colors.coralDark} />
            <Text style={styles.emptyTitle}>Aún no tienes favoritos</Text>
            <Text style={styles.emptySub}>
              Toca el corazón en cualquier espacio para guardarlo aquí y compararlo después.
            </Text>
            <View style={{ width: "100%", marginTop: 8 }}>
              <Button
                onPress={() => {
                  if (onExplore) {
                    onExplore();
                  } else {
                    navigation.navigate("FirstEntry");
                  }
                }}
              >
                Explorar alojamientos
              </Button>
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
};

export const FavoritesScreen: React.FC<FavoritesProps> = ({ navigation }) => (
  <FavoritesContent navigation={navigation} />
);

/**
 * Pantalla Agendar Visita ("/visita" en Figma/src/App.tsx líneas 5454-5502).
 */
type ScheduleVisitProps = NativeStackScreenProps<RootStackParamList, "ScheduleVisit">;

const DEFAULT_MORNING_SLOTS = ["09:00", "10:00", "11:00"];
const DEFAULT_AFTERNOON_SLOTS = [
  "12:00",
  "13:00",
  "14:00",
  "15:00",
  "16:00",
  "17:00",
  "18:00",
];

export const ScheduleVisitScreen: React.FC<ScheduleVisitProps> = ({ navigation, route }) => {
  const { unitId, unitName, landlordName, isReschedule } = route.params;
  const { userEmail } = useAuth();
  const {
    addVisitRequest,
    isVisitSlotOccupied,
    landlordVisitSchedule,
    profile,
  } = useAppData();

  const [serverUnitDates, setServerUnitDates] = useState<UpcomingVisitDate[] | null>(null);

  useEffect(() => {
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(unitId);
    if (!isUuid || typeof authApi.obtenerHorariosVisitaUnidad !== "function") {
      return;
    }
    let active = true;
    void authApi
      .obtenerHorariosVisitaUnidad(unitId)
      .then((res) => {
        if (!active || !Array.isArray(res?.days)) return;
        const MONTHS_SHORT = [
          "ene", "feb", "mar", "abr", "may", "jun",
          "jul", "ago", "sep", "oct", "nov", "dic",
        ];
        const mapped: UpcomingVisitDate[] = res.days.map((d) => {
          const [, m, dayNum] = d.fechaIso.split("-");
          const monthLabel = MONTHS_SHORT[(Number(m) || 1) - 1] ?? "";
          return {
            fechaIso: d.fechaIso,
            weekday: d.day as WeekdayCode,
            label: `${d.day} ${Number(dayNum)} ${monthLabel}`.trim(),
            slots: Array.isArray(d.slots)
              ? d.slots.filter((s) => !isVisitDateTimePast(d.fechaIso, s))
              : [],
          };
        });
        setServerUnitDates(mapped);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [unitId]);

  const upcomingDates = serverUnitDates ?? buildUpcomingVisitDates(landlordVisitSchedule, 7);
  const availableDates = upcomingDates.filter((d) => d.slots.length > 0);

  const [selectedFechaIso, setSelectedFechaIso] = useState(
    availableDates[0]?.fechaIso ?? ""
  );
  const activeDateObj =
    availableDates.find((d) => d.fechaIso === selectedFechaIso) ?? availableDates[0];

  const activeDaySlots = activeDateObj?.slots ?? [];
  const morningSlots = (VISIT_MORNING_SLOTS ?? DEFAULT_MORNING_SLOTS).filter((s) =>
    activeDaySlots.includes(s)
  );
  const afternoonSlots = (VISIT_AFTERNOON_SLOTS ?? DEFAULT_AFTERNOON_SLOTS).filter((s) =>
    activeDaySlots.includes(s)
  );
  const allEnabledSlots = [...morningSlots, ...afternoonSlots];

  const visitsPaused =
    availableDates.length === 0 ||
    allEnabledSlots.length === 0;

  const [slot, setSlot] = useState(() => {
    const firstDate = availableDates[0]?.fechaIso ?? "";
    const firstSlots = availableDates[0]?.slots ?? [];
    const firstFree = firstSlots.find(
      (s) => !isVisitSlotOccupied(unitId, firstDate, s)
    );
    return firstFree ?? firstSlots[0] ?? "";
  });
  const effectiveSlot =
    activeDaySlots.includes(slot) &&
    (!activeDateObj || !isVisitSlotOccupied(unitId, activeDateObj.fechaIso, slot))
      ? slot
      : activeDaySlots.find(
          (s) => !activeDateObj || !isVisitSlotOccupied(unitId, activeDateObj.fechaIso, s)
        ) ??
        activeDaySlots[0] ??
        "";
  const [note, setNote] = useState("");
  const [conflictError, setConflictError] = useState<string | null>(null);

  const handleSubmit = () => {
    if (visitsPaused || !activeDateObj || !effectiveSlot) return;
    if (isVisitDateTimePast(activeDateObj.fechaIso, effectiveSlot)) {
      setConflictError("Ese horario ya pasó. Por favor elige una fecha y hora futuras.");
      return;
    }
    setConflictError(null);
    const res = addVisitRequest({
      id: unitId,
      unitName,
      landlord: landlordName,
      requesterName: profile?.nombreCompleto || userEmail || "Estudiante UniHome",
      requesterEmail: userEmail?.trim().toLowerCase() || undefined,
      day: activeDateObj.label,
      fechaIso: activeDateObj.fechaIso,
      time: effectiveSlot,
      note: note.trim() || undefined,
      status: "Pendiente",
    });
    if (!res.ok) {
      setConflictError(
        res.error || "Ese horario ya está ocupado. Por favor elige otro turno."
      );
      return;
    }
    navigation.navigate("FirstEntry", {
      initialTab: "Mensajes",
      initialSegment: "visitas",
    });
  };

  const renderSlotGroup = (title: string, slotsList: string[]) => {
    if (slotsList.length === 0) return null;
    return (
      <View style={{ marginBottom: 10 }}>
        <Text style={styles.cellHint}>{title}</Text>
        <View style={styles.slotGrid}>
          {slotsList.map((s) => {
            const occupied = activeDateObj
              ? isVisitSlotOccupied(unitId, activeDateObj.fechaIso, s)
              : false;
            const selected = effectiveSlot === s && !occupied;
            return (
              <Pressable
                key={s}
                accessibilityRole="button"
                accessibilityState={{ disabled: occupied, selected }}
                disabled={occupied}
                onPress={() => {
                  setConflictError(null);
                  setSlot(s);
                }}
                style={[
                  styles.slotBtn,
                  selected ? styles.slotBtnSelected : null,
                  occupied ? styles.slotBtnDisabled : null,
                ]}
              >
                <Text
                  style={[
                    styles.slotBtnText,
                    selected ? styles.slotBtnTextSelected : null,
                    occupied ? styles.slotBtnTextDisabled : null,
                  ]}
                >
                  {occupied ? `${s} · Ocupado` : s}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      <PageHeader
        title={isReschedule ? "Reagendar visita" : "Agendar visita"}
        subtitle={unitName}
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.scrollBody}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.mb14}>
          <Note tone={visitsPaused ? "coral" : "mint"}>
            {visitsPaused
              ? "Este alojamiento ya fue rentado o no tiene horarios de visita disponibles."
              : `Elige un día y turno de 1 hora habilitado por ${landlordName}. Tu cita quedará "Por confirmar".`}
          </Note>
        </View>

        {conflictError ? (
          <View style={styles.mb12}>
            <Note tone="danger" title="Horario no disponible">
              {conflictError}
            </Note>
          </View>
        ) : null}

        {upcomingDates.length > 0 ? (
          <Field label="Día disponible">
            <View style={styles.slotGrid}>
              {upcomingDates.map((d) => {
                const disabledDay = d.slots.length === 0;
                const selectedDay = activeDateObj?.fechaIso === d.fechaIso && !disabledDay;
                return (
                  <Pressable
                    key={d.fechaIso}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: disabledDay, selected: selectedDay }}
                    disabled={disabledDay}
                    onPress={() => {
                      setConflictError(null);
                      setSelectedFechaIso(d.fechaIso);
                      const nextFree = d.slots.find(
                        (s) => !isVisitSlotOccupied(unitId, d.fechaIso, s)
                      );
                      setSlot(nextFree ?? d.slots[0] ?? "");
                    }}
                    style={[
                      styles.slotBtn,
                      selectedDay ? styles.slotBtnSelected : null,
                      disabledDay ? styles.slotBtnDisabled : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.slotBtnText,
                        selectedDay ? styles.slotBtnTextSelected : null,
                        disabledDay ? styles.slotBtnTextDisabled : null,
                      ]}
                    >
                      {disabledDay ? `${d.label} · Sin cupo` : d.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Field>
        ) : null}

        <Field label="Horario habilitado (turnos de 1 hora)">
          {renderSlotGroup("Mañana (09:00–12:00)", morningSlots)}
          {renderSlotGroup("Tarde (12:00–19:00)", afternoonSlots)}
        </Field>

        <Field
          label="Nota para el arrendador (opcional)"
          hint={`${note.length}/300 caracteres`}
        >
          <TextInput
            style={[inputStyle(false), styles.textArea]}
            multiline
            numberOfLines={3}
            maxLength={300}
            placeholder="Ej. Iré acompañado de un familiar."
            placeholderTextColor="#94a3b8"
            value={note}
            onChangeText={(v) => setNote(v.slice(0, 300))}
          />
        </Field>

        <Button
          disabled={
            visitsPaused ||
            !effectiveSlot ||
            (activeDateObj
              ? isVisitSlotOccupied(unitId, activeDateObj.fechaIso, effectiveSlot)
              : false)
          }
          onPress={handleSubmit}
          icon={<Icon name="calendar" size={16} color="#ffffff" />}
        >
          Enviar solicitud de visita
        </Button>
      </ScrollView>
    </View>
  );
};

/**
 * Pantalla Reportar Anuncio ("/reportar" en Figma/src/App.tsx líneas 5503-5540).
 */
type ReportListingProps = NativeStackScreenProps<RootStackParamList, "ReportListing">;

const REPORT_REASONS = [
  "Información falsa o engañosa",
  "Fotos que no corresponden",
  "Cobro indebido o fuera de acuerdo",
  "Trato inapropiado",
  "Otro motivo",
];

export const ReportListingScreen: React.FC<ReportListingProps> = ({ navigation, route }) => {
  const { targetType = "Anuncio", targetLabel } = route.params;
  const { addUserReport } = useAppData();

  const [reason, setReason] = useState("");
  const [comment, setComment] = useState("");
  const [sent, setSent] = useState(false);

  const handleSubmit = () => {
    if (!reason) {
      return;
    }
    addUserReport({
      targetType,
      targetLabel,
      reason,
      comment: comment.trim() || undefined,
      status: "Nuevo",
    });
    setSent(true);
  };

  return (
    <View style={styles.screen}>
      <PageHeader
        title={targetType === "Usuario" ? "Reportar usuario" : "Reportar anuncio"}
        subtitle={targetLabel}
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.scrollBody}
        keyboardShouldPersistTaps="handled"
      >
        {sent ? (
          <View style={styles.emptyCard}>
            <Icon name="shield" size={28} color={colors.mintDark} />
            <Text style={styles.emptyTitle}>Reporte enviado</Text>
            <Text style={styles.emptySub}>
              Gracias por avisarnos. El equipo de moderación de UniHome revisará tu reporte de forma confidencial.
            </Text>
            <View style={{ width: "100%", marginTop: 10 }}>
              <Button onPress={() => navigation.goBack()}>Volver al alojamiento</Button>
            </View>
          </View>
        ) : (
          <>
            <Field label="¿Qué está pasando?">
              <View style={styles.reasonList}>
                {REPORT_REASONS.map((item) => {
                  const selected = reason === item;
                  return (
                    <Pressable
                      key={item}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      onPress={() => setReason(item)}
                      style={[
                        styles.reasonItem,
                        selected ? styles.reasonItemSelected : null,
                      ]}
                    >
                      <View
                        style={[
                          styles.radioOuter,
                          selected ? styles.radioOuterSelected : null,
                        ]}
                      >
                        {selected ? <View style={styles.radioInner} /> : null}
                      </View>
                      <Text
                        style={[
                          styles.reasonText,
                          selected ? styles.reasonTextSelected : null,
                        ]}
                      >
                        {item}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </Field>

            <Field label="Detalles (opcional)" hint={`${comment.length}/500 caracteres`}>
              <TextInput
                style={[inputStyle(false), styles.textArea]}
                multiline
                numberOfLines={3}
                maxLength={500}
                placeholder="Cuéntanos qué viste."
                placeholderTextColor="#94a3b8"
                value={comment}
                onChangeText={(v) => setComment(v.slice(0, 500))}
              />
            </Field>

            <View style={styles.mb14}>
              <Note>
                Tu reporte es confidencial. El arrendador no sabrá quién lo reportó.
              </Note>
            </View>

            <Button disabled={!reason} onPress={handleSubmit}>
              Enviar reporte
            </Button>
          </>
        )}
      </ScrollView>
    </View>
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
  scrollBody: {
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: 32,
  },
  mb12: {
    marginBottom: 12,
  },
  mb14: {
    marginBottom: 14,
  },
  galleryContainer: {
    position: "relative",
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: colors.slate100,
  },
  galleryPhoto: {
    height: 176,
  },
  photoCounter: {
    position: "absolute",
    right: 10,
    bottom: 10,
    borderRadius: 10,
    backgroundColor: "rgba(15, 23, 42, 0.72)",
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  photoCounterText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.white,
  },
  dotsRow: {
    marginTop: 8,
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
  },
  dot: {
    height: 6,
    borderRadius: 3,
  },
  dotActive: {
    width: 20,
    backgroundColor: colors.coralDark,
  },
  dotInactive: {
    width: 6,
    backgroundColor: colors.slate200,
  },
  priceBlock: {
    marginTop: 14,
    marginBottom: 12,
  },
  priceHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  priceInline: {
    flexDirection: "row",
    alignItems: "baseline",
  },
  priceBig: {
    fontSize: 24,
    fontWeight: "800",
    color: colors.ink,
  },
  priceMonth: {
    fontSize: 12.5,
    color: colors.slate500,
  },
  distanceSub: {
    marginTop: 4,
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.mintDark,
  },
  summaryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    borderRadius: 16,
    backgroundColor: "#f6faf9",
    padding: 14,
    marginBottom: 12,
  },
  summaryCell: {
    width: "47%",
  },
  summaryLabel: {
    fontSize: 11.5,
    color: colors.slate500,
  },
  summaryValue: {
    marginTop: 2,
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.ink,
  },
  cellHint: {
    marginTop: 2,
    fontSize: 11.5,
    color: colors.slate500,
  },
  landlordBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.slate200,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  avatarPill: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.coralSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: {
    fontSize: 12,
    fontWeight: "800",
    color: "#a83830",
  },
  landlordTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: "700",
    color: colors.ink,
  },
  tabBar: {
    flexDirection: "row",
    borderRadius: 12,
    backgroundColor: colors.slate100,
    padding: 4,
    marginBottom: 12,
  },
  tabPill: {
    flex: 1,
    minHeight: 40,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  tabPillActive: {
    backgroundColor: colors.white,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 2,
  },
  tabText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: colors.slate600,
    textAlign: "center",
  },
  tabTextActive: {
    color: colors.coralDeep,
  },
  panelCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.slate200,
    backgroundColor: colors.white,
    padding: 14,
    marginBottom: 16,
  },
  panelTitle: {
    fontSize: 14.5,
    fontWeight: "700",
    color: colors.ink,
    marginBottom: 8,
  },
  spaceGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  spaceCell: {
    width: "47%",
  },
  panelDivider: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.slate100,
  },
  subHeading: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.ink,
    marginBottom: 4,
  },
  bodyCopy: {
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.slate600,
  },
  servicesText: {
    marginTop: 6,
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.slate600,
  },
  extraServiceRow: {
    marginTop: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  extraPrice: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.ink,
  },
  zoneBlock: {
    marginTop: 8,
    gap: 6,
  },
  reviewsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  avgRating: {
    fontSize: 13.5,
    fontWeight: "800",
    color: colors.ink,
  },
  reviewItem: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.slate100,
    gap: 3,
  },
  stars: {
    fontSize: 12,
    color: "#b8860b",
  },
  actionsSection: {
    gap: 10,
  },
  actionRow: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
  },
  favSquareBtn: {
    width: 48,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.slate200,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  favSquareBtnActive: {
    borderColor: colors.coralDark,
    backgroundColor: colors.coralBadgeBg,
  },
  reportBtn: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  reportText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.slate500,
    textDecorationLine: "underline",
  },
  countText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.ink,
    marginBottom: 12,
  },
  emptyCard: {
    padding: 24,
    borderRadius: 18,
    backgroundColor: colors.slate50,
    borderWidth: 1,
    borderColor: colors.slate200,
    alignItems: "center",
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15.5,
    fontWeight: "800",
    color: colors.ink,
  },
  emptySub: {
    fontSize: 12.5,
    color: colors.slate500,
    textAlign: "center",
    lineHeight: 18,
  },
  textArea: {
    minHeight: 86,
    textAlignVertical: "top",
  },
  reasonList: {
    gap: 8,
  },
  reasonItem: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.slate200,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  reasonItemSelected: {
    borderColor: colors.coralDark,
    backgroundColor: colors.coralBadgeBg,
  },
  radioOuter: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.8,
    borderColor: colors.slate400,
    alignItems: "center",
    justifyContent: "center",
  },
  radioOuterSelected: {
    borderColor: colors.coralDark,
  },
  radioInner: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.coralDark,
  },
  reasonText: {
    flex: 1,
    fontSize: 12.5,
    color: colors.slate700,
    fontWeight: "600",
  },
  reasonTextSelected: {
    color: colors.coralDeep,
  },
  favHeroHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 15,
    marginBottom: 14,
    borderRadius: 20,
    backgroundColor: colors.coralSoft,
    borderWidth: 1,
    borderColor: "#fbd5cf",
  },
  favHeroIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: "#fde4df",
    alignItems: "center",
    justifyContent: "center",
  },
  favHeroTitle: {
    fontSize: 21,
    fontWeight: "800",
    color: colors.ink,
  },
  favHeroSub: {
    fontSize: 12.5,
    color: colors.coralDeep,
    marginTop: 2,
  },
  slotGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 6,
  },
  slotBtn: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
  },
  slotBtnSelected: {
    borderColor: colors.coralDark,
    backgroundColor: colors.coralSoft,
  },
  slotBtnDisabled: {
    borderColor: colors.line,
    backgroundColor: colors.soft,
    opacity: 0.65,
  },
  slotBtnText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.ink,
  },
  slotBtnTextSelected: {
    color: colors.coralDark,
    fontWeight: "700",
  },
  slotBtnTextDisabled: {
    color: colors.slate500,
    textDecorationLine: "line-through",
  },
});

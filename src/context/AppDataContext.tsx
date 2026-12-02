import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  DEFAULT_PHOTOS,
  type ListingItem,
  mapFavoritoResponseToListing,
  mapTarjetaResponseToListing,
  mapUniversidadAdminToItem,
  mapUniversidadResumenToItem,
  REFERENCE_LISTINGS,
  REFERENCE_UNIVERSITIES,
  type ServiceItem,
  type UniversityCatalogItem,
} from "../data/listingsCatalog";
import {
  ApiClientError,
  authApi,
  type MiPerfilResponse,
  type MiPublicacionMapaResponse,
  type UnidadMapaResponse,
} from "../services/authApi";
import { useAuth } from "./AuthContext";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface VisitRequestItem {
  id: string;
  unitName: string;
  landlord: string;
  day: string;
  time: string;
  note?: string;
}

export interface UserReportItem {
  targetType: string;
  targetLabel: string;
  reason: string;
  comment?: string;
  status: string;
}

export interface NotificationPrefs {
  renta: boolean;
  mensajes: boolean;
  reparaciones: boolean;
  novedades: boolean;
}

export interface DraftPropertyState {
  id?: string;
  name: string;
  kind: "Casa" | "Departamento" | "Edificio";
  address: string;
  colonia: string;
  piso?: string;
  numeroUnidad?: string;
  universityId: string;
  universityName: string;
  km: number;
  pin: [number, number];
  zone: string;
  rules: string;
}

export interface DraftUnitState {
  id?: string;
  title: string;
  category: string;
  floor: string;
  gender: string;
  price: string;
  availableFrom: string;
  deposit: string;
  minTerm: string;
  contract: string;
  occupancy: string;
  places: string;
  bath: string;
  size: string;
  furnished: string;
  furniture: string;
  photos: (number | string)[];
  plantillaBase?:
    | "HabitacionIndividual"
    | "HabitacionCompartida"
    | "DepartamentoCompleto"
    | "Estudio"
    | null;
  services: ServiceItem[];
}

export interface UniversityMutationResult {
  ok: boolean;
  fromServer: boolean;
  status?: number;
  message: string;
}

interface AppDataContextValue {
  profile: MiPerfilResponse | null;
  profileFromServer: boolean;
  refreshProfile: () => Promise<void>;
  updateLocalProfile: (patch: { nombreCompleto?: string; telefono?: string }) => void;
  phone: string;

  universities: UniversityCatalogItem[];
  universitiesFromServer: boolean;
  isLoadingUniversities: boolean;
  totalAdminUniversitiesCount: number;
  refreshUniversities: (buscar?: string) => Promise<void>;
  refreshAdminUniversities: () => Promise<void>;
  createUniversity: (nombreYCampus: string) => Promise<UniversityMutationResult>;
  updateUniversity: (id: string, nombreYCampus: string) => Promise<UniversityMutationResult>;
  addOrUpdateUniversity: (
    nombreYCampus: string,
    editingId?: string
  ) => Promise<UniversityMutationResult>;
  toggleUniversityActive: (id: string) => Promise<UniversityMutationResult>;

  listings: ListingItem[];
  publishedListings: ListingItem[];
  mapPins: UnidadMapaResponse[];
  myMapPin: MiPublicacionMapaResponse | null;
  refreshMyMapPin: () => Promise<void>;
  explorationFromServer: boolean;
  isLoadingExploration: boolean;
  totalExplorationCount: number;
  loadDemoCatalog: () => void;
  refreshExploration: (filtros?: {
    universidadId?: string;
    distanciaMaxKm?: number;
    precioMaxMxn?: number;
    soloIndividual?: boolean;
    paraQuien?: "SoloMujeres" | "SoloHombres" | "Mixto";
  }) => Promise<void>;

  favoriteIds: string[];
  isLoadingFavorites: boolean;
  togglingFavoriteIds: string[];
  totalFavoritesCount: number;
  toggleFavorite: (unitId: string) => Promise<{ saved: boolean; notice: string }>;
  ensureFavorite: (unitId: string) => Promise<{ saved: boolean; notice: string }>;
  refreshFavorites: () => Promise<void>;

  visitRequests: VisitRequestItem[];
  addVisitRequest: (visit: VisitRequestItem) => void;

  userReports: UserReportItem[];
  addUserReport: (report: UserReportItem) => void;

  prefs: NotificationPrefs;
  setPrefs: React.Dispatch<React.SetStateAction<NotificationPrefs>>;

  termsAccepted: boolean;
  setTermsAccepted: (accepted: boolean) => void;

  draftProperty: DraftPropertyState;
  setDraftProperty: React.Dispatch<React.SetStateAction<DraftPropertyState>>;
  draftUnit: DraftUnitState;
  setDraftUnit: React.Dispatch<React.SetStateAction<DraftUnitState>>;
  resetDraftPublication: () => void;
  publishCompletedUnit: (unitId?: string) => ListingItem;
}

const initialDraftProperty: DraftPropertyState = {
  name: "",
  kind: "Departamento",
  address: "",
  colonia: "",
  piso: "",
  numeroUnidad: "",
  universityId: REFERENCE_UNIVERSITIES[0].id,
  universityName: REFERENCE_UNIVERSITIES[0].nombreYCampus,
  km: 0.6,
  pin: [30, 62],
  zone: "Transporte a 2 calles; supermercado a 5 minutos; cobertura de internet en la zona.",
  rules: "No fumar en interiores. Silencio de 22:00 a 07:00.",
};

const initialDraftUnit: DraftUnitState = {
  title: "",
  category: "Departamento",
  floor: "",
  gender: "Mixto",
  price: "4200",
  availableFrom: "2026-11-15",
  deposit: "4200",
  minTerm: "Semestre",
  contract: "Contrato por escrito",
  occupancy: "Compartido",
  places: "3",
  bath: "Compartido",
  size: "72",
  furnished: "Amueblado",
  furniture: "Cama, escritorio, clóset",
  photos: [],
  plantillaBase: null,
  services: [
    { name: "Agua", included: true, amount: "" },
    { name: "Internet", included: true, amount: "" },
  ],
};

const AppDataContext = createContext<AppDataContextValue | undefined>(undefined);

export const AppDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { status, userEmail } = useAuth();

  const [profile, setProfile] = useState<MiPerfilResponse | null>(null);
  const [profileFromServer, setProfileFromServer] = useState(false);
  const [phone, setPhone] = useState("");

  const [universities, setUniversities] = useState<UniversityCatalogItem[]>(
    REFERENCE_UNIVERSITIES
  );
  const [universitiesFromServer, setUniversitiesFromServer] = useState(false);
  const [isLoadingUniversities, setIsLoadingUniversities] = useState(false);
  const [totalAdminUniversitiesCount, setTotalAdminUniversitiesCount] = useState(0);

  const [serverListings, setServerListings] = useState<ListingItem[]>([]);
  const [publishedListings, setPublishedListings] = useState<ListingItem[]>([]);
  const [mapPins, setMapPins] = useState<UnidadMapaResponse[]>([]);
  const [myMapPin, setMyMapPin] = useState<MiPublicacionMapaResponse | null>(null);
  const [explorationFromServer, setExplorationFromServer] = useState(false);
  const [isLoadingExploration, setIsLoadingExploration] = useState(false);
  const [totalExplorationCount, setTotalExplorationCount] = useState(0);

  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [isLoadingFavorites, setIsLoadingFavorites] = useState(false);
  const [togglingFavoriteIds, setTogglingFavoriteIds] = useState<string[]>([]);
  const inFlightEnsureFavoriteIdsRef = useRef<Set<string>>(new Set());
  const [totalFavoritesCount, setTotalFavoritesCount] = useState(0);
  const [visitRequests, setVisitRequests] = useState<VisitRequestItem[]>([]);
  const [userReports, setUserReports] = useState<UserReportItem[]>([]);
  const [prefs, setPrefs] = useState<NotificationPrefs>({
    renta: true,
    mensajes: true,
    reparaciones: true,
    novedades: false,
  });
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [draftProperty, setDraftProperty] = useState<DraftPropertyState>(initialDraftProperty);
  const [draftUnit, setDraftUnit] = useState<DraftUnitState>(initialDraftUnit);

  const isAuthenticated = status === "ConSesion" || status === "Renovando";

  const refreshProfile = useCallback(async () => {
    if (!isAuthenticated) {
      return;
    }
    try {
      const serverProfile = await authApi.obtenerMiPerfil();
      setProfile(serverProfile);
      setProfileFromServer(true);
    } catch {
      setProfileFromServer(false);
    }
  }, [isAuthenticated]);

  const updateLocalProfile = useCallback(
    (patch: { nombreCompleto?: string; telefono?: string }) => {
      if (patch.telefono !== undefined) {
        setPhone(patch.telefono);
      }
      if (patch.nombreCompleto !== undefined) {
        const nextName = patch.nombreCompleto.trim();
        setProfile((prev) =>
          prev
            ? { ...prev, nombreCompleto: nextName }
            : {
                nombreCompleto: nextName,
                correo: userEmail ?? "usuario@unihome.mx",
                fechaNacimiento: "2002-01-01",
                genero: "PrefiereNoDecir",
                universidadActual: null,
                etiquetaCuenta: "UsuarioUniHome",
                vinculadoAUnidad: false,
                puedePublicar: true,
              }
        );
      }
    },
    [userEmail]
  );

  const loadDemoCatalog = useCallback(() => {
    setUniversities(REFERENCE_UNIVERSITIES);
    setUniversitiesFromServer(false);
    setServerListings(REFERENCE_LISTINGS);
    setExplorationFromServer(false);
    setTotalExplorationCount(REFERENCE_LISTINGS.length);
  }, []);

  const refreshUniversities = useCallback(async (buscar?: string) => {
    setIsLoadingUniversities(true);
    try {
      let res = await authApi.buscarUniversidades(buscar);
      // El endpoint público GET /api/v1/universidades devuelve [] cuando `buscar` va vacío;
      // si no hay término de búsqueda, consultamos con términos amplios para cargar las
      // universidades activas reales de MongoDB automáticamente.
      if ((!Array.isArray(res) || res.length === 0) && !buscar?.trim()) {
        const [byUni, byA, byE] = await Promise.all([
          authApi.buscarUniversidades("Universidad").catch(() => []),
          authApi.buscarUniversidades("a").catch(() => []),
          authApi.buscarUniversidades("e").catch(() => []),
        ]);
        const mergedMap = new Map<string, (typeof byUni)[number]>();
        for (const item of [...byUni, ...byA, ...byE]) {
          if (item?.id && !mergedMap.has(item.id)) {
            mergedMap.set(item.id, item);
          }
        }
        res = Array.from(mergedMap.values());
      }
      if (Array.isArray(res) && res.length > 0) {
        setUniversities(res.map(mapUniversidadResumenToItem));
        setUniversitiesFromServer(true);
        return;
      }
      setUniversities(REFERENCE_UNIVERSITIES);
      setUniversitiesFromServer(false);
    } catch {
      setUniversities(REFERENCE_UNIVERSITIES);
      setUniversitiesFromServer(false);
    } finally {
      setIsLoadingUniversities(false);
    }
  }, []);

  const refreshAdminUniversities = useCallback(async () => {
    setIsLoadingUniversities(true);
    try {
      const { items, pagination } = await authApi.listarUniversidadesAdminConMeta(1, 50);
      if (Array.isArray(items)) {
        setUniversities(items.map(mapUniversidadAdminToItem));
        setTotalAdminUniversitiesCount(pagination.totalCount ?? items.length);
        setUniversitiesFromServer(true);
        return;
      }
      setUniversitiesFromServer(false);
    } catch {
      setUniversitiesFromServer(false);
    } finally {
      setIsLoadingUniversities(false);
    }
  }, []);

  const buildUniversityError = (
    error: unknown,
    fallbackMessage: string
  ): UniversityMutationResult => {
    if (error instanceof ApiClientError) {
      const fieldMsg =
        error.getFieldError("nombreYCampus") ||
        error.getFieldError("NombreYCampus");
      return {
        ok: false,
        fromServer: false,
        status: error.status,
        message: fieldMsg || error.detail || error.message || fallbackMessage,
      };
    }
    return {
      ok: false,
      fromServer: false,
      message: fallbackMessage,
    };
  };

  const createUniversity = useCallback(
    async (nombreYCampus: string): Promise<UniversityMutationResult> => {
      const cleanName = nombreYCampus.trim();
      try {
        const saved = await authApi.crearUniversidadAdmin(cleanName);
        const mapped = mapUniversidadAdminToItem(saved);
        setUniversities((prev) => [...prev, mapped]);
        setTotalAdminUniversitiesCount((prev) => prev + 1);
        setUniversitiesFromServer(true);
        return {
          ok: true,
          fromServer: true,
          message: "Universidad agregada al catálogo.",
        };
      } catch (error) {
        return buildUniversityError(
          error,
          "No se pudo registrar la universidad en el servidor."
        );
      }
    },
    []
  );

  const updateUniversity = useCallback(
    async (id: string, nombreYCampus: string): Promise<UniversityMutationResult> => {
      if (!UUID_REGEX.test(id)) {
        return {
          ok: false,
          fromServer: false,
          message: "Esta universidad es solo de referencia local y no existe en el servidor.",
        };
      }
      const cleanName = nombreYCampus.trim();
      try {
        const saved = await authApi.editarUniversidadAdmin(id, cleanName);
        const mapped = mapUniversidadAdminToItem(saved);
        setUniversities((prev) =>
          prev.map((item) => (item.id === id ? mapped : item))
        );
        setUniversitiesFromServer(true);
        return {
          ok: true,
          fromServer: true,
          message: "Universidad actualizada en el catálogo.",
        };
      } catch (error) {
        return buildUniversityError(
          error,
          "No se pudo actualizar la universidad en el servidor."
        );
      }
    },
    []
  );

  const addOrUpdateUniversity = useCallback(
    async (
      nombreYCampus: string,
      editingId?: string
    ): Promise<UniversityMutationResult> => {
      if (editingId) {
        return updateUniversity(editingId, nombreYCampus);
      }
      return createUniversity(nombreYCampus);
    },
    [createUniversity, updateUniversity]
  );

  const toggleUniversityActive = useCallback(
    async (id: string): Promise<UniversityMutationResult> => {
      if (!UUID_REGEX.test(id)) {
        return {
          ok: false,
          fromServer: false,
          message: "Esta universidad es solo de referencia local y no existe en el servidor.",
        };
      }
      const target = universities.find((u) => u.id === id);
      const nextActive = target ? !target.activa : true;
      try {
        const updated = await authApi.cambiarEstadoUniversidadAdmin(id, nextActive);
        const mapped = mapUniversidadAdminToItem(updated);
        setUniversities((prev) => prev.map((item) => (item.id === id ? mapped : item)));
        setUniversitiesFromServer(true);
        return {
          ok: true,
          fromServer: true,
          message: nextActive ? "Universidad activada" : "Universidad desactivada",
        };
      } catch (error) {
        return buildUniversityError(
          error,
          "No se pudo cambiar el estado de la universidad en el servidor."
        );
      }
    },
    [universities]
  );

  const refreshExploration = useCallback(
    async (filtros?: {
      universidadId?: string;
      distanciaMaxKm?: number;
      precioMaxMxn?: number;
      soloIndividual?: boolean;
      paraQuien?: "SoloMujeres" | "SoloHombres" | "Mixto";
    }) => {
      setIsLoadingExploration(true);
      try {
        const cleanUniId =
          filtros?.universidadId && UUID_REGEX.test(filtros.universidadId)
            ? filtros.universidadId
            : undefined;
        const queryPayload = {
          ...filtros,
          universidadId: cleanUniId,
        };
        const [{ items, pagination }, pins] = await Promise.all([
          authApi.explorarListaConMeta(queryPayload),
          authApi.explorarMapa(queryPayload).catch(() => [] as UnidadMapaResponse[]),
        ]);
        if (Array.isArray(items) && items.length > 0) {
          setServerListings(items.map((item, idx) => mapTarjetaResponseToListing(item, idx)));
          setMapPins(Array.isArray(pins) ? pins : []);
          setTotalExplorationCount(pagination.totalCount ?? items.length);
          setExplorationFromServer(true);
          return;
        }
        // Si el backend responde 200 OK con [] (sin publicaciones aprobadas aún),
        // se activan los espacios de ejemplo (REFERENCE_LISTINGS) para exploración y mapa.
        setServerListings([]);
        setMapPins(Array.isArray(pins) && pins.length > 0 ? pins : []);
        setTotalExplorationCount(REFERENCE_LISTINGS.length);
        setExplorationFromServer(false);
      } catch {
        setServerListings([]);
        setMapPins([]);
        setTotalExplorationCount(REFERENCE_LISTINGS.length);
        setExplorationFromServer(false);
      } finally {
        setIsLoadingExploration(false);
      }
    },
    []
  );

  const refreshMyMapPin = useCallback(async () => {
    if (!isAuthenticated) {
      setMyMapPin(null);
      return;
    }
    try {
      const pin = await authApi.obtenerEstadoMiPublicacionMapa();
      setMyMapPin(pin);
    } catch {
      setMyMapPin(null);
    }
  }, [isAuthenticated]);

  const refreshFavorites = useCallback(async () => {
    if (!isAuthenticated) {
      return;
    }
    setIsLoadingFavorites(true);
    try {
      const { items, pagination } = await authApi.listarFavoritosConMeta(1, 20);
      if (Array.isArray(items)) {
        const serverIds = items.map((f) => f.unidadId || f.tarjeta.id);
        setFavoriteIds((prev) => {
          const localOnlyIds = prev.filter((id) => !UUID_REGEX.test(id));
          const pendingEnsuredIds = Array.from(inFlightEnsureFavoriteIdsRef.current);
          return Array.from(new Set([...localOnlyIds, ...serverIds, ...pendingEnsuredIds]));
        });
        setTotalFavoritesCount(pagination.totalCount ?? items.length);
        if (items.length > 0) {
          setServerListings((prev) => {
            const existingIds = new Set(prev.map((p) => p.id));
            const newItems = items
              .filter((f) => !existingIds.has(f.unidadId || f.tarjeta.id))
              .map((f, idx) => mapFavoritoResponseToListing(f, idx));
            return [...prev, ...newItems];
          });
        }
      }
    } catch {
      // Mantiene estado local de favoritos si EP-M07-03 falla por red o no está publicado
    } finally {
      setIsLoadingFavorites(false);
    }
  }, [isAuthenticated]);

  const toggleFavorite = useCallback(
    async (unitId: string): Promise<{ saved: boolean; notice: string }> => {
      const currentlySaved = favoriteIds.includes(unitId);
      if (togglingFavoriteIds.includes(unitId)) {
        return {
          saved: currentlySaved,
          notice: "Actualizando favorito, espera un momento...",
        };
      }

      const nextSaved = !currentlySaved;
      setTogglingFavoriteIds((prev) => [...prev, unitId]);
      setFavoriteIds((prev) =>
        currentlySaved ? prev.filter((id) => id !== unitId) : [...prev, unitId]
      );
      setTotalFavoritesCount((prev) => Math.max(0, prev + (nextSaved ? 1 : -1)));

      if (isAuthenticated && UUID_REGEX.test(unitId)) {
        try {
          if (currentlySaved) {
            await authApi.eliminarFavorito(unitId);
          } else {
            await authApi.guardarFavorito(unitId);
          }
          return {
            saved: nextSaved,
            notice: nextSaved
              ? "Alojamiento guardado en favoritos"
              : "Alojamiento retirado de favoritos",
          };
        } catch (error) {
          setFavoriteIds((prev) =>
            currentlySaved
              ? Array.from(new Set([...prev, unitId]))
              : prev.filter((id) => id !== unitId)
          );
          setTotalFavoritesCount((prev) => Math.max(0, prev + (nextSaved ? -1 : 1)));
          const errorDetail =
            error instanceof ApiClientError
              ? error.detail || error.message
              : "No se pudo actualizar favoritos en el servidor.";
          return {
            saved: currentlySaved,
            notice: errorDetail,
          };
        } finally {
          setTogglingFavoriteIds((prev) => prev.filter((id) => id !== unitId));
        }
      }

      setTogglingFavoriteIds((prev) => prev.filter((id) => id !== unitId));
      return {
        saved: nextSaved,
        notice: nextSaved
          ? "Alojamiento guardado en favoritos"
          : "Alojamiento retirado de favoritos",
      };
    },
    [favoriteIds, isAuthenticated, togglingFavoriteIds]
  );

  const ensureFavorite = useCallback(
    async (unitId: string): Promise<{ saved: boolean; notice: string }> => {
      inFlightEnsureFavoriteIdsRef.current.add(unitId);
      setFavoriteIds((prev) => Array.from(new Set([...prev, unitId])));

      if (isAuthenticated && UUID_REGEX.test(unitId)) {
        try {
          await authApi.guardarFavorito(unitId);
        } catch (error) {
          // 409 significa que ya estaba guardado en el servidor (idempotente)
          if (!(error instanceof ApiClientError && error.status === 409)) {
            inFlightEnsureFavoriteIdsRef.current.delete(unitId);
            const errorDetail =
              error instanceof ApiClientError
                ? error.detail || error.message
                : "No se pudo actualizar favoritos en el servidor.";
            return {
              saved: false,
              notice: errorDetail,
            };
          }
        } finally {
          inFlightEnsureFavoriteIdsRef.current.delete(unitId);
        }
      } else {
        inFlightEnsureFavoriteIdsRef.current.delete(unitId);
      }

      return {
        saved: true,
        notice: "Alojamiento guardado en favoritos",
      };
    },
    [isAuthenticated]
  );

  const addVisitRequest = useCallback((visit: VisitRequestItem) => {
    setVisitRequests((prev) => [...prev, visit]);
  }, []);

  const addUserReport = useCallback((report: UserReportItem) => {
    setUserReports((prev) => [...prev, report]);
  }, []);

  const resetDraftPublication = useCallback(() => {
    setDraftProperty(initialDraftProperty);
    setDraftUnit(initialDraftUnit);
  }, []);

  const publishCompletedUnit = useCallback(
    (unitId?: string): ListingItem => {
      const id = unitId || `pub-${Date.now()}`;
      const displayName = draftUnit.title.trim() || "Habitación UniHome";
      const propLabel = draftProperty.name.trim() || "Propiedad UniHome";
      const isExistingLandlord =
        profile?.etiquetaCuenta === "ConEspaciosPublicados";

      const newListing: ListingItem = {
        id,
        title: draftUnit.category,
        name: `${displayName} · ${propLabel}`,
        price: Number(draftUnit.price) || 4200,
        distance:
          draftProperty.km <= 1.5
            ? `${Math.max(2, Math.round(draftProperty.km * 12))} min caminando`
            : `${Math.round(draftProperty.km * 4 + 4)} min en transporte`,
        km: draftProperty.km,
        type: draftUnit.occupancy === "Individual" ? "Individual" : "Compartido",
        photo: draftUnit.photos[0] ?? DEFAULT_PHOTOS[0],
        gallery:
          draftUnit.photos.length > 0 ? [...draftUnit.photos] : [DEFAULT_PHOTOS[0]],
        furniture: draftUnit.furnished,
        size: `${draftUnit.size || "20"} m²`,
        bath: draftUnit.bath,
        places: `${draftUnit.occupancy === "Individual" ? "1" : draftUnit.places || "2"} lugares · 0 inquilinos`,
        items:
          draftUnit.furnished === "Sin muebles"
            ? "Sin mobiliario incluido"
            : draftUnit.furniture || "Cama, escritorio, clóset",
        status: isExistingLandlord ? "Disponible" : "En revisión",
        gender:
          draftUnit.gender === "Solo mujeres"
            ? "Solo mujeres"
            : draftUnit.gender === "Solo hombres"
              ? "Solo hombres"
              : "Mixto",
        property:
          draftProperty.kind === "Edificio" && draftUnit.floor
            ? `Edificio · ${draftUnit.floor}`
            : draftProperty.kind,
        landlord: profile?.nombreCompleto || userEmail || "Arrendador UniHome",
        verifiedLandlord: isExistingLandlord,
        deposit: Number(draftUnit.deposit) || 0,
        minTerm: draftUnit.minTerm,
        availableFrom: draftUnit.availableFrom,
        contract: draftUnit.contract,
        pin: draftProperty.pin,
        address: draftProperty.address,
        university: draftProperty.universityName,
        zone: draftProperty.zone,
        rules: draftProperty.rules,
        services: draftUnit.services.map((s) => ({ ...s })),
        reviews: [],
      };

      setPublishedListings((prev) => [...prev, newListing]);
      return newListing;
    },
    [draftProperty, draftUnit, profile, userEmail]
  );

  // El catálogo público de universidades funciona con o sin sesión activa (modo invitado + autenticado)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial del catálogo público
    void refreshUniversities();
  }, [refreshUniversities]);

  // Al autenticarse, intenta cargar perfil, favoritos y pin privado reales del backend
  useEffect(() => {
    if (isAuthenticated) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial al iniciar sesión
      refreshProfile();
      refreshFavorites();
      refreshMyMapPin();
    } else {
      setProfile(null);
      setProfileFromServer(false);
      setMyMapPin(null);
      setFavoriteIds([]);
      setTogglingFavoriteIds([]);
      setTotalFavoritesCount(0);
      setPublishedListings([]);
    }
  }, [
    isAuthenticated,
    refreshProfile,
    refreshFavorites,
    refreshMyMapPin,
  ]);

  const combinedListings = [
    ...(explorationFromServer ? serverListings : REFERENCE_LISTINGS),
    ...publishedListings,
  ];

  return (
    <AppDataContext.Provider
      value={{
        profile,
        profileFromServer,
        refreshProfile,
        updateLocalProfile,
        phone,
        universities,
        universitiesFromServer,
        isLoadingUniversities,
        totalAdminUniversitiesCount,
        refreshUniversities,
        refreshAdminUniversities,
        createUniversity,
        updateUniversity,
        addOrUpdateUniversity,
        toggleUniversityActive,
        listings: combinedListings,
        publishedListings,
        mapPins,
        myMapPin,
        refreshMyMapPin,
        explorationFromServer,
        isLoadingExploration,
        totalExplorationCount,
        loadDemoCatalog,
        refreshExploration,
        favoriteIds,
        isLoadingFavorites,
        togglingFavoriteIds,
        totalFavoritesCount,
        toggleFavorite,
        ensureFavorite,
        refreshFavorites,
        visitRequests,
        addVisitRequest,
        userReports,
        addUserReport,
        prefs,
        setPrefs,
        termsAccepted,
        setTermsAccepted,
        draftProperty,
        setDraftProperty,
        draftUnit,
        setDraftUnit,
        resetDraftPublication,
        publishCompletedUnit,
      }}
    >
      {children}
    </AppDataContext.Provider>
  );
};

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) {
    throw new Error("useAppData debe usarse dentro de un AppDataProvider");
  }
  return ctx;
}

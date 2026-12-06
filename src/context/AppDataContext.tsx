import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import * as SecureStore from "expo-secure-store";
import {
  DEFAULT_PHOTOS,
  kmFromPin,
  type ListingItem,
  mapFavoritoResponseToListing,
  mapTarjetaResponseToListing,
  mapUniversidadAdminToItem,
  mapUniversidadResumenToItem,
  REFERENCE_LISTINGS,
  REFERENCE_UNIVERSITIES,
  resolveUniversityCoords,
  type ServiceItem,
  type UniversityCatalogItem,
  unprojectMapToLatLng,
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

const VISITS_STORAGE_KEY = "unihome_visits_v1";
const VISIT_SCHEDULE_STORAGE_KEY = "unihome_visit_schedule_v1";

export type VisitRequestStatus =
  | "Pendiente"
  | "Confirmada"
  | "Rechazada"
  | "Cancelada";

export type WeekdayCode = "Lun" | "Mar" | "Mié" | "Jue" | "Vie" | "Sáb" | "Dom";

export const VISIT_WEEKDAYS: WeekdayCode[] = [
  "Lun",
  "Mar",
  "Mié",
  "Jue",
  "Vie",
  "Sáb",
  "Dom",
];

export const VISIT_MORNING_SLOTS = ["09:00", "10:00", "11:00"];
export const VISIT_AFTERNOON_SLOTS = [
  "12:00",
  "13:00",
  "14:00",
  "15:00",
  "16:00",
  "17:00",
  "18:00",
];

export interface VisitRequestItem {
  requestId?: string;
  id: string;
  unitName: string;
  landlord: string;
  requesterName?: string;
  requesterEmail?: string;
  day: string;
  fechaIso?: string;
  time: string;
  note?: string;
  cancelReason?: string;
  status?: VisitRequestStatus;
}

export interface LandlordVisitSchedule {
  days: WeekdayCode[];
  slots: string[];
  slotsByDay?: Partial<Record<WeekdayCode, string[]>>;
}

const DEFAULT_VISIT_DAYS: WeekdayCode[] = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const DEFAULT_VISIT_SLOTS: string[] = ["10:00", "11:00", "12:00", "16:00", "17:00"];

export function buildSlotsByDayFromLegacy(
  days: WeekdayCode[],
  slots: string[]
): Record<WeekdayCode, string[]> {
  const map = {} as Record<WeekdayCode, string[]>;
  for (const d of VISIT_WEEKDAYS) {
    map[d] = days.includes(d) ? [...slots] : [];
  }
  return map;
}

export function getSlotsForWeekday(
  schedule: LandlordVisitSchedule | undefined,
  day: WeekdayCode
): string[] {
  if (!schedule) return [...DEFAULT_VISIT_SLOTS];
  if (schedule.slotsByDay && Array.isArray(schedule.slotsByDay[day])) {
    return schedule.slotsByDay[day]!;
  }
  return schedule.days.includes(day) ? schedule.slots : [];
}

export function formatVisitScheduleSummary(schedule: LandlordVisitSchedule): string {
  const activeDays = schedule.days.filter((d) => getSlotsForWeekday(schedule, d).length > 0);
  if (activeDays.length === 0) {
    return "Sin días activos · Configura tus horarios";
  }
  const firstSlots = [...getSlotsForWeekday(schedule, activeDays[0])].sort();
  const firstKey = firstSlots.join(",");
  const allEqual = activeDays.every(
    (d) => [...getSlotsForWeekday(schedule, d)].sort().join(",") === firstKey
  );
  const daysLabel = activeDays.length === 1 ? "1 día activo" : `${activeDays.length} días activos`;
  if (allEqual) {
    const slotsLabel =
      firstSlots.length === 1 ? "1 horario" : `${firstSlots.length} horarios`;
    return `${daysLabel} · ${slotsLabel} (9:00–19:00)`;
  }
  return `${daysLabel} · Horarios personalizados`;
}

export interface UpcomingVisitDateOption {
  label: string;
  weekday: WeekdayCode;
  fechaIso: string;
  slots: string[];
}

const JS_DAY_TO_WEEKDAY_MAP: WeekdayCode[] = [
  "Dom",
  "Lun",
  "Mar",
  "Mié",
  "Jue",
  "Vie",
  "Sáb",
];

const MONTHS_SHORT_ES = [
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

export function buildUpcomingVisitDates(
  schedule: LandlordVisitSchedule | undefined,
  limit = 7
): UpcomingVisitDateOption[] {
  const result: UpcomingVisitDateOption[] = [];
  const today = new Date();
  for (let offset = 1; offset <= 14 && result.length < limit; offset++) {
    const candidate = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() + offset
    );
    const weekday = JS_DAY_TO_WEEKDAY_MAP[candidate.getDay()];
    const yyyy = candidate.getFullYear();
    const mm = String(candidate.getMonth() + 1).padStart(2, "0");
    const dd = String(candidate.getDate()).padStart(2, "0");
    result.push({
      label: `${weekday} ${candidate.getDate()} ${MONTHS_SHORT_ES[candidate.getMonth()]}`,
      weekday,
      fechaIso: `${yyyy}-${mm}-${dd}`,
      slots: getSlotsForWeekday(schedule, weekday),
    });
  }
  return result;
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
  latitud?: number;
  longitud?: number;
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
  explorationError: string | null;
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
  addVisitRequest: (visit: VisitRequestItem) => { ok: boolean; error?: string };
  updateVisitRequestStatus: (
    requestId: string,
    nextStatus: VisitRequestStatus,
    cancelReason?: string
  ) => void;
  isVisitSlotOccupied: (unitId: string, dayLabelOrIso: string, time: string) => boolean;
  landlordVisitSchedule: LandlordVisitSchedule;
  setLandlordVisitSchedule: React.Dispatch<React.SetStateAction<LandlordVisitSchedule>>;
  refreshVisits?: () => Promise<void>;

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

const initialPinCoord = unprojectMapToLatLng(
  { leftPercent: 36, topPercent: 58 },
  REFERENCE_UNIVERSITIES[0]
);

const initialDraftProperty: DraftPropertyState = {
  name: "",
  kind: "Departamento",
  address: "",
  colonia: "",
  piso: "",
  numeroUnidad: "",
  universityId: REFERENCE_UNIVERSITIES[0].id,
  universityName: REFERENCE_UNIVERSITIES[0].nombreYCampus,
  km: kmFromPin([36, 58], REFERENCE_UNIVERSITIES[0]),
  pin: [36, 58],
  latitud: initialPinCoord.latitud,
  longitud: initialPinCoord.longitud,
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
  const universitiesRef = useRef<UniversityCatalogItem[]>(REFERENCE_UNIVERSITIES);
  useEffect(() => {
    universitiesRef.current = universities;
  }, [universities]);
  const [universitiesFromServer, setUniversitiesFromServer] = useState(false);
  const [isLoadingUniversities, setIsLoadingUniversities] = useState(false);
  const [totalAdminUniversitiesCount, setTotalAdminUniversitiesCount] = useState(0);

  const [serverListings, setServerListings] = useState<ListingItem[]>([]);
  const [publishedListings, setPublishedListings] = useState<ListingItem[]>([]);
  const [mapPins, setMapPins] = useState<UnidadMapaResponse[]>([]);
  const [myMapPin, setMyMapPin] = useState<MiPublicacionMapaResponse | null>(null);
  const [explorationFromServer, setExplorationFromServer] = useState(false);
  const [explorationError, setExplorationError] = useState<string | null>(null);
  const [isLoadingExploration, setIsLoadingExploration] = useState(false);
  const [totalExplorationCount, setTotalExplorationCount] = useState(0);

  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [isLoadingFavorites, setIsLoadingFavorites] = useState(false);
  const [togglingFavoriteIds, setTogglingFavoriteIds] = useState<string[]>([]);
  const inFlightEnsureFavoriteIdsRef = useRef<Set<string>>(new Set());
  const [totalFavoritesCount, setTotalFavoritesCount] = useState(0);
  const [visitRequests, setVisitRequests] = useState<VisitRequestItem[]>([]);
  const [landlordVisitSchedule, setLandlordVisitScheduleState] =
    useState<LandlordVisitSchedule>({
      days: [...DEFAULT_VISIT_DAYS],
      slots: [...DEFAULT_VISIT_SLOTS],
      slotsByDay: buildSlotsByDayFromLegacy(DEFAULT_VISIT_DAYS, DEFAULT_VISIT_SLOTS),
    });

  const hydrateLocalVisits = useCallback(async (isMounted?: () => boolean) => {
    const [rawVisits, rawSchedule] = await Promise.all([
      SecureStore.getItemAsync(VISITS_STORAGE_KEY).catch(() => null),
      SecureStore.getItemAsync(VISIT_SCHEDULE_STORAGE_KEY).catch(() => null),
    ]);
    if (isMounted && !isMounted()) return;
    if (rawVisits) {
      try {
        const parsed = JSON.parse(rawVisits) as unknown;
        if (Array.isArray(parsed)) {
          setVisitRequests((prev) => {
            const existingIds = new Set(
              prev.map((p, i) => p.requestId || `${p.id}-${i}`)
            );
            const fromDisk = (parsed as VisitRequestItem[]).filter(
              (v, i) =>
                v &&
                typeof v.id === "string" &&
                !existingIds.has(v.requestId || `${v.id}-${i}`)
            );
            return [...fromDisk, ...prev];
          });
        }
      } catch {
        // Ignorar JSON corrupto
      }
    }
    if (rawSchedule) {
      try {
        const parsed = JSON.parse(rawSchedule) as Partial<LandlordVisitSchedule>;
        if (Array.isArray(parsed?.days) && Array.isArray(parsed?.slots)) {
          const parsedDays = parsed.days as WeekdayCode[];
          const parsedSlots = parsed.slots as string[];
          const slotsByDay =
            parsed.slotsByDay && typeof parsed.slotsByDay === "object"
              ? parsed.slotsByDay
              : buildSlotsByDayFromLegacy(parsedDays, parsedSlots);
          setLandlordVisitScheduleState({
            days: parsedDays,
            slots: parsedSlots,
            slotsByDay,
          });
        }
      } catch {
        // Ignorar JSON corrupto
      }
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    void SecureStore.deleteItemAsync("unihome_rented_units_v1").catch(() => {});
    void Promise.resolve().then(() => hydrateLocalVisits(() => mounted));
    return () => {
      mounted = false;
    };
  }, [hydrateLocalVisits]);

  const setLandlordVisitSchedule: React.Dispatch<
    React.SetStateAction<LandlordVisitSchedule>
  > = useCallback(
    (updater) => {
      setLandlordVisitScheduleState((prev) => {
        const next = typeof updater === "function" ? updater(prev) : updater;
        void SecureStore.setItemAsync(
          VISIT_SCHEDULE_STORAGE_KEY,
          JSON.stringify(next)
        ).catch(() => {});
        if (
          (status === "ConSesion" || status === "Renovando") &&
          typeof authApi.guardarMisHorariosVisita === "function"
        ) {
          void authApi
            .guardarMisHorariosVisita({
              days: next.days,
              slots: next.slots,
              slotsByDay: next.slotsByDay,
            })
            .catch(() => {});
        }
        return next;
      });
    },
    [status]
  );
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
      setExplorationError(null);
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
        const availableItems = Array.isArray(items)
          ? items.filter((item) => {
              const occ = (item as { estadoOcupacion?: string }).estadoOcupacion;
              return occ !== "Ocupado" && occ !== "Mantenimiento";
            })
          : [];
        if (availableItems.length > 0) {
          const availableIds = new Set(availableItems.map((i) => i.id));
          const filteredPins = Array.isArray(pins)
            ? pins.filter((p) => !items.some((i) => i.id === p.id) || availableIds.has(p.id))
            : [];
          const pinById = new Map(filteredPins.map((p) => [p.id, p]));
          const matchedUni = cleanUniId
            ? universitiesRef.current.find((u) => u.id === cleanUniId)
            : universitiesRef.current[0];
          const campusCoord = matchedUni
            ? { latitud: matchedUni.latitud, longitud: matchedUni.longitud }
            : null;
          setServerListings(
            availableItems.map((item, idx) => {
              const pin = pinById.get(item.id);
              const itemCoord = pin
                ? { latitud: pin.latitud, longitud: pin.longitud }
                : null;
              return mapTarjetaResponseToListing(item, idx, itemCoord, campusCoord);
            })
          );
          setMapPins(filteredPins);
          setTotalExplorationCount(
            availableItems.length === items.length
              ? (pagination.totalCount ?? availableItems.length)
              : availableItems.length
          );
          setExplorationFromServer(true);
          setExplorationError(null);
          return;
        }
        // Si el backend responde 200 OK con [] (sin publicaciones aprobadas aún),
        // se muestra estado vacío real en lugar de anuncios ficticios.
        setServerListings([]);
        setMapPins([]);
        setTotalExplorationCount(0);
        setExplorationFromServer(true);
        setExplorationError(null);
      } catch (error) {
        setServerListings([]);
        setMapPins([]);
        setTotalExplorationCount(0);
        setExplorationFromServer(false);
        setExplorationError(
          error instanceof ApiClientError
            ? error.detail || error.message
            : "No pudimos cargar los alojamientos cercanos. Revisa tu conexión."
        );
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

  const isVisitSlotOccupied = useCallback(
    (unitId: string, dayLabelOrIso: string, time: string): boolean => {
      return visitRequests.some((v) => {
        const activeStatus = (v.status ?? "Pendiente") === "Pendiente" || v.status === "Confirmada";
        if (!activeStatus) return false;
        const sameDay = v.fechaIso
          ? v.fechaIso === dayLabelOrIso || v.day === dayLabelOrIso
          : v.day === dayLabelOrIso;
        return v.id === unitId && sameDay && v.time === time;
      });
    },
    [visitRequests]
  );

  const addVisitRequest = useCallback(
    (visit: VisitRequestItem): { ok: boolean; error?: string } => {
      const targetDay = visit.fechaIso || visit.day;
      const collision = visitRequests.some((v) => {
        const activeStatus = (v.status ?? "Pendiente") === "Pendiente" || v.status === "Confirmada";
        if (!activeStatus) return false;
        const sameDay = v.fechaIso
          ? v.fechaIso === targetDay || v.day === visit.day
          : v.day === visit.day;
        return v.id === visit.id && sameDay && v.time === visit.time;
      });
      if (collision) {
        return {
          ok: false,
          error:
            "Ese horario ya está ocupado por otra visita pendiente o confirmada. Elige otro horario disponible.",
        };
      }
      const tempRequestId =
        visit.requestId || `visit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setVisitRequests((prev) => {
        const next = [
          ...prev,
          {
            ...visit,
            requestId: tempRequestId,
            status: visit.status ?? "Pendiente",
          },
        ];
        void SecureStore.setItemAsync(VISITS_STORAGE_KEY, JSON.stringify(next)).catch(
          () => {}
        );
        return next;
      });

      if (
        isAuthenticated &&
        UUID_REGEX.test(visit.id) &&
        visit.fechaIso &&
        typeof authApi.solicitarVisitaUnidad === "function"
      ) {
        void authApi
          .solicitarVisitaUnidad(visit.id, {
            fechaIso: visit.fechaIso,
            time: visit.time,
            note: visit.note ?? null,
          })
          .then((serverItem) => {
            if (!serverItem?.requestId) return;
            setVisitRequests((prev) => {
              const next = prev.map((v) =>
                v.requestId === tempRequestId
                  ? {
                      ...v,
                      requestId: serverItem.requestId,
                      day: serverItem.day || v.day,
                      fechaIso: serverItem.fechaIso || v.fechaIso,
                      time: serverItem.time || v.time,
                      status: serverItem.status ?? v.status,
                      requesterEmail: serverItem.requesterEmail ?? v.requesterEmail,
                    }
                  : v
              );
              void SecureStore.setItemAsync(VISITS_STORAGE_KEY, JSON.stringify(next)).catch(
                () => {}
              );
              return next;
            });
          })
          .catch(() => {
            setVisitRequests((prev) => {
              const next = prev.filter((v) => v.requestId !== tempRequestId);
              void SecureStore.setItemAsync(VISITS_STORAGE_KEY, JSON.stringify(next)).catch(
                () => {}
              );
              return next;
            });
          });
      }
      return { ok: true };
    },
    [isAuthenticated, visitRequests]
  );

  const updateVisitRequestStatus = useCallback(
    (requestId: string, nextStatus: VisitRequestStatus, cancelReason?: string) => {
      const cleanReason = cancelReason?.trim();
      setVisitRequests((prev) => {
        const next = prev.map((v, idx) => {
          const currentKey = v.requestId || `${v.id}-${idx}`;
          if (currentKey === requestId || v.requestId === requestId) {
            return {
              ...v,
              status: nextStatus,
              ...(cleanReason ? { cancelReason: cleanReason } : {}),
            };
          }
          return v;
        });
        void SecureStore.setItemAsync(VISITS_STORAGE_KEY, JSON.stringify(next)).catch(
          () => {}
        );
        return next;
      });
      if (
        isAuthenticated &&
        UUID_REGEX.test(requestId) &&
        typeof authApi.cambiarEstadoVisita === "function"
      ) {
        void authApi
          .cambiarEstadoVisita(requestId, {
            status: nextStatus,
            cancelReason: cleanReason ?? null,
          })
          .catch(() => {});
      }
    },
    [isAuthenticated]
  );

  const refreshVisits = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const [scheduleRes, studentRes, landlordRes] = await Promise.all([
        typeof authApi.obtenerMisHorariosVisita === "function"
          ? authApi.obtenerMisHorariosVisita().catch(() => null)
          : Promise.resolve(null),
        typeof authApi.listarVisitas === "function"
          ? authApi.listarVisitas("estudiante").catch(() => null)
          : Promise.resolve(null),
        typeof authApi.listarVisitas === "function"
          ? authApi.listarVisitas("arrendador").catch(() => null)
          : Promise.resolve(null),
      ]);

      if (scheduleRes && Array.isArray(scheduleRes.days) && Array.isArray(scheduleRes.slots)) {
        const days = scheduleRes.days as WeekdayCode[];
        const slots = scheduleRes.slots;
        const slotsByDay =
          scheduleRes.slotsByDay && typeof scheduleRes.slotsByDay === "object"
            ? (scheduleRes.slotsByDay as Partial<Record<WeekdayCode, string[]>>)
            : buildSlotsByDayFromLegacy(days, slots);
        const nextSchedule: LandlordVisitSchedule = { days, slots, slotsByDay };
        setLandlordVisitScheduleState(nextSchedule);
        void SecureStore.setItemAsync(
          VISIT_SCHEDULE_STORAGE_KEY,
          JSON.stringify(nextSchedule)
        ).catch(() => {});
      }

      const mergedMap = new Map<string, VisitRequestItem>();
      const serverItems = [
        ...(Array.isArray(studentRes?.items) ? studentRes.items : []),
        ...(Array.isArray(landlordRes?.items) ? landlordRes.items : []),
      ];
      if (studentRes !== null || landlordRes !== null) {
        for (const item of serverItems) {
          if (!item?.requestId) continue;
          mergedMap.set(item.requestId, {
            requestId: item.requestId,
            id: item.id,
            unitName: item.unitName,
            landlord: item.landlord,
            requesterName: item.requesterName,
            requesterEmail: item.requesterEmail ?? undefined,
            day: item.day,
            fechaIso: item.fechaIso,
            time: item.time,
            note: item.note ?? undefined,
            cancelReason: item.cancelReason ?? undefined,
            status: item.status,
          });
        }
        const nextVisits = Array.from(mergedMap.values());
        setVisitRequests(nextVisits);
        void SecureStore.setItemAsync(VISITS_STORAGE_KEY, JSON.stringify(nextVisits)).catch(
          () => {}
        );
      }
    } catch {
      // Mantiene estado local si falla la red
    }
  }, [isAuthenticated]);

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
        latitud:
          draftProperty.latitud ??
          unprojectMapToLatLng(
            {
              leftPercent: draftProperty.pin[0],
              topPercent: draftProperty.pin[1],
            },
            resolveUniversityCoords(
              draftProperty.universityName,
              draftProperty.universityId
            )
          ).latitud,
        longitud:
          draftProperty.longitud ??
          unprojectMapToLatLng(
            {
              leftPercent: draftProperty.pin[0],
              topPercent: draftProperty.pin[1],
            },
            resolveUniversityCoords(
              draftProperty.universityName,
              draftProperty.universityId
            )
          ).longitud,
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
      void Promise.resolve()
        .then(() => hydrateLocalVisits())
        .then(() => refreshVisits());
    } else {
      setProfile(null);
      setProfileFromServer(false);
      setPhone("");
      setMyMapPin(null);
      setFavoriteIds([]);
      setTogglingFavoriteIds([]);
      setTotalFavoritesCount(0);
      setPublishedListings([]);
      setVisitRequests([]);
      setUserReports([]);
      setTermsAccepted(false);
      setDraftProperty(initialDraftProperty);
      setDraftUnit(initialDraftUnit);
    }
  }, [
    hydrateLocalVisits,
    isAuthenticated,
    refreshProfile,
    refreshFavorites,
    refreshMyMapPin,
    refreshVisits,
  ]);

  const combinedListings = [
    ...serverListings,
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
        explorationError,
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
        updateVisitRequestStatus,
        isVisitSlotOccupied,
        landlordVisitSchedule,
        setLandlordVisitSchedule,
        refreshVisits,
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

export function useOptionalAppData(): AppDataContextValue | undefined {
  return useContext(AppDataContext);
}

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) {
    throw new Error("useAppData debe usarse dentro de un AppDataProvider");
  }
  return ctx;
}

import type { ImageSourcePropType } from "react-native";
import salaPhoto from "../assets/alojamiento-sala.jpg";
import comedorPhoto from "../assets/alojamiento-comedor.jpg";
import estudiantesPhoto from "../assets/estudiantes-alojamiento.jpg";
import {
  type BanoUnidad,
  buildPhotoUrl,
  type EtiquetaCuenta,
  type FavoritoResponse,
  type MobiliarioUnidad,
  type ModalidadServicioUnidad,
  type NombreServicioUnidad,
  type OcupacionUnidad,
  type ParaQuienUnidad,
  type TipoPropiedad,
  type TipoUnidad,
  type UnidadFichaResponse,
  type UnidadTarjetaResponse,
  type UniversidadAdminResponse,
  type UniversidadResumenResponse,
} from "../services/authApi";
import { sessionStorage } from "../services/sessionStorage";
import {
  calculateDistanceKm,
  DEFAULT_UTTT_COORD,
  type GeoCoord,
  type MapProjectionOptions,
  projectLatLngToMap,
  unprojectMapToLatLng,
} from "../utils/geoMap";

export { calculateDistanceKm, projectLatLngToMap, unprojectMapToLatLng };

export type ListingPhoto = number | string;

export interface ReviewItem {
  name: string;
  rating: number;
  date: string;
  text: string;
}

export interface ServiceItem {
  name: string;
  included: boolean;
  amount: string;
}

export interface ListingItem {
  id: string;
  title: string;
  name: string;
  price: number;
  distance: string;
  km: number;
  type: "Individual" | "Compartido";
  photo: ListingPhoto;
  gallery: ListingPhoto[];
  furniture: string;
  size: string;
  bath: string;
  places: string;
  items: string;
  status: "Disponible" | "Ocupada" | "En revisión";
  gender: "Solo mujeres" | "Solo hombres" | "Mixto";
  property: string;
  landlord: string;
  verifiedLandlord: boolean;
  deposit: number;
  minTerm: string;
  availableFrom: string;
  contract: string;
  pin: [number, number]; // coordenadas porcentuales [left%, top%] sobre CampusMap
  latitud?: number;
  longitud?: number;
  zone: string;
  rules: string;
  address?: string;
  university?: string;
  services: ServiceItem[];
  reviews: ReviewItem[];
  isFromBackend?: boolean;
}

export interface UniversityCatalogItem {
  id: string;
  nombreYCampus: string;
  siglas: string;
  nombre: string;
  ciudad: string;
  activa: boolean;
  latitud: number;
  longitud: number;
  fechaAlta?: string;
  isFromBackend?: boolean;
}

export const DEFAULT_PHOTOS = [salaPhoto, comedorPhoto, estudiantesPhoto];

export function getListingImageSource(photo?: ListingPhoto | null): ImageSourcePropType {
  if (typeof photo === "number") {
    return photo;
  }
  if (typeof photo === "string") {
    const trimmed = photo.trim();
    if (!trimmed) {
      return salaPhoto;
    }
    if (/^(file|content|data):/i.test(trimmed)) {
      return { uri: trimmed };
    }
    const uri = buildPhotoUrl(trimmed);
    if (uri.includes("/api/v1/fotos/")) {
      const token = sessionStorage.getAccessToken?.() ?? null;
      return token
        ? { uri, headers: { Authorization: `Bearer ${token}` } }
        : { uri };
    }
    return { uri };
  }
  return salaPhoto;
}

export function resolveUniversityCoords(
  nombreYCampus: string,
  id = ""
): { latitud: number; longitud: number } {
  const normalized = `${nombreYCampus} ${id}`.toLowerCase();
  if (normalized.includes("uttt") || normalized.includes("tula")) {
    return { latitud: 20.00921, longitud: -99.34279 };
  }
  if (normalized.includes("buap")) {
    return { latitud: 19.00434, longitud: -98.2017 };
  }
  if (normalized.includes("udlap") || normalized.includes("cholula")) {
    return { latitud: 19.0543, longitud: -98.2837 };
  }
  if (normalized.includes("monterrey") || normalized.includes("itesm")) {
    return { latitud: 19.01815, longitud: -98.24113 };
  }
  if (normalized.includes("upaep")) {
    return { latitud: 19.0485, longitud: -98.2163 };
  }
  if (normalized.includes("unam")) {
    return { latitud: 19.32889, longitud: -99.18722 };
  }
  if (normalized.includes("uaeh") || normalized.includes("pachuca") && normalized.includes("autónoma")) {
    return { latitud: 20.09521, longitud: -98.71388 };
  }
  if (
    normalized.includes("politécnica de pachuca") ||
    normalized.includes("upp") ||
    normalized.includes("zempoala")
  ) {
    return { latitud: 19.97981, longitud: -98.68467 };
  }
  if (
    normalized.includes("politécnica metropolitana") ||
    normalized.includes("upmh") ||
    normalized.includes("tolcayuca")
  ) {
    return { latitud: 19.94574, longitud: -98.88987 };
  }
  if (
    normalized.includes("tecnológico de pachuca") ||
    normalized.includes("itp")
  ) {
    return { latitud: 20.08406, longitud: -98.77505 };
  }
  if (
    normalized.includes("itsoeh") ||
    normalized.includes("occidente del estado de hidalgo") ||
    normalized.includes("mixquiahuala")
  ) {
    return { latitud: 20.20551, longitud: -99.22178 };
  }
  if (normalized.includes("pachuca")) {
    return { latitud: 20.09521, longitud: -98.71388 };
  }
  if (normalized.includes("ipn") || normalized.includes("zacatenco")) {
    return { latitud: 19.5019, longitud: -99.14021 };
  }

  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) % 10000;
  }
  const dLat = ((hash % 100) - 50) * 0.00025;
  const dLng = ((Math.floor(hash / 100) % 100) - 50) * 0.00025;
  return {
    latitud: Number((DEFAULT_UTTT_COORD.latitud + dLat).toFixed(6)),
    longitud: Number((DEFAULT_UTTT_COORD.longitud + dLng).toFixed(6)),
  };
}

export const REFERENCE_UNIVERSITIES: UniversityCatalogItem[] = [
  {
    id: "uttt",
    nombreYCampus: "UTTT · Campus Tula-Tepeji",
    siglas: "UTTT",
    nombre: "Universidad Tecnológica de Tula-Tepeji",
    ciudad: "Tula de Allende, Hgo.",
    activa: true,
    latitud: 20.00921,
    longitud: -99.34279,
  },
  {
    id: "buap",
    nombreYCampus: "BUAP · Ciudad Universitaria Puebla",
    siglas: "BUAP",
    nombre: "Benemérita Universidad Autónoma de Puebla",
    ciudad: "Puebla, Pue.",
    activa: true,
    latitud: 19.00434,
    longitud: -98.2017,
  },
  {
    id: "udlap",
    nombreYCampus: "UDLAP · Campus San Andrés Cholula",
    siglas: "UDLAP",
    nombre: "Universidad de las Américas Puebla",
    ciudad: "San Andrés Cholula, Pue.",
    activa: true,
    latitud: 19.0543,
    longitud: -98.2837,
  },
  {
    id: "itesm-pue",
    nombreYCampus: "Tec de Monterrey · Campus Puebla",
    siglas: "Tec de Monterrey",
    nombre: "Tecnológico de Monterrey · Campus Puebla",
    ciudad: "Puebla, Pue.",
    activa: true,
    latitud: 19.01815,
    longitud: -98.24113,
  },
  {
    id: "upaep",
    nombreYCampus: "UPAEP · Campus Central",
    siglas: "UPAEP",
    nombre: "Universidad Popular Autónoma del Estado de Puebla",
    ciudad: "Puebla, Pue.",
    activa: true,
    latitud: 19.0485,
    longitud: -98.2163,
  },
  {
    id: "unam",
    nombreYCampus: "UNAM · Ciudad Universitaria",
    siglas: "UNAM",
    nombre: "Universidad Nacional Autónoma de México · CU",
    ciudad: "Ciudad de México",
    activa: true,
    latitud: 19.32889,
    longitud: -99.18722,
  },
];

export function mapUniversidadResumenToItem(
  dto: UniversidadResumenResponse
): UniversityCatalogItem {
  const parts = dto.nombreYCampus.split("·").map((part) => part.trim());
  const coords = resolveUniversityCoords(dto.nombreYCampus, dto.id);
  const normalized = dto.nombreYCampus.toLowerCase();

  let siglas = parts[0] || dto.nombreYCampus;
  let ciudad = parts[1] || "";

  if (normalized.includes("tula-tepeji") || normalized.includes("uttt")) {
    siglas = "UTTT";
    if (!ciudad) ciudad = "Tula de Allende, Hgo.";
  } else if (normalized.includes("benemérita") || normalized.includes("buap")) {
    siglas = "BUAP";
    if (!ciudad) ciudad = "Puebla, Pue.";
  } else if (normalized.includes("américas puebla") || normalized.includes("udlap")) {
    siglas = "UDLAP";
    if (!ciudad) ciudad = "San Andrés Cholula, Pue.";
  } else if (normalized.includes("autónoma de méxico") || normalized.includes("unam")) {
    siglas = "UNAM";
    if (!ciudad) ciudad = "Ciudad de México";
  } else if (normalized.includes("autónoma del estado de hidalgo") || normalized.includes("uaeh")) {
    siglas = "UAEH";
    if (!ciudad) ciudad = "Pachuca, Hgo.";
  } else if (normalized.includes("tecnológico de pachuca") || normalized.includes("(itp)")) {
    siglas = "ITP";
    if (!ciudad) ciudad = "Pachuca, Hgo.";
  } else if (normalized.includes("occidente del estado de hidalgo") || normalized.includes("itsoeh")) {
    siglas = "ITSOEH";
    if (!ciudad) ciudad = "Mixquiahuala, Hgo.";
  } else if (normalized.includes("politécnica de pachuca") || normalized.includes("(upp)")) {
    siglas = "UPP";
    if (!ciudad) ciudad = "Zempoala, Hgo.";
  } else if (normalized.includes("politécnica metropolitana") || normalized.includes("upmh")) {
    siglas = "UPMH";
    if (!ciudad) ciudad = "Tolcayuca, Hgo.";
  } else if (normalized.includes("politécnico nacional") || normalized.includes("ipn")) {
    siglas = "IPN";
    if (!ciudad) ciudad = "Ciudad de México";
  }

  return {
    id: dto.id,
    nombreYCampus: dto.nombreYCampus,
    siglas,
    nombre: dto.nombreYCampus,
    ciudad: ciudad || "Campus activo",
    activa: true,
    latitud: coords.latitud,
    longitud: coords.longitud,
    isFromBackend: true,
  };
}

export function mapUniversidadAdminToItem(
  dto: UniversidadAdminResponse
): UniversityCatalogItem {
  const base = mapUniversidadResumenToItem(dto);
  return {
    ...base,
    activa: dto.activa,
    fechaAlta: dto.fechaAlta,
  };
}

const DEFAULT_SERVICES: ServiceItem[] = [
  { name: "Agua", included: true, amount: "" },
  { name: "Internet", included: true, amount: "" },
  { name: "Cocina equipada", included: true, amount: "" },
  { name: "Luz", included: false, amount: "180" },
  { name: "Gas", included: false, amount: "120" },
];

export const REFERENCE_LISTINGS: ListingItem[] = [
  {
    id: "302",
    title: "Un espacio para tu nueva etapa",
    name: "Depa 302 · Col. Universidad",
    price: 4200,
    distance: "8 min caminando",
    km: 0.6,
    type: "Compartido",
    photo: salaPhoto,
    gallery: [salaPhoto, comedorPhoto, estudiantesPhoto],
    furniture: "Amueblado",
    size: "72 m²",
    bath: "Compartido",
    places: "3 lugares · 2 inquilinos",
    items: "Cama, escritorio, clóset y sofá",
    status: "Disponible",
    gender: "Mixto",
    property: "Departamento",
    landlord: "Fernando Soto",
    verifiedLandlord: true,
    deposit: 4200,
    minTerm: "Semestre",
    availableFrom: "2026-12-01",
    contract: "Contrato por escrito",
    pin: [24, 62],
    latitud: 20.0138,
    longitud: -99.3458,
    address: "Av. Universidad 120, Col. Universidad",
    zone: "Transporte a 2 calles; supermercado a 5 minutos; cobertura de internet en la zona.",
    rules:
      "No fumar en interiores. Mantener limpias las áreas comunes. Respetar el descanso de 22:00 a 07:00.",
    services: DEFAULT_SERVICES,
    reviews: [
      {
        name: "Mateo G.",
        rating: 5,
        date: "Septiembre de 2026",
        text: "Muy cerca del campus y Fernando responde rápido cuando algo falla.",
      },
      {
        name: "Sofía C.",
        rating: 4,
        date: "Agosto de 2026",
        text: "El departamento es amplio. El internet a veces es lento en la noche.",
      },
    ],
  },
  {
    id: "102",
    title: "Tu propio rincón, cerca del campus",
    name: "Habitación 102 · Los Pinos",
    price: 5800,
    distance: "12 min en transporte",
    km: 2.4,
    type: "Individual",
    photo: comedorPhoto,
    gallery: [comedorPhoto, salaPhoto],
    furniture: "Parcial",
    size: "24 m²",
    bath: "Privado",
    places: "1 lugar · 0 inquilinos",
    items: "Cama y clóset",
    status: "Disponible",
    gender: "Solo mujeres",
    property: "Casa",
    landlord: "Fernando Soto",
    verifiedLandlord: true,
    deposit: 5800,
    minTerm: "12 meses",
    availableFrom: "2026-11-15",
    contract: "Contrato por escrito",
    pin: [16, 22],
    latitud: 20.0285,
    longitud: -99.3532,
    address: "Los Pinos 18, Col. Los Pinos",
    zone: "Parada de transporte público a 2 calles y tienda de abarrotes enfrente.",
    rules: "Ambiente tranquilo de estudio. Visitas permitidas hasta las 21:00.",
    services: [
      { name: "Agua", included: true, amount: "" },
      { name: "Internet", included: true, amount: "" },
      { name: "Luz", included: false, amount: "200" },
    ],
    reviews: [
      {
        name: "Daniela R.",
        rating: 5,
        date: "Julio de 2026",
        text: "Casa tranquila y segura. Ideal si buscas privacidad.",
      },
    ],
  },
  {
    id: "4B",
    title: "Estudio luminoso a pasos del campus",
    name: "Estudio 4B · Edificio Universidad",
    price: 4800,
    distance: "5 min caminando",
    km: 0.4,
    type: "Individual",
    photo: salaPhoto,
    gallery: [salaPhoto, estudiantesPhoto],
    furniture: "Amueblado",
    size: "28 m²",
    bath: "Privado",
    places: "1 lugar · 0 inquilinos",
    items: "Cama, escritorio y cocineta",
    status: "Disponible",
    gender: "Mixto",
    property: "Edificio · Piso 4",
    landlord: "Fernando Soto",
    verifiedLandlord: true,
    deposit: 0,
    minTerm: "Semestre",
    availableFrom: "2026-11-05",
    contract: "Acuerdo simple",
    pin: [60, 52],
    latitud: 20.0068,
    longitud: -99.3398,
    address: "Calle Hidalgo 45, Centro",
    zone: "A 5 minutos caminando de la puerta principal del campus. Farmacia y papelería a 1 cuadra.",
    rules: "No mascotas grandes. Respetar horarios de estudio entre semana.",
    services: DEFAULT_SERVICES,
    reviews: [
      {
        name: "Luis P.",
        rating: 5,
        date: "Junio de 2026",
        text: "Llegas caminando a clases en 5 minutos. Muy iluminado.",
      },
      {
        name: "Karla M.",
        rating: 4,
        date: "Mayo de 2026",
        text: "Buen estudio para una persona; la cocineta es pequeña.",
      },
    ],
  },
  {
    id: "J3",
    title: "Cuarto compartido con ambiente estudiantil",
    name: "Cuarto 3 · Casa Jacarandas",
    price: 3500,
    distance: "13 min caminando",
    km: 1.1,
    type: "Compartido",
    photo: comedorPhoto,
    gallery: [comedorPhoto, salaPhoto],
    furniture: "Amueblado",
    size: "18 m²",
    bath: "Compartido",
    places: "2 lugares · 0 inquilinos",
    items: "Dos camas, dos escritorios y clóset",
    status: "Disponible",
    gender: "Solo hombres",
    property: "Casa",
    landlord: "Marta Ríos",
    verifiedLandlord: true,
    deposit: 1750,
    minTerm: "1 mes",
    availableFrom: "2026-11-03",
    contract: "Acuerdo simple",
    pin: [32, 72],
    latitud: 20.0012,
    longitud: -99.349,
    address: "Privada Jacarandas 7, Col. Las Flores",
    zone: "Zona segura con lavandería y cocina económica a 3 calles.",
    rules: "Aseo rotativo de cocina cada domingo. Cero fiestas entre semana.",
    services: DEFAULT_SERVICES,
    reviews: [
      {
        name: "Jorge A.",
        rating: 4,
        date: "Septiembre de 2026",
        text: "Buen precio y la señora Marta es muy atenta.",
      },
    ],
  },
  {
    id: "T7",
    title: "Loft moderno con vista a la ciudad",
    name: "Loft 7 · Torre Norte",
    price: 6500,
    distance: "11 min en transporte",
    km: 1.8,
    type: "Individual",
    photo: salaPhoto,
    gallery: [salaPhoto, comedorPhoto],
    furniture: "Amueblado",
    size: "35 m²",
    bath: "Privado",
    places: "1 lugar · 0 inquilinos",
    items: "Cama matrimonial, escritorio, sofá y cocina",
    status: "Disponible",
    gender: "Mixto",
    property: "Edificio · Piso 7",
    landlord: "Andrés Vega",
    verifiedLandlord: true,
    deposit: 6500,
    minTerm: "12 meses",
    availableFrom: "2026-12-15",
    contract: "Contrato por escrito",
    pin: [68, 30],
    latitud: 20.0235,
    longitud: -99.3348,
    address: "Calle Morelos 15, Centro",
    zone: "Elevador, vigilancia en acceso principal y transporte directo al campus.",
    rules: "Se entrega copia de reglamento interno al firmar contrato.",
    services: DEFAULT_SERVICES,
    reviews: [],
  },
  {
    id: "V2",
    title: "Habitación económica en casa de estudiantes",
    name: "Habitación 2 · Villa Estudiantil",
    price: 2900,
    distance: "17 min en transporte",
    km: 3.2,
    type: "Compartido",
    photo: comedorPhoto,
    gallery: [comedorPhoto, estudiantesPhoto],
    furniture: "Parcial",
    size: "20 m²",
    bath: "Compartido",
    places: "3 lugares · 1 inquilino",
    items: "Camas individuales y repisas",
    status: "Disponible",
    gender: "Solo mujeres",
    property: "Casa",
    landlord: "Laura Méndez",
    verifiedLandlord: true,
    deposit: 0,
    minTerm: "Semestre",
    availableFrom: "2026-11-10",
    contract: "Acuerdo simple",
    pin: [10, 48],
    latitud: 19.985,
    longitud: -99.3595,
    address: "Blvd. Tula-Tepeji 400, Col. El Llano",
    zone: "Ruta directa de transporte cada 10 minutos.",
    rules: "Respetar las áreas compartidas y horarios nocturnos.",
    services: DEFAULT_SERVICES,
    reviews: [
      {
        name: "Paola S.",
        rating: 5,
        date: "Agosto de 2026",
        text: "Ambiente muy tranquilo, compartimos gastos de forma justa.",
      },
      {
        name: "Renata V.",
        rating: 4,
        date: "Junio de 2026",
        text: "Está algo retirado pero hay transporte directo.",
      },
    ],
  },
];

export const SAMPLE_ADDRESSES: { label: string; pin: [number, number] }[] = [
  { label: "Av. Universidad 210, Col. Universidad", pin: [40, 52] },
  { label: "Calle Hidalgo 88, Centro", pin: [62, 66] },
  { label: "Calle Morelos 15, Centro", pin: [70, 30] },
  { label: "Privada Jacarandas 7, Col. Las Flores", pin: [18, 70] },
  { label: "Blvd. Tula-Tepeji 400, Col. El Llano", pin: [10, 20] },
];

export const money = (amount: number): string =>
  `$${Math.round(amount).toLocaleString("en-US")} MXN`;

export const kmText = (km: number): string => `${km.toFixed(1)} km`;

export const travelText = (km: number): string =>
  km <= 1.5
    ? `${Math.max(2, Math.round(km * 12))} min caminando`
    : `${Math.round(km * 4 + 4)} min en transporte`;

export const kmFromPin = (
  pin: [number, number],
  center: GeoCoord = DEFAULT_UTTT_COORD,
  options?: MapProjectionOptions
): number => {
  const coord = unprojectMapToLatLng(
    { leftPercent: pin[0], topPercent: pin[1] },
    center,
    options
  );
  return calculateDistanceKm(
    center.latitud,
    center.longitud,
    coord.latitud,
    coord.longitud
  );
};

export const initialsOf = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .map((word) => word[0] ?? "")
    .slice(0, 2)
    .join("")
    .toUpperCase() || "U";

export const ratingOf = (reviews: ReviewItem[]): number =>
  reviews.length
    ? Math.round((reviews.reduce((sum, item) => sum + item.rating, 0) / reviews.length) * 10) /
      10
    : 0;

export const formatDateEs = (isoDate: string): string => {
  const parsed = new Date(`${isoDate.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return isoDate;
  }
  const months = [
    "enero",
    "febrero",
    "marzo",
    "abril",
    "mayo",
    "junio",
    "julio",
    "agosto",
    "septiembre",
    "octubre",
    "noviembre",
    "diciembre",
  ];
  return `${parsed.getUTCDate()} de ${months[parsed.getUTCMonth()]} de ${parsed.getUTCFullYear()}`;
};

const PARA_QUIEN_TO_UI: Record<ParaQuienUnidad, "Solo mujeres" | "Solo hombres" | "Mixto"> = {
  SoloMujeres: "Solo mujeres",
  SoloHombres: "Solo hombres",
  Mixto: "Mixto",
};

const UI_TO_PARA_QUIEN: Record<string, ParaQuienUnidad> = {
  "Solo mujeres": "SoloMujeres",
  "Solo hombres": "SoloHombres",
  Mixto: "Mixto",
};

const TIPO_UNIDAD_TO_UI: Record<TipoUnidad, string> = {
  Habitacion: "Habitación",
  Departamento: "Departamento",
  Estudio: "Estudio",
};

const UI_TO_TIPO_UNIDAD: Record<string, TipoUnidad> = {
  "Habitación": "Habitacion",
  Departamento: "Departamento",
  Estudio: "Estudio",
};

const UI_TO_TIPO_PROPIEDAD: Record<string, TipoPropiedad> = {
  Casa: "Casa",
  Departamento: "Departamento",
  Edificio: "Edificio",
};

const MOBILIARIO_TO_UI: Record<MobiliarioUnidad, string> = {
  Amueblado: "Amueblado",
  Parcial: "Parcial",
  SinMuebles: "Sin muebles",
};

const UI_TO_MOBILIARIO: Record<string, MobiliarioUnidad> = {
  Amueblado: "Amueblado",
  Parcial: "Parcial",
  "Sin muebles": "SinMuebles",
};

export const UI_SERVICE_TO_ENUM: Record<string, NombreServicioUnidad> = {
  Agua: "Agua",
  Luz: "Luz",
  Gas: "Gas",
  Internet: "Internet",
  Lavadora: "Lavadora",
  "Cocina equipada": "CocinaEquipada",
  Estacionamiento: "Estacionamiento",
  "Limpieza de áreas comunes": "LimpiezaAreasComunes",
};

export const ENUM_SERVICE_TO_UI: Record<string, string> = {
  Agua: "Agua",
  Luz: "Luz",
  Gas: "Gas",
  Internet: "Internet",
  Lavadora: "Lavadora",
  CocinaEquipada: "Cocina equipada",
  Estacionamiento: "Estacionamiento",
  LimpiezaAreasComunes: "Limpieza de áreas comunes",
};

export const ACCOUNT_LABEL_TO_UI: Record<EtiquetaCuenta, string> = {
  UsuarioUniHome: "Usuario UniHome",
  PublicacionEnRevision: "Publicación en revisión",
  ConEspaciosPublicados: "Con espacios publicados",
};

export function toParaQuienEnum(ui: string): ParaQuienUnidad {
  return UI_TO_PARA_QUIEN[ui] ?? "Mixto";
}

export function toTipoUnidadEnum(ui: string): TipoUnidad {
  return UI_TO_TIPO_UNIDAD[ui] ?? "Habitacion";
}

export function toTipoPropiedadEnum(ui: string): TipoPropiedad {
  return UI_TO_TIPO_PROPIEDAD[ui] ?? "Departamento";
}

export function toOcupacionEnum(ui: string): OcupacionUnidad {
  return ui === "Individual" ? "Individual" : "Compartida";
}

export function toBanoEnum(ui: string): BanoUnidad {
  return ui === "Privado" ? "Privado" : "Compartido";
}

export function toMobiliarioEnum(ui: string): MobiliarioUnidad {
  return UI_TO_MOBILIARIO[ui] ?? "Amueblado";
}

export function toModalidadServicioEnum(included: boolean): ModalidadServicioUnidad {
  return included ? "Incluido" : "Aparte";
}

export function mapTarjetaResponseToListing(
  dto: UnidadTarjetaResponse,
  index = 0,
  coords?: GeoCoord | null,
  campusCoord?: GeoCoord | null
): ListingItem {
  const hasRealCoords =
    coords != null &&
    Number.isFinite(coords.latitud) &&
    Number.isFinite(coords.longitud);
  const km =
    hasRealCoords && campusCoord
      ? calculateDistanceKm(
          coords.latitud,
          coords.longitud,
          campusCoord.latitud,
          campusCoord.longitud
        )
      : Number(dto.distanciaKm ?? 0);
  const typeLabel = TIPO_UNIDAD_TO_UI[dto.tipoUnidad] ?? "Habitación";
  const projectedPin =
    hasRealCoords && campusCoord
      ? projectLatLngToMap(coords, campusCoord)
      : null;
  return {
    id: dto.id,
    title: `${typeLabel} cerca de tu universidad`,
    name: `${typeLabel} #${dto.id.slice(0, 6)}`,
    price: Number(dto.precioMensualMxn),
    distance:
      hasRealCoords && campusCoord
        ? travelText(km)
        : dto.tiempoTraslado || travelText(km),
    km,
    type: "Individual",
    photo: dto.fotoPrincipalUrl || DEFAULT_PHOTOS[index % DEFAULT_PHOTOS.length],
    gallery: dto.fotoPrincipalUrl ? [dto.fotoPrincipalUrl] : [salaPhoto, comedorPhoto],
    furniture: "Amueblado",
    size: "Por confirmar",
    bath: "Privado",
    places: "1 lugar",
    items: "Consulta la ficha completa del alojamiento",
    status: "Disponible",
    gender: PARA_QUIEN_TO_UI[dto.paraQuien] ?? "Mixto",
    property: typeLabel,
    landlord: "Arrendador UniHome",
    verifiedLandlord: dto.arrendadorVerificado,
    deposit: 0,
    minTerm: "Semestre",
    availableFrom: "2026-11-15",
    contract: "Contrato por escrito",
    pin: projectedPin
      ? [projectedPin.leftPercent, projectedPin.topPercent]
      : [50, 50],
    latitud: hasRealCoords ? coords.latitud : undefined,
    longitud: hasRealCoords ? coords.longitud : undefined,
    zone: "Cerca de tu campus universitario",
    rules: "Respetar horarios de descanso y áreas comunes.",
    services: DEFAULT_SERVICES,
    reviews: [],
    isFromBackend: true,
  };
}

export function mapFichaResponseToListing(
  dto: UnidadFichaResponse,
  existing?: ListingItem,
  campusCoord?: GeoCoord | null
): ListingItem {
  const lat = existing?.latitud;
  const lng = existing?.longitud;
  const hasRealCoords =
    lat !== undefined &&
    lng !== undefined &&
    Number.isFinite(lat) &&
    Number.isFinite(lng);
  const km =
    hasRealCoords && campusCoord
      ? calculateDistanceKm(lat, lng, campusCoord.latitud, campusCoord.longitud)
      : Number(dto.distanciaKm ?? existing?.km ?? 0);
  const gallery: ListingPhoto[] =
    dto.galeriaFotos.length > 0
      ? dto.galeriaFotos
      : dto.fotoPrincipalUrl
        ? [dto.fotoPrincipalUrl]
        : existing?.gallery ?? [salaPhoto, comedorPhoto];

  const mappedServices: ServiceItem[] = [
    ...dto.serviciosIncluidos.map((name) => ({
      name: ENUM_SERVICE_TO_UI[name] ?? name,
      included: true,
      amount: "",
    })),
    ...dto.serviciosAparte.map((srv) => ({
      name: ENUM_SERVICE_TO_UI[srv.nombre] ?? srv.nombre,
      included: false,
      amount: String(srv.montoMensualMxn),
    })),
  ];

  return {
    ...(existing ?? mapTarjetaResponseToListing(dto)),
    id: dto.id,
    price: Number(dto.precioMensualMxn),
    distance: dto.tiempoTraslado || travelText(km),
    km,
    type: dto.ocupacion === "Individual" ? "Individual" : "Compartido",
    photo: gallery[0],
    gallery,
    furniture: MOBILIARIO_TO_UI[dto.mobiliario] ?? "Amueblado",
    size: `${dto.tamanoM2} m²`,
    bath: dto.bano === "Privado" ? "Privado" : "Compartido",
    places: `${dto.lugares} ${dto.lugares === 1 ? "lugar" : "lugares"}`,
    gender: PARA_QUIEN_TO_UI[dto.paraQuien] ?? "Mixto",
    property: dto.tipoPropiedad,
    verifiedLandlord: dto.arrendadorVerificado,
    services: mappedServices.length > 0 ? mappedServices : existing?.services ?? DEFAULT_SERVICES,
    isFromBackend: true,
  };
}

export function mapFavoritoResponseToListing(
  dto: FavoritoResponse,
  index = 0
): ListingItem {
  const mapped = mapTarjetaResponseToListing(
    {
      ...dto.tarjeta,
      id: dto.unidadId || dto.tarjeta.id,
    },
    index
  );
  return {
    ...mapped,
    status: dto.tarjeta.estadoActual === "Disponible" ? "Disponible" : "Ocupada",
  };
}

export const MAX_NAME_LENGTH = 80;
export const MAX_EMAIL_LENGTH = 100;
export const MAX_PASSWORD_LENGTH = 30;
export const CANONICAL_FURNITURE_OPTIONS = [
  "Cama",
  "Escritorio",
  "Clóset",
  "Silla",
  "Sofá",
  "Refrigerador",
] as const;

export function sanitizeFullName(input: string): string {
  return input
    .replace(/[^a-zA-ZáéíóúÁÉÍÓÚüÜñÑ\s]/g, "")
    .replace(/\s{2,}/g, " ")
    .slice(0, MAX_NAME_LENGTH);
}

export function validateFullName(name: string): string | null {
  const clean = name.trim();
  if (!clean) {
    return "Ingresa tu nombre completo.";
  }
  if (clean.length < 3 || clean.length > MAX_NAME_LENGTH) {
    return `El nombre debe tener entre 3 y ${MAX_NAME_LENGTH} caracteres.`;
  }
  if (!/^[a-zA-ZáéíóúÁÉÍÓÚüÜñÑ]+(?:\s+[a-zA-ZáéíóúÁÉÍÓÚüÜñÑ]+)*$/.test(clean)) {
    return "Solo se permiten letras, espacios y acentos.";
  }
  return null;
}

export function validateStrictEmail(email: string): string | null {
  const clean = email.trim();
  if (!clean) {
    return "Ingresa tu correo electrónico.";
  }
  if (clean.length > MAX_EMAIL_LENGTH) {
    return `El correo no puede exceder ${MAX_EMAIL_LENGTH} caracteres.`;
  }
  if (clean.includes(" ") || clean.includes("..")) {
    return "Ingresa un correo electrónico con formato válido (ej. nombre@dominio.mx).";
  }
  const parts = clean.split("@");
  if (parts.length !== 2) {
    return "El correo debe incluir un símbolo '@' y un dominio válido.";
  }
  const [local, domain] = parts;
  if (
    !local ||
    !domain ||
    local.startsWith(".") ||
    local.endsWith(".") ||
    domain.startsWith(".") ||
    domain.endsWith(".")
  ) {
    return "Ingresa un correo electrónico con formato válido.";
  }
  const strictRegex =
    /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)*\.[a-zA-Z]{2,10}$/;
  if (!strictRegex.test(clean)) {
    return "Ingresa un dominio de correo válido (ej. tu.correo@ejemplo.mx).";
  }
  return null;
}

function hasConsecutiveNumbers(value: string): boolean {
  for (let i = 0; i < value.length - 1; i++) {
    const c1 = value.charCodeAt(i);
    const c2 = value.charCodeAt(i + 1);
    const isDigit1 = c1 >= 48 && c1 <= 57;
    const isDigit2 = c2 >= 48 && c2 <= 57;
    if (isDigit1 && isDigit2 && Math.abs(c2 - c1) === 1) {
      return true;
    }
  }
  return false;
}

export interface PasswordCheckResult {
  minLength: boolean;
  upperAndLower: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
  noConsecutiveNumbers: boolean;
  matchesConfirm: boolean;
  allPasswordRulesValid: boolean;
}

export function evaluatePasswordRules(
  pwd: string,
  pwd2 = ""
): PasswordCheckResult {
  const minLength = pwd.length >= 8 && pwd.length <= MAX_PASSWORD_LENGTH;
  const upperAndLower =
    /[A-ZÁÉÍÓÚÜÑ]/.test(pwd) && /[a-záéíóúüñ]/.test(pwd);
  const hasNumber = /\d/.test(pwd);
  const hasSpecial = /[^a-zA-Z0-9áéíóúÁÉÍÓÚüÜñÑ\s]/.test(pwd);
  const noConsecutiveNumbers = hasNumber && !hasConsecutiveNumbers(pwd);
  const matchesConfirm = pwd.length > 0 && pwd2.length > 0 && pwd === pwd2;

  return {
    minLength,
    upperAndLower,
    hasNumber,
    hasSpecial,
    noConsecutiveNumbers,
    matchesConfirm,
    allPasswordRulesValid:
      minLength &&
      upperAndLower &&
      hasNumber &&
      hasSpecial &&
      noConsecutiveNumbers,
  };
}

export function sanitizePhoneMX(input: string): string {
  return input.replace(/\D/g, "").slice(0, 10);
}

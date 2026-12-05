import { sessionStorage } from "./sessionStorage";

/**
 * URL base confirmada del backend desplegado en Azure Container Apps
 */
export const API_BASE_URL =
  "https://unihome-api.agreeablesky-4cd63e24.eastus.azurecontainerapps.io";

/**
 * Resuelve la URL activa del backend. Si existe `EXPO_PUBLIC_API_BASE_URL`
 * en `.env` (por ejemplo `http://10.0.2.2:5102` para emulador Android o
 * `http://192.168.x.x:5102` para dispositivo físico local), usa esa URL.
 */
export function getActiveApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_BASE_URL?.trim().replace(/\/+$/, "");
  return configured || API_BASE_URL;
}

/**
 * Resuelve rutas de fotografías entregadas por DEC-04 (`/api/v1/fotos/{photoRef}`)
 * o URLs absolutas a una URI lista para cargar desde la API activa.
 */
export function buildPhotoUrl(photoRefOrUrl: string): string {
  const trimmed = photoRefOrUrl.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  const baseUrl = getActiveApiBaseUrl();
  if (trimmed.startsWith("/")) {
    return `${baseUrl}${trimmed}`;
  }
  if (/^api\/v1\/fotos\//i.test(trimmed)) {
    return `${baseUrl}/${trimmed}`;
  }
  return `${baseUrl}/api/v1/fotos/${encodeURIComponent(trimmed)}`;
}

/**
 * Versión fija del aviso de privacidad aprobada en DEC-M05 (2026-11-05)
 */
export const PRIVACY_NOTICE_VERSION = "1.0";

export type ApiGender = "Mujer" | "Hombre" | "PrefiereNoDecir";
export type GeneroDisplay = "Mujer" | "Hombre" | "Prefiero no decir";

export type EtiquetaCuenta =
  | "UsuarioUniHome"
  | "PublicacionEnRevision"
  | "ConEspaciosPublicados";

export type TipoPropiedad = "Casa" | "Departamento" | "Edificio";
export type TipoUnidad = "Habitacion" | "Departamento" | "Estudio";
export type OcupacionUnidad = "Individual" | "Compartida";
export type ParaQuienUnidad = "SoloMujeres" | "SoloHombres" | "Mixto";
export type BanoUnidad = "Privado" | "Compartido";
export type MobiliarioUnidad = "Amueblado" | "Parcial" | "SinMuebles";
export type PlantillaUnidad =
  | "HabitacionIndividual"
  | "HabitacionCompartida"
  | "DepartamentoCompleto"
  | "Estudio";
export type NombreServicioUnidad =
  | "Agua"
  | "Luz"
  | "Gas"
  | "Internet"
  | "Lavadora"
  | "CocinaEquipada"
  | "Estacionamiento"
  | "LimpiezaAreasComunes";
export type ModalidadServicioUnidad = "Incluido" | "Aparte";
export type EstadoPublicacion = "Borrador" | "EnRevision" | "Aprobada" | "Rechazada";
export type EstadoExpediente = "Pendiente" | "EnRevision" | "Aprobado" | "Rechazado";
export type TipoDocumentoVerificacion = "Ine" | "Comprobante";
export type ResultadoComparacionNombres =
  | "CoincidenciaOrientativa"
  | "DiferenciaDetectada"
  | "NoDisponible";

export interface RegistroRequest {
  nombreCompleto: string;
  correo: string;
  fechaNacimiento: string; // AAAA-MM-DD
  genero: ApiGender;
  contrasena: string;
  confirmarContrasena: string;
  aceptoAvisoPrivacidad: boolean;
  versionAvisoPrivacidad: string;
}

export interface RegistroInput {
  nombreCompleto: string;
  correo: string;
  fechaNacimiento: string;
  genero: GeneroDisplay | ApiGender;
  contrasena: string;
  confirmarContrasena: string;
  aceptoAvisoPrivacidad: boolean;
  versionAvisoPrivacidad?: string;
}

export interface RegistroResponse {
  id?: string;
  usuarioId?: string;
  correo: string;
  correoConfirmado?: boolean;
  requiereConfirmacionCorreo: boolean;
  correoConfirmacionEnviado: boolean;
}

export interface ConfirmacionCorreoRequest {
  correo: string;
  codigo: string;
}

export interface ConfirmacionCorreoResponse {
  correo: string;
  correoConfirmado: boolean;
  confirmado: boolean;
}

export interface PaginationMeta {
  totalCount: number | null;
  page: number | null;
  pageSize: number | null;
}

export interface PaginatedResult<T> {
  items: T[];
  pagination: PaginationMeta;
}

export interface ReenvioCodigoRequest {
  correo: string;
}

export interface LoginRequest {
  correo: string;
  contrasena: string;
}

export type LoginInput = LoginRequest;

export interface TokenResponse {
  accessToken: string;
  refreshToken: string;
  expiraEn: string;
}

export interface RecuperacionSolicitudResponse {
  mensaje: string;
}

export interface RecuperacionConfirmacionInput {
  token: string;
  nuevaContrasena: string;
}

export interface EliminarCuentaRequest {
  contrasena: string;
  confirmacionPerdidaInformacion: boolean;
}

export type EliminarCuentaInput = EliminarCuentaRequest;

export interface UniversidadResumenResponse {
  id: string;
  nombreYCampus: string;
}

export interface UniversidadAdminResponse {
  id: string;
  nombreYCampus: string;
  activa: boolean;
  fechaAlta: string;
}

export interface MiPerfilResponse {
  nombreCompleto: string;
  correo: string;
  fechaNacimiento: string;
  genero: ApiGender;
  universidadActual: UniversidadResumenResponse | null;
  etiquetaCuenta: EtiquetaCuenta;
  vinculadoAUnidad: boolean;
  puedePublicar: boolean;
  estadoPrimeraPublicacion?: EstadoPublicacion | null;
}

export interface ExploracionFiltros {
  universidadId?: string;
  distanciaMaxKm?: number;
  precioMaxMxn?: number;
  soloIndividual?: boolean;
  paraQuien?: ParaQuienUnidad;
  page?: number;
  pageSize?: number;
}

export interface UnidadMapaResponse {
  id: string;
  latitud: number;
  longitud: number;
  precioMensualMxn: number;
}

export interface UnidadTarjetaResponse {
  id: string;
  fotoPrincipalUrl: string | null;
  precioMensualMxn: number;
  tipoUnidad: TipoUnidad;
  distanciaKm: number | null;
  tiempoTraslado: string | null;
  paraQuien: ParaQuienUnidad;
  arrendadorVerificado: boolean;
  esFavorito: boolean | null;
}

export interface ServicioAparteResponse {
  nombre: string;
  montoMensualMxn: number;
}

export interface UnidadFichaResponse {
  id: string;
  fotoPrincipalUrl: string | null;
  galeriaFotos: string[];
  precioMensualMxn: number;
  tipoUnidad: TipoUnidad;
  distanciaKm: number | null;
  tiempoTraslado: string | null;
  paraQuien: ParaQuienUnidad;
  arrendadorVerificado: boolean;
  esFavorito: boolean | null;
  ocupacion: OcupacionUnidad;
  lugares: number;
  tamanoM2: number;
  bano: BanoUnidad;
  mobiliario: MobiliarioUnidad;
  serviciosIncluidos: string[];
  serviciosAparte: ServicioAparteResponse[];
  tipoPropiedad: TipoPropiedad;
}

export interface AceptarTerminosResponse {
  aceptada: boolean;
  versionTerminos: string;
  fechaAceptacion: string;
}

export interface PublicacionResponse {
  id: string;
  estado: EstadoPublicacion;
  fechaEnvio: string;
}

export interface MiPublicacionMapaResponse {
  id: string;
  latitud: number;
  longitud: number;
  precioMensualMxn: number;
  tipoUnidad: TipoUnidad;
  etiqueta: string;
  estadoPublicacion: EstadoPublicacion;
}

export interface SubirDocumentoInput {
  archivo: { uri: string; name: string; type: string };
  nombreArchivoOriginal?: string;
}

export interface DocumentosRecibidosResponse {
  ine: boolean;
  comprobante: boolean;
}

export interface ExpedienteDecisionResponse {
  estado: EstadoExpediente;
  fecha: string;
  motivo: string | null;
}

export interface MiExpedienteResponse {
  id: string;
  folio: string;
  estado: EstadoExpediente;
  documentosRecibidos: DocumentosRecibidosResponse;
  revisionAutomaticaCompletada: boolean;
  decisionPendiente: boolean;
  fechaSolicitud: string;
  avisoAlmacenamiento: string;
  decision: ExpedienteDecisionResponse | null;
}

export interface ExpedienteResumenResponse {
  id: string;
  folio: string;
  solicitanteNombre: string;
  fecha: string;
  estado: EstadoExpediente;
  esSospechoso: boolean;
}

export interface IndicadorEdicionResponse {
  detectado: boolean;
  disponible: boolean;
  aviso: string;
  elaDisponible: boolean;
  metadatosDisponibles: boolean;
  detalle: string[];
}

export interface ExpedienteDetalleResponse {
  id: string;
  folio: string;
  solicitanteNombre: string;
  solicitanteCorreo: string | null;
  fecha: string;
  estado: EstadoExpediente;
  ineUrlMiniatura: string | null;
  comprobanteUrlMiniatura: string | null;
  nombreOcrIne: string | null;
  nombreOcrComprobante: string | null;
  resultadoComparacionNombres: ResultadoComparacionNombres;
  indicadorEdicion: IndicadorEdicionResponse;
  esSospechoso: boolean;
  senalesRiesgo: string[];
  revisionAutomaticaCompletada: boolean;
  motivoRechazo: string | null;
}

export interface DocumentoUrlResponse {
  url: string;
  expiraEn: string;
  tipo: TipoDocumentoVerificacion;
}

export interface DocumentoBinarioResponse {
  url: string;
  contentType: string;
  blob: Blob;
}

export interface ListarExpedientesAdminFiltros {
  estado?: EstadoExpediente;
  prioridadSospechosos?: boolean;
  page?: number;
  pageSize?: number;
}

export interface CrearPropiedadInput {
  nombre: string;
  direccion: string;
  colonia: string;
  tipoPropiedad: TipoPropiedad;
  universidadId: string;
  latitud?: number | null;
  longitud?: number | null;
  piso?: string | null;
  numeroUnidad?: string | null;
}

export interface BusquedaIaInput {
  consulta: string;
  universidadId?: string | null;
  page?: number;
  pageSize?: number;
}

export interface FiltrosIaAplicadosResponse {
  universidadId: string;
  universidadNombre: string;
  distanciaMaxKm: number | null;
  precioMaxMxn: number | null;
  soloIndividual: boolean | null;
  paraQuien: ParaQuienUnidad | null;
}

export interface BusquedaIaResponse {
  resumen: string;
  filtrosAplicados: FiltrosIaAplicadosResponse;
  resultados: UnidadTarjetaResponse[];
  total: number;
}

export interface RedaccionEspacioInput {
  tipoPropiedad: TipoPropiedad;
  colonia?: string | null;
  universidadId?: string | null;
  notasZona?: string | null;
  notasReglas?: string | null;
}

export interface RedaccionEspacioResponse {
  informacionZona: string;
  reglasConvivencia: string;
}

export interface PropiedadResponse {
  id: string;
  nombre: string;
  direccion: string;
  colonia: string;
  tipoPropiedad: TipoPropiedad;
  universidadId: string;
  latitud: number | null;
  longitud: number | null;
  piso: string | null;
  numeroUnidad: string | null;
  estadoPublicacion: EstadoPublicacion;
  fechaAlta: string;
  ubicacionSugerida: boolean;
}

export interface CrearUnidadInput {
  tipoUnidad: TipoUnidad;
  ocupacion: OcupacionUnidad;
  lugares: number;
  precioMensualPorLugarMxn: number;
  tamanoM2: number;
  paraQuien: ParaQuienUnidad;
  bano: BanoUnidad;
  mobiliario: MobiliarioUnidad;
  muebles?: string[];
  plantillaBase?: PlantillaUnidad | null;
}

export interface ServicioInput {
  nombre: NombreServicioUnidad;
  modalidad: ModalidadServicioUnidad;
  montoMensualMxn?: number | null;
}

export interface ServicioResponse {
  nombre: NombreServicioUnidad;
  modalidad: ModalidadServicioUnidad;
  montoMensualMxn: number | null;
}

export interface UnidadResponse {
  id: string;
  propiedadId: string;
  universidadId: string;
  tipoUnidad: TipoUnidad;
  ocupacion: OcupacionUnidad;
  lugares: number;
  precioMensualPorLugarMxn: number;
  tamanoM2: number;
  paraQuien: ParaQuienUnidad;
  bano: BanoUnidad;
  mobiliario: MobiliarioUnidad;
  muebles: string[];
  plantillaBase: PlantillaUnidad | null;
  informacionZona: string | null;
  reglasConvivencia: string | null;
  servicios: ServicioResponse[];
  totalFotos: number;
  estadoPublicacion: EstadoPublicacion;
  fechaAlta: string;
  estadoOcupacion?: EstadoOcupacionUnidad;
}

export type EstadoOcupacionUnidad = "Disponible" | "Ocupado" | "Mantenimiento";

export type EstadoVinculoOcupacion = "Activo" | "Finalizado";

export type TipoNotificacion = number;

export type ConceptoRentaNombre = "Renta" | "Mantenimiento" | "Luz" | "Gas";

export type MetodoDivisionRenta = "Igual" | "Personalizada";

export type EstadoPagoRenta = number | "Pendiente" | "Parcial" | "Registrado";

export interface ConversacionResponse {
  conversacionId: string;
  unidadId: string;
  otroAccountId: string;
  otroNombreCompleto: string;
  creadaEn: string;
}

export interface ConversacionResumenResponse {
  conversacionId: string;
  unidadId: string;
  tipoUnidad: string;
  precioMensualPorLugarMxn: number;
  otroAccountId: string;
  otroNombreCompleto: string;
  ultimoMensaje: string | null;
  ultimaActividad: string;
}

export interface MensajeItemResponse {
  id: string;
  conversacionId: string;
  remitenteAccountId: string;
  texto: string;
  enviadoEn: string;
}

export interface CursorMensajesResponse {
  fecha: string;
  mensajeId: string;
}

export interface PaginaMensajesResponse {
  mensajes: MensajeItemResponse[];
  siguienteCursor: CursorMensajesResponse | null;
  aviso: string;
}

export interface MensajeResponse {
  id: string;
  conversacionId: string;
  remitenteAccountId: string;
  texto: string;
  enviadoEn: string;
  aviso: string;
}

export interface ListarMensajesFiltros {
  antes?: string;
  antesId?: string;
  limite?: number;
}

export interface NotificacionResponse {
  id: string;
  tipo: TipoNotificacion;
  mensaje: string;
  unitId: string | null;
  periodo: string | null;
  creadoEn: string;
  aviso: string;
}

export interface MiHabitacionResponse {
  id: string;
  tipoUnidad: TipoUnidad;
  estado: EstadoOcupacionUnidad;
}

export interface MiPropiedadResponse {
  id: string;
  nombre: string;
  tipoPropiedad: TipoPropiedad;
  totalHabitaciones: number;
  habitacionesDisponibles: number;
  habitaciones: MiHabitacionResponse[];
}

export interface ListarMisPropiedadesFiltros {
  tipoPropiedad?: TipoPropiedad;
  estadoHabitacion?: EstadoOcupacionUnidad;
}

export interface InquilinoResponse {
  accountId: string;
  nombreCompleto: string;
  fechaVinculo: string;
}

export interface InvitacionUnidadResponse {
  codigo: string;
  vigenciaHasta: string;
}

export interface VinculoOcupacionResponse {
  unidadId: string;
  estado: EstadoVinculoOcupacion;
  fechaVinculo: string;
}

export interface ConceptoRentaInput {
  nombre: ConceptoRentaNombre;
  esFijo: boolean;
}

export interface ConceptoRentaResponse {
  nombre: ConceptoRentaNombre;
  esFijo: boolean;
}

export interface ConfigurarRentaInput {
  rentaTotalMxn: number;
  diaCorte: number;
  conceptos: ConceptoRentaInput[];
}

export interface CuotaRentaInput {
  inquilinoAccountId: string;
  montoMxn: number;
}

export interface CuotaRentaResponse {
  inquilinoAccountId: string;
  montoMxn: number;
}

export interface DividirRentaInput {
  metodo: MetodoDivisionRenta;
  cuotas?: CuotaRentaInput[];
}

export interface RentaPeriodoResponse {
  unitId: string;
  periodo: string;
  rentaTotalMxn: number;
  diaCorte: number;
  fechaCorte: string;
  conceptos: ConceptoRentaResponse[];
  metodoDivision: MetodoDivisionRenta | null;
  cuotas: CuotaRentaResponse[];
  aviso: string;
}

export interface RegistrarPagoInput {
  montoMxn: number;
  fechaRecepcion: string;
}

export interface PagoRentaResponse {
  inquilinoAccountId: string;
  montoMxn: number;
  fechaRecepcion: string;
  registradoEnUtc: string;
  aviso: string;
}

export interface EstadoInquilinoRentaResponse {
  inquilinoAccountId: string;
  cuotaMxn: number;
  pagadoMxn: number;
  saldoMxn: number;
  estado: EstadoPagoRenta;
}

export interface EstadoPagosRentaResponse {
  unitId: string;
  periodo: string;
  fechaCorte: string;
  inquilinos: EstadoInquilinoRentaResponse[];
  aviso: string;
}

export interface MiRentaResponse {
  unitId: string;
  periodo: string;
  fechaCorte: string;
  cuotaMxn: number;
  pagadoMxn: number;
  saldoMxn: number;
  estado: EstadoPagoRenta;
  aviso: string;
}

export interface PagoHistorialItemResponse {
  periodo: string;
  montoMxn: number;
  fechaRecepcion: string;
  registradoEnUtc: string;
}

export interface MisPagosResponse {
  pagos: PagoHistorialItemResponse[];
  aviso: string;
}

export interface ResumenPropietarioItemResponse {
  unitId: string;
  rentaTotalMxn: number;
  recaudadoMxn: number;
  pendienteMxn: number;
  divisionPendiente: boolean;
}

export interface ResumenInquilinoItemResponse {
  unitId: string;
  cuotaMxn: number;
  pagadoMxn: number;
  saldoMxn: number;
  estado: EstadoPagoRenta;
}

export interface MiResumenRentaResponse {
  periodo: string;
  comoPropietario: ResumenPropietarioItemResponse[];
  comoInquilino: ResumenInquilinoItemResponse[];
  aviso: string;
}

export type FiltroCuentaAdmin = number;

export type EstadoCuentaAdmin = number | "Active" | "Suspended" | "Deleted";

export interface AdminCuentaResponse {
  id: string;
  nombreCompleto: string;
  correo: string;
  estado: EstadoCuentaAdmin;
  etiqueta: FiltroCuentaAdmin | null;
  creadaEn: string;
}

export interface ListarCuentasAdminFiltros {
  buscar?: string;
  filtro?: FiltroCuentaAdmin;
  page?: number;
  pageSize?: number;
}

export interface EditarCuentaAdminInput {
  nombreCompleto: string;
  correo: string;
}

export type EstadoReparacion = "Pendiente" | "EnProceso" | "Atendido";

export interface ReparacionFotoResponse {
  contentType: string;
  sizeBytes: number;
  photoRef?: string | null;
}

export interface ReparacionResponse {
  id: string;
  unitId: string;
  titulo: string;
  descripcion: string;
  estado: EstadoReparacion;
  foto: ReparacionFotoResponse | null;
  reportadoPorAccountId: string;
  reportadoPorNombreCompleto: string | null;
  creadoEn: string;
  actualizadoEn: string;
}

export interface CrearReparacionInput {
  titulo: string;
  descripcion: string;
  foto?: {
    uri: string;
    name: string;
    type: string;
  } | null;
}

export interface ResumenPanelResponse {
  periodo: string;
  rentasRegistradasDelMesMxn: number;
  numeroPropiedades: number;
  reparacionesAbiertas: number;
}

export interface UnidadVistaPreviaResponse {
  id: string;
  fotoPrincipalUrl: string | null;
  precioMensualPorLugarMxn: number;
  tipoUnidad: TipoUnidad;
  distanciaKm: number | null;
  tiempoTraslado: string | null;
  paraQuien: ParaQuienUnidad;
  arrendadorVerificado: boolean;
  esFavorito: boolean | null;
  estadoPublicacion: EstadoPublicacion;
}

export interface FavoritoTarjetaResponse {
  id: string;
  fotoPrincipalUrl: string | null;
  precioMensualMxn: number;
  tipoUnidad: TipoUnidad;
  distanciaKm: number | null;
  tiempoTraslado: string | null;
  paraQuien: ParaQuienUnidad;
  arrendadorVerificado: boolean;
  esFavorito: boolean;
  estadoActual: string;
}

export interface FavoritoResponse {
  unidadId: string;
  tarjeta: FavoritoTarjetaResponse;
}

export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  traceId?: string;
  errors?: Record<string, string[]>;
}

export class ApiClientError extends Error {
  status: number;
  detail: string;
  traceId?: string;
  fieldErrors: Record<string, string[]>;
  retryAfterSeconds?: number;

  constructor(params: {
    status: number;
    message: string;
    detail?: string;
    traceId?: string;
    fieldErrors?: Record<string, string[]>;
    retryAfterSeconds?: number;
  }) {
    super(params.message);
    this.name = "ApiClientError";
    this.status = params.status;
    this.detail = params.detail || params.message;
    this.traceId = params.traceId;
    this.fieldErrors = params.fieldErrors ?? {};
    this.retryAfterSeconds = params.retryAfterSeconds;
  }

  getFieldError(fieldName: string): string | null {
    const pascal = fieldName.charAt(0).toUpperCase() + fieldName.slice(1);
    const list =
      this.fieldErrors[fieldName] ??
      this.fieldErrors[pascal] ??
      this.fieldErrors[fieldName.toLowerCase()];
    return list && list.length > 0 ? list[0] : null;
  }
}

export { ApiClientError as ApiError };

/**
 * Convierte la opción visual de género de la maqueta al contrato de la API (REG-04 / RC-03).
 */
export function toApiGender(uiGender: string): ApiGender {
  if (uiGender === "Mujer") return "Mujer";
  if (uiGender === "Hombre") return "Hombre";
  return "PrefiereNoDecir";
}

function buildQueryString(params: Record<string, string | number | boolean | undefined>): string {
  const entries = Object.entries(params).filter(
    ([, val]) => val !== undefined && val !== ""
  );
  if (!entries.length) {
    return "";
  }
  const search = entries
    .map(([key, val]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(val))}`)
    .join("&");
  return `?${search}`;
}

/**
 * Cola única de renovación de sesión en vuelo (SES-10 / MV-A03-R03):
 * Evita reutilizar un refreshToken en paralelo y que el servidor revoque la familia de sesiones.
 */
let activeRefreshPromise: Promise<TokenResponse | null> | null = null;

let lastPaginationMeta: PaginationMeta = {
  totalCount: null,
  page: null,
  pageSize: null,
};

export function getLastPaginationMeta(): PaginationMeta {
  return { ...lastPaginationMeta };
}

function parseHeaderInt(headers: Headers | undefined, name: string): number | null {
  const raw = headers?.get?.(name);
  if (raw === null || raw === undefined || raw.trim() === "") {
    return null;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function extractPaginationMeta(headers: Headers | undefined): PaginationMeta {
  return {
    totalCount: parseHeaderInt(headers, "X-Total-Count"),
    page: parseHeaderInt(headers, "X-Page"),
    pageSize: parseHeaderInt(headers, "X-Page-Size"),
  };
}

export function cleanTechnicalErrorMessage(msg: string): string {
  return msg
    .replace(/\s*\(Parameter\s+'[^']+'\)\s*/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function parseErrorResponse(response: Response): Promise<ApiClientError> {
  const retryHeader = response.headers.get("Retry-After");
  const retryAfterSeconds = retryHeader ? Number(retryHeader) || undefined : undefined;

  let body: ProblemDetails | null = null;
  try {
    body = (await response.json()) as ProblemDetails;
  } catch {
    body = null;
  }

  const status = response.status;
  const rawDetail = body?.detail || body?.title;
  const cleanedRawDetail = rawDetail ? cleanTechnicalErrorMessage(rawDetail) : undefined;
  const fieldErrors = body?.errors ?? {};
  const rawFirstFieldMsg = Object.values(fieldErrors)
    .flat()
    .find((m) => typeof m === "string" && m.trim().length > 0);
  const firstFieldMsg = rawFirstFieldMsg
    ? cleanTechnicalErrorMessage(rawFirstFieldMsg)
    : undefined;

  let detail = cleanedRawDetail;
  if (
    firstFieldMsg &&
    (!detail || detail.trim() === "Revise los campos indicados en errors.")
  ) {
    detail = /JSON value could not be converted/i.test(firstFieldMsg)
      ? "Uno de los valores enviados no es válido. Actualiza la pantalla e inténtalo de nuevo."
      : firstFieldMsg;
  } else if (detail?.trim() === "Revise los campos indicados en errors.") {
    detail = "No pudimos procesar la solicitud. Revisa los datos e inténtalo de nuevo.";
  }

  let defaultMessage = "Ocurrió un problema al comunicarnos con el servidor. Inténtalo de nuevo.";
  if (status === 400) {
    defaultMessage = detail || "Revisa los campos marcados e inténtalo de nuevo.";
  } else if (status === 401) {
    defaultMessage = "Revisa tu correo y contraseña.";
  } else if (status === 403) {
    defaultMessage = detail || "Tu cuenta requiere confirmación de correo o no tiene acceso.";
  } else if (status === 404) {
    defaultMessage = detail || "El recurso solicitado no está disponible en este momento.";
  } else if (status === 409) {
    defaultMessage = "Este correo ya está registrado en UniHome. Puedes iniciar sesión directamente.";
    if (!fieldErrors.correo && !fieldErrors.Correo) {
      fieldErrors.correo = [defaultMessage];
    }
  } else if (status === 410) {
    defaultMessage =
      detail || "El código o enlace de verificación venció. Solicita uno nuevo.";
  } else if (status === 429) {
    defaultMessage = retryAfterSeconds
      ? `Demasiados intentos. Espera ${retryAfterSeconds} segundos antes de volver a intentar.`
      : "Demasiados intentos seguidos. Espera un momento antes de volver a intentar.";
  } else if (status >= 500) {
    defaultMessage = "El servicio no está disponible temporalmente. Intenta de nuevo en unos momentos.";
  }

  return new ApiClientError({
    status,
    message: defaultMessage,
    detail: detail || defaultMessage,
    traceId: body?.traceId,
    fieldErrors,
    retryAfterSeconds,
  });
}

/**
 * EP-M01-08: POST /api/v1/auth/refresh
 * Ejecuta una sola renovación en vuelo y reemplaza de forma atómica el refreshToken en SecureStore (SES-09..12).
 */
export async function refreshSessionSingleFlight(): Promise<TokenResponse | null> {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    try {
      const storedRefresh = await sessionStorage.getRefreshToken();
      if (!storedRefresh) {
        await sessionStorage.clearSession();
        return null;
      }

      const response = await fetch(`${getActiveApiBaseUrl()}/api/v1/auth/refresh`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept-Language": "es-MX",
        },
        body: JSON.stringify({ refreshToken: storedRefresh }),
      });

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          await sessionStorage.clearSession();
        }
        return null;
      }

      const data = (await response.json()) as TokenResponse;
      // Guardar primero el nuevo refreshToken antes de reintentar peticiones (SES-11)
      await sessionStorage.setRefreshToken(data.refreshToken);
      sessionStorage.setAccessToken(data.accessToken, data.expiraEn);
      return data;
    } catch {
      return null;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

let sessionExpiredListener: (() => void) | null = null;

export function registerSessionExpiredHandler(handler: (() => void) | null): void {
  sessionExpiredListener = handler;
}

/**
 * Función interna de transporte HTTP con soporte para rutas protegidas, FormData y renovación única ante 401.
 */
function uploadFormDataWithXhr(
  url: string,
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  headers: Record<string, string>,
  formData: FormData,
  timeoutMs: number
): Promise<Response> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    xhr.timeout = timeoutMs;
    for (const [key, value] of Object.entries(headers)) {
      if (key.toLowerCase() === "content-type") continue;
      xhr.setRequestHeader(key, value);
    }
    xhr.onload = () => {
      const responseHeaders =
        typeof Headers === "function"
          ? new Headers()
          : ({ get: () => null } as unknown as Headers);
      const rawHeaders = xhr.getAllResponseHeaders();
      if (rawHeaders && typeof Headers === "function" && responseHeaders instanceof Headers) {
        for (const line of rawHeaders.trim().split(/[\r\n]+/)) {
          const idx = line.indexOf(":");
          if (idx > 0) {
            responseHeaders.append(line.slice(0, idx).trim(), line.slice(idx + 1).trim());
          }
        }
      }
      const status = xhr.status || 200;
      const bodyText = typeof xhr.responseText === "string" ? xhr.responseText : "";
      resolve({
        ok: status >= 200 && status < 300,
        status,
        headers: responseHeaders,
        text: async () => bodyText,
        json: async () => (bodyText ? JSON.parse(bodyText) : undefined),
      } as Response);
    };
    xhr.onerror = () => {
      reject(new Error("Network request failed (XHR)"));
    };
    xhr.ontimeout = () => {
      const err = new Error("Request timeout");
      err.name = "AbortError";
      reject(err);
    };
    xhr.send(formData as unknown as Document);
  });
}

async function executeAuthorizedFetch(
  path: string,
  options: {
    method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    body?: unknown;
    requiresAuth?: boolean;
    accept?: string;
    isRetry?: boolean;
  }
): Promise<Response> {
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
  const headers: Record<string, string> = {
    Accept: options.accept ?? "application/json",
    "Accept-Language": "es-MX",
  };

  if (options.body !== undefined && !isFormData) {
    headers["Content-Type"] = "application/json";
  }

  if (options.requiresAuth) {
    let accessToken = sessionStorage.getAccessToken();
    const expiresAt = sessionStorage.getExpiresAt();
    const isExpiringSoon =
      expiresAt && new Date(expiresAt).getTime() - Date.now() < 30_000;

    if (!accessToken || isExpiringSoon) {
      const refreshed = await refreshSessionSingleFlight();
      accessToken = refreshed?.accessToken ?? null;
    }

    if (accessToken) {
      headers["Authorization"] = `Bearer ${accessToken}`;
    }
  }

  const shouldTimeout =
    typeof AbortController === "function" && process.env.NODE_ENV !== "test";
  const controller = shouldTimeout ? new AbortController() : null;
  const timeoutMs = isFormData ? 90_000 : 30_000;
  const timeoutId = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  let response: Response;
  try {
    const targetUrl = `${getActiveApiBaseUrl()}${path}`;
    if (
      isFormData &&
      process.env.NODE_ENV !== "test" &&
      typeof XMLHttpRequest === "function"
    ) {
      response = await uploadFormDataWithXhr(
        targetUrl,
        options.method,
        headers,
        options.body as FormData,
        timeoutMs
      );
    } else {
      response = await fetch(targetUrl, {
        method: options.method,
        headers,
        signal: controller?.signal,
        body:
          options.body !== undefined
            ? isFormData
              ? (options.body as FormData)
              : JSON.stringify(options.body)
            : undefined,
      });
    }
  } catch (err) {
    const rawDetail = err instanceof Error ? err.message : String(err);
    console.warn(`[HTTP] ${options.method} ${path} failed: ${rawDetail}`);
    const isAbort =
      err instanceof Error &&
      (err.name === "AbortError" || /abort/i.test(err.message));
    throw new ApiClientError({
      status: 0,
      message: isAbort
        ? "La solicitud tardó demasiado. Verifica tu conexión o intenta con menos archivos."
        : "Sin conexión con el servidor. Verifica tu internet e inténtalo de nuevo.",
      detail: isAbort
        ? `Tiempo de espera agotado en ${options.method} ${path} (${rawDetail}).`
        : `Sin conexión con el servidor (${options.method} ${path} · ${rawDetail}).`,
    });
  } finally {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }
  }

  // Si una ruta protegida responde 401, intentar renovar una sola vez (MV-A03-R03)
  if (response.status === 401 && options.requiresAuth && !options.isRetry) {
    const refreshed = await refreshSessionSingleFlight();
    if (refreshed?.accessToken) {
      return executeAuthorizedFetch(path, { ...options, isRetry: true });
    }
    await sessionStorage.clearSession();
    sessionExpiredListener?.();
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  return response;
}

async function requestWithHeaders<T>(
  path: string,
  options: {
    method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    body?: unknown;
    requiresAuth?: boolean;
    isRetry?: boolean;
  }
): Promise<{ data: T; pagination: PaginationMeta }> {
  const response = await executeAuthorizedFetch(path, options);

  const pagination = extractPaginationMeta(response.headers);
  if (
    options.method === "GET" &&
    (pagination.totalCount !== null || pagination.page !== null || pagination.pageSize !== null)
  ) {
    lastPaginationMeta = pagination;
  }

  if (response.status === 202 || response.status === 204) {
    return { data: undefined as T, pagination };
  }

  const text = await response.text();
  return {
    data: (text ? JSON.parse(text) : undefined) as T,
    pagination,
  };
}

function buildDocumentFormData(input: SubirDocumentoInput): FormData {
  const formData = new FormData();
  formData.append("archivo", input.archivo as unknown as Blob);
  if (input.nombreArchivoOriginal?.trim()) {
    formData.append("nombreArchivoOriginal", input.nombreArchivoOriginal.trim());
  }
  return formData;
}

function normalizeVerificationDocumentPath(tokenOrUrl: string): string {
  const trimmed = tokenOrUrl.trim();
  const marker = "/api/v1/expedientes/documentos/";
  const idx = trimmed.indexOf(marker);
  if (idx >= 0) {
    const rawToken = trimmed.slice(idx + marker.length);
    return `${marker}${encodeURIComponent(decodeURIComponent(rawToken))}`;
  }
  return `${marker}${encodeURIComponent(trimmed)}`;
}

async function request<T>(
  path: string,
  options: {
    method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    body?: unknown;
    requiresAuth?: boolean;
    isRetry?: boolean;
  }
): Promise<T> {
  const { data } = await requestWithHeaders<T>(path, options);
  return data;
}

/**
 * Cliente unificado de UniHome para Autenticación, Perfil, Universidades, Exploración, Publicación y Favoritos.
 */
export type VisitaEstadoApi = "Pendiente" | "Confirmada" | "Rechazada" | "Cancelada";

export interface VisitaHorarioResponse {
  days: string[];
  slots: string[];
  slotsByDay: Record<string, string[]>;
}

export interface VisitaHorarioRequest {
  days: string[];
  slots: string[];
  slotsByDay?: Record<string, string[]>;
}

export interface UnidadDisponibilidadDiaResponse {
  fechaIso: string;
  day: string;
  slots: string[];
}

export interface UnidadHorariosVisitaResponse {
  unitId: string;
  timeZone: string;
  days: UnidadDisponibilidadDiaResponse[];
}

export interface VisitaItemResponse {
  requestId: string;
  id: string;
  unitName: string;
  landlord: string;
  requesterName: string;
  requesterEmail?: string | null;
  day: string;
  fechaIso: string;
  time: string;
  note?: string | null;
  cancelReason?: string | null;
  status: VisitaEstadoApi;
}

export interface VisitaListaResponse {
  items: VisitaItemResponse[];
  nextCursor: string | null;
}

export const authApi = {
  /**
   * EP-M01-01: POST /api/v1/auth/registro
   */
  async registrarUsuario(payload: RegistroInput): Promise<RegistroResponse> {
    const cleanEmail = payload.correo.trim().toLowerCase();

    // Verificación preventiva de duplicados antes de despacho de red
    const isRegisteredLocally = await sessionStorage.isEmailRegistered(cleanEmail);
    if (isRegisteredLocally) {
      throw new ApiClientError({
        status: 409,
        message: "Este correo ya está registrado en UniHome. Puedes iniciar sesión directamente.",
        detail: "Este correo ya está registrado en UniHome. Puedes iniciar sesión directamente.",
        fieldErrors: {
          correo: ["Este correo ya está registrado en UniHome. Puedes iniciar sesión directamente."],
        },
      });
    }

    try {
      const response = await request<RegistroResponse>("/api/v1/auth/registro", {
        method: "POST",
        body: {
          nombreCompleto: payload.nombreCompleto.trim(),
          correo: cleanEmail,
          fechaNacimiento: payload.fechaNacimiento.trim(),
          genero: toApiGender(payload.genero),
          contrasena: payload.contrasena,
          confirmarContrasena: payload.confirmarContrasena,
          aceptoAvisoPrivacidad: payload.aceptoAvisoPrivacidad,
          versionAvisoPrivacidad: payload.versionAvisoPrivacidad ?? PRIVACY_NOTICE_VERSION,
        } satisfies RegistroRequest,
      });

      // Registrar correo en caché local tras registro exitoso
      await sessionStorage.addRegisteredEmail(cleanEmail);
      return response;
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 409) {
        await sessionStorage.addRegisteredEmail(cleanEmail);
      }
      throw error;
    }
  },

  /**
   * EP-M01-02: POST /api/v1/auth/confirmacion-correo
   */
  async confirmarCorreo(payload: ConfirmacionCorreoRequest): Promise<ConfirmacionCorreoResponse> {
    const cleanEmail = payload.correo.trim().toLowerCase();
    const res = await request<Partial<ConfirmacionCorreoResponse> | undefined>(
      "/api/v1/auth/confirmacion-correo",
      {
        method: "POST",
        body: {
          correo: cleanEmail,
          codigo: payload.codigo.trim(),
        },
      }
    );
    const confirmed = res?.correoConfirmado ?? res?.confirmado ?? true;
    return {
      correo: res?.correo || cleanEmail,
      correoConfirmado: confirmed,
      confirmado: confirmed,
    };
  },

  /**
   * EP-M01-03: POST /api/v1/auth/confirmacion-correo/reenvio
   */
  async reenviarCodigoConfirmacion(
    correoOrPayload: string | ReenvioCodigoRequest
  ): Promise<{ mensaje?: string }> {
    const cleanEmail =
      typeof correoOrPayload === "string"
        ? correoOrPayload.trim().toLowerCase()
        : correoOrPayload.correo.trim().toLowerCase();
    await request<void>("/api/v1/auth/confirmacion-correo/reenvio", {
      method: "POST",
      body: { correo: cleanEmail },
    });
    return {
      mensaje:
        "Solicitud aceptada. Si el correo corresponde a una cuenta pendiente de confirmar, recibirás un nuevo código de 6 dígitos.",
    };
  },

  /**
   * EP-M01-04: POST /api/v1/auth/login
   */
  async iniciarSesion(payload: LoginRequest): Promise<TokenResponse> {
    const cleanEmail = payload.correo.trim().toLowerCase();
    const tokens = await request<TokenResponse>("/api/v1/auth/login", {
      method: "POST",
      body: {
        correo: cleanEmail,
        contrasena: payload.contrasena,
      },
    });
    await sessionStorage.setRefreshToken(tokens.refreshToken);
    await sessionStorage.setSessionEmail(cleanEmail);
    sessionStorage.setAccessToken(tokens.accessToken, tokens.expiraEn);
    return tokens;
  },

  /**
   * EP-M01-06: POST /api/v1/auth/recuperacion/solicitud
   */
  async solicitarRecuperacionContrasena(correo: string): Promise<RecuperacionSolicitudResponse> {
    return request<RecuperacionSolicitudResponse>("/api/v1/auth/recuperacion/solicitud", {
      method: "POST",
      body: { correo: correo.trim().toLowerCase() },
    });
  },

  /**
   * EP-M01-07: POST /api/v1/auth/recuperacion/confirmacion
   */
  async confirmarRecuperacionContrasena(
    payload: RecuperacionConfirmacionInput
  ): Promise<void> {
    await request<void>("/api/v1/auth/recuperacion/confirmacion", {
      method: "POST",
      body: {
        token: payload.token.trim(),
        nuevaContrasena: payload.nuevaContrasena,
      },
    });
  },

  /**
   * EP-M01-08: POST /api/v1/auth/refresh
   */
  async refrescarSesion(): Promise<TokenResponse | null> {
    return refreshSessionSingleFlight();
  },

  /**
   * EP-M01-05: POST /api/v1/auth/logout
   * Limpia siempre la sesión local aunque falle la red (SES-13, SES-14).
   */
  async cerrarSesion(): Promise<{ serverNotified: boolean }> {
    try {
      await request<void>("/api/v1/auth/logout", {
        method: "POST",
        requiresAuth: true,
      });
      await sessionStorage.clearSession();
      return { serverNotified: true };
    } catch {
      await sessionStorage.clearSession();
      return { serverNotified: false };
    }
  },

  /**
   * EP-M01-09: DELETE /api/v1/cuentas/mi-cuenta
   */
  async eliminarMiCuenta(payload: EliminarCuentaRequest): Promise<void> {
    const currentEmail = await sessionStorage.getSessionEmail();
    await request<void>("/api/v1/cuentas/mi-cuenta", {
      method: "DELETE",
      body: payload,
      requiresAuth: true,
    });
    if (currentEmail) {
      await sessionStorage.removeRegisteredEmail?.(currentEmail);
    }
    await sessionStorage.purgeAccountLocalReadState?.(currentEmail);
    await sessionStorage.clearSession();
  },

  /**
   * EP-M02-01: GET /api/v1/perfil/mi-perfil
   */
  async obtenerMiPerfil(): Promise<MiPerfilResponse> {
    return request<MiPerfilResponse>("/api/v1/perfil/mi-perfil", {
      method: "GET",
      requiresAuth: true,
    });
  },

  /**
   * EP-M03-01: GET /api/v1/universidades?buscar=...
   */
  async buscarUniversidades(buscar?: string): Promise<UniversidadResumenResponse[]> {
    const query = buildQueryString({ buscar: buscar?.trim() });
    return request<UniversidadResumenResponse[]>(`/api/v1/universidades${query}`, {
      method: "GET",
    });
  },

  obtenerMetaPaginacion(): PaginationMeta {
    return getLastPaginationMeta();
  },

  /**
   * EP-M03-03: GET /api/v1/admin/universidades
   */
  async listarUniversidadesAdmin(page = 1, pageSize = 50): Promise<UniversidadAdminResponse[]> {
    const { items } = await authApi.listarUniversidadesAdminConMeta(page, pageSize);
    return items;
  },

  async listarUniversidadesAdminConMeta(
    page = 1,
    pageSize = 50
  ): Promise<PaginatedResult<UniversidadAdminResponse>> {
    const query = buildQueryString({ page, pageSize });
    const { data, pagination } = await requestWithHeaders<UniversidadAdminResponse[]>(
      `/api/v1/admin/universidades${query}`,
      {
        method: "GET",
        requiresAuth: true,
      }
    );
    return { items: data, pagination };
  },

  /**
   * EP-M03-02: POST /api/v1/admin/universidades
   */
  async crearUniversidadAdmin(nombreYCampus: string): Promise<UniversidadAdminResponse> {
    return request<UniversidadAdminResponse>("/api/v1/admin/universidades", {
      method: "POST",
      body: { nombreYCampus: nombreYCampus.trim() },
      requiresAuth: true,
    });
  },

  /**
   * EP-M03-04: PUT /api/v1/admin/universidades/{id}
   */
  async editarUniversidadAdmin(
    id: string,
    nombreYCampus: string
  ): Promise<UniversidadAdminResponse> {
    return request<UniversidadAdminResponse>(
      `/api/v1/admin/universidades/${encodeURIComponent(id)}`,
      {
        method: "PUT",
        body: { nombreYCampus: nombreYCampus.trim() },
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-M03-05: PUT /api/v1/admin/universidades/{id}/estado
   */
  async cambiarEstadoUniversidadAdmin(
    id: string,
    activa: boolean
  ): Promise<UniversidadAdminResponse> {
    return request<UniversidadAdminResponse>(
      `/api/v1/admin/universidades/${encodeURIComponent(id)}/estado`,
      {
        method: "PUT",
        body: { activa },
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-M04-01: GET /api/v1/exploracion/mapa
   */
  async explorarMapa(filtros: ExploracionFiltros = {}): Promise<UnidadMapaResponse[]> {
    const query = buildQueryString({
      universidadId: filtros.universidadId,
      distanciaMaxKm: filtros.distanciaMaxKm,
      precioMaxMxn: filtros.precioMaxMxn,
      soloIndividual: filtros.soloIndividual,
      paraQuien: filtros.paraQuien,
      page: filtros.page,
      pageSize: filtros.pageSize,
    });
    return request<UnidadMapaResponse[]>(`/api/v1/exploracion/mapa${query}`, {
      method: "GET",
    });
  },

  /**
   * EP-M04-02: GET /api/v1/exploracion/lista
   */
  async explorarLista(filtros: ExploracionFiltros = {}): Promise<UnidadTarjetaResponse[]> {
    const { items } = await authApi.explorarListaConMeta(filtros);
    return items;
  },

  async explorarListaConMeta(
    filtros: ExploracionFiltros = {}
  ): Promise<PaginatedResult<UnidadTarjetaResponse>> {
    const query = buildQueryString({
      universidadId: filtros.universidadId,
      distanciaMaxKm: filtros.distanciaMaxKm,
      precioMaxMxn: filtros.precioMaxMxn,
      soloIndividual: filtros.soloIndividual,
      paraQuien: filtros.paraQuien,
      page: filtros.page,
      pageSize: filtros.pageSize,
    });
    const { data, pagination } = await requestWithHeaders<UnidadTarjetaResponse[]>(
      `/api/v1/exploracion/lista${query}`,
      {
        method: "GET",
        requiresAuth: Boolean(sessionStorage.getAccessToken()),
      }
    );
    return { items: data, pagination };
  },

  /**
   * EP-M04-IA: POST /api/v1/exploracion/busqueda-ia
   * Búsqueda en lenguaje natural procesada 100% en servidor (sin claves API en el cliente).
   */
  async buscarConIa(input: BusquedaIaInput): Promise<BusquedaIaResponse> {
    return request<BusquedaIaResponse>("/api/v1/exploracion/busqueda-ia", {
      method: "POST",
      body: {
        consulta: input.consulta,
        universidadId: input.universidadId ?? null,
        page: input.page ?? 1,
        pageSize: input.pageSize ?? 10,
      },
      requiresAuth: Boolean(sessionStorage.getAccessToken()),
    });
  },

  /**
   * EP-M05-IA: POST /api/v1/asistente/redaccion-espacio
   * Genera borradores de zona y reglas de convivencia en servidor (sin claves API en el cliente).
   */
  async redactarEspacioConIa(
    input: RedaccionEspacioInput
  ): Promise<RedaccionEspacioResponse> {
    return request<RedaccionEspacioResponse>("/api/v1/asistente/redaccion-espacio", {
      method: "POST",
      body: {
        tipoPropiedad: input.tipoPropiedad,
        colonia: input.colonia ?? null,
        universidadId: input.universidadId ?? null,
        notasZona: input.notasZona ?? null,
        notasReglas: input.notasReglas ?? null,
      },
      requiresAuth: true,
    });
  },

  /**
   * EP-M04-03: GET /api/v1/unidades/{unitId}/tarjeta
   */
  async obtenerTarjetaUnidad(unitId: string): Promise<UnidadTarjetaResponse> {
    return request<UnidadTarjetaResponse>(
      `/api/v1/unidades/${encodeURIComponent(unitId)}/tarjeta`,
      {
        method: "GET",
        requiresAuth: Boolean(sessionStorage.getAccessToken()),
      }
    );
  },

  /**
   * EP-M04-04: GET /api/v1/unidades/{unitId}/ficha
   */
  async obtenerFichaUnidad(unitId: string): Promise<UnidadFichaResponse> {
    return request<UnidadFichaResponse>(
      `/api/v1/unidades/${encodeURIComponent(unitId)}/ficha`,
      {
        method: "GET",
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-M05-07: POST /api/v1/publicaciones/primera/terminos
   */
  async aceptarTerminosPrimeraPublicacion(
    versionTerminos = "1.0"
  ): Promise<AceptarTerminosResponse> {
    return request<AceptarTerminosResponse>("/api/v1/publicaciones/primera/terminos", {
      method: "POST",
      body: { versionTerminos },
      requiresAuth: true,
    });
  },

  /**
   * EP-M05-01: POST /api/v1/propiedades
   */
  async crearPropiedad(input: CrearPropiedadInput): Promise<PropiedadResponse> {
    return request<PropiedadResponse>("/api/v1/propiedades", {
      method: "POST",
      body: input,
      requiresAuth: true,
    });
  },

  /**
   * EP-M05-02: POST /api/v1/propiedades/{propertyId}/unidades
   */
  async crearUnidad(propertyId: string, input: CrearUnidadInput): Promise<UnidadResponse> {
    return request<UnidadResponse>(
      `/api/v1/propiedades/${encodeURIComponent(propertyId)}/unidades`,
      {
        method: "POST",
        body: input,
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-M05-03: POST /api/v1/unidades/{unitId}/fotos
   */
  async subirFotosUnidad(
    unitId: string,
    files: { uri: string; name: string; type: string }[]
  ): Promise<UnidadResponse> {
    const formData = new FormData();
    files.forEach((file) => {
      formData.append("Fotos", file as unknown as Blob);
    });
    return request<UnidadResponse>(
      `/api/v1/unidades/${encodeURIComponent(unitId)}/fotos`,
      {
        method: "POST",
        body: formData,
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-M05-04: PUT /api/v1/unidades/{unitId}/servicios
   */
  async actualizarServiciosUnidad(
    unitId: string,
    servicios: ServicioInput[]
  ): Promise<UnidadResponse> {
    return request<UnidadResponse>(
      `/api/v1/unidades/${encodeURIComponent(unitId)}/servicios`,
      {
        method: "PUT",
        body: { servicios },
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-M05-05: PUT /api/v1/unidades/{unitId}/zona-reglas
   */
  async actualizarZonaReglasUnidad(
    unitId: string,
    input: { informacionZona?: string; reglasConvivencia?: string }
  ): Promise<UnidadResponse> {
    return request<UnidadResponse>(
      `/api/v1/unidades/${encodeURIComponent(unitId)}/zona-reglas`,
      {
        method: "PUT",
        body: input,
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-M05-06: GET /api/v1/unidades/{unitId}/vista-previa
   */
  async obtenerVistaPreviaUnidad(unitId: string): Promise<UnidadVistaPreviaResponse> {
    return request<UnidadVistaPreviaResponse>(
      `/api/v1/unidades/${encodeURIComponent(unitId)}/vista-previa`,
      {
        method: "GET",
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-M07-03: GET /api/v1/favoritos
   */
  async listarFavoritos(page = 1, pageSize = 20): Promise<FavoritoResponse[]> {
    const { items } = await authApi.listarFavoritosConMeta(page, pageSize);
    return items;
  },

  async listarFavoritosConMeta(
    page = 1,
    pageSize = 20
  ): Promise<PaginatedResult<FavoritoResponse>> {
    const query = buildQueryString({ page, pageSize });
    const { data, pagination } = await requestWithHeaders<FavoritoResponse[]>(
      `/api/v1/favoritos${query}`,
      {
        method: "GET",
        requiresAuth: true,
      }
    );
    return { items: data, pagination };
  },

  /**
   * EP-M07-01: PUT /api/v1/favoritos/{unitId}
   */
  async guardarFavorito(unitId: string): Promise<void> {
    await request<void>(`/api/v1/favoritos/${encodeURIComponent(unitId)}`, {
      method: "PUT",
      requiresAuth: true,
    });
  },

  /**
   * EP-M07-02: DELETE /api/v1/favoritos/{unitId}
   */
  async eliminarFavorito(unitId: string): Promise<void> {
    await request<void>(`/api/v1/favoritos/${encodeURIComponent(unitId)}`, {
      method: "DELETE",
      requiresAuth: true,
    });
  },

  /**
   * EP-M05-08: POST /api/v1/publicaciones/primera/enviar
   */
  async enviarPrimeraPublicacion(): Promise<PublicacionResponse> {
    return request<PublicacionResponse>("/api/v1/publicaciones/primera/enviar", {
      method: "POST",
      requiresAuth: true,
    });
  },

  /**
   * EP-M05-10: GET /api/v1/mi-publicacion/estado-mapa
   */
  async obtenerEstadoMiPublicacionMapa(): Promise<MiPublicacionMapaResponse> {
    return request<MiPublicacionMapaResponse>("/api/v1/mi-publicacion/estado-mapa", {
      method: "GET",
      requiresAuth: true,
    });
  },

  /**
   * EP-M06-03: GET /api/v1/expedientes/mi-expediente
   */
  async obtenerMiExpediente(): Promise<MiExpedienteResponse> {
    return request<MiExpedienteResponse>("/api/v1/expedientes/mi-expediente", {
      method: "GET",
      requiresAuth: true,
    });
  },

  /**
   * EP-M06-01: POST /api/v1/expedientes/mi-expediente/ine
   */
  async subirIneExpediente(input: SubirDocumentoInput): Promise<MiExpedienteResponse> {
    return request<MiExpedienteResponse>("/api/v1/expedientes/mi-expediente/ine", {
      method: "POST",
      body: buildDocumentFormData(input),
      requiresAuth: true,
    });
  },

  /**
   * EP-M06-02: POST /api/v1/expedientes/mi-expediente/comprobante
   */
  async subirComprobanteExpediente(input: SubirDocumentoInput): Promise<MiExpedienteResponse> {
    return request<MiExpedienteResponse>("/api/v1/expedientes/mi-expediente/comprobante", {
      method: "POST",
      body: buildDocumentFormData(input),
      requiresAuth: true,
    });
  },

  /**
   * EP-M06-06b: GET /api/v1/expedientes/documentos/{token}
   */
  async obtenerUrlDocumentoExpediente(tokenOrUrl: string): Promise<DocumentoBinarioResponse> {
    const path = normalizeVerificationDocumentPath(tokenOrUrl);
    const response = await executeAuthorizedFetch(path, {
      method: "GET",
      accept: "*/*",
      requiresAuth: true,
    });
    const contentType = response.headers?.get?.("content-type") ?? "application/octet-stream";
    const blob = await response.blob();
    return {
      url: `${getActiveApiBaseUrl()}${path}`,
      contentType,
      blob,
    };
  },

  /**
   * EP-M06-04: GET /api/v1/admin/expedientes
   */
  async listarExpedientesAdmin(
    filtros: ListarExpedientesAdminFiltros = {}
  ): Promise<ExpedienteResumenResponse[]> {
    const { items } = await authApi.listarExpedientesAdminConMeta(filtros);
    return items;
  },

  async listarExpedientesAdminConMeta(
    filtros: ListarExpedientesAdminFiltros = {}
  ): Promise<PaginatedResult<ExpedienteResumenResponse>> {
    const query = buildQueryString({
      estado: filtros.estado,
      prioridadSospechosos: filtros.prioridadSospechosos,
      page: filtros.page,
      pageSize: filtros.pageSize,
    });
    const { data, pagination } = await requestWithHeaders<ExpedienteResumenResponse[]>(
      `/api/v1/admin/expedientes${query}`,
      {
        method: "GET",
        requiresAuth: true,
      }
    );
    return { items: data, pagination };
  },

  /**
   * EP-M06-05: GET /api/v1/admin/expedientes/{id}
   */
  async obtenerDetalleExpedienteAdmin(id: string): Promise<ExpedienteDetalleResponse> {
    return request<ExpedienteDetalleResponse>(
      `/api/v1/admin/expedientes/${encodeURIComponent(id)}`,
      {
        method: "GET",
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-M06-06: GET /api/v1/admin/expedientes/{id}/documentos/{tipo}
   */
  async obtenerDocumentoExpedienteAdmin(
    id: string,
    tipo: TipoDocumentoVerificacion
  ): Promise<DocumentoUrlResponse> {
    return request<DocumentoUrlResponse>(
      `/api/v1/admin/expedientes/${encodeURIComponent(id)}/documentos/${encodeURIComponent(tipo)}`,
      {
        method: "GET",
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-M06-07: POST /api/v1/admin/expedientes/{id}/aprobar
   */
  async aprobarExpedienteAdmin(id: string): Promise<ExpedienteDetalleResponse> {
    return request<ExpedienteDetalleResponse>(
      `/api/v1/admin/expedientes/${encodeURIComponent(id)}/aprobar`,
      {
        method: "POST",
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-M06-08: POST /api/v1/admin/expedientes/{id}/rechazar
   */
  async rechazarExpedienteAdmin(
    id: string,
    motivo: string
  ): Promise<ExpedienteDetalleResponse> {
    return request<ExpedienteDetalleResponse>(
      `/api/v1/admin/expedientes/${encodeURIComponent(id)}/rechazar`,
      {
        method: "POST",
        body: { motivo: motivo.trim() },
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-CHAT-01: POST /api/v1/unidades/{unitId}/conversaciones
   */
  async iniciarConversacion(unitId: string): Promise<ConversacionResponse> {
    return request<ConversacionResponse>(
      `/api/v1/unidades/${encodeURIComponent(unitId)}/conversaciones`,
      {
        method: "POST",
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-CHAT-02: GET /api/v1/conversaciones
   */
  async listarConversaciones(): Promise<ConversacionResumenResponse[]> {
    return request<ConversacionResumenResponse[]>("/api/v1/conversaciones", {
      method: "GET",
      requiresAuth: true,
    });
  },

  /**
   * EP-CHAT-03: GET /api/v1/conversaciones/{conversationId}/mensajes
   */
  async listarMensajesConversacion(
    conversationId: string,
    filtros: ListarMensajesFiltros = {}
  ): Promise<PaginaMensajesResponse> {
    const query = buildQueryString({
      antes: filtros.antes,
      antesId: filtros.antesId,
      limite: filtros.limite,
    });
    return request<PaginaMensajesResponse>(
      `/api/v1/conversaciones/${encodeURIComponent(conversationId)}/mensajes${query}`,
      {
        method: "GET",
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-CHAT-04: POST /api/v1/conversaciones/{conversationId}/mensajes
   */
  async enviarMensajeConversacion(
    conversationId: string,
    texto: string
  ): Promise<MensajeResponse> {
    return request<MensajeResponse>(
      `/api/v1/conversaciones/${encodeURIComponent(conversationId)}/mensajes`,
      {
        method: "POST",
        body: { texto: texto.trim() },
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-NOTIF-01: GET /api/v1/notificaciones
   */
  async listarNotificaciones(): Promise<NotificacionResponse[]> {
    return request<NotificacionResponse[]>("/api/v1/notificaciones", {
      method: "GET",
      requiresAuth: true,
    });
  },

  /**
   * EP-MYPROP-01: GET /api/v1/mis-propiedades
   */
  async listarMisPropiedades(
    filtros: ListarMisPropiedadesFiltros = {}
  ): Promise<MiPropiedadResponse[]> {
    const query = buildQueryString({
      tipoPropiedad: filtros.tipoPropiedad,
      estadoHabitacion: filtros.estadoHabitacion,
    });
    return request<MiPropiedadResponse[]>(`/api/v1/mis-propiedades${query}`, {
      method: "GET",
      requiresAuth: true,
    });
  },

  /**
   * EP-UNIT-06: GET /api/v1/unidades/{unitId}/detalle
   */
  async obtenerDetalleUnidad(unitId: string): Promise<UnidadResponse> {
    return request<UnidadResponse>(
      `/api/v1/unidades/${encodeURIComponent(unitId)}/detalle`,
      {
        method: "GET",
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-OCC-01: GET /api/v1/unidades/{unitId}/inquilinos
   */
  async listarInquilinosUnidad(unitId: string): Promise<InquilinoResponse[]> {
    return request<InquilinoResponse[]>(
      `/api/v1/unidades/${encodeURIComponent(unitId)}/inquilinos`,
      {
        method: "GET",
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-OCC-02: GET /api/v1/unidades/{unitId}/invitacion
   */
  async obtenerInvitacionUnidad(unitId: string): Promise<InvitacionUnidadResponse> {
    return request<InvitacionUnidadResponse>(
      `/api/v1/unidades/${encodeURIComponent(unitId)}/invitacion`,
      {
        method: "GET",
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-OCC-03: POST /api/v1/unidades/unirse
   */
  async unirseAUnidad(codigo: string): Promise<VinculoOcupacionResponse> {
    return request<VinculoOcupacionResponse>("/api/v1/unidades/unirse", {
      method: "POST",
      body: { codigo: codigo.trim() },
      requiresAuth: true,
    });
  },

  /**
   * EP-OCC-04: PUT /api/v1/unidades/{unitId}/mantenimiento
   */
  async actualizarMantenimientoUnidad(
    unitId: string,
    enMantenimiento: boolean
  ): Promise<UnidadResponse> {
    return request<UnidadResponse>(
      `/api/v1/unidades/${encodeURIComponent(unitId)}/mantenimiento`,
      {
        method: "PUT",
        body: { enMantenimiento },
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-OCC-05: DELETE /api/v1/unidades/{unitId}/inquilinos/{tenantAccountId}
   */
  async desvincularInquilinoUnidad(
    unitId: string,
    tenantAccountId: string,
    confirmacion = true
  ): Promise<void> {
    await request<void>(
      `/api/v1/unidades/${encodeURIComponent(unitId)}/inquilinos/${encodeURIComponent(tenantAccountId)}`,
      {
        method: "DELETE",
        body: { confirmacion },
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-OCC-06: DELETE /api/v1/unidades/{unitId}/mi-vinculo
   */
  async salirDeUnidad(unitId: string, confirmacion = true): Promise<void> {
    await request<void>(
      `/api/v1/unidades/${encodeURIComponent(unitId)}/mi-vinculo`,
      {
        method: "DELETE",
        body: { confirmacion },
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-RENT-01: PUT /api/v1/unidades/{unitId}/renta/{periodo}
   */
  async configurarRentaPeriodo(
    unitId: string,
    periodo: string,
    input: ConfigurarRentaInput
  ): Promise<RentaPeriodoResponse> {
    return request<RentaPeriodoResponse>(
      `/api/v1/unidades/${encodeURIComponent(unitId)}/renta/${encodeURIComponent(periodo)}`,
      {
        method: "PUT",
        body: input,
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-RENT-02: PUT /api/v1/unidades/{unitId}/renta/{periodo}/division
   */
  async dividirRentaPeriodo(
    unitId: string,
    periodo: string,
    input: DividirRentaInput
  ): Promise<RentaPeriodoResponse> {
    return request<RentaPeriodoResponse>(
      `/api/v1/unidades/${encodeURIComponent(unitId)}/renta/${encodeURIComponent(periodo)}/division`,
      {
        method: "PUT",
        body: input,
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-RENT-03: POST /api/v1/unidades/{unitId}/renta/{periodo}/pagos/{tenantAccountId}
   */
  async registrarPagoRenta(
    unitId: string,
    periodo: string,
    tenantAccountId: string,
    input: RegistrarPagoInput
  ): Promise<PagoRentaResponse> {
    return request<PagoRentaResponse>(
      `/api/v1/unidades/${encodeURIComponent(unitId)}/renta/${encodeURIComponent(periodo)}/pagos/${encodeURIComponent(tenantAccountId)}`,
      {
        method: "POST",
        body: input,
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-RENT-04: GET /api/v1/unidades/{unitId}/renta/{periodo}/pagos
   */
  async listarPagosRentaUnidad(
    unitId: string,
    periodo: string
  ): Promise<EstadoPagosRentaResponse> {
    return request<EstadoPagosRentaResponse>(
      `/api/v1/unidades/${encodeURIComponent(unitId)}/renta/${encodeURIComponent(periodo)}/pagos`,
      {
        method: "GET",
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-RENT-05: GET /api/v1/unidades/{unitId}/renta/{periodo}/mi-renta
   */
  async obtenerMiRentaPeriodo(
    unitId: string,
    periodo: string
  ): Promise<MiRentaResponse> {
    return request<MiRentaResponse>(
      `/api/v1/unidades/${encodeURIComponent(unitId)}/renta/${encodeURIComponent(periodo)}/mi-renta`,
      {
        method: "GET",
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-RENT-06: GET /api/v1/unidades/{unitId}/renta/mis-pagos
   */
  async listarMisPagosRenta(unitId: string): Promise<MisPagosResponse> {
    return request<MisPagosResponse>(
      `/api/v1/unidades/${encodeURIComponent(unitId)}/renta/mis-pagos`,
      {
        method: "GET",
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-RENT-07: GET /api/v1/mi-resumen-renta/{periodo}
   */
  async obtenerMiResumenRenta(periodo: string): Promise<MiResumenRentaResponse> {
    return request<MiResumenRentaResponse>(
      `/api/v1/mi-resumen-renta/${encodeURIComponent(periodo)}`,
      {
        method: "GET",
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-ADMIN-ACC-01: GET /api/v1/admin/cuentas
   */
  async listarCuentasAdminConMeta(
    filtros: ListarCuentasAdminFiltros = {}
  ): Promise<PaginatedResult<AdminCuentaResponse>> {
    const query = buildQueryString({
      buscar: filtros.buscar?.trim(),
      filtro: filtros.filtro,
      page: filtros.page,
      pageSize: filtros.pageSize,
    });
    const { data, pagination } = await requestWithHeaders<AdminCuentaResponse[]>(
      `/api/v1/admin/cuentas${query}`,
      {
        method: "GET",
        requiresAuth: true,
      }
    );
    return { items: data, pagination };
  },

  /**
   * EP-ADMIN-ACC-02: PUT /api/v1/admin/cuentas/{accountId}
   */
  async editarCuentaAdmin(
    accountId: string,
    input: EditarCuentaAdminInput
  ): Promise<AdminCuentaResponse> {
    return request<AdminCuentaResponse>(
      `/api/v1/admin/cuentas/${encodeURIComponent(accountId)}`,
      {
        method: "PUT",
        body: {
          nombreCompleto: input.nombreCompleto.trim(),
          correo: input.correo.trim().toLowerCase(),
        },
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-ADMIN-ACC-03: PUT /api/v1/admin/cuentas/{accountId}/estado
   */
  async cambiarEstadoCuentaAdmin(
    accountId: string,
    suspendida: boolean
  ): Promise<AdminCuentaResponse> {
    return request<AdminCuentaResponse>(
      `/api/v1/admin/cuentas/${encodeURIComponent(accountId)}/estado`,
      {
        method: "PUT",
        body: { suspendida },
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-REPAIR-01: POST /api/v1/unidades/{unitId}/reparaciones
   */
  async crearReparacionUnidad(
    unitId: string,
    input: CrearReparacionInput
  ): Promise<ReparacionResponse> {
    const formData = new FormData();
    formData.append("Titulo", input.titulo.trim());
    formData.append("Descripcion", input.descripcion.trim());
    if (input.foto) {
      formData.append("Foto", {
        uri: input.foto.uri,
        name: input.foto.name,
        type: input.foto.type,
      } as unknown as Blob);
    }
    return request<ReparacionResponse>(
      `/api/v1/unidades/${encodeURIComponent(unitId)}/reparaciones`,
      {
        method: "POST",
        body: formData,
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-REPAIR-02: GET /api/v1/unidades/{unitId}/reparaciones
   */
  async listarReparacionesUnidad(unitId: string): Promise<ReparacionResponse[]> {
    return request<ReparacionResponse[]>(
      `/api/v1/unidades/${encodeURIComponent(unitId)}/reparaciones`,
      {
        method: "GET",
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-REPAIR-03: PUT /api/v1/unidades/{unitId}/reparaciones/{reparacionId}/estado
   */
  async cambiarEstadoReparacionUnidad(
    unitId: string,
    reparacionId: string,
    estado: EstadoReparacion
  ): Promise<ReparacionResponse> {
    return request<ReparacionResponse>(
      `/api/v1/unidades/${encodeURIComponent(unitId)}/reparaciones/${encodeURIComponent(reparacionId)}/estado`,
      {
        method: "PUT",
        body: { estado },
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-SUMMARY-01: GET /api/v1/mi-resumen
   */
  async obtenerMiResumen(): Promise<ResumenPanelResponse> {
    return request<ResumenPanelResponse>("/api/v1/mi-resumen", {
      method: "GET",
      requiresAuth: true,
    });
  },

  /**
   * EP-M02-02: PUT /api/v1/perfil/mi-universidad
   */
  async actualizarMiUniversidad(universidadId: string): Promise<MiPerfilResponse> {
    return request<MiPerfilResponse>("/api/v1/perfil/mi-universidad", {
      method: "PUT",
      body: { universidadId },
      requiresAuth: true,
    });
  },

  /**
   * EP-PUSH-01: POST /api/v1/dispositivos/push-token
   * Registra el ExpoPushToken del dispositivo físico autenticado para recibir avisos FCM/APNs.
   */
  async registrarPushToken(input: {
    token: string;
    plataforma: "android" | "ios";
  }): Promise<void> {
    await request<void>("/api/v1/dispositivos/push-token", {
      method: "POST",
      body: input,
      requiresAuth: true,
    });
  },

  /**
   * EP-PUSH-02: DELETE /api/v1/dispositivos/push-token
   * Desvincula el token del dispositivo al cerrar sesión para evitar cruces entre cuentas.
   */
  async eliminarPushToken(token: string): Promise<void> {
    await request<void>("/api/v1/dispositivos/push-token", {
      method: "DELETE",
      body: { token },
      requiresAuth: true,
    });
  },

  /**
   * EP-M15-01: GET /api/v1/mis-horarios-visita
   */
  async obtenerMisHorariosVisita(): Promise<VisitaHorarioResponse> {
    return request<VisitaHorarioResponse>("/api/v1/mis-horarios-visita", {
      method: "GET",
      requiresAuth: true,
    });
  },

  /**
   * EP-M15-02: PUT /api/v1/mis-horarios-visita
   */
  async guardarMisHorariosVisita(
    input: VisitaHorarioRequest
  ): Promise<VisitaHorarioResponse> {
    return request<VisitaHorarioResponse>("/api/v1/mis-horarios-visita", {
      method: "PUT",
      body: input,
      requiresAuth: true,
    });
  },

  /**
   * EP-M15-03: GET /api/v1/unidades/{unitId}/horarios-visita
   */
  async obtenerHorariosVisitaUnidad(
    unitId: string
  ): Promise<UnidadHorariosVisitaResponse> {
    return request<UnidadHorariosVisitaResponse>(
      `/api/v1/unidades/${encodeURIComponent(unitId)}/horarios-visita`,
      {
        method: "GET",
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-M15-04: POST /api/v1/unidades/{unitId}/visitas
   */
  async solicitarVisitaUnidad(
    unitId: string,
    input: { fechaIso: string; time: string; note?: string | null }
  ): Promise<VisitaItemResponse> {
    return request<VisitaItemResponse>(
      `/api/v1/unidades/${encodeURIComponent(unitId)}/visitas`,
      {
        method: "POST",
        body: {
          fechaIso: input.fechaIso,
          time: input.time,
          note: input.note?.trim() || null,
        },
        requiresAuth: true,
      }
    );
  },

  /**
   * EP-M15-05: GET /api/v1/visitas?rol=estudiante|arrendador
   */
  async listarVisitas(
    rol: "estudiante" | "arrendador",
    cursor?: string | null,
    limite = 50
  ): Promise<VisitaListaResponse> {
    const query = buildQueryString({
      rol,
      cursor: cursor ?? undefined,
      limite,
    });
    return request<VisitaListaResponse>(`/api/v1/visitas${query}`, {
      method: "GET",
      requiresAuth: true,
    });
  },

  /**
   * EP-M15-06: PATCH /api/v1/visitas/{requestId}/estado
   */
  async cambiarEstadoVisita(
    requestId: string,
    input: { status: VisitaEstadoApi; cancelReason?: string | null }
  ): Promise<VisitaItemResponse> {
    return request<VisitaItemResponse>(
      `/api/v1/visitas/${encodeURIComponent(requestId)}/estado`,
      {
        method: "PATCH",
        body: {
          status: input.status,
          cancelReason: input.cancelReason?.trim() || null,
        },
        requiresAuth: true,
      }
    );
  },
};

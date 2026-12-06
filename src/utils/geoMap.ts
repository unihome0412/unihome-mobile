/**
 * Utilidades geográficas reales (Web Mercator EPSG:3857 + Haversine)
 * para ubicar universidades y alojamientos con precisión sobre mosaicos 256×256.
 */

export interface GeoCoord {
  latitud: number;
  longitud: number;
}

export interface MapProjectionOptions {
  viewportWidth?: number;
  viewportHeight?: number;
  tileZoom?: number;
}

export interface ProjectedMapPoint {
  /** Desplazamiento horizontal en píxeles respecto al centro del mapa (este +, oeste -) */
  dxPx: number;
  /** Desplazamiento vertical en píxeles respecto al centro del mapa (norte -, sur +) */
  dyPx: number;
  /** Coordenada horizontal exacta en porcentaje del contenedor del mapa */
  leftPercent: number;
  /** Coordenada vertical exacta en porcentaje del contenedor del mapa (norte menor, sur mayor) */
  topPercent: number;
  /** Indica si cae dentro del área cubierta por la cuadrícula 3×3 de tiles (768×768 px) */
  isWithinTileGrid: boolean;
  /** Indica si cae dentro del recuadro visible actual del mapa */
  isWithinViewport: boolean;
}

export interface CenteredTileGridLayout {
  tileZoom: number;
  centerTileX: number;
  centerTileY: number;
  /** Offset sub-píxel [0, 256) de la coordenada central dentro de su tile central */
  subTileOffsetX: number;
  subTileOffsetY: number;
  /** Márgenes exactos para que (center.latitud, center.longitud) quede en (50%, 50%) */
  gridMarginLeft: number;
  gridMarginTop: number;
}

export const EARTH_RADIUS_KM = 6371;
export const TILE_SIZE_PX = 256;
export const DEFAULT_CAMPUS_TILE_ZOOM = 14;
export const DEFAULT_VIEWPORT_WIDTH = 340;
export const DEFAULT_VIEWPORT_HEIGHT = 280;
export const MAX_MERCATOR_LAT = 85.05112878;

/** Coordenada real verificada del campus principal UTTT (Av. Universidad Tecnológica 1000, El Carmen, Tula, Hgo.) */
export const DEFAULT_UTTT_COORD: GeoCoord = {
  latitud: 20.00921,
  longitud: -99.34279,
};

function clampLatitude(lat: number): number {
  if (!Number.isFinite(lat)) return DEFAULT_UTTT_COORD.latitud;
  return Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, lat));
}

function normalizeLongitude(lng: number): number {
  if (!Number.isFinite(lng)) return DEFAULT_UTTT_COORD.longitud;
  return ((((lng + 180) % 360) + 360) % 360) - 180;
}

/**
 * Convierte (lat, lng) a coordenadas continuas de tile Web Mercator en nivel `zoomLevel`.
 */
export function latLngToContinuousTile(
  lat: number,
  lng: number,
  zoomLevel = 15
): { x: number; y: number } {
  const safeLat = clampLatitude(lat);
  const safeLng = normalizeLongitude(lng);
  const n = Math.pow(2, zoomLevel);
  const x = ((safeLng + 180) / 360) * n;
  const latRad = (safeLat * Math.PI) / 180;
  const y =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x, y };
}

/**
 * Índices enteros de tile Web Mercator (X, Y) para mosaicos de calles (OSM / Esri).
 */
export function latLngToTileXY(
  lat: number,
  lng: number,
  zoomLevel = 15
): { x: number; y: number } {
  const cont = latLngToContinuousTile(lat, lng, zoomLevel);
  return {
    x: Math.floor(cont.x),
    y: Math.floor(cont.y),
  };
}

/**
 * Convierte (lat, lng) a píxeles globales Web Mercator en `tileZoom`.
 */
export function latLngToWorldPixel(
  lat: number,
  lng: number,
  tileZoom = DEFAULT_CAMPUS_TILE_ZOOM
): { x: number; y: number } {
  const cont = latLngToContinuousTile(lat, lng, tileZoom);
  return {
    x: cont.x * TILE_SIZE_PX,
    y: cont.y * TILE_SIZE_PX,
  };
}

/**
 * Proyección inversa Web Mercator: convierte píxeles globales (x, y) en `tileZoom` a (latitud, longitud).
 */
export function worldPixelToLatLng(
  worldX: number,
  worldY: number,
  tileZoom = DEFAULT_CAMPUS_TILE_ZOOM
): GeoCoord {
  const worldSizePx = Math.pow(2, tileZoom) * TILE_SIZE_PX;
  const rawLng = (worldX / worldSizePx) * 360 - 180;
  const longitud = Number(normalizeLongitude(rawLng).toFixed(6));

  const n = Math.PI - (2 * Math.PI * worldY) / worldSizePx;
  const rawLat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  const latitud = Number(clampLatitude(rawLat).toFixed(6));

  return { latitud, longitud };
}

/**
 * Calcula el posicionamiento exacto con ajuste sub-píxel para la cuadrícula 3×3 de tiles (768×768 px),
 * de modo que `center` quede exactamente en (50%, 50%) del contenedor del mapa.
 */
export function getCenteredTileGridLayout(
  center: GeoCoord,
  tileZoom = DEFAULT_CAMPUS_TILE_ZOOM
): CenteredTileGridLayout {
  const cont = latLngToContinuousTile(center.latitud, center.longitud, tileZoom);
  const centerTileX = Math.floor(cont.x);
  const centerTileY = Math.floor(cont.y);
  const subTileOffsetX = (cont.x - centerTileX) * TILE_SIZE_PX;
  const subTileOffsetY = (cont.y - centerTileY) * TILE_SIZE_PX;

  return {
    tileZoom,
    centerTileX,
    centerTileY,
    subTileOffsetX,
    subTileOffsetY,
    gridMarginLeft: -(TILE_SIZE_PX + subTileOffsetX),
    gridMarginTop: -(TILE_SIZE_PX + subTileOffsetY),
  };
}

/**
 * Proyección directa Web Mercator: convierte una coordenada real `target` a porcentajes exactos
 * `[leftPercent, topPercent]` dentro del mapa centrado en `center` (sin posiciones inventadas).
 * Latitudes al norte producen `topPercent < 50` (arriba); al sur producen `topPercent > 50` (abajo).
 */
export function projectLatLngToMap(
  target: GeoCoord,
  center: GeoCoord,
  options?: MapProjectionOptions
): ProjectedMapPoint {
  const viewportWidth =
    options?.viewportWidth && options.viewportWidth > 0
      ? options.viewportWidth
      : DEFAULT_VIEWPORT_WIDTH;
  const viewportHeight =
    options?.viewportHeight && options.viewportHeight > 0
      ? options.viewportHeight
      : DEFAULT_VIEWPORT_HEIGHT;
  const tileZoom = options?.tileZoom ?? DEFAULT_CAMPUS_TILE_ZOOM;

  const centerLayout = getCenteredTileGridLayout(center, tileZoom);
  const centerPx = latLngToWorldPixel(center.latitud, center.longitud, tileZoom);
  const targetPx = latLngToWorldPixel(target.latitud, target.longitud, tileZoom);

  const dxPx = targetPx.x - centerPx.x;
  const dyPx = targetPx.y - centerPx.y;

  const leftPercent = 50 + (dxPx / viewportWidth) * 100;
  const topPercent = 50 + (dyPx / viewportHeight) * 100;

  // Dentro de la cuadrícula 3×3 (768×768 px), el centro está en (256 + subX, 256 + subY)
  const gridX = TILE_SIZE_PX + centerLayout.subTileOffsetX + dxPx;
  const gridY = TILE_SIZE_PX + centerLayout.subTileOffsetY + dyPx;
  const gridSpan = TILE_SIZE_PX * 3;
  const isWithinTileGrid =
    gridX >= 0 && gridX <= gridSpan && gridY >= 0 && gridY <= gridSpan;

  const isWithinViewport =
    leftPercent >= 2 &&
    leftPercent <= 98 &&
    topPercent >= 4 &&
    topPercent <= 96;

  return {
    dxPx,
    dyPx,
    leftPercent,
    topPercent,
    isWithinTileGrid,
    isWithinViewport,
  };
}

/**
 * Proyección inversa Web Mercator: convierte `[leftPercent, topPercent]` del mapa centrado en `center`
 * a su coordenada geográfica real `{ latitud, longitud }`.
 */
export function unprojectMapToLatLng(
  point: { leftPercent: number; topPercent: number },
  center: GeoCoord,
  options?: MapProjectionOptions
): GeoCoord {
  const viewportWidth =
    options?.viewportWidth && options.viewportWidth > 0
      ? options.viewportWidth
      : DEFAULT_VIEWPORT_WIDTH;
  const viewportHeight =
    options?.viewportHeight && options.viewportHeight > 0
      ? options.viewportHeight
      : DEFAULT_VIEWPORT_HEIGHT;
  const tileZoom = options?.tileZoom ?? DEFAULT_CAMPUS_TILE_ZOOM;

  const centerPx = latLngToWorldPixel(center.latitud, center.longitud, tileZoom);
  const dxPx = ((point.leftPercent - 50) / 100) * viewportWidth;
  const dyPx = ((point.topPercent - 50) / 100) * viewportHeight;

  return worldPixelToLatLng(centerPx.x + dxPx, centerPx.y + dyPx, tileZoom);
}

/**
 * Convierte un toque `(tapX, tapY)` sobre el contenedor visible de `CampusMap` (considerando `pan` y `zoom` actuales)
 * a porcentaje interno y coordenada geográfica exacta `{ latitud, longitud }`.
 */
export function unprojectViewportTapToLatLng(
  tapX: number,
  tapY: number,
  center: GeoCoord,
  options: {
    viewportWidth: number;
    viewportHeight: number;
    tileZoom?: number;
    viewZoom?: number;
    panX?: number;
    panY?: number;
  }
): {
  coord: GeoCoord;
  leftPercent: number;
  topPercent: number;
} {
  const width = options.viewportWidth > 0 ? options.viewportWidth : DEFAULT_VIEWPORT_WIDTH;
  const height = options.viewportHeight > 0 ? options.viewportHeight : DEFAULT_VIEWPORT_HEIGHT;
  const scale = options.viewZoom && options.viewZoom > 0 ? options.viewZoom : 1;
  const panX = options.panX ?? 0;
  const panY = options.panY ?? 0;

  // Animated.View aplica transform respecto a su centro (width/2, height/2):
  // screenPos = center + pan + (localPos - center) * scale
  // => localPos = center + (screenPos - center - pan) / scale
  const halfW = width / 2;
  const halfH = height / 2;
  const localX = halfW + (tapX - halfW - panX) / scale;
  const localY = halfH + (tapY - halfH - panY) / scale;

  const leftPercent = (localX / width) * 100;
  const topPercent = (localY / height) * 100;

  const coord = unprojectMapToLatLng(
    { leftPercent, topPercent },
    center,
    {
      viewportWidth: width,
      viewportHeight: height,
      tileZoom: options.tileZoom,
    }
  );

  return {
    coord,
    leftPercent,
    topPercent,
  };
}

/**
 * Fórmula de Haversine: distancia geodésica real en kilómetros entre dos coordenadas `(lat, lng)`.
 */
export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lng1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lng2)
  ) {
    return 0;
  }
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const radLat1 = toRad(lat1);
  const radLat2 = toRad(lat2);

  const sinHalfLat = Math.sin(dLat / 2);
  const sinHalfLng = Math.sin(dLng / 2);
  const a =
    sinHalfLat * sinHalfLat +
    Math.cos(radLat1) * Math.cos(radLat2) * sinHalfLng * sinHalfLng;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));

  return Number((EARTH_RADIUS_KM * c).toFixed(2));
}

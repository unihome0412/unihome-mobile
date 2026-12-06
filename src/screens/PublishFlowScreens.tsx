import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  LayoutChangeEvent,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Asset } from "expo-asset";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import {
  Button,
  CampusMap,
  CampusMapGeoPin,
  type CampusMapTapEvent,
  Choice,
  Field,
  Icon,
  inputStyle,
  Note,
  PageHeader,
  Tag,
} from "../components/ui";
import { useAppData } from "../context/AppDataContext";
import {
  calculateDistanceKm,
  CANONICAL_FURNITURE_OPTIONS,
  DEFAULT_PHOTOS,
  getListingImageSource,
  kmText,
  type ListingPhoto,
  money,
  resolveUniversityCoords,
  SAMPLE_ADDRESSES,
  toBanoEnum,
  toMobiliarioEnum,
  toModalidadServicioEnum,
  toOcupacionEnum,
  toParaQuienEnum,
  toTipoPropiedadEnum,
  toTipoUnidadEnum,
  travelText,
  UI_SERVICE_TO_ENUM,
  unprojectMapToLatLng,
} from "../data/listingsCatalog";
import {
  ApiError,
  authApi,
  type EstadoPublicacion,
  type MiExpedienteResponse,
  type PlantillaUnidad,
  type PublicacionResponse,
  type UnidadVistaPreviaResponse,
} from "../services/authApi";
import { colors } from "../theme/tokens";
import { RootStackParamList } from "../../App";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// JPEG mínimo válido (1x1) como último respaldo si un asset empaquetado en APK release no expone file://
const FALLBACK_JPEG_BASE64 =
  "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD9U6KKKAP/2Q==";

function isUploadableLocalUri(uri?: string | null): uri is string {
  if (!uri) return false;
  const trimmed = uri.trim();
  return (
    /^(file|content):\/\//i.test(trimmed) &&
    !/^file:\/\/\/android_asset\//i.test(trimmed)
  );
}

async function materializeCacheFileFromUri(
  sourceUri: string | undefined,
  fileName: string
): Promise<string | null> {
  if (process.env.NODE_ENV === "test") return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require("expo-file-system/legacy") as {
      cacheDirectory?: string | null;
      downloadAsync?: (uri: string, fileUri: string) => Promise<{ uri: string }>;
      writeAsStringAsync?: (
        fileUri: string,
        contents: string,
        options?: { encoding?: string }
      ) => Promise<void>;
    };
    const cacheDir = fs.cacheDirectory;
    if (!cacheDir) return null;
    const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
    const sep = cacheDir.endsWith("/") ? "" : "/";
    const targetUri = `${cacheDir}${sep}${safeName}`;
    if (sourceUri && /^https?:\/\//i.test(sourceUri) && typeof fs.downloadAsync === "function") {
      const downloaded = await fs.downloadAsync(sourceUri, targetUri);
      if (isUploadableLocalUri(downloaded?.uri)) return downloaded.uri;
    }
    if (typeof fs.writeAsStringAsync === "function") {
      await fs.writeAsStringAsync(targetUri, FALLBACK_JPEG_BASE64, { encoding: "base64" });
      return targetUri;
    }
  } catch {
    // Fallback silencioso a Image.resolveAssetSource
  }
  return null;
}

export async function resolveUploadableFile(
  photo: ListingPhoto,
  fileName: string
): Promise<{ uri: string; name: string; type: string }> {
  const mimeType =
    typeof photo === "string" && photo.toLowerCase().endsWith(".png")
      ? "image/png"
      : "image/jpeg";

  if (typeof photo === "string") {
    if (isUploadableLocalUri(photo)) {
      return { uri: photo, name: fileName, type: mimeType };
    }
    const cached = await materializeCacheFileFromUri(photo, fileName);
    return {
      uri: cached ?? photo,
      name: fileName,
      type: mimeType,
    };
  }

  try {
    const asset = Asset.fromModule(photo);
    await asset.downloadAsync();
    if (isUploadableLocalUri(asset.localUri)) {
      return { uri: asset.localUri, name: fileName, type: "image/jpeg" };
    }
    if (isUploadableLocalUri(asset.uri)) {
      return { uri: asset.uri, name: fileName, type: "image/jpeg" };
    }
    const cached = await materializeCacheFileFromUri(asset.uri, fileName);
    if (cached) {
      return { uri: cached, name: fileName, type: "image/jpeg" };
    }
  } catch {
    // Continúa a Image.resolveAssetSource en entornos de prueba
  }

  const resolved = Image.resolveAssetSource?.(photo);
  if (isUploadableLocalUri(resolved?.uri)) {
    return { uri: resolved.uri, name: fileName, type: "image/jpeg" };
  }
  const cachedFallback = await materializeCacheFileFromUri(resolved?.uri, fileName);
  return {
    uri: cachedFallback || resolved?.uri || `file:///assets/${fileName}`,
    name: fileName,
    type: "image/jpeg",
  };
}

export async function resolveUploadableFiles(
  photos: ListingPhoto[]
): Promise<{ uri: string; name: string; type: string }[]> {
  return Promise.all(
    photos.slice(0, 10).map((photo, index) =>
      resolveUploadableFile(photo, `espacio-${index + 1}.jpg`)
    )
  );
}

const MAX_VERIFICATION_FILE_BYTES = 10 * 1024 * 1024;
const MAX_UNIT_PHOTO_BYTES = 5 * 1024 * 1024;
const MAX_UNIT_PHOTOS = 10;
const ML_REVIEW_TIMEOUT_SECONDS = 180;
const ML_POLL_INTERVAL_MS = 5000;

async function pickUnitPhotosFromDevice(
  source: "camera" | "gallery",
  remainingSlots: number
): Promise<string[]> {
  if (remainingSlots <= 0) {
    throw new Error(`Ya alcanzaste el máximo de ${MAX_UNIT_PHOTOS} fotografías.`);
  }

  if (source === "camera") {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      throw new Error(
        "Necesitamos permiso de cámara para tomar fotografías de tu espacio."
      );
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      quality: 0.8,
    });
    if (result.canceled || !result.assets?.length) {
      return [];
    }
    const asset = result.assets[0];
    if (asset.fileSize && asset.fileSize > MAX_UNIT_PHOTO_BYTES) {
      throw new Error(
        "La fotografía supera el límite de 5 MB. Intenta con una imagen más ligera."
      );
    }
    return [asset.uri];
  }

  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    throw new Error(
      "Necesitamos permiso para acceder a tu galería y elegir fotos del espacio."
    );
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsMultipleSelection: true,
    selectionLimit: remainingSlots,
    quality: 0.8,
  });
  if (result.canceled || !result.assets?.length) {
    return [];
  }

  const validUris: string[] = [];
  for (const asset of result.assets.slice(0, remainingSlots)) {
    if (asset.fileSize && asset.fileSize > MAX_UNIT_PHOTO_BYTES) {
      throw new Error(
        "Una de las fotografías seleccionadas supera el límite de 5 MB."
      );
    }
    validUris.push(asset.uri);
  }
  return validUris;
}

export type VerificationPickerSource = "camera" | "gallery" | "document";

function inferVerificationMimeAndName(
  uri: string,
  rawName: string | undefined,
  rawMimeType: string | undefined,
  fallbackBaseName: string
): { name: string; type: string } | null {
  const mime = (rawMimeType || "").toLowerCase().trim();
  const cleanName = (rawName || "").trim();
  const lowerTarget = `${cleanName} ${uri}`.toLowerCase();

  if (mime === "application/pdf" || /\.pdf(\?|$)/i.test(lowerTarget)) {
    return {
      name: cleanName || `${fallbackBaseName}.pdf`,
      type: "application/pdf",
    };
  }
  if (mime === "image/png" || /\.png(\?|$)/i.test(lowerTarget)) {
    return {
      name: cleanName || `${fallbackBaseName}.png`,
      type: "image/png",
    };
  }
  if (
    mime === "image/jpeg" ||
    mime === "image/jpg" ||
    /\.(jpe?g)(\?|$)/i.test(lowerTarget) ||
    mime.startsWith("image/")
  ) {
    return {
      name: cleanName || `${fallbackBaseName}.jpg`,
      type: "image/jpeg",
    };
  }
  return null;
}

function formatCountdownMMSS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function computeRemainingMlSeconds(referenceIso?: string | null): number {
  if (!referenceIso) return ML_REVIEW_TIMEOUT_SECONDS;
  const parsedMs = Date.parse(referenceIso);
  if (!Number.isFinite(parsedMs)) return ML_REVIEW_TIMEOUT_SECONDS;
  const elapsedSeconds = Math.max(0, Math.floor((Date.now() - parsedMs) / 1000));
  return Math.max(1, ML_REVIEW_TIMEOUT_SECONDS - elapsedSeconds);
}

async function pickVerificationFile(
  source: VerificationPickerSource,
  fallbackBaseName: string
): Promise<{ uri: string; name: string; type: string } | null> {
  if (source === "camera") {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      throw new Error(
        "Necesitamos permiso de cámara para fotografiar tu documento."
      );
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      quality: 0.85,
    });
    if (result.canceled || !result.assets?.length) {
      return null;
    }
    const asset = result.assets[0];
    if (asset.fileSize && asset.fileSize > MAX_VERIFICATION_FILE_BYTES) {
      throw new Error(
        "La fotografía supera el límite de 10 MB. Intenta con una imagen más ligera."
      );
    }
    const normalized = inferVerificationMimeAndName(
      asset.uri,
      asset.fileName ?? undefined,
      asset.mimeType ?? undefined,
      fallbackBaseName
    );
    if (!normalized) {
      throw new Error("Formato no compatible. Usa JPG, PNG o PDF.");
    }
    return { uri: asset.uri, ...normalized };
  }

  if (source === "gallery") {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      throw new Error(
        "Necesitamos permiso para acceder a tus fotos y elegir el documento."
      );
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.85,
    });
    if (result.canceled || !result.assets?.length) {
      return null;
    }
    const asset = result.assets[0];
    if (asset.fileSize && asset.fileSize > MAX_VERIFICATION_FILE_BYTES) {
      throw new Error(
        "La imagen supera el límite de 10 MB. Selecciona un archivo más ligero."
      );
    }
    const normalized = inferVerificationMimeAndName(
      asset.uri,
      asset.fileName ?? undefined,
      asset.mimeType ?? undefined,
      fallbackBaseName
    );
    if (!normalized) {
      throw new Error("Formato no compatible. Usa JPG, PNG o PDF.");
    }
    return { uri: asset.uri, ...normalized };
  }

  const docResult = await DocumentPicker.getDocumentAsync({
    type: ["image/jpeg", "image/png", "application/pdf"],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (docResult.canceled || !docResult.assets?.length) {
    return null;
  }
  const doc = docResult.assets[0];
  if (doc.size && doc.size > MAX_VERIFICATION_FILE_BYTES) {
    throw new Error(
      "El archivo supera el límite de 10 MB. Selecciona un PDF o imagen más ligero."
    );
  }
  const normalized = inferVerificationMimeAndName(
    doc.uri,
    doc.name,
    doc.mimeType,
    fallbackBaseName
  );
  if (!normalized) {
    throw new Error("Formato no compatible. Solo se aceptan archivos JPG, PNG o PDF.");
  }
  return { uri: doc.uri, ...normalized };
}

const ALL_SERVICES = Object.keys(UI_SERVICE_TO_ENUM);
const FURNITURE_OPTIONS = [...CANONICAL_FURNITURE_OPTIONS];

function normalizeFurnitureKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

const CANONICAL_FURNITURE_MAP = new Map<string, string>(
  CANONICAL_FURNITURE_OPTIONS.map((item) => [normalizeFurnitureKey(item), item])
);

export function normalizeFurnitureList(items: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of items) {
    const canonical = CANONICAL_FURNITURE_MAP.get(normalizeFurnitureKey(raw));
    if (canonical && !seen.has(canonical)) {
      seen.add(canonical);
      result.push(canonical);
    }
  }
  return result;
}

const UNIT_TEMPLATES: {
  label: string;
  plantillaBase: PlantillaUnidad;
  category: string;
  occupancy: string;
  places: string;
  bath: string;
  size: string;
  furnished: string;
  furniture: string;
}[] = [
  {
    label: "Habitación individual",
    plantillaBase: "HabitacionIndividual",
    category: "Habitación",
    occupancy: "Individual",
    places: "1",
    bath: "Privado",
    size: "16",
    furnished: "Amueblado",
    furniture: "Cama, escritorio, silla, clóset",
  },
  {
    label: "Habitación compartida",
    plantillaBase: "HabitacionCompartida",
    category: "Habitación",
    occupancy: "Compartido",
    places: "2",
    bath: "Compartido",
    size: "22",
    furnished: "Parcial",
    furniture: "Cama, clóset",
  },
  {
    label: "Departamento completo",
    plantillaBase: "DepartamentoCompleto",
    category: "Departamento",
    occupancy: "Compartido",
    places: "3",
    bath: "Compartido",
    size: "72",
    furnished: "Amueblado",
    furniture: "Cama, escritorio, clóset, sofá",
  },
  {
    label: "Estudio",
    plantillaBase: "Estudio",
    category: "Estudio",
    occupancy: "Individual",
    places: "1",
    bath: "Privado",
    size: "28",
    furnished: "Amueblado",
    furniture: "Cama, escritorio, refrigerador",
  },
];

const PUBLISH_TERMS_POINTS = [
  {
    title: "1. Información y fotografías reales",
    body: "Los precios, disponibilidad, distancias y fotos deben corresponder fielmente al espacio ofrecido para estudiantes.",
  },
  {
    title: "2. Trato claro y acuerdos transparentes",
    body: "Indica desde el inicio qué servicios están incluidos, el monto de depósito, la estancia mínima y las reglas de convivencia.",
  },
  {
    title: "3. Mayoría de edad y revisión previa",
    body: "Para publicar como arrendador debes ser mayor de 18 años. Toda publicación nueva pasa por revisión antes de mostrarse al público.",
  },
];

/**
 * Pantalla de Términos de Primera Publicación ("/terminos" en Figma/src/App.tsx líneas 3948-4012).
 * Conectada a EP-M05-07 (POST /api/v1/publicaciones/primera/terminos).
 */
type PublishTermsProps = NativeStackScreenProps<RootStackParamList, "PublishTerms">;

export const PublishTermsScreen: React.FC<PublishTermsProps> = ({ navigation }) => {
  const { termsAccepted, setTermsAccepted } = useAppData();
  const [checked, setChecked] = useState(termsAccepted);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleContinue = async () => {
    if (!checked) {
      setErrorMsg("Debes aceptar los términos de publicación para continuar.");
      return;
    }

    setErrorMsg(null);
    setLoading(true);
    try {
      await authApi.aceptarTerminosPrimeraPublicacion("1.0");
      setTermsAccepted(true);
      navigation.navigate("PublishProperty");
    } catch (err) {
      if (err instanceof ApiError && (err.status === 422 || err.status === 409)) {
        // Los términos de esta versión ya habían sido aceptados previamente en servidor
        setTermsAccepted(true);
        navigation.navigate("PublishProperty");
      } else if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg("No pudimos registrar la aceptación de términos. Inténtalo de nuevo.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.screen}>
      <PageHeader
        title="Términos de publicación"
        subtitle="Antes de registrar tu primer espacio en UniHome"
        onBack={() => navigation.goBack()}
      />
      <ScrollView style={styles.flex} contentContainerStyle={styles.body}>
        <View style={styles.mb14}>
          <Note tone="mint" title="Primera publicación transparente">
            En UniHome cuidamos que los estudiantes encuentren opciones reales, seguras y con condiciones claras desde el primer contacto.
          </Note>
        </View>

        <View style={styles.cardStack}>
          {PUBLISH_TERMS_POINTS.map((item) => (
            <View key={item.title} style={styles.termCard}>
              <Text style={styles.termTitle}>{item.title}</Text>
              <Text style={styles.termBody}>{item.body}</Text>
            </View>
          ))}
        </View>

        {errorMsg ? (
          <View style={styles.mt12}>
            <Note tone="coral">{errorMsg}</Note>
          </View>
        ) : null}

        <TouchableOpacity
          activeOpacity={0.8}
          accessibilityRole="checkbox"
          accessibilityState={{ checked }}
          onPress={() => {
            setChecked((prev) => !prev);
            setErrorMsg(null);
          }}
          style={styles.consentRow}
        >
          <View style={[styles.checkbox, checked ? styles.checkboxActive : null]}>
            {checked ? <Icon name="check" size={14} color={colors.white} /> : null}
          </View>
          <Text style={styles.consentText}>
            He leído y acepto los términos de publicación, veracidad y reglas para arrendadores en UniHome (v1.0).
          </Text>
        </TouchableOpacity>

        <Button
          loading={loading}
          disabled={!checked}
          onPress={handleContinue}
          icon={<Icon name="check" size={16} color={colors.white} />}
        >
          Aceptar y registrar propiedad
        </Button>
      </ScrollView>
    </View>
  );
};

/**
 * Pantalla Paso 1: Registro de Propiedad ("/publicar-propiedad" en Figma/src/App.tsx líneas 4015-4174).
 * Conectada a EP-M05-01 (POST /api/v1/propiedades).
 */
type PublishPropertyProps = NativeStackScreenProps<RootStackParamList, "PublishProperty">;

export const PublishPropertyScreen: React.FC<PublishPropertyProps> = ({ navigation }) => {
  const { universities, draftProperty, setDraftProperty } = useAppData();
  const [mapSize, setMapSize] = useState({ width: 320, height: 196 });
  const [loading, setLoading] = useState(false);
  const [aiDraftLoading, setAiDraftLoading] = useState(false);
  const [aiDraftNote, setAiDraftNote] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const realUniversities = universities.filter(
    (u) => u.activa && UUID_REGEX.test(u.id)
  );

  const selectedUniCoord = useMemo(() => {
    const found = universities.find((u) => u.id === draftProperty.universityId);
    if (found) {
      return { latitud: found.latitud, longitud: found.longitud };
    }
    return resolveUniversityCoords(
      draftProperty.universityName,
      draftProperty.universityId
    );
  }, [draftProperty.universityId, draftProperty.universityName, universities]);

  const effectivePinCoord = useMemo(() => {
    if (
      draftProperty.latitud !== undefined &&
      draftProperty.longitud !== undefined &&
      Number.isFinite(draftProperty.latitud) &&
      Number.isFinite(draftProperty.longitud)
    ) {
      return {
        latitud: draftProperty.latitud,
        longitud: draftProperty.longitud,
      };
    }
    return unprojectMapToLatLng(
      {
        leftPercent: draftProperty.pin[0],
        topPercent: draftProperty.pin[1],
      },
      selectedUniCoord,
      {
        viewportWidth: mapSize.width,
        viewportHeight: mapSize.height,
      }
    );
  }, [
    draftProperty.latitud,
    draftProperty.longitud,
    draftProperty.pin,
    mapSize.height,
    mapSize.width,
    selectedUniCoord,
  ]);

  const effectiveDistanceKm = useMemo(
    () =>
      calculateDistanceKm(
        effectivePinCoord.latitud,
        effectivePinCoord.longitud,
        selectedUniCoord.latitud,
        selectedUniCoord.longitud
      ),
    [effectivePinCoord, selectedUniCoord]
  );

  useEffect(() => {
    if (!UUID_REGEX.test(draftProperty.universityId) && realUniversities.length > 0) {
      const firstReal = realUniversities[0];
      const nextUniCoord = {
        latitud: firstReal.latitud,
        longitud: firstReal.longitud,
      };
      setDraftProperty((prev) => {
        const nextPinCoord = unprojectMapToLatLng(
          { leftPercent: prev.pin[0], topPercent: prev.pin[1] },
          nextUniCoord,
          { viewportWidth: mapSize.width, viewportHeight: mapSize.height }
        );
        return {
          ...prev,
          universityId: firstReal.id,
          universityName: firstReal.nombreYCampus,
          latitud: nextPinCoord.latitud,
          longitud: nextPinCoord.longitud,
          km: calculateDistanceKm(
            nextPinCoord.latitud,
            nextPinCoord.longitud,
            nextUniCoord.latitud,
            nextUniCoord.longitud
          ),
        };
      });
    }
  }, [
    draftProperty.universityId,
    mapSize.height,
    mapSize.width,
    realUniversities,
    setDraftProperty,
  ]);

  const handleMapLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setMapSize({ width, height });
    }
  };

  const handleTapMapCoordinate = (event: CampusMapTapEvent) => {
    const clampedLeft = Math.max(4, Math.min(96, Number(event.leftPercent.toFixed(2))));
    const clampedTop = Math.max(6, Math.min(94, Number(event.topPercent.toFixed(2))));
    setDraftProperty((prev) => ({
      ...prev,
      pin: [clampedLeft, clampedTop],
      latitud: event.latitud,
      longitud: event.longitud,
      km: event.kmFromCampus,
    }));
  };

  const handleSelectPinFromTap = (x: number, y: number) => {
    const left = Math.max(4, Math.min(96, Number(((x / mapSize.width) * 100).toFixed(2))));
    const top = Math.max(6, Math.min(94, Number(((y / mapSize.height) * 100).toFixed(2))));
    const coord = unprojectMapToLatLng(
      { leftPercent: left, topPercent: top },
      selectedUniCoord,
      { viewportWidth: mapSize.width, viewportHeight: mapSize.height }
    );
    const km = calculateDistanceKm(
      coord.latitud,
      coord.longitud,
      selectedUniCoord.latitud,
      selectedUniCoord.longitud
    );
    setDraftProperty((prev) => ({
      ...prev,
      pin: [left, top],
      latitud: coord.latitud,
      longitud: coord.longitud,
      km,
    }));
  };

  const handlePickSampleAddress = (sample: { label: string; pin: [number, number] }) => {
    const [, maybeColonia] = sample.label.split(",");
    const coord = unprojectMapToLatLng(
      { leftPercent: sample.pin[0], topPercent: sample.pin[1] },
      selectedUniCoord,
      { viewportWidth: mapSize.width, viewportHeight: mapSize.height }
    );
    const km = calculateDistanceKm(
      coord.latitud,
      coord.longitud,
      selectedUniCoord.latitud,
      selectedUniCoord.longitud
    );
    setDraftProperty((prev) => ({
      ...prev,
      address: sample.label,
      colonia: (maybeColonia ?? "Centro").trim(),
      pin: sample.pin,
      latitud: coord.latitud,
      longitud: coord.longitud,
      km,
    }));
    setFieldErrors((prev) => ({ ...prev, address: "", colonia: "" }));
  };

  const handleGenerateDraftWithAi = async () => {
    if (aiDraftLoading) return;
    setErrorMsg(null);
    setAiDraftNote(null);
    setAiDraftLoading(true);
    try {
      const effectiveUniId = UUID_REGEX.test(draftProperty.universityId)
        ? draftProperty.universityId
        : realUniversities[0]?.id ?? null;

      const res = await authApi.redactarEspacioConIa({
        tipoPropiedad: toTipoPropiedadEnum(draftProperty.kind),
        colonia: draftProperty.colonia.trim() || null,
        universidadId: effectiveUniId,
        notasZona: draftProperty.zone.trim().slice(0, 500) || null,
        notasReglas: draftProperty.rules.trim().slice(0, 500) || null,
      });

      const nextZone = res.informacionZona?.trim()
        ? res.informacionZona.trim().slice(0, 1000)
        : null;
      const nextRules = res.reglasConvivencia?.trim()
        ? res.reglasConvivencia.trim().slice(0, 2000)
        : null;

      if (!nextZone && !nextRules) {
        setErrorMsg("El asistente IA no devolvió texto nuevo; intenta agregar más notas de referencia.");
        return;
      }

      setDraftProperty((prev) => ({
        ...prev,
        zone: nextZone ?? prev.zone,
        rules: nextRules ?? prev.rules,
      }));
      setAiDraftNote(
        "Propuesta generada con IA. Revísala y ajústala a tu gusto antes de continuar."
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg("No pudimos generar la redacción con IA en este momento.");
      }
    } finally {
      setAiDraftLoading(false);
    }
  };

  const handleContinue = async () => {
    const name = draftProperty.name.trim();
    const address = draftProperty.address.trim();
    const colonia = draftProperty.colonia.trim() || "Col. Centro";
    const piso = (draftProperty.piso ?? "").trim();
    const numeroUnidad = (draftProperty.numeroUnidad ?? "").trim();
    const nextFieldErrors: Record<string, string> = {};

    if (!name || name.length < 3 || name.length > 120) {
      nextFieldErrors.name =
        "Ingresa un nombre válido (3 a 120 caracteres) para identificar tu propiedad.";
    }
    if (!address || address.length < 5 || address.length > 300) {
      nextFieldErrors.address =
        "Ingresa una dirección válida (5 a 300 caracteres) o elige una dirección de referencia.";
    }
    if (colonia.length < 2 || colonia.length > 150) {
      nextFieldErrors.colonia = "La colonia debe tener entre 2 y 150 caracteres.";
    }
    if (draftProperty.kind === "Edificio" && (!piso || !numeroUnidad)) {
      if (!piso) nextFieldErrors.piso = "Captura el piso.";
      if (!numeroUnidad) nextFieldErrors.numeroUnidad = "Captura el número o unidad.";
    }
    if (piso.length > 20) {
      nextFieldErrors.piso = "El piso no debe superar 20 caracteres.";
    }
    if (numeroUnidad.length > 30) {
      nextFieldErrors.numeroUnidad =
        "El número interior o unidad no debe superar 30 caracteres.";
    }
    if (draftProperty.zone.trim().length > 1000) {
      nextFieldErrors.zone = "La información de la zona no debe superar 1000 caracteres.";
    }
    if (draftProperty.rules.trim().length > 2000) {
      nextFieldErrors.rules =
        "Las reglas de convivencia no deben superar 2000 caracteres.";
    }

    const effectiveUniId = UUID_REGEX.test(draftProperty.universityId)
      ? draftProperty.universityId
      : realUniversities[0]?.id ?? "";

    if (!UUID_REGEX.test(effectiveUniId)) {
      nextFieldErrors.universityId =
        "Selecciona una universidad activa del catálogo del servidor antes de continuar.";
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setErrorMsg(Object.values(nextFieldErrors)[0]);
      return;
    }

    setFieldErrors({});
    setErrorMsg(null);
    setLoading(true);
    try {
      const lat = effectivePinCoord.latitud;
      const lng = effectivePinCoord.longitud;
      const res = await authApi.crearPropiedad({
        nombre: name,
        direccion: address,
        colonia,
        tipoPropiedad: toTipoPropiedadEnum(draftProperty.kind),
        universidadId: effectiveUniId,
        latitud: lat,
        longitud: lng,
        piso: draftProperty.piso?.trim() || null,
        numeroUnidad: draftProperty.numeroUnidad?.trim() || null,
      });
      setDraftProperty((prev) => ({
        ...prev,
        id: res.id,
        universityId: effectiveUniId,
        colonia,
        latitud: lat,
        longitud: lng,
        km: effectiveDistanceKm,
      }));
      navigation.navigate("PublishUnit");
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg("No pudimos registrar la propiedad. Verifica tu conexión e inténtalo de nuevo.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.screen}>
      <PageHeader
        title="Registrar propiedad"
        subtitle="Paso 1 de 3 · Datos generales del inmueble"
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.mb14}>
          <Note tone="mint" title="Propiedad completa">
            Registra una vez tu casa, departamento o edificio para publicar uno o varios espacios dentro de él.
          </Note>
        </View>

        <Field label="Tipo de propiedad">
          <Choice
            options={["Casa", "Departamento", "Edificio"]}
            value={draftProperty.kind}
            onChange={(value) =>
              setDraftProperty((prev) => ({
                ...prev,
                kind: value as "Casa" | "Departamento" | "Edificio",
              }))
            }
          />
        </Field>

        <Field
          label="Nombre de la propiedad"
          hint={`${draftProperty.name.length}/120 caracteres`}
          error={fieldErrors.name}
        >
          <TextInput
            style={inputStyle(Boolean(fieldErrors.name))}
            placeholder="Ej. Residencia Los Pinos"
            placeholderTextColor="#94a3b8"
            maxLength={120}
            value={draftProperty.name}
            onChangeText={(value) => {
              setDraftProperty((prev) => ({ ...prev, name: value.slice(0, 120) }));
              if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: "" }));
            }}
          />
        </Field>

        <Field
          label="Dirección"
          hint={`${draftProperty.address.length}/300 caracteres`}
          error={fieldErrors.address}
        >
          <TextInput
            style={inputStyle(Boolean(fieldErrors.address))}
            placeholder="Calle, número exterior y referencias"
            placeholderTextColor="#94a3b8"
            maxLength={300}
            value={draftProperty.address}
            onChangeText={(value) => {
              setDraftProperty((prev) => ({ ...prev, address: value.slice(0, 300) }));
              if (fieldErrors.address) setFieldErrors((prev) => ({ ...prev, address: "" }));
            }}
          />
          <View style={styles.sampleWrap}>
            {SAMPLE_ADDRESSES.map((sample) => (
              <Pressable
                key={sample.label}
                accessibilityRole="button"
                onPress={() => handlePickSampleAddress(sample)}
                style={styles.sampleChip}
              >
                <Text style={styles.sampleChipText}>{sample.label}</Text>
              </Pressable>
            ))}
          </View>
        </Field>

        <Field
          label="Colonia"
          hint={`${draftProperty.colonia.length}/150 caracteres`}
          error={fieldErrors.colonia}
        >
          <TextInput
            style={inputStyle(Boolean(fieldErrors.colonia))}
            placeholder="Ej. Col. Universidad"
            placeholderTextColor="#94a3b8"
            maxLength={150}
            value={draftProperty.colonia}
            onChangeText={(value) => {
              setDraftProperty((prev) => ({ ...prev, colonia: value.slice(0, 150) }));
              if (fieldErrors.colonia) setFieldErrors((prev) => ({ ...prev, colonia: "" }));
            }}
          />
        </Field>

        {draftProperty.kind === "Edificio" || draftProperty.kind === "Departamento" ? (
          <View style={styles.twoCols}>
            <View style={styles.halfCol}>
              <Field
                label={
                  draftProperty.kind === "Edificio" ? "Piso *" : "Piso (opcional)"
                }
                error={fieldErrors.piso}
              >
                <TextInput
                  style={inputStyle(Boolean(fieldErrors.piso))}
                  placeholder="Ej. Piso 2"
                  placeholderTextColor="#94a3b8"
                  maxLength={20}
                  value={draftProperty.piso ?? ""}
                  onChangeText={(value) => {
                    setDraftProperty((prev) => ({
                      ...prev,
                      piso: value.slice(0, 20),
                    }));
                    if (fieldErrors.piso) setFieldErrors((prev) => ({ ...prev, piso: "" }));
                  }}
                />
              </Field>
            </View>
            <View style={styles.halfCol}>
              <Field
                label={
                  draftProperty.kind === "Edificio"
                    ? "Interior / depto *"
                    : "Interior / depto (opcional)"
                }
                error={fieldErrors.numeroUnidad}
              >
                <TextInput
                  style={inputStyle(Boolean(fieldErrors.numeroUnidad))}
                  placeholder="Ej. 204"
                  placeholderTextColor="#94a3b8"
                  maxLength={30}
                  value={draftProperty.numeroUnidad ?? ""}
                  onChangeText={(value) => {
                    setDraftProperty((prev) => ({
                      ...prev,
                      numeroUnidad: value.slice(0, 30),
                    }));
                    if (fieldErrors.numeroUnidad)
                      setFieldErrors((prev) => ({ ...prev, numeroUnidad: "" }));
                  }}
                />
              </Field>
            </View>
          </View>
        ) : null}

        <Field
          label="Ubicación aproximada en el mapa"
          hint={`Toca el mapa para mover el pin · ${kmText(effectiveDistanceKm)} (${travelText(effectiveDistanceKm)})`}
        >
          <Pressable
            onLayout={handleMapLayout}
            onPress={(e) =>
              handleSelectPinFromTap(e.nativeEvent.locationX, e.nativeEvent.locationY)
            }
          >
            <CampusMap
              university={draftProperty.universityName}
              centerCoord={selectedUniCoord}
              onTapCoordinate={handleTapMapCoordinate}
              height={196}
            >
              <CampusMapGeoPin
                latitud={effectivePinCoord.latitud}
                longitud={effectivePinCoord.longitud}
              >
                <View style={styles.propertyPin}>
                  <Icon name="pin" size={16} color={colors.white} />
                </View>
              </CampusMapGeoPin>
            </CampusMap>
          </Pressable>
        </Field>

        <Field label="Universidad cercana de referencia" error={fieldErrors.universityId}>
          {realUniversities.length === 0 ? (
            <Note tone="gold">
              No hay universidades activas sincronizadas desde el servidor en este momento. Verifica tu conexión o da de alta un campus en el catálogo.
            </Note>
          ) : null}
          <View style={styles.sampleWrap}>
            {universities
              .filter((u) => u.activa)
              .map((u) => {
                const selected = draftProperty.universityId === u.id;
                return (
                  <Pressable
                    key={u.id}
                    accessibilityRole="button"
                    onPress={() => {
                      const nextUniCoord = {
                        latitud: u.latitud,
                        longitud: u.longitud,
                      };
                      setDraftProperty((prev) => {
                        const nextCoord = unprojectMapToLatLng(
                          { leftPercent: prev.pin[0], topPercent: prev.pin[1] },
                          nextUniCoord,
                          { viewportWidth: mapSize.width, viewportHeight: mapSize.height }
                        );
                        return {
                          ...prev,
                          universityId: u.id,
                          universityName: u.nombreYCampus,
                          latitud: nextCoord.latitud,
                          longitud: nextCoord.longitud,
                          km: calculateDistanceKm(
                            nextCoord.latitud,
                            nextCoord.longitud,
                            nextUniCoord.latitud,
                            nextUniCoord.longitud
                          ),
                        };
                      });
                      if (fieldErrors.universityId)
                        setFieldErrors((prev) => ({ ...prev, universityId: "" }));
                    }}
                    style={[styles.uniPickChip, selected ? styles.uniPickChipActive : null]}
                  >
                    <Text
                      style={[
                        styles.uniPickText,
                        selected ? styles.uniPickTextActive : null,
                      ]}
                    >
                      {u.siglas}
                    </Text>
                  </Pressable>
                );
              })}
          </View>
        </Field>

        <View style={styles.mb14}>
          <Button
            variant="secondary"
            loading={aiDraftLoading}
            onPress={() => void handleGenerateDraftWithAi()}
            icon={<Icon name="file" size={16} color={colors.mintDark} />}
          >
            Redactar zona y reglas con IA
          </Button>
        </View>

        {aiDraftNote ? (
          <View style={styles.mb14}>
            <Note tone="mint">{aiDraftNote}</Note>
          </View>
        ) : null}

        <Field
          label="Información de la zona"
          hint={`${draftProperty.zone.length}/1000 caracteres`}
          error={fieldErrors.zone}
        >
          <TextInput
            style={[inputStyle(Boolean(fieldErrors.zone)), styles.textArea]}
            multiline
            numberOfLines={3}
            placeholder="Transporte cercano, tiendas, alumbrado..."
            placeholderTextColor="#94a3b8"
            maxLength={1000}
            value={draftProperty.zone}
            onChangeText={(value) =>
              setDraftProperty((prev) => ({
                ...prev,
                zone: value.slice(0, 1000),
              }))
            }
          />
        </Field>

        <Field
          label="Reglas de convivencia"
          hint={`${draftProperty.rules.length}/2000 caracteres`}
          error={fieldErrors.rules}
        >
          <TextInput
            style={[inputStyle(Boolean(fieldErrors.rules)), styles.textArea]}
            multiline
            numberOfLines={3}
            placeholder="Horarios de silencio, visitas, mascotas..."
            placeholderTextColor="#94a3b8"
            maxLength={2000}
            value={draftProperty.rules}
            onChangeText={(value) =>
              setDraftProperty((prev) => ({
                ...prev,
                rules: value.slice(0, 2000),
              }))
            }
          />
        </Field>

        {errorMsg ? (
          <View style={styles.mb14}>
            <Note tone="coral">{errorMsg}</Note>
          </View>
        ) : null}

        <Button
          loading={loading}
          onPress={handleContinue}
          icon={<Icon name="check" size={16} color={colors.white} />}
        >
          Continuar al espacio
        </Button>
      </ScrollView>
    </View>
  );
};

/**
 * Pantalla Paso 2: Detalles y Fotos del Espacio ("/publicar" en Figma/src/App.tsx líneas 4177-4360).
 * Conectada a EP-M05-02 (POST /api/v1/propiedades/{propertyId}/unidades) y
 * EP-M05-05 (PUT /api/v1/unidades/{unitId}/zona-reglas).
 */
type PublishUnitProps = NativeStackScreenProps<RootStackParamList, "PublishUnit">;

export const PublishUnitScreen: React.FC<PublishUnitProps> = ({ navigation }) => {
  const { draftProperty, draftUnit, setDraftUnit } = useAppData();
  const [selectedFurnitures, setSelectedFurnitures] = useState<string[]>(() =>
    draftUnit.furniture
      ? normalizeFurnitureList(draftUnit.furniture.split(","))
      : ["Cama", "Escritorio", "Clóset"]
  );
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const applyTemplate = (tpl: (typeof UNIT_TEMPLATES)[number]) => {
    const canonicalList = normalizeFurnitureList(tpl.furniture.split(","));
    setDraftUnit((prev) => ({
      ...prev,
      category: tpl.category,
      occupancy: tpl.occupancy,
      places: tpl.places,
      bath: tpl.bath,
      size: tpl.size,
      furnished: tpl.furnished,
      furniture: canonicalList.join(", "),
      plantillaBase: tpl.plantillaBase,
    }));
    setSelectedFurnitures(canonicalList);
  };

  const toggleFurnitureItem = (item: string) => {
    setSelectedFurnitures((prev) => {
      const normalizedPrev = normalizeFurnitureList(prev);
      const next = normalizedPrev.includes(item)
        ? normalizedPrev.filter((x) => x !== item)
        : normalizeFurnitureList([...normalizedPrev, item]);
      setDraftUnit((u) => ({ ...u, furniture: next.join(", ") }));
      return next;
    });
  };

  const handleUseSamplePhotos = () => {
    setErrorMsg(null);
    setDraftUnit((prev) => ({
      ...prev,
      photos: [...DEFAULT_PHOTOS],
    }));
  };

  const handlePickUnitPhotos = async (source: "camera" | "gallery") => {
    setErrorMsg(null);
    const remaining = MAX_UNIT_PHOTOS - draftUnit.photos.length;
    try {
      const picked = await pickUnitPhotosFromDevice(source, remaining);
      if (picked.length === 0) return;
      console.info("[PublishUnit:pickPhotos]", {
        source,
        added: picked.length,
        totalAfter: Math.min(MAX_UNIT_PHOTOS, draftUnit.photos.length + picked.length),
      });
      setDraftUnit((prev) => ({
        ...prev,
        photos: [...prev.photos, ...picked].slice(0, MAX_UNIT_PHOTOS),
      }));
    } catch (err) {
      console.warn("[PublishUnit:pickPhotos] failed", { source }, err);
      const raw = err instanceof Error ? err.message : String(err);
      setErrorMsg(raw);
    }
  };

  const movePhoto = (index: number, delta: -1 | 1) => {
    setDraftUnit((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.photos.length) {
        return prev;
      }
      const next = [...prev.photos];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return { ...prev, photos: next };
    });
  };

  const removePhoto = (index: number) => {
    setDraftUnit((prev) => ({
      ...prev,
      photos: prev.photos.filter((_, i) => i !== index),
    }));
  };

  const handleContinue = async () => {
    const title = draftUnit.title.trim();
    const numericPrice = Number(draftUnit.price);
    const numericDeposit = Number(draftUnit.deposit || "0");
    const rawPlaces = Number(draftUnit.places);
    const rawSize = Number(draftUnit.size);
    const numericPlaces = Math.max(1, rawPlaces || 1);
    const numericSize = Math.max(1, rawSize || 16);

    if (!title || title.length < 2 || title.length > 80) {
      setErrorMsg("Escribe un nombre corto para el espacio (2 a 80 caracteres).");
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice <= 0 || numericPrice > 100000) {
      setErrorMsg("Ingresa una renta mensual válida entre $1 y $100,000 MXN.");
      return;
    }
    if (!Number.isFinite(numericDeposit) || numericDeposit < 0 || numericDeposit > 100000) {
      setErrorMsg("Ingresa un depósito válido entre $0 y $100,000 MXN.");
      return;
    }
    if (draftUnit.occupancy === "Individual" && rawPlaces !== 1) {
      setErrorMsg("En ocupación individual la capacidad debe ser de 1 lugar.");
      return;
    }
    if (
      draftUnit.occupancy === "Compartido" &&
      (!Number.isFinite(rawPlaces) || rawPlaces < 2 || rawPlaces > 50)
    ) {
      setErrorMsg("En ocupación compartida debes indicar entre 2 y 50 lugares.");
      return;
    }
    if (!Number.isFinite(rawSize) || rawSize < 1 || rawSize > 2000) {
      setErrorMsg("La superficie debe estar entre 1 y 2,000 m².");
      return;
    }
    const canonicalFurnitures = normalizeFurnitureList(selectedFurnitures);
    if (draftUnit.furnished !== "Sin muebles" && canonicalFurnitures.length === 0) {
      setErrorMsg("Selecciona al menos 1 mueble incluido del catálogo.");
      return;
    }
    if (canonicalFurnitures.length > CANONICAL_FURNITURE_OPTIONS.length) {
      setErrorMsg(
        `Puedes seleccionar máximo ${CANONICAL_FURNITURE_OPTIONS.length} muebles incluidos.`
      );
      return;
    }
    if (draftUnit.photos.length < 1) {
      setErrorMsg("Agrega al menos 1 fotografía del espacio para continuar (máximo 10).");
      return;
    }
    if (draftUnit.photos.length > 10) {
      setErrorMsg("Puedes adjuntar máximo 10 fotografías por espacio.");
      return;
    }

    setErrorMsg(null);
    setLoading(true);
    let currentStep = "crearUnidad";
    let firstUploadUri = "";
    try {
      if (!draftProperty.id || !UUID_REGEX.test(draftProperty.id)) {
        setErrorMsg("Primero registra la propiedad en el Paso 1 antes de crear el espacio.");
        return;
      }

      let unitId = draftUnit.id && UUID_REGEX.test(draftUnit.id) ? draftUnit.id : "";
      if (!unitId) {
        const unitRes = await authApi.crearUnidad(draftProperty.id, {
          tipoUnidad: toTipoUnidadEnum(draftUnit.category),
          ocupacion: toOcupacionEnum(draftUnit.occupancy),
          lugares: numericPlaces,
          precioMensualPorLugarMxn: numericPrice,
          tamanoM2: numericSize,
          paraQuien: toParaQuienEnum(draftUnit.gender),
          bano: toBanoEnum(draftUnit.bath),
          mobiliario: toMobiliarioEnum(draftUnit.furnished),
          muebles:
            draftUnit.furnished === "Sin muebles" ? [] : canonicalFurnitures,
          plantillaBase: draftUnit.plantillaBase ?? null,
        });
        unitId = unitRes.id;
        setDraftUnit((prev) => ({ ...prev, id: unitId }));
      }

      currentStep = "resolveUploadableFiles";
      const uploadFiles = await resolveUploadableFiles(draftUnit.photos);
      firstUploadUri = uploadFiles[0]?.uri?.slice(0, 48) ?? "none";

      currentStep = "subirFotosUnidad";
      console.info("[PublishUnit:subirFotosUnidad]", {
        unitId,
        photoCount: uploadFiles.length,
        firstType: uploadFiles[0]?.type ?? "none",
      });
      await authApi.subirFotosUnidad(unitId, uploadFiles);

      currentStep = "actualizarZonaReglas";
      await authApi.actualizarZonaReglasUnidad(unitId, {
        informacionZona: draftProperty.zone.trim(),
        reglasConvivencia: draftProperty.rules.trim(),
      });

      setDraftUnit((prev) => ({
        ...prev,
        id: unitId,
        photos: prev.photos.length > 0 ? prev.photos : [DEFAULT_PHOTOS[0]],
      }));
      navigation.navigate("PublishServices");
    } catch (err) {
      console.warn(`[PublishUnit:${currentStep}]`, { firstUploadUri }, err);
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg(
          "No pudimos registrar el espacio o subir las fotografías. Verifica tus imágenes e inténtalo de nuevo."
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const previewPrice = Number(draftUnit.price) || 0;

  return (
    <View style={styles.screen}>
      <PageHeader
        title="Detalles del espacio"
        subtitle={`Paso 2 de 3 · ${draftProperty.name || draftProperty.kind}`}
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        <Field label="Plantillas rápidas (opcional)" hint="Prellenan ocupación, baño y mobiliario sugeridos">
          <View style={styles.sampleWrap}>
            {UNIT_TEMPLATES.map((tpl) => {
              const selected = draftUnit.plantillaBase === tpl.plantillaBase;
              return (
                <Pressable
                  key={tpl.plantillaBase}
                  accessibilityRole="button"
                  onPress={() => applyTemplate(tpl)}
                  style={[styles.uniPickChip, selected ? styles.uniPickChipActive : null]}
                >
                  <Text
                    style={[
                      styles.uniPickText,
                      selected ? styles.uniPickTextActive : null,
                    ]}
                  >
                    {tpl.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Field>

        <Field label="Tipo de espacio">
          <Choice
            options={["Habitación", "Departamento", "Estudio"]}
            value={draftUnit.category}
            onChange={(value) => setDraftUnit((prev) => ({ ...prev, category: value }))}
          />
        </Field>

        <Field
          label="Nombre corto del espacio"
          hint={`${draftUnit.title.length}/80 caracteres`}
        >
          <TextInput
            style={inputStyle(false)}
            placeholder="Ej. Habitación 1 · Balcón"
            placeholderTextColor="#94a3b8"
            maxLength={80}
            value={draftUnit.title}
            onChangeText={(value) =>
              setDraftUnit((prev) => ({ ...prev, title: value.slice(0, 80) }))
            }
          />
        </Field>

        {draftProperty.kind === "Edificio" ? (
          <Field label="Piso o nivel">
            <TextInput
              style={inputStyle(false)}
              placeholder="Ej. Piso 2"
              placeholderTextColor="#94a3b8"
              maxLength={20}
              value={draftUnit.floor}
              onChangeText={(value) =>
                setDraftUnit((prev) => ({ ...prev, floor: value.slice(0, 20) }))
              }
            />
          </Field>
        ) : null}

        <Field label="¿Para quién está disponible?">
          <Choice
            options={["Mixto", "Solo mujeres", "Solo hombres"]}
            value={draftUnit.gender}
            onChange={(value) => setDraftUnit((prev) => ({ ...prev, gender: value }))}
          />
        </Field>

        <View style={styles.twoCols}>
          <View style={styles.halfCol}>
            <Field label="Renta mensual (MXN)">
              <TextInput
                style={inputStyle(false)}
                keyboardType="numeric"
                placeholder="4200"
                placeholderTextColor="#94a3b8"
                value={draftUnit.price}
                onChangeText={(value) =>
                  setDraftUnit((prev) => ({
                    ...prev,
                    price: value.replace(/[^\d]/g, "").slice(0, 6),
                  }))
                }
              />
            </Field>
          </View>
          <View style={styles.halfCol}>
            <Field label="Depósito (MXN)">
              <TextInput
                style={inputStyle(false)}
                keyboardType="numeric"
                placeholder="0"
                placeholderTextColor="#94a3b8"
                value={draftUnit.deposit}
                onChangeText={(value) =>
                  setDraftUnit((prev) => ({
                    ...prev,
                    deposit: value.replace(/[^\d]/g, "").slice(0, 6),
                  }))
                }
              />
            </Field>
          </View>
        </View>

        <View style={styles.twoCols}>
          <View style={styles.halfCol}>
            <Field label="Ocupación">
              <Choice
                options={["Individual", "Compartido"]}
                value={draftUnit.occupancy}
                onChange={(value) =>
                  setDraftUnit((prev) => ({
                    ...prev,
                    occupancy: value,
                    places: value === "Individual" ? "1" : prev.places,
                  }))
                }
              />
            </Field>
          </View>
          <View style={styles.halfCol}>
            <Field label="Baño">
              <Choice
                options={["Privado", "Compartido"]}
                value={draftUnit.bath}
                onChange={(value) => setDraftUnit((prev) => ({ ...prev, bath: value }))}
              />
            </Field>
          </View>
        </View>

        <View style={styles.twoCols}>
          <View style={styles.halfCol}>
            <Field label="Lugares disponibles">
              <TextInput
                style={inputStyle(false)}
                keyboardType="numeric"
                placeholder="1"
                placeholderTextColor="#94a3b8"
                value={draftUnit.places}
                onChangeText={(value) =>
                  setDraftUnit((prev) => ({
                    ...prev,
                    places: value.replace(/[^\d]/g, "").slice(0, 2),
                  }))
                }
              />
            </Field>
          </View>
          <View style={styles.halfCol}>
            <Field label="Tamaño aprox. (m²)">
              <TextInput
                style={inputStyle(false)}
                keyboardType="numeric"
                placeholder="20"
                placeholderTextColor="#94a3b8"
                value={draftUnit.size}
                onChangeText={(value) =>
                  setDraftUnit((prev) => ({
                    ...prev,
                    size: value.replace(/[^\d]/g, "").slice(0, 4),
                  }))
                }
              />
            </Field>
          </View>
        </View>

        <Field label="Estancia mínima">
          <Choice
            options={["Semestre", "6 meses", "12 meses", "Mes"]}
            value={draftUnit.minTerm}
            onChange={(value) => setDraftUnit((prev) => ({ ...prev, minTerm: value }))}
          />
        </Field>

        <Field label="Mobiliario">
          <Choice
            options={["Amueblado", "Parcial", "Sin muebles"]}
            value={draftUnit.furnished}
            onChange={(value) => setDraftUnit((prev) => ({ ...prev, furnished: value }))}
          />
        </Field>

        {draftUnit.furnished !== "Sin muebles" ? (
          <Field label="Muebles incluidos">
            <View style={styles.sampleWrap}>
              {FURNITURE_OPTIONS.map((item) => {
                const selected = selectedFurnitures.includes(item);
                return (
                  <Pressable
                    key={item}
                    accessibilityRole="button"
                    onPress={() => toggleFurnitureItem(item)}
                    style={[styles.uniPickChip, selected ? styles.uniPickChipActive : null]}
                  >
                    <Text
                      style={[
                        styles.uniPickText,
                        selected ? styles.uniPickTextActive : null,
                      ]}
                    >
                      {selected ? `✓ ${item}` : item}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Field>
        ) : null}

        <Field
          label="Fotografías del espacio"
          hint="Sube fotos reales desde tu teléfono (JPG/PNG, máx. 5 MB c/u, hasta 10). Se validan automáticamente para mantener contenido apto."
        >
          <View style={styles.photoActionsRow}>
            <Button
              size="sm"
              variant="primary"
              full={false}
              disabled={draftUnit.photos.length >= MAX_UNIT_PHOTOS}
              onPress={() => void handlePickUnitPhotos("gallery")}
              icon={<Icon name="plus" size={14} color={colors.white} />}
            >
              Elegir de galería
            </Button>
            <Button
              size="sm"
              variant="secondary"
              full={false}
              disabled={draftUnit.photos.length >= MAX_UNIT_PHOTOS}
              onPress={() => void handlePickUnitPhotos("camera")}
              icon={<Icon name="camera" size={14} color={colors.ink} />}
            >
              Tomar foto
            </Button>
            <Button
              size="sm"
              variant="ghost"
              full={false}
              onPress={handleUseSamplePhotos}
            >
              Ejemplos
            </Button>
          </View>

          {draftUnit.photos.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.photoStrip}>
              {draftUnit.photos.map((photo, index) => (
                <View key={`${index}-${String(photo)}`} style={styles.photoThumbCard}>
                  <Image
                    source={getListingImageSource(photo)}
                    style={styles.photoThumb}
                    resizeMode="cover"
                  />
                  {index === 0 ? (
                    <View style={styles.coverBadge}>
                      <Text style={styles.coverBadgeText}>Portada</Text>
                    </View>
                  ) : null}
                  <View style={styles.photoControls}>
                    <View style={styles.photoMoveGroup}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Mover foto a la izquierda"
                        onPress={() => movePhoto(index, -1)}
                        style={styles.photoCtrlBtn}
                      >
                        <Text style={styles.photoCtrlText}>←</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Mover foto a la derecha"
                        onPress={() => movePhoto(index, 1)}
                        style={styles.photoCtrlBtn}
                      >
                        <Text style={styles.photoCtrlText}>→</Text>
                      </Pressable>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Quitar foto"
                      onPress={() => removePhoto(index)}
                      style={styles.photoDeleteBtn}
                    >
                      <Icon name="x" size={14} color={colors.danger} />
                    </Pressable>
                  </View>
                </View>
              ))}
            </ScrollView>
          ) : (
            <View style={styles.photoEmptyBox}>
              <Icon name="camera" size={22} color={colors.slate500} />
              <Text style={styles.photoEmptyText}>
                Agrega fotos reales o carga las 3 fotografías de muestra para ver la vista previa.
              </Text>
            </View>
          )}
        </Field>

        <View style={styles.previewCard}>
          <Text style={styles.previewEyebrow}>VISTA PREVIA PARA ESTUDIANTES</Text>
          <Text style={styles.previewTitle}>
            {draftUnit.title.trim() || `${draftUnit.category} · ${draftProperty.name || "Tu espacio"}`}
          </Text>
          <Text style={styles.previewPrice}>
            {previewPrice > 0 ? `${money(previewPrice)} / mes` : "Define el precio mensual"}
          </Text>
          <Text style={styles.previewMeta}>
            {draftUnit.occupancy} · {draftUnit.furnished} · Baño {draftUnit.bath.toLowerCase()} · {draftUnit.gender}
          </Text>
        </View>

        {errorMsg ? (
          <View style={styles.mb14}>
            <Note tone="coral">{errorMsg}</Note>
          </View>
        ) : null}

        <Button
          loading={loading}
          onPress={handleContinue}
          icon={<Icon name="check" size={16} color={colors.white} />}
        >
          Continuar a servicios
        </Button>
      </ScrollView>
    </View>
  );
};

/**
 * Pantalla Paso 3: Servicios y Envío a Revisión ("/publicar-servicios" en Figma/src/App.tsx líneas 4363-4445).
 * Conectada a EP-M05-04 (PUT /api/v1/unidades/{unitId}/servicios).
 */
type PublishServicesProps = NativeStackScreenProps<RootStackParamList, "PublishServices">;

export const PublishServicesScreen: React.FC<PublishServicesProps> = ({ navigation }) => {
  const {
    draftUnit,
    setDraftUnit,
    publishCompletedUnit,
    resetDraftPublication,
    refreshProfile,
    refreshExploration,
  } = useAppData();

  const [loading, setLoading] = useState(false);
  const [publishedId, setPublishedId] = useState<string | null>(null);
  const [publishedDirectly, setPublishedDirectly] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedNames = draftUnit.services.map((s) => s.name);

  const toggleService = (serviceName: string) => {
    setDraftUnit((prev) => {
      const exists = prev.services.some((s) => s.name === serviceName);
      if (exists) {
        return {
          ...prev,
          services: prev.services.filter((s) => s.name !== serviceName),
        };
      }
      return {
        ...prev,
        services: [...prev.services, { name: serviceName, included: true, amount: "" }],
      };
    });
  };

  const setServiceMode = (serviceName: string, included: boolean) => {
    setDraftUnit((prev) => ({
      ...prev,
      services: prev.services.map((s) =>
        s.name === serviceName
          ? { ...s, included, amount: included ? "" : s.amount || "250" }
          : s
      ),
    }));
  };

  const setServiceAmount = (serviceName: string, amount: string) => {
    setDraftUnit((prev) => ({
      ...prev,
      services: prev.services.map((s) =>
        s.name === serviceName
          ? { ...s, amount: amount.replace(/[^\d]/g, "").slice(0, 5) }
          : s
      ),
    }));
  };

  const handlePublish = async () => {
    const invalidService = draftUnit.services.find(
      (srv) => !srv.included && (!srv.amount.trim() || Number(srv.amount) <= 0)
    );
    if (invalidService) {
      setErrorMsg(
        `Ingresa un monto mensual válido mayor a $0 para el servicio "${invalidService.name}".`
      );
      return;
    }

    if (!draftUnit.id || !UUID_REGEX.test(draftUnit.id)) {
      setErrorMsg("Primero registra el espacio en el Paso 2 antes de guardar los servicios.");
      return;
    }

    setErrorMsg(null);
    setLoading(true);
    try {
      const payload = draftUnit.services
        .filter((s) => Boolean(UI_SERVICE_TO_ENUM[s.name]))
        .map((s) => ({
          nombre: UI_SERVICE_TO_ENUM[s.name],
          modalidad: toModalidadServicioEnum(s.included),
          montoMensualMxn: s.included ? null : Number(s.amount) || 0,
        }));
      const updatedUnit = await authApi.actualizarServiciosUnidad(draftUnit.id, payload);
      const isAlreadyPublished = updatedUnit.estadoPublicacion === "Aprobada";

      const unitId = draftUnit.id;
      publishCompletedUnit(unitId);
      resetDraftPublication();
      setPublishedDirectly(isAlreadyPublished);
      setPublishedId(unitId);
      if (isAlreadyPublished) {
        void refreshProfile();
        void refreshExploration();
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg("No pudimos guardar los servicios del espacio. Inténtalo de nuevo.");
      }
    } finally {
      setLoading(false);
    }
  };

  if (publishedId) {
    return (
      <View style={styles.screen}>
        <PageHeader
          title={publishedDirectly ? "Espacio publicado" : "Espacio configurado"}
          subtitle={
            publishedDirectly
              ? "Tu cuenta ya está verificada y el espacio ya es visible para los estudiantes"
              : "Continúa con la verificación documental para enviarlo a revisión"
          }
        />
        <ScrollView style={styles.flex} contentContainerStyle={styles.body}>
          <View style={styles.successCard}>
            <Icon name="shield" size={34} color={colors.mintDark} />
            <Text style={styles.successTitle}>
              {publishedDirectly ? "¡Espacio publicado con éxito!" : "¡Espacio y servicios guardados!"}
            </Text>
            <Text style={styles.successBody}>
              {publishedDirectly
                ? "Al contar con tu verificación de arrendador aprobada, tu espacio ya se encuentra publicado y disponible en el mapa y listado de búsqueda."
                : "Para enviar tu primera publicación a revisión, sube tu identificación oficial (INE) y el comprobante de domicilio o propiedad."}
            </Text>
            <View style={{ marginBottom: 6 }}>
              <Tag tone={publishedDirectly ? "mint" : "gold"}>
                {publishedDirectly ? "Publicado y visible" : "Borrador listo para verificar"}
              </Tag>
            </View>
            <View style={styles.successButtons}>
              {!publishedDirectly ? (
                <Button
                  onPress={() =>
                    navigation.reset({
                      index: 1,
                      routes: [
                        { name: "FirstEntry", params: { initialTab: "Perfil" } },
                        {
                          name: "VerificationUpload",
                          params: { unitId: publishedId, fromPublishFlow: true },
                        },
                      ],
                    })
                  }
                >
                  Subir documentos y enviar a revisión
                </Button>
              ) : null}
              <Button
                variant={publishedDirectly ? "primary" : "secondary"}
                onPress={() =>
                  navigation.reset({
                    index: 1,
                    routes: [
                      { name: "FirstEntry", params: { initialTab: "Perfil" } },
                      { name: "UnitPreview", params: { unitId: publishedId } },
                    ],
                  })
                }
              >
                Ver vista previa de mi unidad
              </Button>
              <Button
                variant={publishedDirectly ? "secondary" : "ghost"}
                onPress={() =>
                  navigation.reset({
                    index: 0,
                    routes: [{ name: "FirstEntry", params: { initialTab: "Explorar" } }],
                  })
                }
              >
                Volver a Explorar
              </Button>
            </View>
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <PageHeader
        title="Servicios del espacio"
        subtitle="Paso 3 de 3 · Indica qué incluye la renta"
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.mb14}>
          <Note tone="mint" title="Transparencia en pagos">
            Selecciona los servicios disponibles en tu alojamiento y especifica si van incluidos o se cobran aparte.
          </Note>
        </View>

        <Field label="Servicios disponibles">
          <View style={styles.sampleWrap}>
            {ALL_SERVICES.map((service) => {
              const active = selectedNames.includes(service);
              return (
                <Pressable
                  key={service}
                  accessibilityRole="button"
                  onPress={() => toggleService(service)}
                  style={[styles.uniPickChip, active ? styles.uniPickChipActive : null]}
                >
                  <Text
                    style={[
                      styles.uniPickText,
                      active ? styles.uniPickTextActive : null,
                    ]}
                  >
                    {active ? `✓ ${service}` : `+ ${service}`}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Field>

        <View style={styles.serviceList}>
          {draftUnit.services.length === 0 ? (
            <View style={styles.photoEmptyBox}>
              <Text style={styles.photoEmptyText}>
                Ningún servicio adicional seleccionado. Se registrará sin servicios adicionales incluidos.
              </Text>
            </View>
          ) : (
            draftUnit.services.map((srv, idx) => (
              <View key={srv.name || `srv-${idx}`} style={styles.serviceConfigCard}>
                <View style={styles.serviceHeader}>
                  <Text style={styles.serviceName}>{srv.name}</Text>
                  <Pressable
                    accessibilityRole="button"
                    style={styles.removeServiceBtn}
                    onPress={() => toggleService(srv.name)}
                  >
                    <Text style={styles.removeServiceText}>Quitar</Text>
                  </Pressable>
                </View>

                <Choice
                  options={["Incluido en la renta", "Se cobra aparte"]}
                  value={srv.included ? "Incluido en la renta" : "Se cobra aparte"}
                  onChange={(opt) => setServiceMode(srv.name, opt === "Incluido en la renta")}
                />

                {!srv.included ? (
                  <View style={styles.mt10}>
                    <Field label="Monto aproximado mensual (MXN)">
                      <TextInput
                        style={inputStyle(false)}
                        keyboardType="numeric"
                        placeholder="250"
                        placeholderTextColor="#94a3b8"
                        maxLength={5}
                        value={srv.amount}
                        onChangeText={(val) => setServiceAmount(srv.name, val)}
                      />
                    </Field>
                  </View>
                ) : null}
              </View>
            ))
          )}
        </View>

        {errorMsg ? (
          <View style={styles.mb14}>
            <Note tone="coral">{errorMsg}</Note>
          </View>
        ) : null}

        <Button
          loading={loading}
          onPress={handlePublish}
          icon={<Icon name="check" size={16} color={colors.white} />}
        >
          Guardar servicios y continuar
        </Button>
      </ScrollView>
    </View>
  );
};

/**
 * Pantalla M06: Subida de INE y Comprobante + Envío de Primera Publicación a Revisión.
 * Conectada a EP-M06-01, EP-M06-02, EP-M06-03 y EP-M05-08.
 */
type VerificationUploadProps = NativeStackScreenProps<
  RootStackParamList,
  "VerificationUpload"
>;

export const VerificationUploadScreen: React.FC<VerificationUploadProps> = ({
  navigation,
  route,
}) => {
  const unitId = route.params?.unitId;
  const { refreshProfile } = useAppData();

  const [expediente, setExpediente] = useState<MiExpedienteResponse | null>(null);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [uploadingIne, setUploadingIne] = useState(false);
  const [uploadingComprobante, setUploadingComprobante] = useState(false);
  const [submittingPublication, setSubmittingPublication] = useState(false);
  const [submittedPublication, setSubmittedPublication] =
    useState<PublicacionResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [pickerTarget, setPickerTarget] = useState<"ine" | "comprobante" | null>(
    null
  );
  const [ineFileName, setIneFileName] = useState<string | null>(null);
  const [comprobanteFileName, setComprobanteFileName] = useState<string | null>(
    null
  );
  const [mlReviewActive, setMlReviewActive] = useState(false);
  const [mlRemainingSeconds, setMlRemainingSeconds] = useState(
    ML_REVIEW_TIMEOUT_SECONDS
  );
  const [mlPollTimedOut, setMlPollTimedOut] = useState(false);

  useEffect(() => {
    let active = true;
    authApi
      .obtenerMiExpediente()
      .then((data) => {
        if (!active) return;
        console.info("[VerifyMount:obtenerMiExpediente]", {
          estado: data.estado,
          ine: data.documentosRecibidos.ine,
          comprobante: data.documentosRecibidos.comprobante,
          autoCompletada: data.revisionAutomaticaCompletada,
          decisionPendiente: data.decisionPendiente,
          motivo: data.decision?.motivo ?? null,
          fechaDecision: data.decision?.fecha ?? null,
        });
        setExpediente(data);
        if (data.estado === "EnRevision" && data.decisionPendiente) {
          setMlReviewActive(true);
          setMlRemainingSeconds(computeRemainingMlSeconds(data.fechaSolicitud));
          setMlPollTimedOut(false);
        } else if (data.estado === "Rechazado" && data.decision?.motivo) {
          setErrorMsg(data.decision.motivo);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 404) {
          setExpediente(null);
        } else if (err instanceof ApiError) {
          setErrorMsg(err.detail || err.message);
        }
      })
      .finally(() => {
        if (active) setLoadingInitial(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!mlReviewActive) return;
    let active = true;
    let finalCheckTriggered = false;

    const pollStatus = async (isFinalFallbackCheck = false) => {
      try {
        const exp = await authApi.obtenerMiExpediente().catch(() => null);
        if (!active) return;
        if (exp) {
          setExpediente(exp);
        }
        if (exp?.estado === "Aprobado" && !exp.decisionPendiente) {
          setMlReviewActive(false);
          setMlPollTimedOut(false);
          await refreshProfile();
          if (!active) return;
          setSuccessNotice(
            "¡Verificación completada! Tus documentos fueron validados y tu espacio ya está publicado."
          );
          return;
        }
        const perfil = await authApi.obtenerMiPerfil().catch(() => null);
        if (!active) return;
        if (
          exp?.estado === "Aprobado" ||
          perfil?.estadoPrimeraPublicacion === "Aprobada"
        ) {
          setMlReviewActive(false);
          setMlPollTimedOut(false);
          await refreshProfile();
          if (!active) return;
          setSuccessNotice(
            "¡Verificación completada! Tus documentos fueron validados y tu espacio ya está publicado."
          );
          return;
        }
        if (exp?.estado === "Rechazado") {
          console.warn("[MlPoll] expediente rechazado", {
            estado: exp.estado,
            ine: exp.documentosRecibidos.ine,
            comprobante: exp.documentosRecibidos.comprobante,
            motivo: exp.decision?.motivo ?? null,
          });
          setMlReviewActive(false);
          setMlPollTimedOut(false);
          setSubmittedPublication(null);
          setErrorMsg(
            exp.decision?.motivo ||
              "Tus documentos fueron rechazados. Vuelve a subir una fotografía o PDF legible."
          );
          return;
        }
        if (isFinalFallbackCheck) {
          // Margen de 4 s por desfase leve entre reloj del teléfono y servidor Azure
          await new Promise((resolve) => setTimeout(resolve, 4000));
          if (!active) return;
          const graceExp = await authApi.obtenerMiExpediente().catch(() => null);
          if (!active) return;
          if (graceExp) {
            setExpediente(graceExp);
          }
          if (graceExp?.estado === "Aprobado") {
            setMlReviewActive(false);
            setMlPollTimedOut(false);
            await refreshProfile();
            if (!active) return;
            setSuccessNotice(
              "¡Verificación completada! Tus documentos fueron validados y tu espacio ya está publicado."
            );
            return;
          }
          console.warn("[MlPoll] Final fallback check still pending", {
            estado: graceExp?.estado ?? exp?.estado ?? "unknown",
          });
          setMlReviewActive(false);
          setMlPollTimedOut(true);
        }
      } catch {
        if (isFinalFallbackCheck && active) {
          setMlReviewActive(false);
          setMlPollTimedOut(true);
        }
      }
    };

    const countdownId = setInterval(() => {
      if (!active) return;
      setMlRemainingSeconds((prev) => {
        if (prev <= 1) {
          if (!finalCheckTriggered) {
            finalCheckTriggered = true;
            void pollStatus(true);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    const pollId = setInterval(() => {
      void pollStatus(false);
    }, ML_POLL_INTERVAL_MS);

    return () => {
      active = false;
      clearInterval(countdownId);
      clearInterval(pollId);
    };
  }, [mlReviewActive, refreshProfile]);

  const handleUploadFromSource = async (
    target: "ine" | "comprobante",
    source: VerificationPickerSource
  ) => {
    setPickerTarget(null);
    setErrorMsg(null);
    setSuccessNotice(null);

    const isIne = target === "ine";
    const fallbackBase = isIne ? "identificacion-ine" : "comprobante-propiedad";
    if (isIne) {
      setUploadingIne(true);
    } else {
      setUploadingComprobante(true);
    }

    try {
      const picked = await pickVerificationFile(source, fallbackBase);
      if (!picked) {
        return;
      }
      if (isIne) {
        setIneFileName(picked.name);
        const updated = await authApi.subirIneExpediente({
          archivo: picked,
          nombreArchivoOriginal: picked.name,
        });
        console.info("[VerifyINE] uploaded", {
          archivo: picked.name,
          mimeType: picked.type,
          estado: updated.estado,
          ine: updated.documentosRecibidos.ine,
          comprobante: updated.documentosRecibidos.comprobante,
          autoCompletada: updated.revisionAutomaticaCompletada,
          decisionPendiente: updated.decisionPendiente,
          motivo: updated.decision?.motivo ?? null,
        });
        setExpediente(updated);
        setSuccessNotice(
          `Identificación oficial (${picked.name}) recibida y cifrada correctamente.`
        );
      } else {
        setComprobanteFileName(picked.name);
        const updated = await authApi.subirComprobanteExpediente({
          archivo: picked,
          nombreArchivoOriginal: picked.name,
        });
        console.info("[VerifyComprobante] uploaded", {
          archivo: picked.name,
          mimeType: picked.type,
          estado: updated.estado,
          ine: updated.documentosRecibidos.ine,
          comprobante: updated.documentosRecibidos.comprobante,
          autoCompletada: updated.revisionAutomaticaCompletada,
          decisionPendiente: updated.decisionPendiente,
          motivo: updated.decision?.motivo ?? null,
        });
        setExpediente(updated);
        setSuccessNotice(
          `Comprobante de propiedad (${picked.name}) recibido correctamente.`
        );
      }
    } catch (err) {
      console.warn(isIne ? "[VerifyINE]" : "[VerifyComprobante]", err);
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        const raw = err instanceof Error ? err.message : String(err);
        setErrorMsg(raw);
      }
    } finally {
      if (isIne) {
        setUploadingIne(false);
      } else {
        setUploadingComprobante(false);
      }
    }
  };

  const handleSubmitFirstPublication = async () => {
    setErrorMsg(null);
    setSuccessNotice(null);
    setSubmittingPublication(true);
    try {
      console.info("[SubmitPublication] sending", {
        expedienteEstado: expediente?.estado ?? "none",
        ine: expediente?.documentosRecibidos.ine ?? false,
        comprobante: expediente?.documentosRecibidos.comprobante ?? false,
      });
      const res = await authApi.enviarPrimeraPublicacion();
      console.info("[SubmitPublication] response", {
        id: res.id,
        estado: res.estado,
        fechaEnvio: res.fechaEnvio,
      });
      setSubmittedPublication(res);
      await refreshProfile();
      if (res.estado === "Aprobada") {
        setMlReviewActive(false);
        setMlPollTimedOut(false);
        setSuccessNotice(
          "¡Tu publicación fue aprobada y ya está disponible para los estudiantes!"
        );
      } else if (res.estado === "Rechazada") {
        setMlReviewActive(false);
        setMlPollTimedOut(false);
        setSubmittedPublication(null);
        const latestExp = await authApi.obtenerMiExpediente().catch(() => null);
        if (latestExp) {
          console.warn("[SubmitPublication] expediente rechazado", {
            estado: latestExp.estado,
            ine: latestExp.documentosRecibidos.ine,
            comprobante: latestExp.documentosRecibidos.comprobante,
            motivo: latestExp.decision?.motivo ?? null,
          });
          setExpediente(latestExp);
        }
        setErrorMsg(
          latestExp?.decision?.motivo ||
            "Tus documentos fueron rechazados. Vuelve a subir una fotografía o PDF legible."
        );
      } else {
        setMlPollTimedOut(false);
        setMlRemainingSeconds(computeRemainingMlSeconds(res.fechaEnvio));
        setMlReviewActive(true);
        setSuccessNotice(
          "Documentos enviados. Nuestro sistema automático está analizando tu expediente (máximo 3 minutos)."
        );
      }
    } catch (err) {
      if (err instanceof ApiError) {
        console.warn("[SubmitPublication] API error", {
          status: err.status,
          detail: err.detail,
          message: err.message,
        });
        const refreshed = await authApi.obtenerMiExpediente().catch(() => null);
        if (refreshed) {
          console.warn("[SubmitPublication] expediente tras error", {
            estado: refreshed.estado,
            ine: refreshed.documentosRecibidos.ine,
            comprobante: refreshed.documentosRecibidos.comprobante,
            autoCompletada: refreshed.revisionAutomaticaCompletada,
            decisionPendiente: refreshed.decisionPendiente,
            motivo: refreshed.decision?.motivo ?? null,
          });
          setExpediente(refreshed);
          if (refreshed.estado === "Rechazado" && refreshed.decision?.motivo) {
            setErrorMsg(refreshed.decision.motivo);
            return;
          }
        }
        setErrorMsg(err.detail || err.message);
      } else {
        console.warn("[SubmitPublication] unexpected error", err);
        setErrorMsg("No pudimos enviar la publicación a revisión. Inténtalo de nuevo.");
      }
    } finally {
      setSubmittingPublication(false);
    }
  };

  const ineRecibido = Boolean(expediente?.documentosRecibidos.ine);
  const comprobanteRecibido = Boolean(expediente?.documentosRecibidos.comprobante);
  const canSubmitPublication =
    ineRecibido &&
    comprobanteRecibido &&
    !uploadingIne &&
    !uploadingComprobante &&
    !submittingPublication;

  return (
    <View style={styles.screen}>
      <PageHeader
        title="Verificación de arrendador"
        subtitle="Sube tus documentos para proteger a la comunidad estudiantil"
        onBack={() => navigation.goBack()}
      />
      <ScrollView style={styles.flex} contentContainerStyle={styles.body}>
        <View style={styles.mb14}>
          <Note tone="mint" title="Almacenamiento cifrado y acceso restringido">
            {expediente?.avisoAlmacenamiento ||
              "Tus documentos se validan mediante firma binaria, se almacenan cifrados y solo pueden ser revisados por personal autorizado."}
          </Note>
        </View>

        {loadingInitial ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={colors.coral} />
            <Text style={styles.loadingText}>Consultando estado de tu expediente...</Text>
          </View>
        ) : null}

        {expediente ? (
          <View style={styles.previewCard}>
            <Text style={styles.previewEyebrow}>EXPEDIENTE {expediente.folio}</Text>
            <Text style={styles.previewTitle}>Estado: {expediente.estado}</Text>
            {expediente.decision?.motivo ? (
              <Text style={styles.previewMeta}>
                Motivo: {expediente.decision.motivo}
              </Text>
            ) : (
              <Text style={styles.previewMeta}>
                Solicitado el {new Date(expediente.fechaSolicitud).toLocaleDateString("es-MX")}
              </Text>
            )}
          </View>
        ) : null}

        <View style={styles.cardStack}>
          <View style={styles.serviceConfigCard}>
            <View style={styles.serviceHeader}>
              <Text style={styles.serviceName}>1. Identificación oficial (INE)</Text>
              <Tag tone={ineRecibido ? "mint" : "gold"}>
                {ineRecibido ? "Recibido" : "Pendiente"}
              </Tag>
            </View>
            <Text style={styles.termBody}>
              Fotografía legible o PDF de tu credencial vigente para votar (JPG, PNG o PDF, máx. 10 MB).
            </Text>
            {ineFileName ? (
              <Text style={styles.selectedFileText}>Archivo: {ineFileName}</Text>
            ) : null}
            <View style={styles.mt12}>
              <Button
                variant={ineRecibido ? "secondary" : "primary"}
                loading={uploadingIne}
                disabled={uploadingComprobante || submittingPublication}
                onPress={() => setPickerTarget("ine")}
                icon={
                  <Icon
                    name={ineRecibido ? "check" : "camera"}
                    size={16}
                    color={ineRecibido ? colors.ink : colors.white}
                  />
                }
              >
                {ineRecibido ? "Actualizar INE" : "Subir INE"}
              </Button>
            </View>
          </View>

          <View style={styles.serviceConfigCard}>
            <View style={styles.serviceHeader}>
              <Text style={styles.serviceName}>2. Comprobante de propiedad</Text>
              <Tag tone={comprobanteRecibido ? "mint" : "gold"}>
                {comprobanteRecibido ? "Recibido" : "Pendiente"}
              </Tag>
            </View>
            <Text style={styles.termBody}>
              Boleta predial, escritura o constancia que acredite la titularidad del inmueble (JPG, PNG o PDF, máx. 10 MB).
            </Text>
            {comprobanteFileName ? (
              <Text style={styles.selectedFileText}>Archivo: {comprobanteFileName}</Text>
            ) : null}
            <View style={styles.mt12}>
              <Button
                variant={comprobanteRecibido ? "secondary" : "primary"}
                loading={uploadingComprobante}
                disabled={uploadingIne || submittingPublication}
                onPress={() => setPickerTarget("comprobante")}
                icon={
                  <Icon
                    name={comprobanteRecibido ? "check" : "camera"}
                    size={16}
                    color={comprobanteRecibido ? colors.ink : colors.white}
                  />
                }
              >
                {comprobanteRecibido
                  ? "Actualizar comprobante"
                  : "Subir comprobante"}
              </Button>
            </View>
          </View>
        </View>

        {mlReviewActive ? (
          <View style={styles.mlCountdownCard}>
            <View style={styles.mlCountdownHeader}>
              <ActivityIndicator size="small" color={colors.coral} />
              <Text style={styles.mlCountdownTitle}>
                Analizando tus documentos con verificación automática...
              </Text>
            </View>
            <Text style={styles.mlCountdownBody}>
              Tu publicación se activará automáticamente en cuanto concluya la validación. Tiempo máximo de espera:{" "}
              <Text style={styles.mlCountdownTimer}>
                {formatCountdownMMSS(mlRemainingSeconds)}
              </Text>
            </Text>
          </View>
        ) : null}

        {mlPollTimedOut ? (
          <View style={styles.mb14}>
            <Note tone="gold" title="Validación en curso">
              El análisis automático superó los 3 minutos. Tu solicitud sigue registrada y se actualizará automáticamente en cuanto el servidor complete la verificación.
            </Note>
          </View>
        ) : null}

        {successNotice ? (
          <View style={styles.mb14}>
            <Note tone="mint">{successNotice}</Note>
          </View>
        ) : null}

        {errorMsg ? (
          <View style={styles.mb14}>
            <Note tone="coral">{errorMsg}</Note>
          </View>
        ) : null}

        {submittedPublication ? (
          <View style={styles.successButtons}>
            {unitId ? (
              <Button
                onPress={() => navigation.navigate("UnitPreview", { unitId })}
              >
                Ver vista previa de mi unidad
              </Button>
            ) : null}
            <Button
              variant="secondary"
              onPress={() =>
                navigation.reset({
                  index: 0,
                  routes: [{ name: "FirstEntry", params: { initialTab: "Perfil" } }],
                })
              }
            >
              Ir a mi Perfil
            </Button>
          </View>
        ) : (
          <View style={styles.successButtons}>
            <Button
              loading={submittingPublication}
              disabled={!canSubmitPublication}
              onPress={handleSubmitFirstPublication}
              icon={<Icon name="shield" size={16} color={colors.white} />}
            >
              Enviar publicación a revisión
            </Button>
            {unitId ? (
              <Button
                variant="secondary"
                onPress={() => navigation.navigate("UnitPreview", { unitId })}
              >
                Ver vista previa de mi unidad
              </Button>
            ) : null}
          </View>
        )}
      </ScrollView>

      <Modal
        visible={pickerTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerTarget(null)}
      >
        <Pressable
          style={styles.pickerModalBackdrop}
          onPress={() => setPickerTarget(null)}
        >
          <Pressable
            style={styles.pickerModalSheet}
            onPress={() => undefined}
          >
            <Text style={styles.pickerModalTitle}>
              {pickerTarget === "ine"
                ? "Subir identificación oficial (INE)"
                : "Subir comprobante de propiedad"}
            </Text>
            <Text style={styles.pickerModalSubtitle}>
              Elige cómo deseas adjuntar tu documento (JPG, PNG o PDF, máx. 10 MB).
            </Text>
            <View style={styles.pickerModalActions}>
              <Button
                onPress={() => {
                  if (pickerTarget) {
                    void handleUploadFromSource(pickerTarget, "camera");
                  }
                }}
                icon={<Icon name="camera" size={16} color={colors.white} />}
              >
                Tomar fotografía
              </Button>
              <Button
                variant="secondary"
                onPress={() => {
                  if (pickerTarget) {
                    void handleUploadFromSource(pickerTarget, "gallery");
                  }
                }}
                icon={<Icon name="camera" size={16} color={colors.ink} />}
              >
                Elegir de galería
              </Button>
              <Button
                variant="secondary"
                onPress={() => {
                  if (pickerTarget) {
                    void handleUploadFromSource(pickerTarget, "document");
                  }
                }}
                icon={<Icon name="file" size={16} color={colors.ink} />}
              >
                Seleccionar archivo (PDF o imagen)
              </Button>
              <Button variant="ghost" onPress={() => setPickerTarget(null)}>
                Cancelar
              </Button>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
};

/**
 * Pantalla EP-M05-06: Vista Previa de Unidad del Arrendador (`GET /api/v1/unidades/{unitId}/vista-previa`).
 */
type UnitPreviewProps = NativeStackScreenProps<RootStackParamList, "UnitPreview">;

function publicationBannerCopy(estado: EstadoPublicacion): {
  tone: "mint" | "gold" | "coral";
  title: string;
  body: string;
} {
  switch (estado) {
    case "Aprobada":
      return {
        tone: "mint",
        title: "Publicación aprobada",
        body: "Tu espacio ya es visible para los estudiantes en el mapa y listado de exploración.",
      };
    case "EnRevision":
      return {
        tone: "gold",
        title: "Publicación en revisión",
        body: "Estamos verificando tus documentos y datos. Tu espacio permanece privado hasta ser aprobado.",
      };
    case "Rechazada":
      return {
        tone: "coral",
        title: "Publicación rechazada",
        body: "Revisa el motivo en tu expediente de verificación y actualiza tus documentos.",
      };
    default:
      return {
        tone: "gold",
        title: "Publicación en borrador",
        body: "Completa la subida de INE y comprobante para enviar tu primera publicación a revisión.",
      };
  }
}

export const UnitPreviewScreen: React.FC<UnitPreviewProps> = ({
  navigation,
  route,
}) => {
  const { unitId } = route.params;
  const [preview, setPreview] = useState<UnidadVistaPreviaResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadPreview = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await authApi.obtenerVistaPreviaUnidad(unitId);
      setPreview(data);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg("No pudimos cargar la vista previa de tu espacio.");
      }
    } finally {
      setLoading(false);
    }
  }, [unitId]);

  useEffect(() => {
    let active = true;
    authApi
      .obtenerVistaPreviaUnidad(unitId)
      .then((data) => {
        if (active) setPreview(data);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError) {
          setErrorMsg(err.detail || err.message);
        } else {
          setErrorMsg("No pudimos cargar la vista previa de tu espacio.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [unitId]);

  const banner = preview ? publicationBannerCopy(preview.estadoPublicacion) : null;

  return (
    <View style={styles.screen}>
      <PageHeader
        title="Vista previa de mi espacio"
        subtitle="Así verán tu tarjeta los estudiantes cuando sea aprobada"
        onBack={() => navigation.goBack()}
      />
      <ScrollView style={styles.flex} contentContainerStyle={styles.body}>
        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={colors.coral} />
            <Text style={styles.loadingText}>Cargando vista previa...</Text>
          </View>
        ) : null}

        {errorMsg ? (
          <View style={styles.mb14}>
            <Note tone="coral">{errorMsg}</Note>
            <View style={styles.mt12}>
              <Button variant="secondary" onPress={loadPreview}>
                Reintentar
              </Button>
            </View>
          </View>
        ) : null}

        {preview && banner ? (
          <>
            <View style={styles.mb14}>
              <Note tone={banner.tone} title={banner.title}>
                {banner.body}
              </Note>
            </View>

            <View style={styles.unitPreviewVisualCard}>
              <Image
                source={getListingImageSource(
                  preview.fotoPrincipalUrl ?? DEFAULT_PHOTOS[0]
                )}
                style={styles.unitPreviewImage}
                resizeMode="cover"
              />
              <View style={styles.unitPreviewBody}>
                <View style={styles.serviceHeader}>
                  <Tag
                    tone={
                      preview.estadoPublicacion === "Aprobada"
                        ? "mint"
                        : preview.estadoPublicacion === "Rechazada"
                        ? "coral"
                        : "gold"
                    }
                  >
                    {preview.estadoPublicacion}
                  </Tag>
                  {preview.arrendadorVerificado ? (
                    <Tag tone="mint">Arrendador verificado</Tag>
                  ) : null}
                </View>

                <Text style={styles.previewTitle}>{preview.tipoUnidad}</Text>
                <Text style={styles.previewPrice}>
                  {money(preview.precioMensualPorLugarMxn)} / mes
                </Text>
                <Text style={styles.previewMeta}>
                  {preview.paraQuien}
                  {preview.distanciaKm !== null
                    ? ` · ${preview.distanciaKm.toFixed(1)} km`
                    : ""}
                  {preview.tiempoTraslado ? ` · ${preview.tiempoTraslado}` : ""}
                </Text>
              </View>
            </View>

            <View style={styles.successButtons}>
              {preview.estadoPublicacion === "Borrador" ||
              preview.estadoPublicacion === "Rechazada" ? (
                <Button
                  onPress={() =>
                    navigation.navigate("VerificationUpload", {
                      unitId: preview.id,
                      fromPublishFlow: true,
                    })
                  }
                  icon={<Icon name="shield" size={16} color={colors.white} />}
                >
                  Subir documentos / Enviar a revisión
                </Button>
              ) : null}
              <Button
                variant="secondary"
                onPress={() =>
                  navigation.navigate("FirstEntry", { initialTab: "Perfil" })
                }
              >
                Ir a mi Perfil
              </Button>
            </View>
          </>
        ) : null}
      </ScrollView>
    </View>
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
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 34,
  },
  mb14: {
    marginBottom: 14,
  },
  mt10: {
    marginTop: 10,
  },
  mt12: {
    marginTop: 12,
  },
  cardStack: {
    gap: 10,
    marginBottom: 16,
  },
  termCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    padding: 14,
  },
  termTitle: {
    fontSize: 13.5,
    fontWeight: "800",
    color: colors.ink,
    marginBottom: 4,
  },
  termBody: {
    fontSize: 12.5,
    color: colors.slate600,
    lineHeight: 18,
  },
  consentRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginTop: 14,
    marginBottom: 18,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.8,
    borderColor: colors.slate200,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  checkboxActive: {
    backgroundColor: colors.coralDark,
    borderColor: colors.coralDark,
  },
  consentText: {
    flex: 1,
    fontSize: 12.5,
    color: colors.slate700,
    lineHeight: 18,
  },
  sampleWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 8,
  },
  sampleChip: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.slate200,
    backgroundColor: colors.soft,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  sampleChipText: {
    fontSize: 11.5,
    color: colors.slate700,
    fontWeight: "600",
  },
  twoCols: {
    flexDirection: "row",
    gap: 10,
  },
  halfCol: {
    flex: 1,
  },
  propertyPin: {
    marginLeft: -16,
    marginTop: -16,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.coralDark,
    borderWidth: 2.5,
    borderColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  uniPickChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.slate200,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  uniPickChipActive: {
    borderColor: colors.coralDark,
    backgroundColor: colors.coralBadgeBg,
  },
  uniPickText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.slate600,
  },
  uniPickTextActive: {
    color: colors.coralDark,
    fontWeight: "700",
  },
  textArea: {
    minHeight: 76,
    textAlignVertical: "top",
  },
  photoActionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 10,
  },
  photoStrip: {
    flexDirection: "row",
  },
  photoThumbCard: {
    marginRight: 10,
    width: 148,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.slate200,
    backgroundColor: colors.white,
    overflow: "hidden",
  },
  photoThumb: {
    width: 148,
    height: 92,
  },
  coverBadge: {
    position: "absolute",
    top: 6,
    left: 6,
    borderRadius: 999,
    backgroundColor: colors.coralDark,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  coverBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: colors.white,
  },
  photoControls: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 4,
    paddingVertical: 4,
    backgroundColor: colors.soft,
  },
  photoMoveGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  photoCtrlBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
  },
  photoDeleteBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    borderLeftWidth: 1,
    borderLeftColor: colors.line,
  },
  photoCtrlText: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.slate700,
  },
  photoEmptyBox: {
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.slate200,
    backgroundColor: colors.soft,
    padding: 18,
    alignItems: "center",
    gap: 6,
  },
  photoEmptyText: {
    fontSize: 12,
    color: colors.slate500,
    textAlign: "center",
    lineHeight: 17,
  },
  previewCard: {
    marginTop: 4,
    marginBottom: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#d9eae6",
    backgroundColor: "#f6faf9",
    padding: 14,
  },
  previewEyebrow: {
    fontSize: 10.5,
    fontWeight: "800",
    color: colors.mintDark,
    letterSpacing: 0.6,
  },
  previewTitle: {
    marginTop: 4,
    fontSize: 15,
    fontWeight: "800",
    color: colors.ink,
  },
  previewPrice: {
    marginTop: 2,
    fontSize: 14.5,
    fontWeight: "800",
    color: colors.coralDeep,
  },
  previewMeta: {
    marginTop: 3,
    fontSize: 12,
    color: colors.slate600,
  },
  serviceList: {
    gap: 12,
    marginBottom: 18,
  },
  serviceConfigCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    padding: 14,
  },
  serviceHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  serviceName: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.ink,
  },
  removeServiceBtn: {
    minHeight: 44,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  removeServiceText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.coralDark,
  },
  loadingBox: {
    paddingVertical: 28,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.slate600,
  },
  unitPreviewVisualCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    overflow: "hidden",
    marginBottom: 18,
  },
  unitPreviewImage: {
    width: "100%",
    height: 184,
    backgroundColor: colors.soft,
  },
  unitPreviewBody: {
    padding: 16,
  },
  successCard: {
    marginTop: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.soft,
    padding: 22,
    alignItems: "center",
    gap: 10,
  },
  successTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: colors.ink,
    textAlign: "center",
  },
  successBody: {
    fontSize: 13,
    color: colors.slate600,
    textAlign: "center",
    lineHeight: 19,
  },
  successButtons: {
    width: "100%",
    gap: 10,
    marginTop: 6,
  },
  selectedFileText: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: "700",
    color: colors.mintDark,
  },
  mlCountdownCard: {
    marginBottom: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.gold,
    backgroundColor: colors.soft,
    padding: 14,
    gap: 6,
  },
  mlCountdownHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  mlCountdownTitle: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: "800",
    color: colors.ink,
  },
  mlCountdownBody: {
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.slate600,
  },
  mlCountdownTimer: {
    fontWeight: "800",
    color: colors.coralDark,
  },
  pickerModalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "flex-end",
    padding: 16,
  },
  pickerModalSheet: {
    borderRadius: 22,
    backgroundColor: colors.white,
    padding: 18,
    gap: 10,
  },
  pickerModalTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
  },
  pickerModalSubtitle: {
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.slate600,
  },
  pickerModalActions: {
    gap: 8,
    marginTop: 4,
  },
});

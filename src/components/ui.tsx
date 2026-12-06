import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ActivityIndicator,
  Animated,
  Image,
  type LayoutChangeEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import Svg, { Circle, G, Path, Rect, Text as SvgText } from "react-native-svg";
import { colors } from "../theme/tokens";
import {
  calculateDistanceKm,
  DEFAULT_CAMPUS_TILE_ZOOM,
  DEFAULT_UTTT_COORD,
  DEFAULT_VIEWPORT_HEIGHT,
  DEFAULT_VIEWPORT_WIDTH,
  getCenteredTileGridLayout,
  latLngToTileXY,
  projectLatLngToMap,
  unprojectViewportTapToLatLng,
} from "../utils/geoMap";
import logoWide from "../assets/unihome-logo-wide.png";

export { latLngToTileXY };

export type Role = "student" | "landlord" | "pending" | "admin";

export type IconName =
  | "home"
  | "search"
  | "wallet"
  | "chat"
  | "user"
  | "building"
  | "tools"
  | "bell"
  | "chevron"
  | "chevRight"
  | "map"
  | "bus"
  | "wifi"
  | "store"
  | "check"
  | "lock"
  | "file"
  | "shield"
  | "plus"
  | "users"
  | "clock"
  | "alert"
  | "calendar"
  | "arrow"
  | "camera"
  | "key"
  | "pin"
  | "list"
  | "x"
  | "face"
  | "sliders"
  | "graduation"
  | "school"
  | "eye"
  | "eyeOff"
  | "arrowRight"
  | "logout"
  | "heart"
  | "mail"
  | "verified"
  | "trash"
  | "compass"
  | "flag"
  | "help"
  | "phone"
  | "sparkles";

/**
 * Componente Icon portado desde Figma/src/ui.tsx a react-native-svg
 */
export function Icon({
  name,
  size = 20,
  color = colors.ink,
  filled = false,
}: {
  name: IconName;
  size?: number;
  color?: string;
  filled?: boolean;
}) {
  const strokeProps = {
    stroke: color,
    strokeWidth: 1.9,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    fill: "none" as const,
  };

  const renderPaths = (): ReactNode => {
    switch (name) {
      case "home":
        return (
          <>
            <Path d="m3 10 9-7 9 7" {...strokeProps} />
            <Path d="M5 9v11h14V9M9 20v-6h6v6" {...strokeProps} />
          </>
        );
      case "search":
        return (
          <>
            <Circle cx="11" cy="11" r="7" {...strokeProps} />
            <Path d="m20 20-4-4" {...strokeProps} />
          </>
        );
      case "wallet":
        return (
          <>
            <Rect x="3" y="5" width="18" height="15" rx="3" {...strokeProps} />
            <Path d="M16 13h5M3 9h18" {...strokeProps} />
          </>
        );
      case "chat":
        return (
          <>
            <Path
              d="M20 15a4 4 0 0 1-4 4H8l-5 2 1.5-4A7 7 0 0 1 3 13V8a4 4 0 0 1 4-4h9a4 4 0 0 1 4 4Z"
              {...strokeProps}
            />
            <Path d="M8 11h.01M12 11h.01M16 11h.01" {...strokeProps} />
          </>
        );
      case "user":
        return (
          <>
            <Circle cx="12" cy="8" r="4" {...strokeProps} />
            <Path d="M4 21a8 8 0 0 1 16 0" {...strokeProps} />
          </>
        );
      case "building":
        return (
          <Path
            d="M4 21V5l8-3 8 3v16M9 21v-4h6v4M8 8h1M15 8h1M8 12h1M15 12h1"
            {...strokeProps}
          />
        );
      case "tools":
        return (
          <Path
            d="m14.7 6.3 3-3a4 4 0 0 1-5 5L5 16l-1 4 4-1 7.7-7.7a4 4 0 0 1 5-5l-3 3Z"
            {...strokeProps}
          />
        );
      case "bell":
        return (
          <Path
            d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"
            {...strokeProps}
          />
        );
      case "chevron":
      case "chevRight":
        return <Path d="m9 18 6-6-6-6" {...strokeProps} />;
      case "map":
        return (
          <>
            <Path d="m9 18-6 3V6l6-3 6 3 6-3v15l-6 3Z" {...strokeProps} />
            <Path d="M9 3v15M15 6v15" {...strokeProps} />
          </>
        );
      case "bus":
        return (
          <>
            <Rect x="5" y="3" width="14" height="16" rx="3" {...strokeProps} />
            <Path
              d="M5 10h14M8 15h.01M16 15h.01M8 19l-1 2M16 19l1 2"
              {...strokeProps}
            />
          </>
        );
      case "wifi":
        return (
          <>
            <Path
              d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0"
              {...strokeProps}
            />
            <Circle cx="12" cy="19" r="1" {...strokeProps} />
          </>
        );
      case "store":
        return (
          <>
            <Path d="M4 10v10h16V10M3 10l2-6h14l2 6" {...strokeProps} />
            <Path
              d="M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M9 20v-5h6v5"
              {...strokeProps}
            />
          </>
        );
      case "check":
      case "verified":
        return <Path d="m5 12 4 4L19 6" {...strokeProps} />;
      case "lock":
        return (
          <>
            <Rect x="5" y="10" width="14" height="11" rx="3" {...strokeProps} />
            <Path d="M8 10V7a4 4 0 0 1 8 0v3" {...strokeProps} />
          </>
        );
      case "file":
        return (
          <>
            <Path d="M6 2h8l4 4v16H6Z" {...strokeProps} />
            <Path d="M14 2v5h5M9 13h6M9 17h4" {...strokeProps} />
          </>
        );
      case "shield":
        return (
          <>
            <Path
              d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11"
              {...strokeProps}
            />
            <Path d="m9 12 2 2 4-5" {...strokeProps} />
          </>
        );
      case "plus":
        return <Path d="M12 5v14M5 12h14" {...strokeProps} />;
      case "users":
        return (
          <>
            <Path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" {...strokeProps} />
            <Circle cx="9" cy="7" r="4" {...strokeProps} />
            <Path
              d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"
              {...strokeProps}
            />
          </>
        );
      case "clock":
        return (
          <>
            <Circle cx="12" cy="12" r="9" {...strokeProps} />
            <Path d="M12 7v5l3 2" {...strokeProps} />
          </>
        );
      case "alert":
        return (
          <>
            <Path
              d="M10.3 3.8 2.4 18a2 2 0 0 0 1.8 3h15.6a2 2 0 0 0 1.8-3L13.7 3.8a2 2 0 0 0-3.4 0"
              {...strokeProps}
            />
            <Path d="M12 9v4M12 17h.01" {...strokeProps} />
          </>
        );
      case "calendar":
        return (
          <>
            <Rect x="3" y="5" width="18" height="16" rx="3" {...strokeProps} />
            <Path d="M16 3v4M8 3v4M3 10h18" {...strokeProps} />
          </>
        );
      case "arrow":
        return <Path d="M19 12H5M11 18l-6-6 6-6" {...strokeProps} />;
      case "camera":
        return (
          <>
            <Path d="M4 8h3l2-3h6l2 3h3v12H4Z" {...strokeProps} />
            <Circle cx="12" cy="13" r="3.5" {...strokeProps} />
          </>
        );
      case "key":
        return (
          <>
            <Circle cx="8" cy="15" r="4" {...strokeProps} />
            <Path d="m11 12 9-9M16 7l3 3M14 9l2 2" {...strokeProps} />
          </>
        );
      case "pin":
        return (
          <>
            <Path
              d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12"
              {...strokeProps}
            />
            <Circle cx="12" cy="10" r="2.5" {...strokeProps} />
          </>
        );
      case "list":
        return (
          <Path
            d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"
            {...strokeProps}
          />
        );
      case "x":
        return <Path d="M6 6l12 12M18 6 6 18" {...strokeProps} />;
      case "face":
        return (
          <>
            <Path
              d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"
              {...strokeProps}
            />
            <Path
              d="M9 10v1M15 10v1M9.5 15a3.5 3.5 0 0 0 5 0"
              {...strokeProps}
            />
          </>
        );
      case "sliders":
        return (
          <>
            <Path d="M4 7h9M17 7h3M4 17h3M11 17h9" {...strokeProps} />
            <Circle cx="15" cy="7" r="2" {...strokeProps} />
            <Circle cx="9" cy="17" r="2" {...strokeProps} />
          </>
        );
      case "graduation":
      case "school":
        return (
          <>
            <Path d="m2 9 10-5 10 5-10 5Z" {...strokeProps} />
            <Path
              d="M6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5M22 9v6"
              {...strokeProps}
            />
          </>
        );
      case "eye":
        return (
          <>
            <Path
              d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12"
              {...strokeProps}
            />
            <Circle cx="12" cy="12" r="3" {...strokeProps} />
          </>
        );
      case "eyeOff":
        return (
          <>
            <Path d="m3 3 18 18" {...strokeProps} />
            <Path
              d="M10.6 5.2A9.8 9.8 0 0 1 12 5c6.4 0 10 7 10 7a15.8 15.8 0 0 1-2.1 3.1M6.6 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7a9.8 9.8 0 0 0 4.1-.9M9.9 9.9a3 3 0 0 0 4.2 4.2"
              {...strokeProps}
            />
          </>
        );
      case "arrowRight":
        return <Path d="M5 12h14M13 6l6 6-6 6" {...strokeProps} />;
      case "logout":
        return (
          <>
            <Path d="M10 17l5-5-5-5M15 12H3" {...strokeProps} />
            <Path
              d="M14 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5"
              {...strokeProps}
            />
          </>
        );
      case "heart":
        return (
          <Path
            d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"
            {...strokeProps}
            fill={filled ? color : "none"}
          />
        );
      case "flag":
        return (
          <>
            <Path d="M5 21V4" {...strokeProps} />
            <Path d="M5 4h12l-2 4 2 4H5" {...strokeProps} />
          </>
        );
      case "help":
        return (
          <>
            <Circle cx="12" cy="12" r="9" {...strokeProps} />
            <Path d="M9.5 9a2.5 2.5 0 0 1 5 0c0 1.5-2.5 2-2.5 3.5" {...strokeProps} />
            <Path d="M12 16.5h.01" {...strokeProps} />
          </>
        );
      case "phone":
        return (
          <Path
            d="M22 16.9v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 3.1 5.2 2 2 0 0 1 5.1 3h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L9 11a16 16 0 0 0 4 4l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7A2 2 0 0 1 22 16.9Z"
            {...strokeProps}
          />
        );
      case "sparkles":
        return (
          <>
            <Path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6L12 3Z" {...strokeProps} />
            <Path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" {...strokeProps} />
          </>
        );
      case "mail":
        return (
          <>
            <Rect x="3" y="5" width="18" height="14" rx="2" {...strokeProps} />
            <Path d="m3 7 9 6 9-6" {...strokeProps} />
          </>
        );
      case "trash":
        return (
          <>
            <Path d="M3 6h18M8 6V4h8v2M6 6v14a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V6" {...strokeProps} />
            <Path d="M10 11v6M14 11v6" {...strokeProps} />
          </>
        );
      case "compass":
        return (
          <>
            <Circle cx="12" cy="12" r="9" {...strokeProps} />
            <Path d="m15 9-2 6-6 2 2-6 6-2Z" {...strokeProps} />
          </>
        );
    }
  };

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden>
      {renderPaths()}
    </Svg>
  );
}

/**
 * Botón principal y secundario fiel a `Button` en Figma/src/App.tsx
 */
export function Button({
  children,
  onPress,
  variant = "primary",
  size = "lg",
  full = true,
  loading = false,
  icon,
  secondary = false,
  disabled = false,
  style,
  textStyle: customTextStyle,
}: {
  children: ReactNode;
  onPress?: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  full?: boolean;
  loading?: boolean;
  icon?: ReactNode;
  secondary?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}) {
  const effectiveVariant = secondary ? "secondary" : variant;
  const isDisabled = disabled || loading;

  const variantStyle =
    effectiveVariant === "secondary"
      ? styles.buttonSecondary
      : effectiveVariant === "ghost"
        ? styles.buttonGhost
        : effectiveVariant === "danger"
          ? styles.buttonDanger
          : styles.buttonPrimary;

  const textStyle =
    effectiveVariant === "secondary" || effectiveVariant === "ghost"
      ? styles.buttonTextSecondary
      : styles.buttonTextPrimary;

  const sizeStyle =
    size === "sm"
      ? { minHeight: 36, paddingVertical: 8, paddingHorizontal: 12 }
      : size === "md"
        ? { minHeight: 42, paddingVertical: 10, paddingHorizontal: 14 }
        : styles.buttonBase;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled }}
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.buttonBase,
        sizeStyle,
        !full ? { width: "auto", alignSelf: "flex-start" } : null,
        variantStyle,
        isDisabled && styles.buttonDisabled,
        pressed && !isDisabled && styles.buttonPressed,
        style,
      ]}
    >
      <View style={styles.buttonContent}>
        {loading ? (
          <ActivityIndicator
            size="small"
            color={
              effectiveVariant === "secondary" || effectiveVariant === "ghost"
                ? colors.ink
                : colors.white
            }
          />
        ) : null}
        {typeof children === "string" ? (
          <Text style={[styles.buttonText, textStyle, customTextStyle]}>
            {children}
          </Text>
        ) : (
          children
        )}
        {!loading && icon ? icon : null}
      </View>
    </Pressable>
  );
}

/**
 * Campo con etiqueta fiel a `Field` en Figma/src/App.tsx
 */
export function Field({
  label,
  hint,
  error,
  errorText,
  children,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  errorText?: string | null;
  children: ReactNode;
}) {
  const msg = error ?? errorText;
  return (
    <View style={styles.fieldContainer}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.fieldInputWrap}>{children}</View>
      {hint && !msg ? <Text style={styles.fieldHint}>{hint}</Text> : null}
      {msg ? (
        <Text accessibilityRole="alert" style={styles.fieldError}>
          {msg}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * Etiqueta `Tag` fiel a Figma/src/App.tsx
 */
export function Tag({
  children,
  tone = "mint",
  icon,
}: {
  children: ReactNode;
  tone?: "mint" | "gold" | "coral" | "slate";
  icon?: ReactNode;
}) {
  const bg =
    tone === "mint"
      ? colors.mintSoft
      : tone === "gold"
        ? colors.goldSoft
        : tone === "coral"
          ? colors.coralSoft
          : colors.slate100;
  const fg =
    tone === "mint"
      ? colors.mintDark
      : tone === "gold"
        ? colors.goldDark
        : tone === "coral"
          ? "#a83830"
          : colors.slate700;

  return (
    <View style={[styles.tag, { backgroundColor: bg, gap: 4 }]}>
      {icon}
      <Text style={[styles.tagText, { color: fg }]}>{children}</Text>
    </View>
  );
}

/**
 * Recuadro informativo `Note` fiel a Figma/src/App.tsx
 */
export function Note({
  children,
  title,
  tone = "slate",
}: {
  children: ReactNode;
  title?: string;
  tone?: "slate" | "mint" | "gold" | "coral" | "danger";
}) {
  const bg =
    tone === "mint"
      ? colors.mintSoft
      : tone === "gold"
        ? colors.goldSoft
        : tone === "coral" || tone === "danger"
          ? colors.coralSoft
          : colors.slate100;
  const fg =
    tone === "mint"
      ? colors.mintDark
      : tone === "gold"
        ? colors.goldDark
        : tone === "coral" || tone === "danger"
          ? colors.coralDeep
          : colors.slate600;

  return (
    <View style={[styles.note, { backgroundColor: bg }]}>
      <View style={styles.noteIcon}>
        <Icon
          name={
            tone === "gold" || tone === "coral" || tone === "danger"
              ? "alert"
              : "shield"
          }
          size={15}
          color={fg}
        />
      </View>
      <View style={{ flex: 1 }}>
        {title ? (
          <Text style={[styles.noteTitle, { color: fg }]}>{title}</Text>
        ) : null}
        <Text style={[styles.noteText, { color: fg }]}>{children}</Text>
      </View>
    </View>
  );
}

/**
 * Fila de acción `Row` fiel a Figma/src/App.tsx
 */
export function Row({
  icon,
  title,
  subtitle,
  sub,
  danger = false,
  onPress,
  end,
}: {
  icon: IconName;
  title: string;
  subtitle?: string;
  sub?: string;
  danger?: boolean;
  onPress?: () => void;
  end?: ReactNode;
}) {
  const secondaryText = subtitle ?? sub;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        pressed && onPress ? { backgroundColor: colors.slate50 } : null,
      ]}
    >
      <View
        style={[
          styles.rowIconBox,
          danger ? { backgroundColor: colors.coralSoft } : null,
        ]}
      >
        <Icon
          name={icon}
          size={20}
          color={danger ? colors.danger : colors.mintIcon}
        />
      </View>
      <View style={styles.rowBody}>
        <Text
          style={[
            styles.rowTitle,
            danger ? { color: colors.danger } : null,
          ]}
        >
          {title}
        </Text>
        {secondaryText ? (
          <Text style={styles.rowSubtitle}>{secondaryText}</Text>
        ) : null}
      </View>
      {end ?? (onPress ? <Icon name="chevron" size={17} color={colors.slate500} /> : null)}
    </Pressable>
  );
}

/**
 * Encabezado de página `PageHeader` fiel a Figma/src/App.tsx (incluye barra superior con logo UNIHOME)
 */
export function PageHeader({
  title,
  subtitle,
  onBack,
  showBrandBar = true,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  showBrandBar?: boolean;
}) {
  return (
    <View>
      {showBrandBar ? (
        <View style={styles.brandTopBar}>
          <Image
            source={logoWide}
            style={styles.brandTopLogo}
            resizeMode="contain"
          />
        </View>
      ) : null}
      <View style={styles.pageHeader}>
        <View style={styles.pageHeaderLeft}>
          {onBack ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Volver"
              onPress={onBack}
              style={styles.backBtn}
            >
              <Icon name="arrow" size={18} color={colors.ink} />
            </Pressable>
          ) : null}
          <View style={{ flex: 1 }}>
            <Text style={styles.pageTitle}>{title}</Text>
            {subtitle ? <Text style={styles.pageSubtitle}>{subtitle}</Text> : null}
          </View>
        </View>
      </View>
    </View>
  );
}

export function inputStyle(hasError?: boolean): TextStyle {
  return {
    width: "100%",
    borderRadius: 12,
    borderWidth: hasError ? 1.5 : 1,
    borderColor: hasError ? colors.coralDeep : colors.slate200,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 13.5,
    color: colors.ink,
  };
}

/**
 * Selector de chips `Choice` fiel a Figma/src/App.tsx (líneas 457-489)
 */
export function Choice({
  options,
  value,
  onChange,
  help,
}: {
  options: string[];
  value: string;
  onChange: (option: string) => void;
  help?: string;
}) {
  return (
    <View style={styles.choiceContainer}>
      <View style={styles.choiceWrap}>
        {options.map((option) => {
          const active = value === option;
          return (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => onChange(option)}
              style={[
                styles.choiceBtn,
                active ? styles.choiceBtnActive : styles.choiceBtnInactive,
              ]}
            >
              <Text
                style={[
                  styles.choiceText,
                  active ? styles.choiceTextActive : styles.choiceTextInactive,
                ]}
              >
                {option}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {help ? <Text style={styles.choiceHelp}>{help}</Text> : null}
    </View>
  );
}

export interface MapUniversityMarker {
  id: string;
  siglas: string;
  nombre: string;
  latitud: number;
  longitud: number;
  selected?: boolean;
}

export interface CampusMapTapEvent {
  latitud: number;
  longitud: number;
  leftPercent: number;
  topPercent: number;
  kmFromCampus: number;
}

interface CampusMapProjectionContextValue {
  centerLat: number;
  centerLng: number;
  viewportWidth: number;
  viewportHeight: number;
  tileZoom: number;
}

const CampusMapProjectionContext = createContext<CampusMapProjectionContextValue>({
  centerLat: DEFAULT_UTTT_COORD.latitud,
  centerLng: DEFAULT_UTTT_COORD.longitud,
  viewportWidth: DEFAULT_VIEWPORT_WIDTH,
  viewportHeight: DEFAULT_VIEWPORT_HEIGHT,
  tileZoom: DEFAULT_CAMPUS_TILE_ZOOM,
});

/**
 * Posiciona cualquier elemento hijo en su coordenada geográfica real (Web Mercator)
 * dentro de `CampusMap`, sin usar posiciones fijas ni inventadas.
 */
export function CampusMapGeoPin({
  latitud,
  longitud,
  style,
  children,
}: {
  latitud: number;
  longitud: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const ctx = useContext(CampusMapProjectionContext);
  const projected = projectLatLngToMap(
    { latitud, longitud },
    { latitud: ctx.centerLat, longitud: ctx.centerLng },
    {
      viewportWidth: ctx.viewportWidth,
      viewportHeight: ctx.viewportHeight,
      tileZoom: ctx.tileZoom,
    }
  );
  if (!projected.isWithinTileGrid) {
    return null;
  }
  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.geoPinAnchor,
        {
          left: `${projected.leftPercent}%`,
          top: `${projected.topPercent}%`,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/**
 * Mapa cartográfico interactivo del campus con mosaicos reales de calles (Esri World Street Map),
 * proyección Web Mercator exacta con ajuste sub-píxel, pellizcar con dos dedos (Pinch-to-Zoom),
 * arrastrar (pan), controles (+ / -) y marcadores geográficos reales de universidades y alojamientos.
 */
export function CampusMap({
  university,
  onSelectCampus,
  onMapInteract,
  universityMarkers = [],
  onSelectUniversityMarker,
  centerCoord,
  tileZoom = DEFAULT_CAMPUS_TILE_ZOOM,
  onTapCoordinate,
  height = 280,
  children,
}: {
  university: string;
  onSelectCampus?: () => void;
  onMapInteract?: () => void;
  universityMarkers?: MapUniversityMarker[];
  onSelectUniversityMarker?: (marker: MapUniversityMarker) => void;
  centerCoord?: { latitud: number; longitud: number };
  tileZoom?: number;
  onTapCoordinate?: (event: CampusMapTapEvent) => void;
  height?: number;
  children?: ReactNode;
}) {
  const shortUni = university.split(" · ")[0] || university;
  const effectiveLat = centerCoord?.latitud ?? DEFAULT_UTTT_COORD.latitud;
  const effectiveLng = centerCoord?.longitud ?? DEFAULT_UTTT_COORD.longitud;
  const campusKey = `${university}|${effectiveLat}|${effectiveLng}`;
  const [zoomState, setZoomState] = useState({ key: campusKey, value: 1 });
  const zoom = zoomState.key === campusKey ? zoomState.value : 1;
  const [viewportSize, setViewportSize] = useState({
    width: DEFAULT_VIEWPORT_WIDTH,
    height,
  });
  const [pan] = useState(() => new Animated.ValueXY({ x: 0, y: 0 }));
  const [scaleAnim] = useState(() => new Animated.Value(1));
  const lastOffset = useRef({ x: 0, y: 0 });
  const dragStart = useRef({ x: 0, y: 0 });
  const localTapStart = useRef({ x: 0, y: 0 });
  const movedDuringTouch = useRef(false);
  const zoomRef = useRef(1);
  const pinchStartDist = useRef(0);
  const pinchStartZoom = useRef(1);
  const isPinching = useRef(false);

  const tileLayout = useMemo(
    () =>
      getCenteredTileGridLayout(
        { latitud: effectiveLat, longitud: effectiveLng },
        tileZoom
      ),
    [effectiveLat, effectiveLng, tileZoom]
  );
  const tileOffsets = [-1, 0, 1];

  const handleRootLayout = (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    if (w > 0 && h > 0) {
      setViewportSize((prev) =>
        Math.abs(prev.width - w) < 0.5 && Math.abs(prev.height - h) < 0.5
          ? prev
          : { width: w, height: h }
      );
    }
  };

  const animateToCenter = (nextZoom = 1.15) => {
    lastOffset.current = { x: 0, y: 0 };
    zoomRef.current = nextZoom;
    setZoomState({ key: campusKey, value: nextZoom });
    Animated.parallel([
      Animated.spring(pan, {
        toValue: { x: 0, y: 0 },
        useNativeDriver: true,
        friction: 7,
      }),
      Animated.spring(scaleAnim, {
        toValue: nextZoom,
        useNativeDriver: true,
        friction: 7,
      }),
    ]).start();
  };

  useEffect(() => {
    lastOffset.current = { x: 0, y: 0 };
    zoomRef.current = 1;
    Animated.parallel([
      Animated.spring(pan, {
        toValue: { x: 0, y: 0 },
        useNativeDriver: true,
        friction: 7,
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        useNativeDriver: true,
        friction: 7,
      }),
    ]).start();
  }, [university, effectiveLat, effectiveLng, pan, scaleAnim]);

  const changeZoom = (delta: number) => {
    onMapInteract?.();
    setZoomState((prev) => {
      const base = prev.key === campusKey ? prev.value : 1;
      const next = Number(Math.max(0.65, Math.min(2.6, base + delta)).toFixed(2));
      zoomRef.current = next;
      Animated.spring(scaleAnim, {
        toValue: next,
        useNativeDriver: true,
        friction: 7,
      }).start();
      return { key: campusKey, value: next };
    });
  };

  const getTouchDistance = (
    touches: readonly { pageX: number; pageY: number }[]
  ): number => {
    if (touches.length < 2) return 0;
    const dx = touches[1].pageX - touches[0].pageX;
    const dy = touches[1].pageY - touches[0].pageY;
    return Math.hypot(dx, dy);
  };

  const handleTouchStart = (
    pageX: number,
    pageY: number,
    locationX: number,
    locationY: number,
    touches?: readonly { pageX: number; pageY: number }[]
  ) => {
    onMapInteract?.();
    if (touches && touches.length >= 2) {
      isPinching.current = true;
      movedDuringTouch.current = true;
      pinchStartDist.current = Math.max(10, getTouchDistance(touches));
      pinchStartZoom.current = zoomRef.current;
      return;
    }
    isPinching.current = false;
    movedDuringTouch.current = false;
    dragStart.current = { x: pageX, y: pageY };
    localTapStart.current = { x: locationX, y: locationY };
  };

  const handleTouchMove = (
    pageX: number,
    pageY: number,
    touches?: readonly { pageX: number; pageY: number }[]
  ) => {
    if (touches && touches.length >= 2) {
      const dist = getTouchDistance(touches);
      if (pinchStartDist.current <= 0) {
        pinchStartDist.current = Math.max(10, dist);
        pinchStartZoom.current = zoomRef.current;
      }
      const ratio = dist / pinchStartDist.current;
      const nextZoom = Number(
        Math.max(0.65, Math.min(2.6, pinchStartZoom.current * ratio)).toFixed(2)
      );
      isPinching.current = true;
      movedDuringTouch.current = true;
      zoomRef.current = nextZoom;
      scaleAnim.setValue(nextZoom);
      setZoomState({ key: campusKey, value: nextZoom });
      return;
    }

    if (isPinching.current) {
      return;
    }

    const dx = pageX - dragStart.current.x;
    const dy = pageY - dragStart.current.y;
    if (Math.abs(dx) < 5 && Math.abs(dy) < 5) {
      return;
    }
    movedDuringTouch.current = true;
    const clampedX = Math.max(-220, Math.min(220, lastOffset.current.x + dx));
    const clampedY = Math.max(-180, Math.min(180, lastOffset.current.y + dy));
    pan.setValue({ x: clampedX, y: clampedY });
  };

  const handleTouchEnd = (
    pageX: number,
    pageY: number,
    touches?: readonly { pageX: number; pageY: number }[]
  ) => {
    if (touches && touches.length > 0) {
      return;
    }
    if (isPinching.current) {
      isPinching.current = false;
      pinchStartDist.current = 0;
      return;
    }
    const dx = pageX - dragStart.current.x;
    const dy = pageY - dragStart.current.y;
    if (!movedDuringTouch.current && Math.abs(dx) < 6 && Math.abs(dy) < 6) {
      if (onTapCoordinate) {
        const unprojected = unprojectViewportTapToLatLng(
          localTapStart.current.x,
          localTapStart.current.y,
          { latitud: effectiveLat, longitud: effectiveLng },
          {
            viewportWidth: viewportSize.width,
            viewportHeight: viewportSize.height,
            tileZoom,
            viewZoom: zoomRef.current,
            panX: lastOffset.current.x,
            panY: lastOffset.current.y,
          }
        );
        const kmFromCampus = calculateDistanceKm(
          effectiveLat,
          effectiveLng,
          unprojected.coord.latitud,
          unprojected.coord.longitud
        );
        onTapCoordinate({
          latitud: unprojected.coord.latitud,
          longitud: unprojected.coord.longitud,
          leftPercent: unprojected.leftPercent,
          topPercent: unprojected.topPercent,
          kmFromCampus,
        });
      }
      return;
    }
    lastOffset.current = {
      x: Math.max(-220, Math.min(220, lastOffset.current.x + dx)),
      y: Math.max(-180, Math.min(180, lastOffset.current.y + dy)),
    };
  };

  const blockPositions = [
    [0, 0],
    [85, 0],
    [170, 0],
    [255, 0],
    [0, 70],
    [85, 70],
    [170, 70],
    [255, 70],
    [0, 140],
    [85, 140],
    [170, 140],
    [255, 140],
    [0, 210],
    [85, 210],
    [170, 210],
    [255, 210],
  ];

  const projectedUniversities = useMemo(() => {
    return universityMarkers
      .filter((u) => !u.selected)
      .map((uni) => {
        const projected = projectLatLngToMap(
          { latitud: uni.latitud, longitud: uni.longitud },
          { latitud: effectiveLat, longitud: effectiveLng },
          {
            viewportWidth: viewportSize.width,
            viewportHeight: viewportSize.height,
            tileZoom,
          }
        );
        const distanceKm = calculateDistanceKm(
          effectiveLat,
          effectiveLng,
          uni.latitud,
          uni.longitud
        );
        return {
          uni,
          projected,
          distanceKm,
        };
      })
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [
    effectiveLat,
    effectiveLng,
    tileZoom,
    universityMarkers,
    viewportSize.height,
    viewportSize.width,
  ]);

  const inGridUniversities = projectedUniversities.filter(
    (item) => item.projected.isWithinTileGrid
  );
  const offGridUniversities = projectedUniversities.filter(
    (item) => !item.projected.isWithinTileGrid
  );

  const projectionCtxValue = useMemo<CampusMapProjectionContextValue>(
    () => ({
      centerLat: effectiveLat,
      centerLng: effectiveLng,
      viewportWidth: viewportSize.width,
      viewportHeight: viewportSize.height,
      tileZoom,
    }),
    [effectiveLat, effectiveLng, tileZoom, viewportSize.height, viewportSize.width]
  );

  return (
    <CampusMapProjectionContext.Provider value={projectionCtxValue}>
      <View
        style={[styles.campusMapRoot, { height }]}
        onLayout={handleRootLayout}
        onTouchStart={(e) =>
          handleTouchStart(
            e.nativeEvent.pageX,
            e.nativeEvent.pageY,
            e.nativeEvent.locationX,
            e.nativeEvent.locationY,
            e.nativeEvent.touches
          )
        }
        onTouchMove={(e) =>
          handleTouchMove(
            e.nativeEvent.pageX,
            e.nativeEvent.pageY,
            e.nativeEvent.touches
          )
        }
        onTouchEnd={(e) =>
          handleTouchEnd(
            e.nativeEvent.pageX,
            e.nativeEvent.pageY,
            e.nativeEvent.touches
          )
        }
      >
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              transform: [
                { translateX: pan.x },
                { translateY: pan.y },
                { scale: scaleAnim },
              ],
            },
          ]}
        >
          <Svg
            viewBox="0 0 340 280"
            preserveAspectRatio="xMidYMid slice"
            style={StyleSheet.absoluteFill}
            accessibilityLabel={`Mapa interactivo de ${university}`}
          >
            <Rect width="340" height="280" fill="#edf2eb" />
            <G>
              {blockPositions.map(([x, y]) => (
                <G key={`${x}-${y}`}>
                  <Rect x={x + 7} y={y + 7} width="70" height="54" rx="7" fill="#dfe7df" />
                  <Rect x={x + 11} y={y + 11} width="26" height="22" rx="3" fill="#e9ede7" />
                  <Rect x={x + 44} y={y + 11} width="27" height="42" rx="3" fill="#e9ede7" />
                </G>
              ))}
            </G>
            <Path d="M-15 235 355 54" stroke="#c9ddd6" strokeWidth="43" fill="none" />
            <Path d="M-15 235 355 54" stroke="#ffffff" strokeWidth="25" fill="none" />
            <Path d="M110 -10 160 290" stroke="#ffffff" strokeWidth="18" fill="none" />
            <Path d="M-5 82h350M-5 216h350" stroke="#ffffff" strokeWidth="12" fill="none" />
            <SvgText x="24" y="78" fill="#61746b" fontSize="9" fontWeight="600">
              {shortUni}
            </SvgText>
          </Svg>

          {/* Mosaicos cartográficos reales de calles (Esri World Street Map 3×3 con ajuste sub-píxel Web Mercator) */}
          <View
            pointerEvents="none"
            style={[
              styles.osmTileGridWrap,
              {
                marginLeft: tileLayout.gridMarginLeft,
                marginTop: tileLayout.gridMarginTop,
              },
            ]}
          >
            {tileOffsets.map((dy) => (
              <View key={`row-${dy}`} style={styles.osmTileRow}>
                {tileOffsets.map((dx) => {
                  const tx = tileLayout.centerTileX + dx;
                  const ty = tileLayout.centerTileY + dy;
                  return (
                    <Image
                      key={`tile-${tileLayout.tileZoom}-${tx}-${ty}`}
                      source={{
                        uri: `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${tileLayout.tileZoom}/${ty}/${tx}`,
                      }}
                      style={styles.osmTileImg}
                      resizeMode="cover"
                    />
                  );
                })}
              </View>
            ))}
          </View>

          {/* Pin principal de la Universidad activa en su coordenada geográfica exacta (50%, 50%) */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Campus ${shortUni}`}
            onPress={() => {
              onMapInteract?.();
              animateToCenter(1.2);
              onSelectCampus?.();
            }}
            style={styles.campusPinWrap}
          >
            <View style={styles.campusLabelPill}>
              <Text numberOfLines={1} style={styles.campusLabelText}>
                {shortUni}
              </Text>
            </View>
            <View style={styles.campusPinBadge}>
              <Icon name="graduation" size={20} color="#ffffff" />
            </View>
          </Pressable>

          {/* Universidades cercanas que caen dentro de la cuadrícula geográfica 3×3 */}
          {inGridUniversities.map(({ uni, projected }) => (
            <Pressable
              key={uni.id}
              accessibilityRole="button"
              accessibilityLabel={`Seleccionar campus ${uni.siglas}`}
              onPress={() => {
                onMapInteract?.();
                animateToCenter(1.15);
                onSelectUniversityMarker?.(uni);
              }}
              style={[
                styles.secondaryUniMarker,
                {
                  left: `${projected.leftPercent}%`,
                  top: `${projected.topPercent}%`,
                },
              ]}
            >
              <Icon name="school" size={12} color={colors.coralDark} />
              <Text numberOfLines={1} style={styles.secondaryUniMarkerText}>
                {uni.siglas}
              </Text>
            </Pressable>
          ))}

          {children}
        </Animated.View>

        {/* Selector discreto para campus fuera del área geográfica visible (con distancia real Haversine) */}
        {offGridUniversities.length > 0 && onSelectUniversityMarker ? (
          <View style={styles.offGridUniBar}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.offGridUniScroll}
            >
              {offGridUniversities.map(({ uni, distanceKm }) => (
                <Pressable
                  key={uni.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Cambiar a ${uni.siglas} a ${distanceKm.toFixed(1)} km`}
                  onPress={() => {
                    onMapInteract?.();
                    onSelectUniversityMarker(uni);
                  }}
                  style={styles.offGridUniChip}
                >
                  <Icon name="school" size={11} color={colors.coralDark} />
                  <Text numberOfLines={1} style={styles.offGridUniChipText}>
                    {uni.siglas} ·{" "}
                    {distanceKm >= 10
                      ? `${Math.round(distanceKm)} km`
                      : `${distanceKm.toFixed(1)} km`}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Controles flotantes de Zoom y Centrado tipo Google Maps */}
        <View style={styles.mapZoomControls}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Acercar mapa"
            onPress={() => changeZoom(0.25)}
            style={styles.mapZoomBtn}
          >
            <Text style={styles.mapZoomBtnText}>+</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Alejar mapa"
            onPress={() => changeZoom(-0.25)}
            style={styles.mapZoomBtn}
          >
            <Text style={styles.mapZoomBtnText}>−</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Centrar en universidad"
            onPress={() => {
              onMapInteract?.();
              animateToCenter(1);
            }}
            style={styles.mapZoomBtn}
          >
            <Icon name="compass" size={14} color={colors.ink} />
          </Pressable>
        </View>

        <View style={styles.mapInteractiveBadge}>
          <Text style={styles.mapInteractiveBadgeText}>
            Pellizca con 2 dedos o arrastra · {Math.round(zoom * 100)}%
          </Text>
        </View>
      </View>
    </CampusMapProjectionContext.Provider>
  );
}

const styles = StyleSheet.create({
  buttonBase: {
    minHeight: 48,
    width: "100%",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonPrimary: {
    backgroundColor: colors.coralDark,
  },
  buttonSecondary: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.slate200,
  },
  buttonGhost: {
    backgroundColor: "transparent",
  },
  buttonDanger: {
    backgroundColor: colors.danger,
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  buttonPressed: {
    transform: [{ scale: 0.98 }],
  },
  buttonContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  buttonText: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  buttonTextPrimary: {
    color: colors.white,
  },
  buttonTextSecondary: {
    color: colors.ink,
  },
  fieldContainer: {
    marginBottom: 12,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.slate700,
  },
  fieldInputWrap: {
    marginTop: 6,
  },
  fieldHint: {
    marginTop: 4,
    fontSize: 11.5,
    color: colors.slate500,
    lineHeight: 16,
  },
  fieldError: {
    marginTop: 4,
    fontSize: 12,
    color: colors.coralDeep,
    fontWeight: "600",
  },
  tag: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  tagText: {
    fontSize: 12,
    fontWeight: "600",
  },
  note: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderRadius: 12,
    padding: 12,
  },
  noteIcon: {
    marginTop: 2,
  },
  noteTitle: {
    fontSize: 12.5,
    fontWeight: "700",
    marginBottom: 2,
  },
  noteText: {
    fontSize: 12,
    lineHeight: 18,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    backgroundColor: colors.white,
    paddingVertical: 14,
  },
  rowIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.mintSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  rowBody: {
    flex: 1,
  },
  rowTitle: {
    fontSize: 13.5,
    fontWeight: "700",
    color: colors.ink,
  },
  rowSubtitle: {
    marginTop: 2,
    fontSize: 12,
    lineHeight: 17,
    color: colors.slate500,
  },
  brandTopBar: {
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.slate100,
    backgroundColor: colors.white,
  },
  brandTopLogo: {
    width: 132,
    height: 38,
  },
  pageHeader: {
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 6,
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  pageHeaderLeft: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    flex: 1,
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.slate200,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  pageTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: colors.ink,
    letterSpacing: -0.5,
    lineHeight: 29,
  },
  pageSubtitle: {
    marginTop: 3,
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.slate500,
  },
  choiceContainer: {
    marginTop: 4,
  },
  choiceWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  choiceBtn: {
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  choiceBtnActive: {
    borderColor: colors.coralDark,
    backgroundColor: colors.coralBadgeBg,
  },
  choiceBtnInactive: {
    borderColor: colors.slate200,
    backgroundColor: colors.white,
  },
  choiceText: {
    fontSize: 12,
    fontWeight: "600",
  },
  choiceTextActive: {
    color: colors.coralDark,
  },
  choiceTextInactive: {
    color: colors.slate600,
  },
  choiceHelp: {
    marginTop: 5,
    fontSize: 11.5,
    color: colors.slate500,
  },
  campusMapRoot: {
    position: "relative",
    width: "100%",
    overflow: "hidden",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#dce7e3",
    backgroundColor: "#edf2eb",
  },
  campusPinWrap: {
    position: "absolute",
    left: "50%",
    top: "50%",
    width: 150,
    alignItems: "center",
    transform: [{ translateX: -75 }, { translateY: -50 }],
  },
  geoPinAnchor: {
    position: "absolute",
  },
  campusLabelPill: {
    borderRadius: 10,
    backgroundColor: colors.white,
    paddingHorizontal: 10,
    paddingVertical: 5,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 4,
    elevation: 3,
    maxWidth: 150,
  },
  campusLabelText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: colors.ink,
  },
  campusPinBadge: {
    marginTop: 4,
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 3.5,
    borderColor: colors.white,
    backgroundColor: colors.coralDark,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
    elevation: 4,
  },
  secondaryUniMarker: {
    position: "absolute",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.coralDark,
    backgroundColor: colors.white,
    paddingHorizontal: 8,
    paddingVertical: 4,
    elevation: 3,
    maxWidth: 110,
    transform: [{ translateX: -40 }, { translateY: -14 }],
  },
  secondaryUniMarkerText: {
    fontSize: 10.5,
    fontWeight: "800",
    color: colors.coralDeep,
  },
  offGridUniBar: {
    position: "absolute",
    left: 10,
    right: 54,
    top: 10,
  },
  offGridUniScroll: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingRight: 4,
  },
  offGridUniChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: "rgba(255,255,255,0.94)",
    paddingHorizontal: 9,
    paddingVertical: 5,
    elevation: 2,
  },
  offGridUniChipText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: colors.ink,
  },
  mapZoomControls: {
    position: "absolute",
    right: 10,
    top: 10,
    gap: 6,
  },
  mapZoomBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: "rgba(255,255,255,0.94)",
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
  },
  mapZoomBtnText: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.ink,
  },
  mapInteractiveBadge: {
    position: "absolute",
    left: 10,
    bottom: 8,
    borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.88)",
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  mapInteractiveBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: colors.slate600,
  },
  osmTileGridWrap: {
    position: "absolute",
    left: "50%",
    top: "50%",
    width: 768,
    height: 768,
    marginLeft: -384,
    marginTop: -384,
    opacity: 0.92,
  },
  osmTileRow: {
    flexDirection: "row",
    width: 768,
    height: 256,
  },
  osmTileImg: {
    width: 256,
    height: 256,
  },
});

import React, { useEffect, useRef, useState } from "react";
import { Animated, Image, Pressable, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Icon } from "./ui";
import {
  getListingImageSource,
  initialsOf,
  kmText,
  type ListingItem,
  money,
  ratingOf,
} from "../data/listingsCatalog";
import { colors } from "../theme/tokens";

/**
 * Tarjeta de alojamiento `listingCard` fiel a Figma/src/App.tsx (líneas 1226-1296)
 */
export const ListingCard: React.FC<{
  item: ListingItem;
  isFavorite: boolean;
  onPress: () => void;
  onToggleFavorite: () => void;
}> = ({ item, isFavorite, onPress, onToggleFavorite }) => {
  const avgRating = ratingOf(item.reviews);
  const [heartScale] = useState(() => new Animated.Value(1));
  const prevFavRef = useRef(isFavorite);

  useEffect(() => {
    const becameFavorite = !prevFavRef.current && isFavorite;
    prevFavRef.current = isFavorite;
    if (!becameFavorite) return;
    const anim = Animated.sequence([
      Animated.timing(heartScale, {
        toValue: 1.24,
        duration: 120,
        useNativeDriver: false,
      }),
      Animated.spring(heartScale, {
        toValue: 1,
        friction: 5,
        tension: 180,
        useNativeDriver: false,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [heartScale, isFavorite]);

  return (
    <View style={styles.card}>
      <View style={styles.imageWrap}>
        <Pressable accessibilityRole="button" onPress={onPress}>
          <Image
            source={getListingImageSource(item.photo)}
            style={styles.photo}
            resizeMode="cover"
            accessibilityLabel={`Interior de ${item.name}`}
          />
        </Pressable>

        <View style={styles.distanceBadge}>
          <Text style={styles.distanceText}>
            {kmText(item.km)} de tu universidad · {item.distance}
          </Text>
        </View>

        <TouchableOpacity
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={
            isFavorite
              ? `Quitar ${item.name} de favoritos`
              : `Guardar ${item.name} en favoritos`
          }
          onPress={onToggleFavorite}
          style={styles.favBtn}
        >
          <Animated.View style={{ transform: [{ scale: heartScale }] }}>
            <Icon
              name="heart"
              size={20}
              color={isFavorite ? colors.coralDark : colors.slate700}
              filled={isFavorite}
            />
          </Animated.View>
        </TouchableOpacity>
      </View>

      <Pressable accessibilityRole="button" onPress={onPress} style={styles.body}>
        <View style={styles.priceRow}>
          <Text style={styles.priceText}>{money(item.price)}</Text>
          <Text style={styles.perMonth}>/ mes</Text>
        </View>

        <Text style={styles.nameText}>{item.name}</Text>

        <View style={styles.metaRow}>
          <Text style={styles.metaText}>
            {item.type} · {item.furniture} · Baño {item.bath.toLowerCase()}
          </Text>
          <View style={styles.genderBadge}>
            <Text style={styles.genderText}>{item.gender}</Text>
          </View>
        </View>

        <View style={styles.landlordRow}>
          <View style={styles.landlordAvatar}>
            <Text style={styles.landlordInitials}>{initialsOf(item.landlord)}</Text>
          </View>
          <Text style={styles.landlordName}>{item.landlord}</Text>
          {item.verifiedLandlord ? (
            <View accessibilityLabel="Arrendador verificado">
              <Icon name="shield" size={14} color="#2f7d5b" />
            </View>
          ) : null}
          <Text style={styles.ratingText}>
            {item.reviews.length > 0
              ? `★ ${avgRating} (${item.reviews.length})`
              : "Sin opiniones"}
          </Text>
        </View>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    width: "100%",
    overflow: "hidden",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.slate200,
    backgroundColor: colors.white,
    marginBottom: 14,
  },
  imageWrap: {
    position: "relative",
  },
  photo: {
    width: "100%",
    height: 164,
    backgroundColor: colors.slate100,
  },
  distanceBadge: {
    position: "absolute",
    bottom: 10,
    left: 10,
    borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.95)",
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  distanceText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: colors.ink,
  },
  favBtn: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 5,
    elevation: 4,
  },
  body: {
    padding: 14,
    gap: 6,
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
  },
  priceText: {
    fontSize: 19,
    fontWeight: "800",
    color: colors.ink,
  },
  perMonth: {
    fontSize: 12,
    color: colors.slate500,
  },
  nameText: {
    fontSize: 13.5,
    fontWeight: "700",
    color: colors.ink,
  },
  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  metaText: {
    fontSize: 12,
    color: colors.slate500,
  },
  genderBadge: {
    borderRadius: 6,
    backgroundColor: colors.coralBadgeBg,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  genderText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#b8453c",
  },
  landlordRow: {
    marginTop: 4,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.slate100,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  landlordAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.coralSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  landlordInitials: {
    fontSize: 11,
    fontWeight: "800",
    color: "#a83830",
  },
  landlordName: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.ink,
  },
  ratingText: {
    marginLeft: "auto",
    fontSize: 12,
    fontWeight: "700",
    color: colors.slate600,
  },
});

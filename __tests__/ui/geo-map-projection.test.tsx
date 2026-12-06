import React from "react";
import { Text } from "react-native";
import renderer, { act } from "react-test-renderer";
import { CampusMap, CampusMapGeoPin } from "../../src/components/ui";
import { kmFromPin, REFERENCE_UNIVERSITIES } from "../../src/data/listingsCatalog";
import {
  calculateDistanceKm,
  DEFAULT_UTTT_COORD,
  getCenteredTileGridLayout,
  projectLatLngToMap,
  TILE_SIZE_PX,
  unprojectMapToLatLng,
  unprojectViewportTapToLatLng,
} from "../../src/utils/geoMap";

describe("Proyección Web Mercator, distancia Haversine y colocación en CampusMap", () => {
  test("proyección Web Mercator directa coloca norte arriba (top% < 50) y sur abajo (top% > 50)", () => {
    const buap = REFERENCE_UNIVERSITIES.find((u) => u.id === "buap")!;
    const centerProj = projectLatLngToMap(buap, buap, {
      viewportWidth: 360,
      viewportHeight: 300,
    });
    expect(centerProj.leftPercent).toBeCloseTo(50, 6);
    expect(centerProj.topPercent).toBeCloseTo(50, 6);
    expect(centerProj.isWithinTileGrid).toBe(true);
    expect(centerProj.isWithinViewport).toBe(true);

    const northEast = projectLatLngToMap(
      { latitud: buap.latitud + 0.006, longitud: buap.longitud + 0.006 },
      buap,
      { viewportWidth: 360, viewportHeight: 300 }
    );
    const southWest = projectLatLngToMap(
      { latitud: buap.latitud - 0.006, longitud: buap.longitud - 0.006 },
      buap,
      { viewportWidth: 360, viewportHeight: 300 }
    );

    expect(northEast.topPercent).toBeLessThan(50);
    expect(northEast.leftPercent).toBeGreaterThan(50);
    expect(southWest.topPercent).toBeGreaterThan(50);
    expect(southWest.leftPercent).toBeLessThan(50);
  });

  test("proyección Web Mercator inversa recupera latitud/longitud exactas y soporta zoom/pan", () => {
    const center = DEFAULT_UTTT_COORD;
    const target = { latitud: 20.0138, longitud: -99.3458 };
    const options = { viewportWidth: 340, viewportHeight: 280, tileZoom: 14 };

    const projected = projectLatLngToMap(target, center, options);
    const recovered = unprojectMapToLatLng(
      { leftPercent: projected.leftPercent, topPercent: projected.topPercent },
      center,
      options
    );

    expect(recovered.latitud).toBeCloseTo(target.latitud, 5);
    expect(recovered.longitud).toBeCloseTo(target.longitud, 5);

    // Simular un tap con zoom 1.5x y pan (+20, -15) sobre el mismo punto proyectado
    const localX = (projected.leftPercent / 100) * options.viewportWidth;
    const localY = (projected.topPercent / 100) * options.viewportHeight;
    const tapX = options.viewportWidth / 2 + 20 + (localX - options.viewportWidth / 2) * 1.5;
    const tapY = options.viewportHeight / 2 - 15 + (localY - options.viewportHeight / 2) * 1.5;

    const tapUnprojected = unprojectViewportTapToLatLng(tapX, tapY, center, {
      ...options,
      viewZoom: 1.5,
      panX: 20,
      panY: -15,
    });
    expect(tapUnprojected.coord.latitud).toBeCloseTo(target.latitud, 5);
    expect(tapUnprojected.coord.longitud).toBeCloseTo(target.longitud, 5);
  });

  test("ajuste sub-píxel centra exactamente la coordenada del campus y descarta fallbacks falsos", () => {
    const layout = getCenteredTileGridLayout(DEFAULT_UTTT_COORD, 14);
    expect(layout.subTileOffsetX).toBeGreaterThanOrEqual(0);
    expect(layout.subTileOffsetX).toBeLessThan(TILE_SIZE_PX);
    expect(layout.subTileOffsetY).toBeGreaterThanOrEqual(0);
    expect(layout.subTileOffsetY).toBeLessThan(TILE_SIZE_PX);
    expect(layout.gridMarginLeft).toBeCloseTo(-(TILE_SIZE_PX + layout.subTileOffsetX), 6);
    expect(layout.gridMarginTop).toBeCloseTo(-(TILE_SIZE_PX + layout.subTileOffsetY), 6);

    // Punto lejano (UNAM respecto a UTTT) no se inventa dentro del viewport ni del grid 3×3
    const unam = REFERENCE_UNIVERSITIES.find((u) => u.id === "unam")!;
    const farProj = projectLatLngToMap(unam, DEFAULT_UTTT_COORD);
    expect(farProj.isWithinTileGrid).toBe(false);
    expect(farProj.isWithinViewport).toBe(false);
  });

  test("calculateDistanceKm calcula distancia geodésica real con Haversine", () => {
    expect(
      calculateDistanceKm(
        DEFAULT_UTTT_COORD.latitud,
        DEFAULT_UTTT_COORD.longitud,
        DEFAULT_UTTT_COORD.latitud,
        DEFAULT_UTTT_COORD.longitud
      )
    ).toBe(0);

    // Campus UTTT (El Carmen) vs Centro de Tula (~5.2 km reales)
    const distUtttToDowntownTula = calculateDistanceKm(
      DEFAULT_UTTT_COORD.latitud,
      DEFAULT_UTTT_COORD.longitud,
      20.056,
      -99.342
    );
    expect(distUtttToDowntownTula).toBeGreaterThan(5.0);
    expect(distUtttToDowntownTula).toBeLessThan(5.4);

    // Alojamiento cercano (~0.6 km de UTTT) y simetría
    const nearCoord = { latitud: 20.0138, longitud: -99.3458 };
    const d1 = calculateDistanceKm(
      DEFAULT_UTTT_COORD.latitud,
      DEFAULT_UTTT_COORD.longitud,
      nearCoord.latitud,
      nearCoord.longitud
    );
    const d2 = calculateDistanceKm(
      nearCoord.latitud,
      nearCoord.longitud,
      DEFAULT_UTTT_COORD.latitud,
      DEFAULT_UTTT_COORD.longitud
    );
    expect(d1).toBe(d2);
    expect(d1).toBeGreaterThan(0.5);
    expect(d1).toBeLessThan(0.75);

    // kmFromPin en el centro (50%, 50%) debe ser ~0 km
    expect(kmFromPin([50, 50], DEFAULT_UTTT_COORD)).toBeLessThan(0.05);
  });

  test("CampusMap coloca pines respecto a la universidad activa y muestra campus lejanos con km reales", () => {
    const uttt = REFERENCE_UNIVERSITIES.find((u) => u.id === "uttt")!;
    const buap = REFERENCE_UNIVERSITIES.find((u) => u.id === "buap")!;
    const nearCampus = {
      id: "anexo-uttt",
      siglas: "UTTT-Norte",
      nombre: "Sede Norte Tula",
      latitud: uttt.latitud + 0.008,
      longitud: uttt.longitud + 0.004,
      selected: false,
    };

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <CampusMap
          university={uttt.nombre}
          centerCoord={{ latitud: uttt.latitud, longitud: uttt.longitud }}
          universityMarkers={[
            { ...uttt, selected: true },
            nearCampus,
            { ...buap, selected: false },
          ]}
          onSelectUniversityMarker={() => undefined}
        >
          <CampusMapGeoPin latitud={20.0138} longitud={-99.3458}>
            <Text>$4,200</Text>
          </CampusMapGeoPin>
          {/* Pin en otra ciudad fuera del grid 3×3 no se dibuja falsamente dentro del mapa */}
          <CampusMapGeoPin latitud={buap.latitud} longitud={buap.longitud}>
            <Text>$9,999</Text>
          </CampusMapGeoPin>
        </CampusMap>
      );
    });

    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain("$4,200");
    expect(json).not.toContain("$9,999");
    expect(json).toContain(uttt.nombre);
    expect(json).not.toContain("UTTT-Norte");
    expect(json).not.toContain("BUAP");
  });
});

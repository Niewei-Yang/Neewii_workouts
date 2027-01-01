import { localize } from '@/components/Dashboard/i18n';
import { useLocale } from '@/components/Dashboard/hooks/useLocale';
import MapboxLanguage from '@mapbox/mapbox-gl-language';
import React, {
  useRef,
  useCallback,
  useState,
  useEffect,
  useLayoutEffect,
  useMemo,
} from 'react';
import type { Map as MapboxMap, StyleSpecification } from 'mapbox-gl';
import Map, {
  Layer,
  Source,
  FullscreenControl,
  NavigationControl,
  MapRef,
  Marker,
} from 'react-map-gl/mapbox';
import useActivities from '@/hooks/useActivities';
import {
  IS_CHINESE,
  ROAD_LABEL_DISPLAY,
  MAPBOX_TOKEN,
  INITIAL_MAP_STYLE,
  MAP_STYLE_ORDER,
  MAP_STYLE_PRESETS,
  resolveMapStyle,
  type MapStyleVariant,
  MAP_LIGHT_PRESETS,
  MAP_STANDARD_THEMES,
  MAP_TILE_STYLES,
  isStandardMapStyle,
  PROVINCE_FILL_COLOR,
  COUNTRY_FILL_COLOR,
  USE_DASH_LINE,
  MAP_ROUTE_STYLES,
  MAP_HEIGHT,
  PRIVACY_MODE,
  LIGHTS_ON,
} from '@/utils/const';
import {
  Coordinate,
  IViewState,
  geoJsonForMap,
  isTouchDevice,
  coordinateForMap,
} from '@/utils/utils';
import { RouteAnimator } from '@/utils/routeAnimation';
import RunMarker from './RunMarker';
import RunMapButtons from './RunMapButtons';
import styles from './style.module.css';
import { FeatureCollection } from 'geojson';
import { RPGeometry } from '@/static/run_countries';
import './mapbox.css';
import LightsControl from '@/components/RunMap/LightsControl';
import { ControlPanel, MapSwitch } from './ControlPanel';
import MapControlLabels from './MapControlLabels';
import { SubwayOverlay } from './Subway';
import UserLocationControl from '@/components/RunMap/UserLocationControl';
import { useMapTheme, useThemeChangeCounter } from '@/hooks/useTheme';

interface IRunMapProps {
  onReady?: () => void;
  onFailure?: () => void;
  title: string;
  viewState: IViewState;
  setViewState: (_viewState: IViewState) => void;
  changeYear: (_year: string) => void;
  geoData: FeatureCollection<RPGeometry>;
  thisYear: string;
  animationTrigger?: number; // Optional trigger to force animation replay
  height?: React.CSSProperties['height'];
  showYearSelector?: boolean;
  timelinePosition?: { coordinate: Coordinate; time: number } | null;
}

const LIGHTS_OFF_DARK_BACKGROUND_COLOR = '#2a2a2a';
const LIGHTS_OFF_LIGHT_BACKGROUND_COLOR = '#f5f5f5';
const GLOBE_DARK_BACKGROUND_COLOR = '#121316';
const MAPBOX_TERRAIN_SOURCE_ID = 'mapbox-terrain-dem';
const MAPBOX_HILLSHADE_SOURCE_ID = 'mapbox-hillshade-dem';
const MAPBOX_TERRAIN_SOURCE_URL = 'mapbox://mapbox.mapbox-terrain-dem-v1';
const MAPBOX_TERRAIN_HILLSHADE_LAYER_ID = 'mapbox-terrain-hillshade';
const MAPBOX_TERRAIN_EXAGGERATION = 1;
const MAPBOX_TERRAIN_PITCH = 0;
const MAPBOX_TERRAIN_BEARING = 0;

const applyMapProjection = (
  map: MapboxMap,
  lights: boolean,
  terrainEnabled: boolean,
  lightsOffBackgroundColor: string
) => {
  try {
    map.setProjection(terrainEnabled ? 'mercator' : 'globe');
    map.setFog({
      color: lights ? '#1e2128' : lightsOffBackgroundColor,
      'high-color': lights ? '#2b303a' : lightsOffBackgroundColor,
      'space-color': lights
        ? GLOBE_DARK_BACKGROUND_COLOR
        : lightsOffBackgroundColor,
      'horizon-blend': 0.02,
      'star-intensity': 0,
    });
  } catch (error) {
    console.warn('Error applying map projection:', error);
  }
};

const applyMapboxTerrain = (map: MapboxMap, enabled: boolean) => {
  try {
    if (!enabled) {
      map.setTerrain(null);
      if (map.getLayer(MAPBOX_TERRAIN_HILLSHADE_LAYER_ID)) {
        map.removeLayer(MAPBOX_TERRAIN_HILLSHADE_LAYER_ID);
      }
      for (const sourceId of [
        MAPBOX_TERRAIN_SOURCE_ID,
        MAPBOX_HILLSHADE_SOURCE_ID,
      ]) {
        if (map.getSource(sourceId)) {
          map.removeSource(sourceId);
        }
      }
      return;
    }

    // Terrain uses a lower-resolution DEM cover to match its mesh. Keep
    // hillshade on a separate source so it retains full hillshade resolution.
    for (const sourceId of [
      MAPBOX_TERRAIN_SOURCE_ID,
      MAPBOX_HILLSHADE_SOURCE_ID,
    ]) {
      if (!map.getSource(sourceId)) {
        map.addSource(sourceId, {
          type: 'raster-dem',
          url: MAPBOX_TERRAIN_SOURCE_URL,
          tileSize: 512,
          maxzoom: 14,
        });
      }
    }

    if (!map.getLayer(MAPBOX_TERRAIN_HILLSHADE_LAYER_ID)) {
      const firstSymbolLayer = map
        .getStyle()
        .layers.find((layer: { type?: string }) => layer.type === 'symbol')?.id;

      map.addLayer(
        {
          id: MAPBOX_TERRAIN_HILLSHADE_LAYER_ID,
          type: 'hillshade',
          source: MAPBOX_HILLSHADE_SOURCE_ID,
          paint: {
            'hillshade-exaggeration': 0.35,
            'hillshade-shadow-color': '#1f2937',
            'hillshade-highlight-color': '#d6d3c8',
            'hillshade-accent-color': '#64748b',
          },
        },
        firstSymbolLayer
      );
    }

    map.setTerrain({
      source: MAPBOX_TERRAIN_SOURCE_ID,
      exaggeration: MAPBOX_TERRAIN_EXAGGERATION,
    });

    if (map.getPitch() < MAPBOX_TERRAIN_PITCH) {
      map.setPitch(MAPBOX_TERRAIN_PITCH);
    }
    if (map.getBearing() === 0) {
      map.setBearing(MAPBOX_TERRAIN_BEARING);
    }
  } catch (error) {
    console.warn('Error applying mapbox terrain:', error);
  }
};

function useMapPreference(key: string, fallback: boolean) {
  const [enabled, setEnabled] = useState(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved !== null) return saved === 'true';
    } catch {
      // Storage may be unavailable in private browsing.
    }
    return fallback;
  });
  const toggle = () => {
    setEnabled(!enabled);
    try {
      localStorage.setItem(key, String(!enabled));
    } catch {
      // Keep the in-memory setting for this session.
    }
  };
  return [enabled, toggle] as const;
}

const RunMap = ({
  title,
  viewState,
  setViewState,
  changeYear,
  geoData,
  thisYear,
  animationTrigger,
  onReady,
  onFailure,
  height = MAP_HEIGHT,
  showYearSelector = true,
  timelinePosition = null,
}: IRunMapProps) => {
  const { countries, provinces } = useActivities();
  const mapRef = useRef<MapRef>(null);
  const [lights, setLights] = useState(PRIVACY_MODE ? false : LIGHTS_ON);
  const [showLabels, toggleLabels] = useMapPreference(
    'map-show-labels',
    ROAD_LABEL_DISPLAY
  );
  const [showRoads, toggleRoads] = useMapPreference('map-show-roads', true);
  const [showWorkouts, setShowWorkouts] = useState(true);
  const [showFlights, setShowFlights] = useState(false);
  const [showSubway, setShowSubway] = useState(false);
  const visibleGeoData = useMemo(
    () =>
      showFlights && showWorkouts
        ? geoData
        : {
            ...geoData,
            features: geoData.features.filter((feature) =>
              feature.properties?.activityType === 'Flight'
                ? showFlights
                : showWorkouts
            ),
          },
    [geoData, showFlights, showWorkouts]
  );
  const [mapGeoData, setMapGeoData] =
    useState<FeatureCollection<RPGeometry> | null>(null);
  const [isLoadingMapData, setIsLoadingMapData] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const tileErrorCountRef = useRef(0);
  const { locale } = useLocale();
  const [loadedStyle, setLoadedStyle] = useState<MapboxMap['style']>();
  const [localViewState, setLocalViewState] = useState<IViewState>(viewState);
  const reportedViewStateRef = useRef(viewState);
  const applyingRouteViewRef = useRef(false);
  const [locationControlKey, setLocationControlKey] = useState(0);
  const initGeoDataLength = geoData.features.length;
  const isBigMap = (localViewState.zoom ?? 0) <= 3;

  useLayoutEffect(() => {
    if (viewState !== reportedViewStateRef.current) {
      // A route selection supplies a new view; moveend echoes the exact object
      // recorded below. Reset the control to clear even a pending GPS watch.
      reportedViewStateRef.current = viewState;
      applyingRouteViewRef.current = true;
      try {
        // Removing the control alone does not cancel its in-flight fitBounds.
        mapRef.current?.stop();
      } finally {
        applyingRouteViewRef.current = false;
      }
      setLocationControlKey((key) => key + 1);
    }
    setLocalViewState(viewState);
  }, [viewState]);

  // Use the map theme hook to get the current map theme
  const currentMapTheme = useMapTheme();
  const lightsOffBackgroundColor =
    currentMapTheme === 'dark'
      ? LIGHTS_OFF_DARK_BACKGROUND_COLOR
      : LIGHTS_OFF_LIGHT_BACKGROUND_COLOR;
  const [mapStyleVariant, setMapStyleVariant] =
    useState<MapStyleVariant>(INITIAL_MAP_STYLE);
  const [is3dMapEnabled, setIs3dMapEnabled] = useState(false);
  // Listen for theme changes to update single run color
  const themeChangeCounter = useThemeChangeCounter();

  // Use the selected activity color for the animated overlay as well.
  const singleRunColor = useMemo(() => {
    const color = geoData.features[0]?.properties?.color;
    return typeof color === 'string' ? color : '#f97316';
  }, [geoData, themeChangeCounter]);

  const { url: baseStyle, isSatelliteMap } = resolveMapStyle(
    mapStyleVariant,
    currentMapTheme
  );

  // Standard's imported layers cannot be hidden individually.
  const mapStyle = useMemo<string | StyleSpecification>(
    () =>
      lights
        ? baseStyle
        : {
            version: 8,
            sources: {},
            layers: [
              {
                id: 'background',
                type: 'background',
                paint: { 'background-color': lightsOffBackgroundColor },
              },
            ],
          },
    [lights, baseStyle, lightsOffBackgroundColor]
  );

  const handleMapError = useCallback(
    (error: { target: unknown }) => {
      if (!error.target) onFailure?.();
      else console.warn('Map reported a non-fatal loading error:', error);
    },
    [onFailure]
  );

  const handleTileError = useCallback(() => {
    tileErrorCountRef.current += 1;
    if (tileErrorCountRef.current >= 10) {
      setMapError('Some map tiles are unavailable. Try refreshing the page.');
    }
  }, []);

  // animation state (single run only)
  const [animatedPoints, setAnimatedPoints] = useState<Coordinate[]>([]);
  const routeAnimatorRef = useRef<RouteAnimator | null>(null);
  const lastRouteKeyRef = useRef<string | null>(null);

  // Memoize filter arrays to prevent recreating them on every render
  const filterProvinces = useMemo(() => {
    const filtered = provinces.slice();
    filtered.unshift('in', 'name');
    return filtered;
  }, [provinces]);

  const filterCountries = useMemo(() => {
    const filtered = countries.slice();
    filtered.unshift('in', 'name');
    return filtered;
  }, [countries]);

  useEffect(() => {
    mapRef.current?.getMap().setLanguage(locale === 'zh' ? 'zh-Hans' : locale);
  }, [locale]);

  // Each complete style load replaces the base layers and terrain sources.
  const onStyleLoad = useCallback(() => {
    setLoadedStyle(mapRef.current?.getMap().style);
  }, []);
  // Fall back to the existing local style when the remote style never arrives.
  const [localOnly, setLocalOnly] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (!mounted || !lights || loadedStyle) return;
    const timer = setTimeout(() => {
      setLights(false);
      setLocalOnly(true);
    }, 12000);
    return () => clearTimeout(timer);
  }, [mounted, lights, loadedStyle]);
  const mapRefCallback = useCallback(
    (ref: MapRef | null) => {
      mapRef.current?.getMap().off('style.load', onStyleLoad);
      mapRef.current = ref;
      setMounted(!!ref);
      if (ref) {
        const map = ref.getMap();
        map.on('style.load', onStyleLoad);
        if (map.isStyleLoaded()) onStyleLoad();
      }
    },
    [onStyleLoad]
  );

  useLayoutEffect(() => {
    const map = mapRef.current?.getMap();
    if (!loadedStyle || !map || map.style !== loadedStyle) return;
    if (!lights) return;
    const style = map.getStyle();
    if (isStandardMapStyle(baseStyle)) {
      if (!style.imports?.some((item) => item.id === 'basemap')) return;
      map.setConfigProperty(
        'basemap',
        'lightPreset',
        MAP_LIGHT_PRESETS[currentMapTheme]
      );
      if (baseStyle === MAP_TILE_STYLES.mapbox.standard) {
        map.setConfigProperty(
          'basemap',
          'theme',
          MAP_STANDARD_THEMES[currentMapTheme]
        );
      }
      for (const key of [
        'showPlaceLabels',
        'showPointOfInterestLabels',
        'showTransitLabels',
      ]) {
        map.setConfigProperty('basemap', key, showLabels);
      }
      map.setConfigProperty(
        'basemap',
        'showRoadLabels',
        showLabels && showRoads
      );
      return;
    }
    if (!showLabels) return;
    // Translate only the basemap labels, without replacing the style again.
    const translated: typeof style = new MapboxLanguage({}).setLanguage(
      style,
      locale === 'zh' ? 'zh-Hans' : locale
    );
    for (const layer of translated.layers) {
      if (
        layer.type === 'symbol' &&
        layer.layout?.['text-field'] &&
        !layer.id.startsWith('subway-')
      ) {
        map.setLayoutProperty(
          layer.id,
          'text-field',
          layer.layout['text-field']
        );
      }
    }
  }, [
    loadedStyle,
    locale,
    lights,
    baseStyle,
    currentMapTheme,
    showLabels,
    showRoads,
  ]);

  useLayoutEffect(() => {
    const map = mapRef.current?.getMap();
    if (!lights || !loadedStyle || !map || map.style !== loadedStyle) return;
    if (isStandardMapStyle(baseStyle)) {
      if (showRoads) return;
      const schema = map.getSchema('basemap');
      if (!schema) return;
      // Standard has separate road colors, Satellite has an overlay switch.
      const overrides: Record<string, boolean | string> = {
        showPedestrianRoads: false,
        ...('showRoadsAndTransit' in schema
          ? { showRoadsAndTransit: false }
          : {
              showHdRoads: false,
              colorMotorways: 'transparent',
              colorTrunks: 'transparent',
              colorRoads: 'transparent',
            }),
      };
      const restore = new globalThis.Map<string, unknown>();
      for (const [key, value] of Object.entries(overrides)) {
        if (!(key in schema)) continue;
        restore.set(key, map.getConfigProperty('basemap', key));
        map.setConfigProperty('basemap', key, value);
      }
      return () => {
        if (map.style !== loadedStyle) return;
        restore.forEach((value, key) =>
          map.setConfigProperty('basemap', key, value)
        );
      };
    }

    if (showLabels && showRoads) return;
    const hidden = map.getStyle().layers.filter((layer) => {
      if (layer.id.startsWith('subway-') || layer.layout?.visibility === 'none')
        return false;
      if (
        !showLabels &&
        layer.type === 'symbol' &&
        layer.layout?.['text-field']
      )
        return true;
      return (
        !showRoads &&
        'source-layer' in layer &&
        layer['source-layer'] === 'road' &&
        !layer.id.endsWith('-rail')
      );
    });
    for (const layer of hidden)
      map.setLayoutProperty(layer.id, 'visibility', 'none');
    return () => {
      if (map.style !== loadedStyle) return;
      for (const layer of hidden) {
        if (map.getLayer(layer.id))
          map.setLayoutProperty(layer.id, 'visibility', 'visible');
      }
    };
  }, [loadedStyle, lights, baseStyle, showLabels, showRoads]);

  useLayoutEffect(() => {
    const map = mapRef.current?.getMap();
    if (!loadedStyle || !map || map.style !== loadedStyle) return;
    applyMapProjection(map, lights, is3dMapEnabled, lightsOffBackgroundColor);

    applyMapboxTerrain(map, lights && is3dMapEnabled);
  }, [loadedStyle, lights, is3dMapEnabled, lightsOffBackgroundColor]);

  useEffect(() => {
    if (isBigMap && IS_CHINESE && !mapGeoData && !isLoadingMapData) {
      setIsLoadingMapData(true);
      geoJsonForMap()
        .then((data) => {
          setMapGeoData(data);
          setIsLoadingMapData(false);
        })
        .catch(() => {
          setMapGeoData({ type: 'FeatureCollection', features: [] });
          setIsLoadingMapData(false);
        });
    }
  }, [isBigMap, IS_CHINESE, mapGeoData, isLoadingMapData]);

  const combinedGeoData = useMemo(() => {
    if (isBigMap && IS_CHINESE && mapGeoData) {
      // Show boundary and line together, combine geoData(only when not combine yet)
      if (geoData.features.length === initGeoDataLength) {
        return {
          type: 'FeatureCollection' as const,
          features: visibleGeoData.features.concat(mapGeoData.features),
        };
      }
    }
    return visibleGeoData;
  }, [geoData, visibleGeoData, initGeoDataLength, isBigMap, mapGeoData]);

  // Memoize expensive calculations
  const {
    isSingleRun,
    isSingleDisplayOnly,
    startLon,
    startLat,
    endLon,
    endLat,
  } = useMemo(() => {
    const isSingle =
      geoData.features.length === 1 &&
      geoData.features[0].geometry.coordinates.length;
    const singleFeature = isSingle ? geoData.features[0] : null;
    const singleActivityType = singleFeature?.properties?.activityType;

    let startLon = 0;
    let startLat = 0;
    let endLon = 0;
    let endLat = 0;

    if (isSingle) {
      const points = geoData.features[0].geometry.coordinates as Coordinate[];
      [startLon, startLat] = points[0];
      [endLon, endLat] = points[points.length - 1];
    }

    return {
      isSingleRun: isSingle,
      isSingleDisplayOnly:
        singleActivityType === 'Flight' || singleActivityType === 'Train',
      startLon,
      startLat,
      endLon,
      endLat,
    };
  }, [geoData]);

  const isSingleRouteVisible =
    isSingleRun && visibleGeoData.features.length > 0;

  const dash = useMemo(() => {
    return USE_DASH_LINE && !isSingleRun && !isBigMap ? [2, 2] : [2, 0];
  }, [isSingleRun, isBigMap]);

  const isStandard = lights && baseStyle === MAP_TILE_STYLES.mapbox.standard;
  const route = isSatelliteMap
    ? MAP_ROUTE_STYLES.satellite
    : isStandard
      ? MAP_ROUTE_STYLES.standard
      : MAP_ROUTE_STYLES.classic;
  const useOverviewWidth = isBigMap && lights;
  const lineWidth = useOverviewWidth ? route.overviewWidth : route.width;
  const workoutLineWidth =
    useOverviewWidth && route === MAP_ROUTE_STYLES.classic
      ? MAP_ROUTE_STYLES.classic.workoutOverviewWidth
      : lineWidth;
  const outlineWidth = route.outlineWidth
    ? lineWidth + 2 * route.outlineWidth
    : 0;

  const onMove = useCallback(({ viewState }: { viewState: IViewState }) => {
    if (applyingRouteViewRef.current) return;
    setLocalViewState(viewState);
  }, []);

  const onMoveEnd = useCallback(
    ({ viewState }: { viewState: IViewState }) => {
      if (applyingRouteViewRef.current) return;
      reportedViewStateRef.current = viewState;
      setViewState(viewState);
    },
    [setViewState]
  );

  const style: React.CSSProperties = useMemo(
    () => ({
      width: '100%',
      height,
      container: 'workout-map / size',
      backgroundColor: lights
        ? GLOBE_DARK_BACKGROUND_COLOR
        : lightsOffBackgroundColor,
      maxWidth: '100%', // Prevent overflow on mobile
    }),
    [lights, height, lightsOffBackgroundColor]
  );

  const fullscreenButton: React.CSSProperties = useMemo(
    () => ({
      margin: '10px 10px 0 0',
      opacity: 'var(--classic-map-control-opacity, 0.3)',
    }),
    []
  );

  useEffect(() => {
    const handleFullscreenChange = () => {
      if (mapRef.current) {
        mapRef.current.getMap().resize();
      }
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  // start route animation using RouteAnimator
  const startRouteAnimation = useCallback(() => {
    if (!isSingleRouteVisible) return;
    const points = geoData.features[0].geometry.coordinates as Coordinate[];
    if (!points || points.length < 2) return;

    // Stop any existing animation
    if (routeAnimatorRef.current) {
      routeAnimatorRef.current.stop();
    }

    // Create new animator
    routeAnimatorRef.current = new RouteAnimator(
      points,
      setAnimatedPoints,
      () => {
        routeAnimatorRef.current = null;
      }
    );

    // Start animation
    routeAnimatorRef.current.start();
  }, [geoData, isSingleRouteVisible]);

  // autoplay once when single run changes
  useEffect(() => {
    if (!isSingleRouteVisible) {
      lastRouteKeyRef.current = null;
      setAnimatedPoints([]);
      return;
    }
    const pts = geoData.features[0].geometry.coordinates as Coordinate[];
    const key = `${pts.length}-${pts[0]?.join(',')}-${pts[pts.length - 1]?.join(',')}`;
    if (key && key !== lastRouteKeyRef.current) {
      lastRouteKeyRef.current = key;
      startRouteAnimation();
    }
    // cleanup on unmount
    return () => {
      if (routeAnimatorRef.current) {
        routeAnimatorRef.current.stop();
      }
    };
  }, [geoData, isSingleRouteVisible, startRouteAnimation]);

  // Force animation when animationTrigger changes (for table clicks)
  useEffect(() => {
    if (animationTrigger && animationTrigger > 0 && isSingleRouteVisible) {
      startRouteAnimation();
    }
  }, [animationTrigger, isSingleRouteVisible, startRouteAnimation]);

  const handleMapClick = useCallback(() => {
    if (!isSingleRouteVisible) return;
    startRouteAnimation();
  }, [isSingleRouteVisible, startRouteAnimation]);

  return (
    <Map
      {...localViewState}
      styleDiffing={false}
      projection={{ name: is3dMapEnabled ? 'mercator' : 'globe' }}
      onMove={onMove}
      onMoveEnd={onMoveEnd}
      onClick={handleMapClick}
      style={style}
      language={locale === 'zh' ? 'zh-Hans' : locale}
      mapStyle={mapStyle}
      ref={mapRefCallback}
      cooperativeGestures={isTouchDevice()}
      mapboxAccessToken={MAPBOX_TOKEN}
      onLoad={onReady}
      onSourceData={(event) => {
        // Basemap tiles can still be pending while local routes are drawable.
        if (event.sourceId === 'data' && event.isSourceLoaded) onReady?.();
      }}
      onError={handleMapError}
      onData={(event) => {
        if ((event as any).tile?.state === 'errored') {
          handleTileError();
        }
      }}
    >
      {localOnly && !lights && (
        <div className={styles.mapErrorNotification}>
          <button
            type="button"
            onClick={() => {
              setLoadedStyle(undefined);
              setLocalOnly(false);
              setLights(true);
            }}
          >
            {localize(
              locale,
              '仅显示轨迹 · 重试底图',
              'Routes only · Retry basemap',
              'Tracés seuls · Réessayer la carte',
              '軌跡のみ表示 · 地図を再読み込み'
            )}
          </button>
        </div>
      )}
      {mapError && (
        <div className={styles.mapErrorNotification}>
          <span>{mapError}</span>
          <button type="button" onClick={() => window.location.reload()}>
            {localize(locale, '重新加载', 'Reload', 'Recharger', '再読み込み')}
          </button>
        </div>
      )}
      {showYearSelector && (
        <RunMapButtons changeYear={changeYear} thisYear={thisYear} />
      )}
      <Source id="data" type="geojson" data={combinedGeoData}>
        <Layer
          layout={{ visibility: lights ? 'visible' : 'none' }}
          id="province"
          type="fill"
          paint={{
            'fill-color': PROVINCE_FILL_COLOR,
            'fill-opacity': 0.2,
          }}
          filter={filterProvinces}
        />
        <Layer
          layout={{ visibility: lights ? 'visible' : 'none' }}
          id="countries"
          type="fill"
          paint={{
            'fill-color': COUNTRY_FILL_COLOR,
            // in China, fill a bit lighter while already filled provinces
            'fill-opacity': ['case', ['==', ['get', 'name'], '中国'], 0.1, 0.5],
          }}
          filter={filterCountries}
        />
        <Layer
          id="runs2-casing"
          type="line"
          filter={[
            'all',
            ['==', ['geometry-type'], 'LineString'],
            ['!=', ['get', 'activityType'], 'Flight'],
            ['!=', ['get', 'activityType'], 'Train'],
          ]}
          paint={{
            'line-color': '#0f172a',
            'line-width': outlineWidth,
            'line-dasharray': dash,
            'line-opacity': route.outlineOpacity,
            'line-blur': route.outlineWidth ? 0.6 : 0,
          }}
          layout={{
            'line-join': 'round',
            'line-cap': 'round',
          }}
        />
        <Layer
          id="runs2"
          type="line"
          filter={[
            'all',
            ['==', ['geometry-type'], 'LineString'],
            ['!=', ['get', 'activityType'], 'Flight'],
            ['!=', ['get', 'activityType'], 'Train'],
          ]}
          paint={{
            'line-color': ['get', 'color'],
            'line-emissive-strength': 1,
            'line-width': workoutLineWidth,
            'line-dasharray': dash,
            'line-opacity':
              isSingleRun || isBigMap || !lights ? 1 : route.opacity,
            'line-blur': route.blur,
          }}
          layout={{
            'line-join': 'round',
            'line-cap': 'round',
          }}
        />
        <Layer
          id="display-only-routes-casing"
          type="line"
          filter={[
            'all',
            ['==', ['geometry-type'], 'LineString'],
            ['in', ['get', 'activityType'], ['literal', ['Flight', 'Train']]],
          ]}
          paint={{
            'line-color': '#0f172a',
            'line-width': outlineWidth,
            'line-dasharray': [2, 2],
            'line-opacity': route.transitOutlineOpacity,
            'line-blur': route.outlineWidth ? 0.6 : 0,
          }}
          layout={{
            'line-join': 'round',
            'line-cap': 'round',
          }}
        />
        <Layer
          id="display-only-routes"
          type="line"
          filter={[
            'all',
            ['==', ['geometry-type'], 'LineString'],
            ['in', ['get', 'activityType'], ['literal', ['Flight', 'Train']]],
          ]}
          paint={{
            'line-color': ['get', 'color'],
            'line-emissive-strength': 1,
            'line-width': lineWidth,
            'line-dasharray': [2, 2],
            'line-opacity': route.transitOpacity,
            'line-blur': route.blur,
          }}
          layout={{
            'line-join': 'round',
            'line-cap': 'round',
          }}
        />
      </Source>
      {showSubway && (
        <SubwayOverlay
          zoom={localViewState.zoom ?? 0}
          standard={isStandard}
          dark={currentMapTheme === 'dark'}
        />
      )}
      {isSingleRouteVisible && animatedPoints.length > 0 && (
        <Source
          id="animated-run"
          type="geojson"
          data={{
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                properties: { color: singleRunColor },
                geometry: {
                  type: 'LineString',
                  coordinates: animatedPoints,
                },
              },
            ],
          }}
        >
          <Layer
            id="animated-run-casing"
            type="line"
            paint={{
              'line-color': '#0f172a',
              'line-width': route.animatedWidth + 2 * route.outlineWidth,
              'line-dasharray': isSingleDisplayOnly ? [2, 2] : [2, 0],
              'line-opacity': isSingleDisplayOnly
                ? route.transitOutlineOpacity
                : route.animatedOutlineOpacity,
              'line-blur': route.outlineWidth ? 0.6 : 0,
            }}
            layout={{
              'line-join': 'round',
              'line-cap': 'round',
            }}
          />
          <Layer
            id="animated-run"
            type="line"
            paint={{
              'line-color': ['get', 'color'],
              'line-emissive-strength': 1,
              'line-width': route.animatedWidth,
              'line-dasharray': isSingleDisplayOnly ? [2, 2] : [2, 0],
              'line-opacity': isSingleDisplayOnly
                ? route.animatedTransitOpacity
                : 1,
            }}
            layout={{
              'line-join': 'round',
              'line-cap': 'round',
            }}
          />
        </Source>
      )}
      {isSingleRouteVisible && (
        <RunMarker
          startLat={startLat}
          startLon={startLon}
          endLat={endLat}
          endLon={endLon}
        />
      )}
      {timelinePosition && isSingleRouteVisible && (
        <Marker
          longitude={coordinateForMap(timelinePosition.coordinate)[0]}
          latitude={coordinateForMap(timelinePosition.coordinate)[1]}
          anchor="center"
        >
          <div
            role="img"
            aria-label={localize(
              locale,
              '当前光标对应的轨迹位置',
              'Position on route',
              'Position sur le parcours',
              '軌跡上の位置'
            )}
            data-timeline-route-marker="true"
            data-longitude={timelinePosition.coordinate[0]}
            data-latitude={timelinePosition.coordinate[1]}
            style={{
              width: 14,
              height: 14,
              borderRadius: '50%',
              background: '#ffcc00',
              border: '3px solid #fff',
              boxShadow: '0 0 0 2px rgba(0,0,0,.65)',
              pointerEvents: 'none',
            }}
          />
        </Marker>
      )}
      <span className={styles.runTitle}>{title}</span>
      <FullscreenControl style={fullscreenButton} />
      <MapControlLabels />
      <UserLocationControl key={locationControlKey} />
      <div className={styles.mapControls}>
        {!PRIVACY_MODE && (
          <LightsControl setLights={setLights} lights={lights} />
        )}
        {!PRIVACY_MODE && lights && (
          <ControlPanel
            kind="basemap"
            label={localize(
              locale,
              '底图',
              'Basemap',
              'Fond de carte',
              '背景地図'
            )}
          >
            <div className={styles.styleChoices}>
              {MAP_STYLE_ORDER.map((variant) => (
                <button
                  type="button"
                  key={variant}
                  title={MAP_STYLE_PRESETS[variant].label[locale]}
                  aria-pressed={mapStyleVariant === variant}
                  onClick={() => setMapStyleVariant(variant)}
                >
                  {MAP_STYLE_PRESETS[variant].shortLabel[locale]}
                </button>
              ))}
            </div>
            <MapSwitch
              label={localize(
                locale,
                '底图文字',
                'Map labels',
                'Libellés',
                '地名'
              )}
              checked={showLabels}
              onToggle={toggleLabels}
            />
            <MapSwitch
              label={localize(
                locale,
                '路网',
                'Road network',
                'Réseau routier',
                '道路網'
              )}
              checked={showRoads}
              onToggle={toggleRoads}
            />
            <MapSwitch
              label={localize(
                locale,
                '3D 地图',
                '3D map',
                'Carte 3D',
                '3D地図'
              )}
              checked={is3dMapEnabled}
              onToggle={() => setIs3dMapEnabled((v) => !v)}
            />
          </ControlPanel>
        )}
        <ControlPanel
          kind="layers"
          label={localize(locale, '图层', 'Layers', 'Calques', 'レイヤー')}
        >
          <MapSwitch
            label={localize(
              locale,
              '运动轨迹',
              'Workout routes',
              'Parcours sportifs',
              '運動の軌跡'
            )}
            checked={showWorkouts}
            onToggle={() => setShowWorkouts((v) => !v)}
          />
          <MapSwitch
            label={localize(
              locale,
              '飞行轨迹',
              'Flight routes',
              'Vols',
              '飛行ルート'
            )}
            checked={showFlights}
            onToggle={() => setShowFlights((v) => !v)}
          />
          <MapSwitch
            label={localize(
              locale,
              '地铁线路图',
              'Subway maps',
              'Métro',
              '地下鉄路線図'
            )}
            checked={showSubway}
            onToggle={() => setShowSubway((v) => !v)}
          />
        </ControlPanel>
      </div>
      <NavigationControl
        showCompass={false}
        position={'bottom-right'}
        style={{ opacity: 'var(--classic-map-control-opacity, 0.3)' }}
      />
    </Map>
  );
};

export default RunMap;

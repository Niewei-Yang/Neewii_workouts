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
import Map, {
  Layer,
  Source,
  FullscreenControl,
  NavigationControl,
  MapRef,
  MapboxMap,
  Marker,
} from 'react-map-gl';
import useActivities from '@/hooks/useActivities';
import {
  IS_CHINESE,
  ROAD_LABEL_DISPLAY,
  MAPBOX_TOKEN,
  MAP_TILE_STYLE_DARK,
  PROVINCE_FILL_COLOR,
  COUNTRY_FILL_COLOR,
  USE_DASH_LINE,
  LINE_OPACITY,
  MAP_HEIGHT,
  PRIVACY_MODE,
  LIGHTS_ON,
  MAP_TILE_ACCESS_TOKEN,
} from '@/utils/const';
import {
  Coordinate,
  IViewState,
  geoJsonForMap,
  getMapStyle,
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
import MapDimensionControl from '@/components/RunMap/MapDimensionControl';
import MapStyleControl from '@/components/RunMap/MapStyleControl';
import LayerControl from './LayerControl';
import { SubwayOverlay } from './Subway';
import UserLocationControl from '@/components/RunMap/UserLocationControl';
import { useMapTheme, useThemeChangeCounter } from '@/hooks/useTheme';

interface IRunMapProps {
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
const DISPLAY_ONLY_ROUTE_OPACITY = 0.45;
const DISPLAY_ONLY_ROUTE_SATELLITE_OPACITY = 0.65;
const DISPLAY_ONLY_ROUTE_CASING_OPACITY = 0.35;
const DISPLAY_ONLY_SINGLE_ROUTE_OPACITY = 0.6;
const DISPLAY_ONLY_SINGLE_ROUTE_SATELLITE_OPACITY = 0.72;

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

const RunMap = ({
  title,
  viewState,
  setViewState,
  changeYear,
  geoData,
  thisYear,
  animationTrigger,
  height = MAP_HEIGHT,
  showYearSelector = true,
  timelinePosition = null,
}: IRunMapProps) => {
  const { countries, provinces } = useActivities();
  const mapRef = useRef<MapRef>(null);
  const [lights, setLights] = useState(PRIVACY_MODE ? false : LIGHTS_ON);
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
  // layers that should remain visible when lights are off
  const keepWhenLightsOff = [
    'runs2-casing',
    'runs2',
    'display-only-routes-casing',
    'display-only-routes',
    'animated-run-casing',
    'animated-run',
  ];
  const [mapGeoData, setMapGeoData] =
    useState<FeatureCollection<RPGeometry> | null>(null);
  const [isLoadingMapData, setIsLoadingMapData] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const tileErrorCountRef = useRef(0);
  const { locale } = useLocale();
  const [styleRevision, setStyleRevision] = useState(0);
  const backgroundLayerDefaultsRef = useRef<Record<string, unknown>>({});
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
    currentMapTheme === MAP_TILE_STYLE_DARK
      ? LIGHTS_OFF_DARK_BACKGROUND_COLOR
      : LIGHTS_OFF_LIGHT_BACKGROUND_COLOR;
  const [mapStyleVariant, setMapStyleVariant] = useState<
    'original' | 'satellite'
  >('original');
  const [is3dMapEnabled, setIs3dMapEnabled] = useState(false);
  const isSatelliteMap = mapStyleVariant === 'satellite';
  // Listen for theme changes to update single run color
  const themeChangeCounter = useThemeChangeCounter();

  // Use the selected activity color for the animated overlay as well.
  const singleRunColor = useMemo(() => {
    const color = geoData.features[0]?.properties?.color;
    return typeof color === 'string' ? color : '#f97316';
  }, [geoData, themeChangeCounter]);

  // Generate map style based on current theme
  const mapStyle = useMemo(() => {
    const isDarkTheme = currentMapTheme === MAP_TILE_STYLE_DARK;

    if (mapStyleVariant === 'satellite') {
      return getMapStyle(
        'mapbox',
        'satellite-streets-v12',
        MAP_TILE_ACCESS_TOKEN
      );
    }

    return getMapStyle(
      'mapbox',
      isDarkTheme ? 'dark-v11' : 'light-v11',
      MAP_TILE_ACCESS_TOKEN
    );
  }, [currentMapTheme, mapStyleVariant]);

  const handleMapError = useCallback((error: unknown) => {
    console.warn('Map reported a non-fatal loading error:', error);
  }, []);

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

  /**
   * Toggle visibility of map layers based on lights setting
   * @param map - The Mapbox map instance
   * @param lights - Whether lights are on or off
   */
  function syncBackgroundLayerDefaults(map: MapboxMap) {
    const styleJson = map.getStyle();
    styleJson.layers.forEach((it) => {
      if (
        it.type === 'background' &&
        !(it.id in backgroundLayerDefaultsRef.current)
      ) {
        backgroundLayerDefaultsRef.current[it.id] =
          it.paint?.['background-color'] ?? GLOBE_DARK_BACKGROUND_COLOR;
      }
    });
  }

  function switchLayerVisibility(map: MapboxMap, lights: boolean) {
    const styleJson = map.getStyle();
    syncBackgroundLayerDefaults(map);
    styleJson.layers.forEach((it: { id: string; type?: string }) => {
      const keepLayerVisibleWhenLightsOff =
        it.id.startsWith('subway-') ||
        keepWhenLightsOff.includes(it.id) ||
        it.type === 'background';

      if (it.type === 'background') {
        const backgroundColor = lights
          ? backgroundLayerDefaultsRef.current[it.id]
          : lightsOffBackgroundColor;

        if (backgroundColor !== undefined) {
          map.setPaintProperty(it.id, 'background-color', backgroundColor);
        }
      }

      if (!keepLayerVisibleWhenLightsOff) {
        if (lights) map.setLayoutProperty(it.id, 'visibility', 'visible');
        else map.setLayoutProperty(it.id, 'visibility', 'none');
      }
    });
  }

  // Each complete style load replaces the base layers and terrain sources.
  const onStyleLoad = useCallback(() => {
    backgroundLayerDefaultsRef.current = {};
    setStyleRevision((revision) => revision + 1);
  }, []);
  const mapRefCallback = useCallback(
    (ref: MapRef | null) => {
      mapRef.current?.getMap().off('style.load', onStyleLoad);
      mapRef.current = ref;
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
    if (!styleRevision || !map?.getStyle()?.layers) return;
    const style = map.getStyle();
    if (!ROAD_LABEL_DISPLAY) {
      for (const layer of style.layers) {
        if (layer.type === 'symbol' && !layer.id.startsWith('subway-')) {
          map.removeLayer(layer.id);
        }
      }
      return;
    }
    // Translate only the basemap labels, without replacing the style again.
    const translated: typeof style = new MapboxLanguage({}).setLanguage(
      style,
      locale === 'zh' ? 'zh-Hans' : 'en'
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
  }, [styleRevision, locale]);

  useLayoutEffect(() => {
    const map = mapRef.current?.getMap();
    if (!styleRevision || !map?.getStyle()?.layers) return;
    applyMapProjection(map, lights, is3dMapEnabled, lightsOffBackgroundColor);
    switchLayerVisibility(map, lights);
    applyMapboxTerrain(map, is3dMapEnabled);
  }, [styleRevision, lights, is3dMapEnabled, lightsOffBackgroundColor]);

  useEffect(() => {
    if (isBigMap && IS_CHINESE && !mapGeoData && !isLoadingMapData) {
      setIsLoadingMapData(true);
      geoJsonForMap()
        .then((data) => {
          setMapGeoData(data);
          setIsLoadingMapData(false);
        })
        .catch(() => {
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

  const displayOnlyRouteOpacity = isSatelliteMap
    ? DISPLAY_ONLY_ROUTE_SATELLITE_OPACITY
    : DISPLAY_ONLY_ROUTE_OPACITY;

  const displayOnlyRouteCasingOpacity = isSatelliteMap
    ? DISPLAY_ONLY_ROUTE_CASING_OPACITY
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
      locale={
        locale === 'zh'
          ? {
              'GeolocateControl.FindMyLocation': '定位到我的位置',
              'GeolocateControl.LocationNotAvailable':
                '无法定位：请允许定位权限，并使用 HTTPS 或本机地址访问',
            }
          : undefined
      }
      onMove={onMove}
      onMoveEnd={onMoveEnd}
      onClick={handleMapClick}
      style={style}
      mapStyle={mapStyle}
      ref={mapRefCallback}
      cooperativeGestures={isTouchDevice()}
      mapboxAccessToken={MAPBOX_TOKEN}
      onError={handleMapError}
      onData={(event) => {
        if ((event as any).tile?.state === 'errored') {
          handleTileError();
        }
      }}
    >
      {mapError && (
        <div className={styles.mapErrorNotification}>
          <span>{mapError}</span>
          <button type="button" onClick={() => window.location.reload()}>
            Reload
          </button>
        </div>
      )}
      {showYearSelector && (
        <RunMapButtons changeYear={changeYear} thisYear={thisYear} />
      )}
      <Source id="data" type="geojson" data={combinedGeoData}>
        <Layer
          id="province"
          type="fill"
          paint={{
            'fill-color': PROVINCE_FILL_COLOR,
            'fill-opacity': 0.2,
          }}
          filter={filterProvinces}
        />
        <Layer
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
            'line-width': isSatelliteMap ? (isBigMap && lights ? 3.5 : 4.5) : 0,
            'line-dasharray': dash,
            'line-opacity': isSatelliteMap ? 0.82 : 0,
            'line-blur': isSatelliteMap ? 0.6 : 0,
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
            'line-width': isSatelliteMap
              ? isBigMap && lights
                ? 2
                : 3
              : isBigMap && lights
                ? 1
                : 2,
            'line-dasharray': dash,
            'line-opacity':
              isSatelliteMap || isSingleRun || isBigMap || !lights
                ? 1
                : LINE_OPACITY,
            'line-blur': isSatelliteMap ? 0.2 : 1,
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
            'line-width': isSatelliteMap ? (isBigMap && lights ? 3.5 : 4.5) : 0,
            'line-dasharray': [2, 2],
            'line-opacity': displayOnlyRouteCasingOpacity,
            'line-blur': isSatelliteMap ? 0.6 : 0,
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
            'line-width': isSatelliteMap
              ? isBigMap && lights
                ? 2
                : 3
              : isBigMap && lights
                ? 1
                : 2,
            'line-dasharray': [2, 2],
            'line-opacity': displayOnlyRouteOpacity,
            'line-blur': isSatelliteMap ? 0.2 : 1,
          }}
          layout={{
            'line-join': 'round',
            'line-cap': 'round',
          }}
        />
      </Source>
      {showSubway && <SubwayOverlay zoom={localViewState.zoom ?? 0} />}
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
              'line-width': isSatelliteMap ? 5 : 5,
              'line-dasharray': isSingleDisplayOnly ? [2, 2] : [2, 0],
              'line-opacity': isSatelliteMap
                ? isSingleDisplayOnly
                  ? DISPLAY_ONLY_ROUTE_CASING_OPACITY
                  : 0.88
                : 0,
              'line-blur': isSatelliteMap ? 0.6 : 0,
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
              'line-width': isSatelliteMap ? 3.5 : 3,
              'line-dasharray': isSingleDisplayOnly ? [2, 2] : [2, 0],
              'line-opacity': isSingleDisplayOnly
                ? isSatelliteMap
                  ? DISPLAY_ONLY_SINGLE_ROUTE_SATELLITE_OPACITY
                  : DISPLAY_ONLY_SINGLE_ROUTE_OPACITY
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
            aria-label="当前光标对应的轨迹位置"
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
      <UserLocationControl key={locationControlKey} />
      <div className={styles.mapControls}>
        {!PRIVACY_MODE && (
          <LightsControl setLights={setLights} lights={lights} />
        )}
        {!PRIVACY_MODE && lights && (
          <MapStyleControl
            mapStyleVariant={mapStyleVariant}
            setMapStyleVariant={setMapStyleVariant}
          />
        )}
        {!PRIVACY_MODE && lights && (
          <MapDimensionControl
            is3dMapEnabled={is3dMapEnabled}
            setIs3dMapEnabled={setIs3dMapEnabled}
          />
        )}
        <LayerControl
          layer="workouts"
          enabled={showWorkouts}
          onToggle={() => setShowWorkouts((visible) => !visible)}
        />
        <LayerControl
          layer="flights"
          enabled={showFlights}
          onToggle={() => setShowFlights((visible) => !visible)}
        />
        <LayerControl
          layer="subway"
          enabled={showSubway}
          onToggle={() => setShowSubway((visible) => !visible)}
        />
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

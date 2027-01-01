// Constants
const MAPBOX_TOKEN =
  // For security reasons, please avoid using the default public token provided by Mapbox as much as possible.
  // Instead, manually add a new token and apply URL restrictions.
  // (please refer to https://github.com/yihong0618/running_page/issues/643#issuecomment-2042668580)
  'pk.eyJ1IjoiYmVuLTI5IiwiYSI6ImNrZ3Q4Ym9mMDBqMGYyeXFvODV2dWl6YzQifQ.gSKoWF-fMjhzU67TuDezJQ';
const MUNICIPALITY_CITIES_ARR = [
  '北京市',
  '上海市',
  '天津市',
  '重庆市',
  '香港特别行政区',
  '澳门特别行政区',
];
const MAP_LAYER_LIST = [
  'road-label',
  'waterway-label',
  'natural-line-label',
  'natural-point-label',
  'water-line-label',
  'water-point-label',
  'poi-label',
  'airport-label',
  'settlement-subdivision-label',
  'settlement-label',
  'state-label',
  'country-label',
];

const USE_GOOGLE_ANALYTICS = false;
const GOOGLE_ANALYTICS_TRACKING_ID = '';

// styling: set to `true` if you want dash-line route
const USE_DASH_LINE = false;
// styling: route line opacity: [0, 1]
const LINE_OPACITY = 0.85;
// styling: map height - responsive design
// Use smaller height on mobile devices for better user experience
const MAP_HEIGHT =
  typeof window !== 'undefined' && window.innerWidth <= 768 ? 250 : 600;
//set to `false` if you want to hide the road label characters
const ROAD_LABEL_DISPLAY = true;
// updated on 2024/11/17: privacy mode is set to true by default
//set to `true` if you want to display only the routes without showing the map.
const PRIVACY_MODE = false;
// Show the base map by default.
//set to `false` if you want to make light off as default, only effect when `PRIVACY_MODE` = false
const LIGHTS_ON = true;
//set to `true` if you want to show the 'Elevation Gain' column
const SHOW_ELEVATION_GAIN = true;
// richer title for the activity types (like garmin style)
const RICH_TITLE = true;

// IF you are outside China please make sure IS_CHINESE = false
const IS_CHINESE = true;
const USE_ANIMATION_FOR_GRID = false;
const CHINESE_INFO_MESSAGE = (yearLength: number, year: string): string =>
  `距首次记录过去了 ${yearLength} 年 ` +
  (year === 'Total' ? '' : `，地图展示的是 ${year} 年的轨迹`);

const ENGLISH_INFO_MESSAGE = (yearLength: number, year: string): string =>
  `Logged ${yearLength} Years of Outdoor Journey` +
  (year === 'Total' ? '' : `, the map show routes in ${year}`);

// English is not supported for location info messages yet
const CHINESE_LOCATION_INFO_MESSAGE_FIRST =
  '我去过了一些地方，希望随着时间推移，地图点亮的地方越来越多';
const CHINESE_LOCATION_INFO_MESSAGE_SECOND = '不要停下来，不要停下探索的脚步';

const INFO_MESSAGE = IS_CHINESE ? CHINESE_INFO_MESSAGE : ENGLISH_INFO_MESSAGE;
const FULL_MARATHON_RUN_TITLE = IS_CHINESE ? '全程马拉松' : 'Full Marathon';
const HALF_MARATHON_RUN_TITLE = IS_CHINESE ? '半程马拉松' : 'Half Marathon';
const RUN_TITLE = IS_CHINESE ? '跑步' : 'Run';
const TRAIL_RUN_TITLE = IS_CHINESE ? '越野跑' : 'Trail Run';
const SWIM_TITLE = IS_CHINESE ? '游泳' : 'Swim';
const RIDE_TITLE = IS_CHINESE ? '骑行' : 'Ride';
const INDOOR_RIDE_TITLE = IS_CHINESE ? '室内骑行' : 'Indoor Ride';
const VIRTUAL_RIDE_TITLE = IS_CHINESE ? '虚拟骑行' : 'Virtual Ride';
const HIKE_TITLE = IS_CHINESE ? '徒步' : 'Hike';
const ROWING_TITLE = IS_CHINESE ? '划船' : 'Rowing';
const KAYAKING_TITLE = IS_CHINESE ? '皮划艇' : 'Kayaking';
const SNOWBOARD_TITLE = IS_CHINESE ? '单板滑雪' : 'Snowboard';
const SKI_TITLE = IS_CHINESE ? '双板滑雪' : 'Ski';
const WORKOUT_TITLE = IS_CHINESE ? '健身' : 'Workout';
const ROAD_TRIP_TITLE = IS_CHINESE ? '自驾' : 'RoadTrip';
const FLIGHT_TITLE = IS_CHINESE ? '飞行' : 'Flight';
const TRAIN_TITLE = IS_CHINESE ? '火车' : 'Train';
const RUN_TREADMILL_TITLE = IS_CHINESE ? '跑步机' : 'Treadmill Run';
const ALL_TITLE = IS_CHINESE ? '所有' : 'All';
const ACTIVITY_COUNT_TITLE = IS_CHINESE ? '活动次数' : 'Activity Count';
const MAX_DISTANCE_TITLE = IS_CHINESE ? '最远距离' : 'Max Distance';
const MAX_SPEED_TITLE = IS_CHINESE ? '最快速度' : 'Max Speed';
const TOTAL_TIME_TITLE = IS_CHINESE ? '总时间' : 'Total Time';
const AVERAGE_SPEED_TITLE = IS_CHINESE ? '平均速度' : 'Average Speed';
const TOTAL_DISTANCE_TITLE = IS_CHINESE ? '总距离' : 'Total Distance';
const AVERAGE_DISTANCE_TITLE = IS_CHINESE ? '平均距离' : 'Average Distance';
const TOTAL_ELEVATION_GAIN_TITLE = IS_CHINESE
  ? '总海拔爬升'
  : 'Total Elevation Gain';
const AVERAGE_HEART_RATE_TITLE = IS_CHINESE ? '平均心率' : 'Average Heart Rate';
const YEARLY_TITLE = IS_CHINESE ? 'Year' : 'Yearly';
const MONTHLY_TITLE = IS_CHINESE ? 'Month' : 'Monthly';
const WEEKLY_TITLE = IS_CHINESE ? 'Week' : 'Weekly';
const DAILY_TITLE = IS_CHINESE ? 'Day' : 'Daily';
const LOCATION_TITLE = IS_CHINESE ? 'Location' : 'Location';
const HOME_PAGE_TITLE = IS_CHINESE ? '首页' : 'Home';

const LOADING_TEXT = IS_CHINESE ? '加载中...' : 'Loading...';

const RUN_TITLES = {
  FULL_MARATHON_RUN_TITLE,
  HALF_MARATHON_RUN_TITLE,
  RUN_TITLE,
  TRAIL_RUN_TITLE,

  SWIM_TITLE,
  RIDE_TITLE,
  INDOOR_RIDE_TITLE,
  VIRTUAL_RIDE_TITLE,
  HIKE_TITLE,
  ROWING_TITLE,
  KAYAKING_TITLE,
  SNOWBOARD_TITLE,
  SKI_TITLE,
  WORKOUT_TITLE,
  ROAD_TRIP_TITLE,
  FLIGHT_TITLE,
  TRAIN_TITLE,
  RUN_TREADMILL_TITLE,
  ALL_TITLE,
};

const TYPES_MAPPING: Record<string, string> = {
  Run: RUN_TITLES.RUN_TITLE,
  'Trail Run': RUN_TITLES.TRAIL_RUN_TITLE,
  TrailRun: RUN_TITLES.TRAIL_RUN_TITLE,
  Swim: RUN_TITLES.SWIM_TITLE,
  Ride: RUN_TITLES.RIDE_TITLE,
  VirtualRide: RUN_TITLES.VIRTUAL_RIDE_TITLE,
  'Indoor Ride': RUN_TITLES.INDOOR_RIDE_TITLE,
  Hike: RUN_TITLES.HIKE_TITLE,
  Rowing: RUN_TITLES.ROWING_TITLE,
  Kayaking: RUN_TITLES.KAYAKING_TITLE,
  Snowboard: RUN_TITLES.SNOWBOARD_TITLE,
  Ski: RUN_TITLES.SKI_TITLE,
  Workout: RUN_TITLES.WORKOUT_TITLE,
  RoadTrip: RUN_TITLES.ROAD_TRIP_TITLE,
  Flight: RUN_TITLES.FLIGHT_TITLE,
  Train: RUN_TITLES.TRAIN_TITLE,
  'Treadmill Run': RUN_TITLES.RUN_TREADMILL_TITLE,
  all: RUN_TITLES.ALL_TITLE,
};

const ACTIVITY_TOTAL = {
  ACTIVITY_COUNT_TITLE,
  MAX_DISTANCE_TITLE,
  MAX_SPEED_TITLE,
  TOTAL_TIME_TITLE,
  AVERAGE_SPEED_TITLE,
  TOTAL_DISTANCE_TITLE,
  AVERAGE_DISTANCE_TITLE,
  TOTAL_ELEVATION_GAIN_TITLE,
  AVERAGE_HEART_RATE_TITLE,
  YEARLY_TITLE,
  MONTHLY_TITLE,
  WEEKLY_TITLE,
  DAILY_TITLE,
  LOCATION_TITLE,
};

export {
  USE_GOOGLE_ANALYTICS,
  GOOGLE_ANALYTICS_TRACKING_ID,
  CHINESE_LOCATION_INFO_MESSAGE_FIRST,
  CHINESE_LOCATION_INFO_MESSAGE_SECOND,
  MAPBOX_TOKEN,
  MUNICIPALITY_CITIES_ARR,
  MAP_LAYER_LIST,
  IS_CHINESE,
  ROAD_LABEL_DISPLAY,
  INFO_MESSAGE,
  RUN_TITLES,
  USE_ANIMATION_FOR_GRID,
  USE_DASH_LINE,
  LINE_OPACITY,
  MAP_HEIGHT,
  PRIVACY_MODE,
  LIGHTS_ON,
  SHOW_ELEVATION_GAIN,
  RICH_TITLE,
  ACTIVITY_TOTAL,
  TYPES_MAPPING,
  HOME_PAGE_TITLE,
  LOADING_TEXT,
};

const green = 'rgb(0,237,94)';
const cyan = 'rgb(112,243,255)';
const dark_vanilla = 'rgb(228,212,220)';
const gold = 'rgb(242,190,69)';
const purple = 'rgb(154,118,252)';
const purple2 = 'rgb(127, 34, 254)';
const veryPeri = 'rgb(105,106,173)'; //长春花蓝
const red = 'rgb(255,0,0)'; //大红色

// If your map has an offset please change this line
// issues #92 and #198
export const NEED_FIX_MAP = false;
export const MAIN_COLOR = green;
export const MAIN_COLOR_LIGHT = purple2;

// Helper function to get theme-aware SINGLE_RUN_COLOR
export const getRuntimeSingleColor = (
  typeColor: string[] = [MAIN_COLOR, MAIN_COLOR_LIGHT]
): string => {
  if (typeof document === 'undefined') return typeColor[0];

  const dataTheme = document.documentElement.getAttribute('data-theme');
  const savedTheme = localStorage.getItem('theme');

  // Determine current theme (default to dark)
  const isDark =
    dataTheme === 'dark' ||
    (!dataTheme && savedTheme === 'dark') ||
    (!dataTheme && !savedTheme);

  return isDark ? typeColor[0] : typeColor[1];
};

// Dashboard-compatible activity route colors.
export const DASHBOARD_RUN_COLOR = '#f97316';
export const DASHBOARD_RIDE_COLOR = '#3b82f6';
export const DASHBOARD_HIKE_COLOR = '#22c55e';
export const DASHBOARD_TRAIL_RUN_COLOR = '#eab308';
export const DASHBOARD_TRAIL_RUN_COLOR_LIGHT = '#a16207';
export const DASHBOARD_WORKOUT_COLOR = '#c026d3';

// Legacy export for backwards compatibility
export const RUN_COLOR = [DASHBOARD_RUN_COLOR, DASHBOARD_RUN_COLOR];
export const RIDE_COLOR = [DASHBOARD_RIDE_COLOR, DASHBOARD_RIDE_COLOR];
export const VIRTUAL_RIDE_COLOR = [veryPeri, veryPeri];
export const HIKE_COLOR = [DASHBOARD_HIKE_COLOR, DASHBOARD_HIKE_COLOR];
export const SWIM_COLOR = [gold, gold];
export const ROWING_COLOR = [cyan, cyan];
export const ROAD_TRIP_COLOR = [purple, purple];
export const FLIGHT_COLOR = [dark_vanilla, dark_vanilla];
export const KAYAKING_COLOR = [red, red];
export const SNOWBOARD_COLOR = [dark_vanilla, dark_vanilla];
export const TRAIL_RUN_COLOR = [
  DASHBOARD_TRAIL_RUN_COLOR,
  DASHBOARD_TRAIL_RUN_COLOR_LIGHT,
];
export const WORKOUT_COLOR = [DASHBOARD_WORKOUT_COLOR, DASHBOARD_WORKOUT_COLOR];
export const PROVINCE_FILL_COLOR = '#47b8e0';
export const COUNTRY_FILL_COLOR = dark_vanilla;

// Static color constants
export const RUN_COLOR_LIGHT = DASHBOARD_RUN_COLOR;
export const RUN_COLOR_DARK = DASHBOARD_RUN_COLOR;
export const CYCLING_COLOR_LIGHT = DASHBOARD_RIDE_COLOR;
export const CYCLING_COLOR_DARK = DASHBOARD_RIDE_COLOR;
// Single run animation colors
export const SINGLE_RUN_COLOR_LIGHT = DASHBOARD_RUN_COLOR;
export const SINGLE_RUN_COLOR_DARK = DASHBOARD_RUN_COLOR;
export const RUN_TRAIL_COLOR = DASHBOARD_TRAIL_RUN_COLOR;
export const CYCLING_COLOR = DASHBOARD_RIDE_COLOR;
export const HIKING_COLOR = DASHBOARD_HIKE_COLOR;
export const WALKING_COLOR = HIKING_COLOR;
export const SWIMMING_COLOR = 'rgb(255,51,51)';

export const getCyclingColor = (): string => {
  return DASHBOARD_RIDE_COLOR;
};

export const getRuntimeRunColor = (): string => {
  return DASHBOARD_RUN_COLOR;
};

// 底图切换设置。顺序中只保留需要的档位，至少保留一项。
export const MAP_STYLE_ORDER: [MapStyleVariant, ...MapStyleVariant[]] = [
  'classic',
  'standard',
  'satellite',
];
export const DEFAULT_MAP_STYLE: MapStyleVariant = 'classic';

// 每档可单独指定供应商、浅色和深色底图。可用样式见下方 MAP_TILE_STYLES。
export const MAP_STYLE_PRESETS = {
  classic: {
    vendor: 'mapbox',
    light: 'light-v11',
    dark: 'dark-v11',
    label: {
      fr: 'Carte classique',
      ja: 'クラシック地図',
      zh: '经典地图',
      en: 'classic map',
    },
    shortLabel: { fr: 'Classique', ja: '標準地図', zh: '经典', en: 'Classic' },
  },
  standard: {
    vendor: 'mapbox',
    light: 'standard',
    dark: 'standard',
    label: {
      fr: 'Mapbox Standard',
      ja: 'Mapbox Standard',
      zh: 'Mapbox Standard',
      en: 'Mapbox Standard',
    },
    shortLabel: { fr: 'Standard', ja: '標準', zh: '标准', en: 'Standard' },
  },
  satellite: {
    vendor: 'mapbox',
    light: 'standard-satellite',
    dark: 'standard-satellite',
    label: {
      fr: 'Carte satellite',
      ja: '衛星地図',
      zh: '卫星地图',
      en: 'satellite map',
    },
    shortLabel: { fr: 'Satellite', ja: '衛星', zh: '卫星', en: 'Satellite' },
  },
} satisfies Record<string, MapStylePreset>;

// 轨迹样式按实际底图选择。宽度单位为像素，描边宽度为单侧宽度。
export const MAP_ROUTE_STYLES = {
  classic: {
    width: 2,
    overviewWidth: 1,
    workoutOverviewWidth: 1.5,
    animatedWidth: 3,
    opacity: LINE_OPACITY,
    blur: 1,
    outlineWidth: 0,
    outlineOpacity: 0,
    animatedOutlineOpacity: 0,
    transitOpacity: 0.45,
    animatedTransitOpacity: 0.6,
    transitOutlineOpacity: 0,
  },
  standard: {
    width: 2.75,
    overviewWidth: 1.5,
    animatedWidth: 3.75,
    opacity: 0.9,
    blur: 0.2,
    outlineWidth: 0.65,
    outlineOpacity: 0.5,
    animatedOutlineOpacity: 0.7,
    transitOpacity: 0.65,
    animatedTransitOpacity: 0.75,
    transitOutlineOpacity: 0.3,
  },
  satellite: {
    width: 3,
    overviewWidth: 2,
    animatedWidth: 3.5,
    opacity: 1,
    blur: 0.2,
    outlineWidth: 0.75,
    outlineOpacity: 0.82,
    animatedOutlineOpacity: 0.88,
    transitOpacity: 0.65,
    animatedTransitOpacity: 0.72,
    transitOutlineOpacity: 0.35,
  },
};

// 地铁图层按底图调整。width 对应缩放级别 6、10、14 的线宽（像素）。
export const MAP_SUBWAY_STYLES = {
  default: {
    width: [0.6, 2, 5],
    opacity: 0.5,
    emissive: 0,
    outlineWidth: 0,
    stationRadius: 2,
    transferRadius: 3.5,
    strokeWidth: 1.5,
  },
  standard: {
    width: [0.9, 2.8, 5.5],
    opacity: 0.92,
    emissive: 1,
    outlineWidth: 0.75,
    stationRadius: 2.5,
    transferRadius: 4,
    strokeWidth: 2,
  },
} as const;

// Standard 普通底图配色可选 default、faded、monochrome。卫星图只跟随光照。
export const MAP_STANDARD_THEMES = {
  light: 'default',
  dark: 'default',
} satisfies Record<'light' | 'dark', 'default' | 'faded' | 'monochrome'>;

export const MAP_LIGHT_PRESETS = { light: 'day', dark: 'night' } as const;

const MAP_TILE_TOKENS = {
  mapbox: MAPBOX_TOKEN,
  maptiler: 'QSJmMHyD7K7MFFKdx5qO',
  stadiamaps: '',
} satisfies Record<MapTileVendor, string>;

export const MAP_TILE_STYLES = {
  maptiler: {
    'dataviz-light': 'https://api.maptiler.com/maps/dataviz/style.json?key=',
    'dataviz-dark':
      'https://api.maptiler.com/maps/dataviz-dark/style.json?key=',
    'basic-light': 'https://api.maptiler.com/maps/basic-v2/style.json?key=',
    'basic-dark': 'https://api.maptiler.com/maps/basic-v2-dark/style.json?key=',
    'streets-light': 'https://api.maptiler.com/maps/streets-v2/style.json?key=',
    'streets-dark':
      'https://api.maptiler.com/maps/streets-v2-dark/style.json?key=',
    'outdoor-light': 'https://api.maptiler.com/maps/outdoor-v2/style.json?key=',
    'outdoor-dark':
      'https://api.maptiler.com/maps/outdoor-v2-dark/style.json?key=',
    'bright-light': 'https://api.maptiler.com/maps/bright-v2/style.json?key=',
    'bright-dark':
      'https://api.maptiler.com/maps/bright-v2-dark/style.json?key=',
    'topo-light': 'https://api.maptiler.com/maps/topo-v2/style.json?key=',
    'topo-dark': 'https://api.maptiler.com/maps/topo-v2-dark/style.json?key=',
    'winter-light': 'https://api.maptiler.com/maps/winter-v2/style.json?key=',
    'winter-dark':
      'https://api.maptiler.com/maps/winter-v2-dark/style.json?key=',
    hybrid: 'https://api.maptiler.com/maps/hybrid/style.json?key=',
  },

  // https://docs.stadiamaps.com/themes/
  stadiamaps: {
    // light
    alidade_smooth:
      'https://tiles.stadiamaps.com/styles/alidade_smooth.json?api_key=',
    alidade_smooth_dark:
      'https://tiles.stadiamaps.com/styles/alidade_smooth_dark.json?api_key=',
    alidade_satellite:
      'https://tiles.stadiamaps.com/styles/alidade_satellite.json?api_key=',
  },

  // https://docs.mapbox.com/api/maps/styles/
  mapbox: {
    standard: 'mapbox://styles/mapbox/standard',
    'standard-satellite': 'mapbox://styles/mapbox/standard-satellite',
    'dark-v11': 'mapbox://styles/mapbox/dark-v11',
    'light-v11': 'mapbox://styles/mapbox/light-v11',
    'streets-v12': 'mapbox://styles/mapbox/streets-v12',
    'outdoors-v12': 'mapbox://styles/mapbox/outdoors-v12',
    'satellite-v9': 'mapbox://styles/mapbox/satellite-v9',
    'navigation-day-v1': 'mapbox://styles/mapbox/navigation-day-v1',
    'navigation-night-v1': 'mapbox://styles/mapbox/navigation-night-v1',
    'satellite-streets-v12': 'mapbox://styles/mapbox/satellite-streets-v12',
  },
};

type MapTileVendor = keyof typeof MAP_TILE_STYLES;
type MapStylePreset = {
  [V in MapTileVendor]: {
    vendor: V;
    light: keyof (typeof MAP_TILE_STYLES)[V];
    dark: keyof (typeof MAP_TILE_STYLES)[V];
    label: { zh: string; en: string; fr: string; ja: string };
    shortLabel: { zh: string; en: string; fr: string; ja: string };
  };
}[MapTileVendor];

export type MapStyleVariant = keyof typeof MAP_STYLE_PRESETS;

export const INITIAL_MAP_STYLE = MAP_STYLE_ORDER.includes(DEFAULT_MAP_STYLE)
  ? DEFAULT_MAP_STYLE
  : MAP_STYLE_ORDER[0];

const satelliteStyles = new Set([
  MAP_TILE_STYLES.mapbox['standard-satellite'],
  MAP_TILE_STYLES.mapbox['satellite-v9'],
  MAP_TILE_STYLES.mapbox['satellite-streets-v12'],
  MAP_TILE_STYLES.maptiler.hybrid,
  MAP_TILE_STYLES.stadiamaps.alidade_satellite,
]);

export function resolveMapStyle(
  variant: MapStyleVariant,
  mode: 'light' | 'dark'
) {
  const preset = MAP_STYLE_PRESETS[variant];
  const { vendor } = preset;
  const styles: Record<string, string> = MAP_TILE_STYLES[vendor];
  const name = preset[mode];
  const token = MAP_TILE_TOKENS[vendor];
  if (!token || !Object.hasOwn(styles, name)) {
    console.error(
      `Invalid ${vendor} style "${name}" or missing token. Using Mapbox fallback.`
    );
    return {
      url: MAP_TILE_STYLES.mapbox[`${mode}-v11`],
      isSatelliteMap: false,
    };
  }
  const style = styles[name];
  return {
    url: vendor === 'mapbox' ? style : style + token,
    isSatelliteMap: satelliteStyles.has(style),
  };
}

export const isStandardMapStyle = (url: string) =>
  url === MAP_TILE_STYLES.mapbox.standard ||
  url === MAP_TILE_STYLES.mapbox['standard-satellite'];

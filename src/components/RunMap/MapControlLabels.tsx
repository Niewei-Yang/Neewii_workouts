import { useLayoutEffect } from 'react';
import { useMap } from 'react-map-gl/mapbox';
import { useLocale } from '@/components/Dashboard/hooks/useLocale';

const controls = [
  ['fullscreen', '进入全屏', 'Enter fullscreen', 'Plein écran', '全画面表示'],
  [
    'shrink',
    '退出全屏',
    'Exit fullscreen',
    'Quitter le plein écran',
    '全画面を終了',
  ],
  ['zoom-in', '放大地图', 'Zoom in', 'Zoom avant', '拡大'],
  ['zoom-out', '缩小地图', 'Zoom out', 'Zoom arrière', '縮小'],
  [
    'compass',
    '重置为正北朝上',
    'Reset bearing to north',
    'Orienter au nord',
    '北を上にする',
  ],
  [
    'geolocate:enabled',
    '定位到我的位置',
    'Find my location',
    'Ma position',
    '現在地',
  ],
  [
    'geolocate:disabled',
    '无法定位，请检查定位权限和安全连接',
    'Location unavailable. Check location permissions and your secure connection.',
    'Vérifiez les autorisations de localisation et la connexion sécurisée.',
    '位置情報の権限と接続を確認してください。',
  ],
  [
    'attrib-button',
    '显示或隐藏地图版权信息',
    'Toggle map attribution',
    'Afficher les sources',
    '地図の出典を表示',
  ],
];

// Mapbox creates these buttons asynchronously and rewrites their labels on state changes.
export default function MapControlLabels() {
  const { current: map } = useMap();
  const { locale } = useLocale();

  useLayoutEffect(() => {
    const root = map
      ?.getContainer()
      .querySelector('.mapboxgl-control-container');
    if (!root) return;
    const update = () => {
      for (const [selector, zh, en, fr, ja] of controls) {
        const button = root.querySelector<HTMLButtonElement>(
          `button.mapboxgl-ctrl-${selector}`
        );
        if (!button) continue;
        const label = { zh, en, fr, ja }[locale];
        button.title = label;
        button.setAttribute('aria-label', label);
        button.firstElementChild?.removeAttribute('title');
      }
    };
    update();
    const observer = new MutationObserver(update);
    observer.observe(root, {
      subtree: true,
      childList: true,
      attributeFilter: ['class', 'disabled'],
    });
    return () => observer.disconnect();
  }, [map, locale]);

  return null;
}

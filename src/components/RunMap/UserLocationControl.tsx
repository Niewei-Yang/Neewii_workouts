import { localize } from '@/components/Dashboard/i18n';
import { useState } from 'react';
import { GeolocateControl, NavigationControl } from 'react-map-gl/mapbox';
import { useLocale } from '@/components/Dashboard/hooks/useLocale';
import styles from './style.module.css';

const UserLocationControl = () => {
  const { locale } = useLocale();
  const dismiss = localize(
    locale,
    '关闭定位提示',
    'Dismiss location message',
    'Fermer le message',
    '位置情報の通知を閉じる'
  );
  const [error, setError] = useState<number | null>(null);
  const messages: Record<number, string> = {
    1: localize(
      locale,
      '定位权限被拒绝，请在浏览器的网站设置中允许定位后刷新页面。',
      'Location access was denied. Allow location in your browser’s site settings, then reload.',
      'Activez la localisation dans les paramètres du site puis actualisez la page.',
      'ブラウザで位置情報を許可し、再読み込みしてください。'
    ),
    3: localize(
      locale,
      '定位超时，请检查设备的定位服务，或到信号较好的地方重试。',
      'Location timed out. Check your device’s location services or try again with a better signal.',
      'Délai dépassé. Vérifiez la localisation ou réessayez avec un meilleur signal.',
      'タイムアウトしました。位置情報の設定を確認し、電波の良い場所で再試行してください。'
    ),
  };
  const unavailable = localize(
    locale,
    '暂时无法获取位置，请确认设备已开启定位服务后重试。',
    'Location is unavailable. Enable your device’s location services and try again.',
    'Position indisponible. Vérifiez la localisation et réessayez.',
    '現在地を取得できません。位置情報を有効にして再試行してください。'
  );

  return (
    <>
      <GeolocateControl
        position="bottom-left"
        // Leave room for the route title and attribution at the bottom.
        style={{ margin: '0 0 40px 10px' }}
        positionOptions={{
          enableHighAccuracy: true,
          maximumAge: 0,
          timeout: 15000,
        }}
        fitBoundsOptions={{ maxZoom: 16 }}
        trackUserLocation
        showUserLocation
        showAccuracyCircle
        onGeolocate={() => setError(null)}
        onTrackUserLocationStart={() => setError(null)}
        onError={(event) => setError(event.code)}
      />
      {/* Mapbox stacks bottom controls upwards in the order they are added. */}
      <NavigationControl position="bottom-left" showZoom={false} />
      {error !== null && (
        <div className={styles.userLocationMessage} role="alert">
          <span>{messages[error] ?? unavailable}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label={dismiss}
            title={dismiss}
          >
            ×
          </button>
        </div>
      )}
    </>
  );
};

export default UserLocationControl;

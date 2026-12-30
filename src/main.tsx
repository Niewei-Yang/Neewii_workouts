import { LocaleProvider } from '@/components/Dashboard/hooks/useLocale';
import React, { lazy, Suspense, useSyncExternalStore } from 'react';
import ReactDOM from 'react-dom/client';
import {
  Navigate,
  Outlet,
  RouterProvider,
  createBrowserRouter,
  useLocation,
  useRouteError,
} from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import ReactGA from 'react-ga4';
import { useTracks } from './hooks/useTracks';
import type { Activity } from './utils/utils';
import loadRecords from 'virtual:activity-downloads';
import { ActivityRecords } from './hooks/useActivityRecords';
import { ActivityDownloadError, retry } from './utils/downloadActivities';
import {
  GOOGLE_ANALYTICS_TRACKING_ID,
  USE_GOOGLE_ANALYTICS,
} from './utils/const';
import { withOptionalGAPageTracking } from './utils/trackRoute';
import { getHomeView } from './hooks/useHomeView';
import '@/styles/index.css';

const worker =
  import.meta.env.PROD && 'serviceWorker' in navigator
    ? navigator.serviceWorker
        .register(import.meta.env.BASE_URL + 'sw.js')
        .then(() => navigator.serviceWorker.ready)
        .catch(() => null)
    : null;
function rememberPage() {
  void worker?.then((registration) => {
    const base = new URL(import.meta.env.BASE_URL + 'assets/', location.origin)
      .href;
    const files = performance
      .getEntriesByType('resource')
      .map((entry) => entry.name)
      .filter((url) => url.startsWith(base) && /\.(js|css|json)$/.test(url));
    registration?.active?.postMessage([...new Set(files)]);
  });
}

let records: ReturnType<typeof loadRecords> | undefined;
let downloadStatus = '';
const progress = new EventTarget();
function reportProgress(message: string) {
  downloadStatus = message;
  progress.dispatchEvent(new Event('change'));
}
function subscribe(listener: () => void) {
  progress.addEventListener('change', listener);
  return () => progress.removeEventListener('change', listener);
}

function WithTracks({
  records,
  children,
}: {
  records: Activity[];
  children: React.ReactNode;
}) {
  const { search } = useLocation();
  const { activities, notice } = useTracks(
    records,
    new URLSearchParams(search).get('year') || undefined
  );
  return (
    <ActivityRecords.Provider value={activities}>
      {notice}
      {children}
    </ActivityRecords.Provider>
  );
}

function revealPage() {
  document.getElementById('home-preview')?.remove();
}

function activityPage(
  loadPage: () => Promise<{ default: React.ComponentType }>,
  classic = false
) {
  return lazy(async () => {
    records ??= loadRecords(reportProgress)
      .then((activities) => {
        reportProgress('');
        return activities;
      })
      .catch((error) => {
        reportProgress('');
        records = undefined;
        throw error;
      });
    const [{ default: Page }, activities] = await Promise.all([
      retry(loadPage),
      records,
    ]);
    rememberPage();
    return {
      default: function LoadedPage() {
        React.useLayoutEffect(revealPage, []);
        return classic ? (
          <ActivityRecords.Provider value={activities}>
            <Page />
          </ActivityRecords.Provider>
        ) : (
          <WithTracks records={activities}>
            <Page />
          </WithTracks>
        );
      },
    };
  });
}

const Classic = activityPage(() => import('./pages'), true);
const Review = import.meta.env.DEV
  ? activityPage(() => import('./components/YearInReview'), true)
  : null;
const Summary = activityPage(() => import('./pages/total'));
const Dashboard = activityPage(() => import('./pages/dashboard'));
const NotFound = lazy(() => import('./pages/404'));

function PreferredPage({ summary = false }: { summary?: boolean }) {
  const { search, hash } = useLocation();
  if (getHomeView() === 'dashboard') {
    return (
      <Navigate
        to={{
          pathname: summary ? '/dashboard/summary' : '/dashboard',
          search,
          hash,
        }}
        replace
      />
    );
  }
  return summary ? <Summary /> : <Classic />;
}

function LoadingStatus({ error }: { error?: unknown }) {
  const status = useSyncExternalStore(subscribe, () => downloadStatus);
  const check = new URL(
    import.meta.env.BASE_URL + 'connection-check.html',
    location.origin
  );
  if (error instanceof ActivityDownloadError)
    check.searchParams.set('file', error.url);
  return (
    <main className="mx-auto mt-24 max-w-lg p-6" data-loading="">
      <p role="status">
        {error ? '页面未能打开。' : '正在加载页面和运动记录…'}
      </p>
      {!error && status && <p>{status}</p>}
      {error instanceof Error && <p className="break-words">{error.message}</p>}
      <p className="mt-3">
        <button type="button" onClick={() => location.reload()}>
          重新加载
        </button>
        {' · '}
        <a href={check.href}>检查页面资源连接</a>
      </p>
    </main>
  );
}

function RouteError() {
  const error = useRouteError();
  React.useLayoutEffect(revealPage, []);
  React.useEffect(() => {
    if (
      !(error instanceof TypeError) ||
      !/(module|import|fetch)/i.test(error.message)
    )
      return;
    try {
      const key = 'workouts-retry';
      if (Date.now() - Number(sessionStorage.getItem(key)) > 60000) {
        sessionStorage.setItem(key, String(Date.now()));
        location.reload();
      }
    } catch {
      /* Storage may be disabled. */
    }
  }, [error]);
  return <LoadingStatus error={error} />;
}

if (USE_GOOGLE_ANALYTICS) ReactGA.initialize(GOOGLE_ANALYTICS_TRACKING_ID);

const routes = createBrowserRouter(
  [
    {
      element: (
        <Suspense fallback={<LoadingStatus />}>
          {withOptionalGAPageTracking(<Outlet />)}
        </Suspense>
      ),
      errorElement: <RouteError />,
      children: [
        { index: true, element: <PreferredPage /> },
        ...(Review
          ? [{ path: 'year-in-review/:year', element: <Review /> }]
          : []),
        { path: 'classic', element: <Classic /> },
        { path: 'dashboard/:section?', element: <Dashboard /> },
        { path: 'summary', element: <PreferredPage summary /> },
        { path: 'classic/summary', element: <Summary /> },
        { path: '*', element: <NotFound /> },
      ],
    },
  ],
  { basename: import.meta.env.BASE_URL }
);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HelmetProvider>
      <LocaleProvider>
        <RouterProvider router={routes} />
      </LocaleProvider>
    </HelmetProvider>
  </React.StrictMode>
);

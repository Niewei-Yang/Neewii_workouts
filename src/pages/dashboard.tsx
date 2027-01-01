import { localize } from '@/components/Dashboard/i18n';
import { lazy, Suspense, useMemo, useRef } from 'react';
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { Analytics } from '@vercel/analytics/react';
import useActivities from '@/hooks/useActivities';
import useSiteMetadata from '@/hooks/useSiteMetadata';
import { useHomeView } from '@/hooks/useHomeView';
import { useTheme } from '@/hooks/useTheme';
import { isActivityExcludedFromTotals, type Activity } from '@/utils/utils';
import HomeViewSwitch from '@/components/HomeViewSwitch';
import { REPORT_PATH, REPORT_YEAR } from '@/components/YearInReview/edition';
import LanguageSelect from '@/components/LanguageSelect';
import {
  LocaleProvider,
  useLocale,
} from '@/components/Dashboard/hooks/useLocale';
import { extractProvince } from '@/components/Dashboard/hooks/useActivities';
import { StatsCards } from '@/components/Dashboard/components/StatsCards';
import { ContributionHeatmap } from '@/components/Dashboard/components/ContributionHeatmap';
import { ActivityLog } from '@/components/Dashboard/components/ActivityLog';
import { ProfileCard } from '@/components/Dashboard/components/ProfileCard';
import { ChinaMap } from '@/components/Dashboard/components/ChinaMap';
import { RouteMap } from '@/components/Dashboard/components/RouteMap';
import { RunningScatter } from '@/components/Dashboard/components/RunningScatter';
import { PersonalBest } from '@/components/Dashboard/components/PersonalBest';
import { rolling5kSeconds } from '@/components/Dashboard/utils/personalBests';
import {
  isRunning,
  activityTypeLabel,
  matchesActivityFilter,
  orderActivityTypes,
} from '@/components/Dashboard/utils/activityTypes';
import '@/components/Dashboard/index.css';
import { TimelineRouteProvider } from '@/components/Dashboard/hooks/useTimelineRoutePosition';

const TracksPage = lazy(() =>
  import('@/components/Dashboard/components/TracksPage').then((module) => ({
    default: module.TracksPage,
  }))
);
const SummaryPage = lazy(() =>
  import('@/components/Dashboard/components/SummaryPage').then((module) => ({
    default: module.SummaryPage,
  }))
);

function YearInReviewLink() {
  const location = useLocation();
  const { locale } = useLocale();
  return (
    <Link
      className="review-link"
      to={
        REPORT_PATH +
        (locale === 'ja' || locale === 'fr' ? '?lang=' + locale : '')
      }
      state={{
        returnTo: location.pathname + location.search + location.hash,
      }}
    >
      <svg
        className="review-route"
        viewBox="0 0 36 24"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M4 18 12 7Q14 4 15 8L16 14Q17 18 20 15L29 6"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="4" cy="18" r="2.5" fill="currentColor" />
        <circle
          cx="29"
          cy="6"
          r="3"
          stroke="currentColor"
          strokeWidth="2"
          fill="#ceff00"
        />
      </svg>
      <strong>{REPORT_YEAR}</strong>
      {localize(
        locale,
        '年度回顾',
        'Year in review',
        'Bilan annuel',
        '年間レポート'
      )}
      <svg
        className="review-arrow"
        width="14"
        height="14"
        viewBox="0 0 16 16"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M3 13 13 3M4 3H13V12"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </Link>
  );
}

const DashboardContent = () => {
  useHomeView('dashboard');
  const { activities, years, thisYear } = useActivities();
  const { siteTitle, description, keywords } = useSiteMetadata();
  const { theme, setTheme } = useTheme();
  const { locale, setLocale, t } = useLocale();
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const routeSection = useRef<HTMLDivElement>(null);
  const types = useMemo(
    () => ['Race', ...orderActivityTypes(activities.map((a) => a.type))],
    [activities]
  );
  const filter = types.includes(params.get('type') || '')
    ? params.get('type')!
    : 'all';
  const year = years.includes(params.get('year') || '')
    ? Number(params.get('year'))
    : null;
  const selectedId = /^#run_\d+$/.test(location.hash)
    ? Number(location.hash.slice(5))
    : null;
  const selected = activities.find((a) => a.run_id === selectedId) || null;
  const province = params.get('province');
  const page = location.pathname.endsWith('/summary')
    ? 'summary'
    : params.get('page') === 'tracks'
      ? 'tracks'
      : 'home';
  const filtered = useMemo(
    () =>
      activities.filter(
        (a) =>
          matchesActivityFilter(a, filter) &&
          (year === null || a.start_date_local.startsWith(String(year)))
      ),
    [activities, filter, year]
  );
  const exercise = useMemo(
    () => filtered.filter((a) => !isActivityExcludedFromTotals(a.type)),
    [filtered]
  );
  const allExercise = useMemo(
    () => activities.filter((a) => !isActivityExcludedFromTotals(a.type)),
    [activities]
  );
  const running = useMemo(
    () => activities.filter((a) => isRunning(a.type)),
    [activities]
  );
  const fiveKSeconds = useMemo(
    () => (selected ? rolling5kSeconds(running, selected) : undefined),
    [running, selected]
  );
  const provinceFiltered = useMemo(
    () =>
      province
        ? filtered.filter(
            (a) => extractProvince(a.location_country) === province
          )
        : filtered,
    [filtered, province]
  );
  const update = (values: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    Object.entries(values).forEach(([key, value]) =>
      value == null ? next.delete(key) : next.set(key, value)
    );
    navigate({ pathname: '/dashboard', search: next.toString(), hash: '' });
  };
  const selectActivity = (activity: Activity | null, scrollToMap = true) => {
    const next = new URLSearchParams(params);
    if (activity) {
      if (page === 'summary') next.delete('page');
      next.delete('province');
      if (year !== null && !activity.start_date_local.startsWith(String(year)))
        next.set('year', activity.start_date_local.slice(0, 4));
      if (!matchesActivityFilter(activity, filter)) next.delete('type');
    }
    navigate({
      pathname: '/dashboard',
      search: next.toString(),
      hash: activity ? `#run_${activity.run_id}` : '',
    });
    if (
      activity &&
      scrollToMap &&
      page === 'home' &&
      window.matchMedia('(max-width: 1023px)').matches
    ) {
      requestAnimationFrame(() =>
        routeSection.current?.scrollIntoView({
          block: 'start',
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)')
            .matches
            ? 'auto'
            : 'smooth',
        })
      );
    }
  };
  return (
    <div className={`running-dashboard ${theme === 'dark' ? 'dark' : ''}`}>
      <Helmet>
        <html lang={locale === 'zh' ? 'zh-CN' : locale} data-theme={theme} />
        <title>
          {localize(
            locale,
            siteTitle + ' · 新版',
            'Neewii · Workouts',
            'Neewii · Activités',
            'Neewii · 運動記録'
          )}
        </title>
        <meta name="description" content={description} />
        <meta name="keywords" content={keywords} />
      </Helmet>
      <header className="bg-[var(--color-bg)]/70 sticky top-0 z-50 border-b border-[var(--color-border)] backdrop-blur-md">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2 sm:gap-4">
            <Link
              to={
                params.has('lang') ? '/dashboard?lang=' + locale : '/dashboard'
              }
              className="text-xl font-bold max-[375px]:text-lg"
            >
              NEEWII<span className="text-[var(--color-run)]">.</span>PAGE
            </Link>
            {years.includes(String(REPORT_YEAR)) && <YearInReviewLink />}
          </div>
          <nav
            className="flex flex-wrap items-center gap-3 sm:gap-6"
            aria-label={localize(
              locale,
              '主导航',
              'Navigation',
              'Navigation',
              'メインナビ'
            )}
          >
            <button
              type="button"
              className={
                page === 'home'
                  ? 'text-sm font-medium text-[var(--color-accent)]'
                  : 'text-sm text-[var(--color-muted)]'
              }
              onClick={() => update({ page: null })}
            >
              {t('home')}
            </button>
            <button
              type="button"
              className={
                page === 'tracks'
                  ? 'text-sm font-medium text-[var(--color-accent)]'
                  : 'text-sm text-[var(--color-muted)]'
              }
              onClick={() => update({ page: 'tracks' })}
            >
              {t('tracks')}
            </button>
            <Link
              to={
                params.has('lang')
                  ? '/dashboard/summary?lang=' + locale
                  : '/dashboard/summary'
              }
              aria-current={page === 'summary' ? 'page' : undefined}
              className={
                page === 'summary'
                  ? 'text-sm font-medium text-[var(--color-accent)]'
                  : 'text-sm text-[var(--color-muted)]'
              }
            >
              {t('summary')}
            </Link>
            <HomeViewSwitch />
            <button
              type="button"
              aria-label={
                theme === 'dark'
                  ? localize(
                      locale,
                      '切换浅色模式',
                      'Light mode',
                      'Mode clair',
                      'ライトモード'
                    )
                  : localize(
                      locale,
                      '切换深色模式',
                      'Dark mode',
                      'Mode sombre',
                      'ダークモード'
                    )
              }
              className="text-[var(--color-muted)]"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            >
              {theme === 'dark' ? '☼' : '☾'}
            </button>
            <LanguageSelect
              value={locale}
              onChange={(value) => {
                setLocale(value);
                const next = new URLSearchParams(params);
                next.set('lang', value);
                navigate(
                  { search: next.toString(), hash: location.hash },
                  { replace: true, state: location.state }
                );
              }}
            />
            <a
              href="https://github.com/Niewei-Yang/Neewii_workouts"
              aria-label="GitHub"
              className="text-sm text-[var(--color-muted)]"
            >
              GitHub
            </a>
          </nav>
        </div>
      </header>
      <Suspense
        fallback={
          <div role="status" className="p-6">
            {t('loading')}
          </div>
        }
      >
        {page === 'summary' ? (
          <SummaryPage
            activities={allExercise}
            onSelectActivity={selectActivity}
          />
        ) : page === 'tracks' ? (
          <TracksPage
            activities={filtered}
            selectedActivity={selected}
            dark={theme === 'dark'}
            filter={filter}
            onSelectActivity={selectActivity}
            onBack={() => update({ page: null })}
          />
        ) : (
          <main className="mx-auto max-w-[1400px] px-4 py-5 sm:px-6 sm:py-6">
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_360px] xl:grid-cols-[1fr_380px]">
              <div className="min-w-0 space-y-6 overflow-hidden">
                <StatsCards
                  activities={exercise}
                  allActivities={running}
                  year={year}
                  filter="Run"
                  onSelectActivity={selectActivity}
                />
                {!import.meta.env.SSR && (
                  <>
                    <ContributionHeatmap
                      key={filter}
                      activities={filtered}
                      year={
                        year ?? Number(thisYear || new Date().getFullYear())
                      }
                      filter={filter}
                      onSelectActivity={selectActivity}
                    />
                    <div
                      className="flex flex-wrap gap-2"
                      role="group"
                      aria-label={localize(
                        locale,
                        '活动类型',
                        'Sport',
                        'Sport',
                        '種目'
                      )}
                    >
                      {['all', ...types].map((type) => (
                        <button
                          key={type}
                          type="button"
                          aria-pressed={filter === type}
                          onClick={() =>
                            update({
                              type: type === 'all' ? null : type,
                              province: null,
                            })
                          }
                          className={`rounded-full px-3 py-1 text-xs ${filter === type ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)]' : 'bg-[var(--color-border)] text-[var(--color-muted)]'}`}
                        >
                          {type === 'all'
                            ? t('all')
                            : activityTypeLabel(type, locale)}
                        </button>
                      ))}
                    </div>
                    <ActivityLog
                      activities={filtered}
                      fiveKSeconds={fiveKSeconds}
                      years={years.map(Number)}
                      year={year}
                      setYear={(value) =>
                        update({
                          year: value === null ? null : String(value),
                          province: null,
                        })
                      }
                      selectedActivity={selected}
                      onSelectActivity={(activity) =>
                        selectActivity(activity, false)
                      }
                      filter={filter}
                    />
                  </>
                )}
              </div>
              <aside className="flex min-w-0 flex-col gap-6 overflow-hidden">
                <ProfileCard activities={allExercise} filter={filter} />
                {!import.meta.env.SSR && (
                  <>
                    <ChinaMap
                      activities={filtered}
                      filter={filter}
                      selectedProvince={province}
                      onSelectProvince={(value) => update({ province: value })}
                    />
                    <div ref={routeSection} className="scroll-mt-28">
                      <RouteMap
                        activities={provinceFiltered}
                        selectedActivity={selected}
                        onClearSelection={() => selectActivity(null)}
                      />
                    </div>
                    {isRunning(filter) && (
                      <RunningScatter
                        activities={provinceFiltered}
                        selectedActivity={selected}
                        onSelectActivity={selectActivity}
                      />
                    )}
                    <PersonalBest
                      activities={allExercise}
                      onSelectActivity={selectActivity}
                    />
                  </>
                )}
              </aside>
            </div>
          </main>
        )}
      </Suspense>
      {!import.meta.env.SSR && (
        <footer className="border-t border-[var(--color-border)] py-6 text-center text-sm text-[var(--color-muted)]">
          Neewii ·{' '}
          <a href="https://github.com/yihong0618/running_page">
            running_page 3.0
          </a>
        </footer>
      )}
      {import.meta.env.VERCEL && <Analytics />}
    </div>
  );
};
export default function Dashboard() {
  const [params] = useSearchParams();
  return (
    <LocaleProvider dashboard requested={params.get('lang')}>
      <TimelineRouteProvider>
        <DashboardContent />
      </TimelineRouteProvider>
    </LocaleProvider>
  );
}

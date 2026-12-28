import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server.js';
import { HelmetProvider } from 'react-helmet-async';
import { ActivityRecords } from '@/hooks/useActivityRecords';
import { PreviewTheme } from '@/hooks/useTheme';
import { LocaleProvider } from '@/components/Dashboard/hooks/useLocale';
import Classic from '@/pages/index';
import Dashboard from '@/pages/dashboard';
import type { Activity } from '@/utils/utils';

export function renderHomes(records: Activity[]) {
  const previews: string[] = [];
  for (const theme of ['light', 'dark'] as const) {
    for (const view of ['classic', 'dashboard-zh', 'dashboard-en']) {
      const classic = view === 'classic';
      const html = renderToStaticMarkup(
        <StaticRouter location={classic ? '/classic' : '/dashboard'}>
          <HelmetProvider>
            <PreviewTheme.Provider value={theme}>
              <LocaleProvider
                initialLocale={view === 'dashboard-en' ? 'en' : 'zh'}
              >
                <ActivityRecords.Provider value={records}>
                  {classic ? <Classic /> : <Dashboard />}
                </ActivityRecords.Provider>
              </LocaleProvider>
            </PreviewTheme.Provider>
          </HelmetProvider>
        </StaticRouter>
      );
      previews.push(`<template id="home-${view}-${theme}">${html}</template>`);
    }
  }
  return previews.join('');
}

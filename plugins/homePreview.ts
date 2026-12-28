import type { ChunkMetadata } from 'vite/types/metadata';
import { createServer, type Plugin, type ResolvedConfig } from 'vite';
import tsconfigPaths from 'vite-tsconfig-paths';
import { activityChunks } from './activityChunks';

export function homePreview(): Plugin {
  let config: ResolvedConfig;
  return {
    name: 'workouts-home-preview',
    apply: 'build',
    configResolved(resolved) {
      config = resolved;
    },
    transformIndexHtml: {
      order: 'post',
      async handler(html, { bundle }) {
        if (!bundle) return;
        const data = Object.values(bundle).find(
          (file) =>
            file.type === 'asset' && file.names.includes('activities.json')
        );
        if (data?.type !== 'asset') throw new Error('Missing activity summary');
        const renderer = await createServer({
          configFile: false,
          root: config.root,
          base: config.base,
          mode: config.mode,
          appType: 'custom',
          ssr: { noExternal: ['react-helmet-async'] },
          server: { middlewareMode: true, hmr: false, ws: false, watch: null },
          optimizeDeps: { noDiscovery: true },
          plugins: [
            tsconfigPaths({ projects: ['./tsconfig.json'] }),
            activityChunks(),
          ],
        });
        try {
          const { renderHomes } = await renderer.ssrLoadModule(
            '/plugins/renderHomes.tsx'
          );
          const previews = renderHomes(
            JSON.parse(Buffer.from(data.source).toString())
          );
          const styles: Record<string, string[]> = {
            classic: [],
            dashboard: [],
          };
          for (const chunk of Object.values(bundle)) {
            if (chunk.type !== 'chunk') continue;
            for (const id of chunk.moduleIds) {
              const page = id.match(/\/src\/pages\/(index|dashboard)\.tsx$/);
              if (!page) continue;
              styles[page[1] === 'index' ? 'classic' : 'dashboard'] =
                Array.from(
                  (chunk as { viteMetadata?: ChunkMetadata }).viteMetadata
                    ?.importedCss ?? [],
                  (file) => config.base + file
                );
            }
          }
          return html
            .replace('<!-- home-preview -->', () => previews)
            .replace('/* home-styles */ null', () =>
              JSON.stringify(styles).replaceAll('<', '\\u003c')
            );
        } finally {
          await renderer.close();
        }
      },
    },
  };
}

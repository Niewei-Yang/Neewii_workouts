declare module 'virtual:activity-downloads' {
  type Asset = { url: string; bytes: number };
  export const routes: Record<string, { full: Asset; parts: Asset[] }>;
  const load: (
    report: (message: string) => void
  ) => Promise<import('../utils/utils').Activity[]>;
  export default load;
}

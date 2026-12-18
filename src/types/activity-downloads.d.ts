declare module 'virtual:activity-downloads' {
  export const routes: Record<string, { url: string; bytes: number }>;
  const load: (
    report: (message: string) => void
  ) => Promise<import('../utils/utils').Activity[]>;
  export default load;
}

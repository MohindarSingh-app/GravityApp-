export type ApiMode = 'live' | 'local';

export const API_MODE: ApiMode;
export const LIVE_API_URL: string;
export const DEMO_MODE_ENABLED: boolean;
export function resolveApiUrl(localApiUrl?: string, isDevelopmentBuild?: boolean): string | undefined;

export type ApiMode = 'live' | 'local';

export const API_MODE: ApiMode;
export const LIVE_API_URL: string;
export function resolveApiUrl(localApiUrl?: string): string | undefined;

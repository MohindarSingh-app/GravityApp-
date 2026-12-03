import { environment } from '../../../environments/environment';

const API_BASE_URL = environment.apiBaseUrl.replace(/\/+$/, '');

export function apiUrl(path: string): string {
  if (/^(?:https?:\/\/|data:|blob:)/i.test(path)) return path;
  return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

export const CONSOLE_API_PREFIX = apiUrl('/api/superadmin/console');

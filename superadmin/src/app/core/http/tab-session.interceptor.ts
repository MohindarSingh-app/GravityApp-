import { HttpInterceptorFn } from '@angular/common/http';
import { apiUrl, CONSOLE_API_PREFIX } from './api-url';

export const TAB_SESSION_KEY = 'eh_impersonation_session';
export const TAB_INSTANCE_KEY = 'eh_tab_instance';
const API_PREFIX = `${CONSOLE_API_PREFIX}/`;
const EXCHANGE_PATH = apiUrl('/api/superadmin/console/auth/impersonation/exchange');

export const tabSessionInterceptor: HttpInterceptorFn = (request, next) => {
  if (typeof sessionStorage === 'undefined' || request.url.includes(EXCHANGE_PATH) ||
      !request.url.startsWith(API_PREFIX)) {
    return next(request);
  }
  const token = sessionStorage.getItem(TAB_SESSION_KEY);
  return token
    ? next(request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }))
    : next(request);
};

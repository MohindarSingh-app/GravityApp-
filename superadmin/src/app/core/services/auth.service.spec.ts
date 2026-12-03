import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { TAB_INSTANCE_KEY, TAB_SESSION_KEY, tabSessionInterceptor } from '../http/tab-session.interceptor';
import type { User } from '../models/user.model';
import { AuthService } from './auth.service';

const testUser = {
  id: 'admin-1',
  email: 'admin@example.com',
  role: 'superadmin',
} as User;

describe('AuthService', () => {
  let http: HttpTestingController;
  let service: AuthService;
  let router: Router;

  beforeEach(() => {
    sessionStorage.clear();
    vi.stubGlobal('setInterval', vi.fn());
    vi.stubGlobal('BroadcastChannel', undefined);
    vi.spyOn(window, 'addEventListener').mockImplementation(() => undefined);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([tabSessionInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    http.verify();
    sessionStorage.removeItem(TAB_INSTANCE_KEY);
    sessionStorage.removeItem(TAB_SESSION_KEY);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('clears and redirects when the server reports an expired session', async () => {
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    service.setCurrentUser(testUser);
    sessionStorage.setItem(TAB_SESSION_KEY, 'expired-token');

    const refresh = service.refreshSession();
    http.expectOne('/api/superadmin/console/auth/me').flush({
      user: null,
      expiresAt: null,
    });
    await refresh;

    expect(service.isAuthenticated()).toBe(false);
    expect(sessionStorage.getItem(TAB_SESSION_KEY)).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/auth/login']);
  });

  it('keeps the existing login when session refresh fails temporarily', async () => {
    service.setCurrentUser(testUser);
    sessionStorage.setItem(TAB_SESSION_KEY, 'active-token');

    const refresh = service.refreshSession();
    http.expectOne('/api/superadmin/console/auth/me').flush(
      { message: 'Service unavailable.' },
      { status: 503, statusText: 'Service Unavailable' },
    );
    await refresh;

    expect(service.isAuthenticated()).toBe(true);
    expect(sessionStorage.getItem(TAB_SESSION_KEY)).toBe('active-token');
    expect(service.sessionError()).toBe('Service unavailable.');
  });

  it('completes logout locally if the server says the session already expired', async () => {
    service.setCurrentUser(testUser);
    sessionStorage.setItem(TAB_SESSION_KEY, 'expired-token');

    const logout = service.logout();
    const request = http.expectOne('/api/superadmin/console/auth/logout');
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('Authorization')).toBe('Bearer expired-token');
    request.flush(
      { message: 'Authentication required.' },
      { status: 401, statusText: 'Unauthorized' },
    );
    await logout;

    expect(service.isAuthenticated()).toBe(false);
    expect(sessionStorage.getItem(TAB_SESSION_KEY)).toBeNull();
  });
});

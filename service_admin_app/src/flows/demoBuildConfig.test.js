describe('demo build configuration', () => {
  const originalDev = global.__DEV__;

  afterEach(() => {
    global.__DEV__ = originalDev;
    jest.resetModules();
    jest.dontMock('react-native-config');
  });

  it('uses the configured local API and enables local OTP mode in a demo release', () => {
    global.__DEV__ = false;
    jest.doMock('react-native-config', () => ({
      __esModule: true,
      default: {
        DEMO_BUILD: 'true',
        EXPO_PUBLIC_API_URL: 'http://192.168.1.3:3000',
      },
    }));

    const { API_URL } = require('../config/apiConfig');
    const { DEMO_MODE_ENABLED } = require('../config/demoMode');
    const { config } = require('../config/env');

    expect(API_URL).toBe('http://192.168.1.3:3000');
    expect(config.apiBaseUrl).toBe('http://192.168.1.3:3000');
    expect(DEMO_MODE_ENABLED).toBe(true);
  });

  it('keeps ordinary release builds on the live HTTPS API without demo mode', () => {
    global.__DEV__ = false;
    jest.doMock('react-native-config', () => ({
      __esModule: true,
      default: {
        DEMO_BUILD: 'false',
        EXPO_PUBLIC_API_URL: 'http://192.168.1.3:3000',
      },
    }));

    const { API_URL } = require('../config/apiConfig');
    const { DEMO_MODE_ENABLED } = require('../config/demoMode');

    expect(API_URL).toBe('https://gravityapp.onrender.com');
    expect(DEMO_MODE_ENABLED).toBe(false);
  });
});

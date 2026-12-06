const demoBuild = typeof global !== 'undefined' && global.__DEMO_BUILD__ === true;

export const DEMO_MODE_ENABLED = __DEV__ || demoBuild;

const IS_DEVELOPMENT_BUILD = typeof __DEV__ !== 'undefined' && __DEV__;
const IS_DEMO_BUILD = typeof global !== 'undefined' && global.__DEMO_BUILD__ === true;
const API_MODE = IS_DEVELOPMENT_BUILD ? 'local' : 'live';
const LIVE_API_URL = 'https://gravityapp.onrender.com';
const DEMO_MODE_ENABLED = IS_DEVELOPMENT_BUILD || IS_DEMO_BUILD;

function resolveApiUrl(localApiUrl, isDevelopmentBuild = IS_DEVELOPMENT_BUILD) {
  return isDevelopmentBuild ? localApiUrl : LIVE_API_URL;
}

module.exports = { API_MODE, LIVE_API_URL, DEMO_MODE_ENABLED, resolveApiUrl };

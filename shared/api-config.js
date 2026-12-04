const API_MODE = 'live';
const LIVE_API_URL = 'https://gravityapp.onrender.com';
const DEMO_MODE_ENABLED = true;

function resolveApiUrl(localApiUrl) {
  return API_MODE === 'live' ? LIVE_API_URL : localApiUrl;
}

module.exports = { API_MODE, LIVE_API_URL, DEMO_MODE_ENABLED, resolveApiUrl };

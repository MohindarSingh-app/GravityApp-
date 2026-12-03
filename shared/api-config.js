const API_MODE = 'live';
const LIVE_API_URL = 'https://gravityapp.onrender.com';

function resolveApiUrl(localApiUrl) {
  return API_MODE === 'live' ? LIVE_API_URL : localApiUrl;
}

module.exports = { API_MODE, LIVE_API_URL, resolveApiUrl };

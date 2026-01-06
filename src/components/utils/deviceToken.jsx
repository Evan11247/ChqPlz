// Device token for trial abuse prevention
// Generates and persists a UUID in localStorage + cookie

const DEVICE_TOKEN_KEY = 'chqplz_device_token';
const COOKIE_NAME = 'chqplz_device';
const COOKIE_MAX_AGE = 365 * 24 * 60 * 60; // 1 year

export const getOrCreateDeviceToken = () => {
  // Try localStorage first
  let token = localStorage.getItem(DEVICE_TOKEN_KEY);
  
  // Try cookie as fallback
  if (!token) {
    const cookies = document.cookie.split(';');
    for (const cookie of cookies) {
      const [key, value] = cookie.trim().split('=');
      if (key === COOKIE_NAME) {
        token = value;
        break;
      }
    }
  }
  
  // Generate new token if none exists
  if (!token) {
    token = crypto.randomUUID();
    console.log('[Device Token] Generated new token');
  }
  
  // Persist in both localStorage and cookie
  try {
    localStorage.setItem(DEVICE_TOKEN_KEY, token);
  } catch (e) {
    console.error('[Device Token] localStorage failed:', e);
  }
  
  try {
    document.cookie = `${COOKIE_NAME}=${token}; max-age=${COOKIE_MAX_AGE}; path=/; secure; samesite=strict`;
  } catch (e) {
    console.error('[Device Token] Cookie failed:', e);
  }
  
  return token;
};

export const clearDeviceToken = () => {
  try {
    localStorage.removeItem(DEVICE_TOKEN_KEY);
    document.cookie = `${COOKIE_NAME}=; max-age=0; path=/`;
  } catch (e) {
    console.error('[Device Token] Clear failed:', e);
  }
};
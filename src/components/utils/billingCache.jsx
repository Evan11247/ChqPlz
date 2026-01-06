// Billing state cache for instant UI render
const CACHE_KEY = 'chqplz_billing_state';
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

export const getBillingCache = () => {
  try {
    const cached = localStorage.getItem(CACHE_KEY);
    if (!cached) return null;
    
    const data = JSON.parse(cached);
    const age = Date.now() - data.timestamp;
    
    if (age > CACHE_TTL) {
      localStorage.removeItem(CACHE_KEY);
      return null;
    }
    
    return data.state;
  } catch {
    return null;
  }
};

export const setBillingCache = (state) => {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({
      state,
      timestamp: Date.now()
    }));
  } catch (e) {
    console.error('Failed to cache billing state:', e);
  }
};

export const clearBillingCache = () => {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {}
};
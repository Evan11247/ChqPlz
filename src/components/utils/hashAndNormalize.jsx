/**
 * Address and phone number normalization and hashing utilities
 * for privacy-safe matching without storing raw contact data.
 */

/**
 * Normalize an address for consistent matching
 * - Convert to lowercase
 * - Trim whitespace
 * - Collapse multiple spaces to single space
 * - Remove special characters except commas and spaces
 */
export function normalizeAddress(address) {
  if (!address) return '';
  
  return address
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')           // Collapse multiple spaces
    .replace(/[^\w\s,.-]/g, '')     // Remove special chars except comma, period, hyphen
    .trim();
}

/**
 * Normalize a phone number for consistent matching
 * - Remove all non-digit characters
 * - Remove leading country code (61) if present
 * - Ensure it starts with appropriate prefix (0 for Australian numbers)
 */
export function normalizePhone(phone) {
  if (!phone) return '';
  
  // Remove all non-digit characters
  let digits = phone.replace(/\D/g, '');
  
  // Remove leading '61' (Australia country code) if present
  if (digits.startsWith('61')) {
    digits = '0' + digits.slice(2);
  }
  
  // Ensure it starts with 0 for Australian numbers
  if (!digits.startsWith('0') && digits.length === 9) {
    digits = '0' + digits;
  }
  
  return digits;
}

/**
 * Generate SHA-256 hash of a string (browser-safe)
 * Returns hex string representation
 */
export async function sha256Hex(message) {
  if (!message) return '';
  
  // Encode the message as UTF-8
  const msgBuffer = new TextEncoder().encode(message);
  
  // Hash the message
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
  
  // Convert ArrayBuffer to hex string
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  
  return hashHex;
}

/**
 * Compute a combined hash from normalized address and phone hash
 * Format: SHA-256(addressNorm::phoneHash)
 */
export async function computeCombinedHash(addressNorm, phoneHash) {
  if (!addressNorm || !phoneHash) return '';
  
  const combined = `${addressNorm}::${phoneHash}`;
  return await sha256Hex(combined);
}
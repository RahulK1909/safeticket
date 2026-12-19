const crypto = require('crypto');

/**
 * Generates a deterministic SHA-256 hash of provider + normalized ticket code
 * for reliable duplicate ticket detection without indexing raw codes publicly.
 */
function hashTicketIdentifier(providerId, rawTicketCode) {
  const normalized = `${String(providerId).trim()}:${String(rawTicketCode).trim().toUpperCase()}`;
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

/**
 * Masks the QR/barcode payload so only an audit tail is visible to admins.
 */
function maskTicketCode(rawTicketCode) {
  const clean = String(rawTicketCode || '').trim();
  if (clean.length <= 4) return '****';
  const prefix = clean.slice(0, 3);
  const suffix = clean.slice(-4);
  return `${prefix}-****-${suffix}`;
}

/**
 * Encrypts sensitive ticket code at rest using AES-256-GCM.
 */
function getAesKey() {
  const secret = process.env.TICKET_CODE_ENCRYPTION_KEY || 'safeticket-dev-encryption-key-change-in-prod';
  return crypto.createHash('sha256').update(secret).digest();
}

function encryptTicketCode(plainText) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getAesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(plainText), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptTicketCode(cipherPayload) {
  if (!cipherPayload) return '';
  // Support seeded demo values prefixed with ENC:
  if (cipherPayload.startsWith('ENC:')) {
    return cipherPayload.slice(4);
  }
  const parts = cipherPayload.split(':');
  if (parts.length !== 3) return cipherPayload;
  const [ivHex, tagHex, dataHex] = parts;
  const decipher = crypto.createDecipheriv('aes-256-gcm', getAesKey(), Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final()
  ]);
  return decrypted.toString('utf8');
}

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

module.exports = {
  hashTicketIdentifier,
  maskTicketCode,
  encryptTicketCode,
  decryptTicketCode,
  hashToken
};

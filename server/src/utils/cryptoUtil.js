const crypto = require('crypto');

const PREFIX = 'enc:v1:';

const getKey = () => {
  const secret = process.env.PAYOUT_ENCRYPTION_KEY || process.env.COOKIE_SECRET || process.env.JWT_SECRET || 'sfr_fallback_dev_key';
  return crypto.createHash('sha256').update(String(secret)).digest();
};

const encryptSecret = (plainText) => {
  const val = String(plainText || '').trim();
  if (!val) return '';
  if (val.startsWith(PREFIX)) return val;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(val, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
};

const decryptSecret = (stored) => {
  const val = String(stored || '').trim();
  if (!val) return '';
  if (!val.startsWith(PREFIX)) return val; // Backward compatibility for legacy plaintext values
  try {
    const parts = val.slice(PREFIX.length).split(':');
    if (parts.length !== 3) return '';
    const [ivHex, tagHex, dataHex] = parts;
    const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
};

const maskPayoutHandle = (plainText) => {
  const val = String(plainText || '').trim();
  if (!val) return '';
  if (val.includes('@')) {
    const [local, bank] = val.split('@');
    const visible = local.length <= 2 ? local[0] || '*' : local.slice(0, 2);
    return `${visible}${'*'.repeat(Math.max(2, local.length - visible.length))}@${bank}`;
  }
  if (val.length <= 4) return '****';
  return `${'*'.repeat(Math.max(4, val.length - 4))}${val.slice(-4)}`;
};

module.exports = { encryptSecret, decryptSecret, maskPayoutHandle };

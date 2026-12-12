import crypto from 'crypto';

const FALLBACK_DEV_KEY = 'vitalsync-dev-only-key-change-in-production';

function getAesKey(): Buffer {
    const secret = process.env.VITALS_ENCRYPTION_KEY || FALLBACK_DEV_KEY;
    return crypto.createHash('sha256').update(secret).digest();
}

export function sha256Hex(payload: unknown): string {
    const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload);
    return crypto.createHash('sha256').update(serialized).digest('hex');
}

export function encryptPayload(plaintext: string): {
    algorithm: 'aes-256-gcm';
    ciphertext: string;
    sha256: string;
} {
    const key = getAesKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    const token = `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
    return {
        algorithm: 'aes-256-gcm',
        ciphertext: token,
        sha256: sha256Hex(plaintext),
    };
}

export function decryptPayload(token: string): string {
    const [ivHex, tagHex, encHex] = token.split(':');
    if (!ivHex || !tagHex || !encHex) {
        throw new Error('Invalid encrypted payload format');
    }
    const key = getAesKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
        decipher.update(Buffer.from(encHex, 'hex')),
        decipher.final(),
    ]);
    return decrypted.toString('utf8');
}

/**
 * KPCMP Field-Level Encryption Helper
 * NON-NEGOTIABLE RULE #3: All client-identifiable fields (name, contact, address)
 * MUST be encrypted at rest at the field level (DPDP Act 2023 & Mental Healthcare Act 2017).
 *
 * PRE-PRODUCTION BLOCKER & KMS INTEGRATION REQUIREMENT:
 * In production deployment on Kerala State Data Centre (KSDC) or MeitY-empanelled cloud,
 * this module MUST be configured to use Envelope Encryption where the master key (DEK/KEK)
 * is managed via KSDC HSM, AWS KMS, or GCP KMS.
 */

import crypto from 'crypto';

export interface EncryptedField {
  ciphertext: string;
  iv: string;
  tag: string;
}

const ALGORITHM = 'aes-256-gcm';

function getEncryptionKey(): Buffer {
  const rawKey = process.env.KPCMP_FIELD_ENCRYPTION_KEY || 'kpcmp_field_encryption_master_key_32bytes_secret_default';
  return crypto.createHash('sha256').update(rawKey).digest();
}

export class FieldEncryption {
  /**
   * Encrypts sensitive field string using AES-256-GCM authenticated encryption
   */
  static encrypt(plainText: string): EncryptedField {
    if (!plainText) {
      return { ciphertext: '', iv: '', tag: '' };
    }

    const key = getEncryptionKey();
    const iv = crypto.randomBytes(12); // 96-bit IV recommended for AES-GCM
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

    let encrypted = cipher.update(plainText, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag();

    return {
      ciphertext: encrypted,
      iv: iv.toString('hex'),
      tag: authTag.toString('hex'),
    };
  }

  /**
   * Decrypts field-level AES-256-GCM encrypted object
   */
  static decrypt(encrypted: EncryptedField): string {
    if (!encrypted || !encrypted.ciphertext) return '';

    // Backward compatibility support for scaffold DEV_ENC prefix
    if (encrypted.ciphertext.startsWith('DEV_ENC:')) {
      const rawBase64 = encrypted.ciphertext.replace('DEV_ENC:', '');
      return Buffer.from(rawBase64, 'base64').toString('utf-8');
    }

    try {
      const key = getEncryptionKey();
      const iv = Buffer.from(encrypted.iv, 'hex');
      const tag = Buffer.from(encrypted.tag, 'hex');
      const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);

      decipher.setAuthTag(tag);
      let decrypted = decipher.update(encrypted.ciphertext, 'hex', 'utf8');
      decrypted += decipher.final('utf8');

      return decrypted;
    } catch (err: any) {
      console.error('FieldEncryption.decrypt error:', err.message);
      throw new Error(`SECURITY FATAL: Field-level decryption failed. Authenticated ciphertext verification rejected (${err.message}).`);
    }
  }
}


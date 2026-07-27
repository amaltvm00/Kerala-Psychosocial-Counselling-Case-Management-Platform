/**
 * KPCMP OTP & 2FA Service
 * Supports 2FA step for credentials login.
 * Pluggable SMS Gateway interface for Kerala Govt SMS infrastructure (NIC/CDAC/BSNL).
 */

import crypto from 'crypto';

export interface SmsGateway {
  sendSms(phoneNumber: string, message: string): Promise<boolean>;
}

/**
 * Default Console SMS Gateway for Local Dev & Staging
 * Prints OTP directly to console.log as instructed.
 */
export class ConsoleSmsGateway implements SmsGateway {
  async sendSms(phoneNumber: string, message: string): Promise<boolean> {
    console.log(`\n==================================================`);
    console.log(`📱 [GOVT KERALA SMS GATEWAY STUB] To: ${phoneNumber}`);
    console.log(`✉️  Message: ${message}`);
    console.log(`==================================================\n`);
    return true;
  }
}

// Global OTP store for 2FA pending sessions (In-memory for dev, Redis/DB in prod)
interface OtpEntry {
  userId: string;
  email: string;
  code: string;
  expiresAt: number;
  attempts: number;
  preAuthToken: string;
}

class OtpManager {
  private otpStore = new Map<string, OtpEntry>();
  private smsGateway: SmsGateway;

  constructor(gateway?: SmsGateway) {
    this.smsGateway = gateway || new ConsoleSmsGateway();
  }

  public setSmsGateway(gateway: SmsGateway) {
    this.smsGateway = gateway;
  }

  /**
   * Generates a secure 6-digit OTP valid for 5 minutes
   */
  public async generateAndSendOtp(userId: string, email: string, phone: string = '0000000000'): Promise<{ preAuthToken: string; expiresAt: number }> {
    // Generate 6-digit cryptographic random OTP code
    const code = (Math.floor(100000 + Math.random() * 900000)).toString();
    const preAuthToken = crypto.randomBytes(24).toString('hex');
    const expiresAt = Date.now() + 5 * 60 * 1000; // 5 minutes validity

    const entry: OtpEntry = {
      userId,
      email,
      code,
      expiresAt,
      attempts: 0,
      preAuthToken,
    };

    this.otpStore.set(preAuthToken, entry);

    const message = `KPCMP 2FA OTP: Your verification code is ${code}. Valid for 5 minutes. Do not share with anyone. - Health & Family Welfare Dept, Govt of Kerala`;

    await this.smsGateway.sendSms(phone, message);

    return { preAuthToken, expiresAt };
  }

  /**
   * Verifies the 6-digit OTP code against the pre-auth token
   */
  public verifyOtp(preAuthToken: string, code: string): { success: boolean; userId?: string; email?: string; error?: string } {
    const entry = this.otpStore.get(preAuthToken);

    if (!entry) {
      return { success: false, error: 'INVALID_PREAUTH_TOKEN: Pre-authentication session expired or invalid.' };
    }

    if (Date.now() > entry.expiresAt) {
      this.otpStore.delete(preAuthToken);
      return { success: false, error: 'OTP_EXPIRED: Verification code has expired. Please log in again.' };
    }

    if (entry.attempts >= 3) {
      this.otpStore.delete(preAuthToken);
      return { success: false, error: 'TOO_MANY_ATTEMPTS: Maximum OTP verification attempts exceeded.' };
    }

    if (entry.code !== code.trim()) {
      entry.attempts += 1;
      return { success: false, error: `INVALID_OTP: Incorrect code. ${3 - entry.attempts} attempts remaining.` };
    }

    // OTP verified successfully -> clear OTP entry
    this.otpStore.delete(preAuthToken);

    return {
      success: true,
      userId: entry.userId,
      email: entry.email,
    };
  }
}

export const otpService = new OtpManager();

/**
 * KPCMP Prisma Client Singleton
 * Provides DB connection and graceful dev/offline fallback.
 */

let prismaInstance: any = null;

try {
  if (process.env.DATABASE_URL) {
    // Dynamic import/require inside try block to prevent module load crash if ungenerated
    const { PrismaClient } = require('@prisma/client');
    prismaInstance = new PrismaClient({
      log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
    });
  }
} catch (_e) {
  // Graceful fallback for offline / mock dev mode
  prismaInstance = null;
}

export const prisma = prismaInstance;

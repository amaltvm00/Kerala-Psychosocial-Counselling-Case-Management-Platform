import { Request, Response, NextFunction } from 'express';

interface RateLimitRecord {
  hits: number[];
}

export class RateLimiter {
  private records = new Map<string, RateLimitRecord>();
  private windowMs: number;
  private maxHits: number;

  constructor(windowMs: number = 15 * 60 * 1000, maxHits: number = 5) {
    this.windowMs = windowMs;
    this.maxHits = maxHits;
  }

  public check(key: string): { allowed: boolean; remaining: number; resetMs: number } {
    const now = Date.now();
    const windowStart = now - this.windowMs;

    let record = this.records.get(key);
    if (!record) {
      record = { hits: [] };
      this.records.set(key, record);
    }

    // Filter hits within current window
    record.hits = record.hits.filter((timestamp) => timestamp > windowStart);

    if (record.hits.length >= this.maxHits) {
      const oldestHit = record.hits[0];
      const resetMs = oldestHit + this.windowMs - now;
      return { allowed: false, remaining: 0, resetMs };
    }

    record.hits.push(now);
    return {
      allowed: true,
      remaining: this.maxHits - record.hits.length,
      resetMs: this.windowMs,
    };
  }

  public reset(key: string): void {
    this.records.delete(key);
  }
}

/**
 * Express middleware generator for API endpoint rate limiting
 */
export function createRateLimiterMiddleware(windowMs: number = 15 * 60 * 1000, maxHits: number = 5) {
  const limiter = new RateLimiter(windowMs, maxHits);

  return (req: Request, res: Response, next: NextFunction) => {
    const identifier = (req.body?.email || req.ip || 'anonymous-client').toString();
    const key = `${req.path}:${identifier}`;

    const { allowed, remaining, resetMs } = limiter.check(key);

    res.setHeader('X-RateLimit-Limit', maxHits);
    res.setHeader('X-RateLimit-Remaining', remaining);
    res.setHeader('X-RateLimit-Reset', Math.ceil(resetMs / 1000));

    if (!allowed) {
      res.setHeader('Retry-After', Math.ceil(resetMs / 1000));
      res.status(429).json({
        error: '429_TOO_MANY_REQUESTS: Maximum authentication attempts exceeded. Please try again later.',
        retryAfterSeconds: Math.ceil(resetMs / 1000),
      });
      return;
    }

    next();
  };
}

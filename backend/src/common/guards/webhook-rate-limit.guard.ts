import { CanActivate, ExecutionContext, Injectable, TooManyRequestsException } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class WebhookRateLimitGuard implements CanActivate {
  private readonly redis = new Redis(process.env.REDIS_URL ?? `redis://${process.env.REDIS_HOST ?? '127.0.0.1'}:${process.env.REDIS_PORT ?? 6379}`);
  private readonly limit = Number(process.env.WEBHOOK_RATE_LIMIT ?? 120);
  private readonly ttlSeconds = 60;

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{ ip: string }>();
    const key = `rate-limit:webhook:${request.ip}`;
    const total = await this.redis.incr(key);

    if (total === 1) {
      await this.redis.expire(key, this.ttlSeconds);
    }

    if (total > this.limit) {
      throw new TooManyRequestsException('Webhook rate limit exceeded');
    }

    return true;
  }
}

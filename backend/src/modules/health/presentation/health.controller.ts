import { Controller, Get, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  HealthCheck,
  type HealthCheckResult,
  HealthCheckService,
  type HealthIndicatorResult,
  HealthIndicatorService,
} from '@nestjs/terminus';
import type Redis from 'ioredis';
import type postgres from 'postgres';
import { Public } from '@/common/decorators/auth.decorators';
import { POSTGRES_CLIENT } from '@/infrastructure/database/database.module';
import { REDIS_CLIENT } from '@/infrastructure/redis/redis.module';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly healthIndicator: HealthIndicatorService,
    private readonly config: ConfigService,
    @Inject(POSTGRES_CLIENT) private readonly pg: postgres.Sql,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  @Public()
  @Get()
  @HealthCheck()
  @ApiOperation({ summary: 'Check PostgreSQL 17 and Redis/Valkey readiness' })
  @ApiResponse({ status: 200, description: 'Service is healthy' })
  @ApiResponse({ status: 503, description: 'Service dependency is unhealthy' })
  check(): Promise<HealthCheckResult> {
    return this.health.check([
      () => this.checkPostgres(),
      () => this.checkRedis(),
    ]);
  }

  private async checkPostgres(): Promise<HealthIndicatorResult> {
    const indicator = this.healthIndicator.check('postgres');
    try {
      await this.pg.unsafe('SELECT 1');
      return indicator.up();
    } catch (error) {
      return indicator.down({
        message: error instanceof Error ? error.message : 'PostgreSQL unreachable',
      });
    }
  }

  private async checkRedis(): Promise<HealthIndicatorResult> {
    const indicator = this.healthIndicator.check('redis');
    const redisEnabled = this.config.get<boolean>('REDIS_ENABLED') ?? true;
    if (!redisEnabled) {
      return indicator.up('Redis disabled');
    }
    try {
      const pong = await this.redis.ping();
      if (pong === 'PONG') {
        return indicator.up();
      }
      return indicator.down({ response: pong });
    } catch (error) {
      return indicator.down({
        message: error instanceof Error ? error.message : 'Redis unreachable',
      });
    }
  }
}

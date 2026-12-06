import { randomUUID } from 'node:crypto';
import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ThrottlerGuard, ThrottlerModule, ThrottlerStorageService } from '@nestjs/throttler';
import type Redis from 'ioredis';
import { LoggerModule } from 'nestjs-pino';
import { ZodValidationPipe } from 'nestjs-zod';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { WorkspaceScopeGuard } from './common/guards/workspace-scope.guard';
import { ResponseEnvelopeInterceptor } from './common/interceptors/response-envelope.interceptor';
import { validateEnv } from './config/env.config';
import { DatabaseModule } from './infrastructure/database/database.module';
import {
  REDIS_CLIENT,
  RedisModule,
  RedisThrottlerStorage,
} from './infrastructure/redis/redis.module';
import { AssetsModule } from './modules/assets/assets.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { ChangeRequestsModule } from './modules/change-requests/change-requests.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { EventsModule } from './modules/events/events.module';
import { FirewallModule } from './modules/firewall/firewall.module';
import { HandoversModule } from './modules/handovers/handovers.module';
import { HealthModule } from './modules/health/health.module';
import { IncidentsModule } from './modules/incidents/incidents.module';
import { JitAccessModule } from './modules/jit-access/jit-access.module';
import { StorageModule } from './modules/storage/storage.module';
import { TechDebtModule } from './modules/tech-debt/tech-debt.module';
import { WorkspacesModule } from './modules/workspaces/workspaces.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    EventEmitterModule.forRoot(),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const redisEnabled = config.get<boolean>('REDIS_ENABLED') ?? true;
        const isProd = config.get<string>('NODE_ENV') === 'production';
        return {
          connection: {
            url: config.getOrThrow<string>('REDIS_URL'),
            maxRetriesPerRequest: null,
            lazyConnect: true,
            ...(!redisEnabled
              ? { retryStrategy: () => null }
              : !isProd && {
                  retryStrategy: (times: number) =>
                    times > 2 ? null : Math.min(times * 200, 1000),
                }),
          },
        };
      },
    }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        pinoHttp: {
          level: config.get<string>('LOG_LEVEL') ?? 'info',
          genReqId: (req) => {
            const existing = req.headers['x-request-id'];
            if (typeof existing === 'string' && existing.length > 0) {
              return existing;
            }
            return `req_${randomUUID()}`;
          },
          redact: {
            paths: ['req.headers.authorization', 'req.headers.cookie'],
            censor: '[REDACTED]',
          },
          transport:
            config.get<string>('NODE_ENV') === 'development'
              ? { target: 'pino-pretty', options: { singleLine: true } }
              : undefined,
        },
      }),
    }),
    ThrottlerModule.forRootAsync({
      inject: [REDIS_CLIENT, ConfigService],
      useFactory: (redis: Redis, config: ConfigService) => {
        const redisEnabled = config.get<boolean>('REDIS_ENABLED') ?? true;
        const isProd = config.get<string>('NODE_ENV') === 'production';
        return {
          throttlers: [
            {
              name: 'default',
              ttl: 60_000,
              limit: 60,
            },
          ],
          storage: redisEnabled
            ? new RedisThrottlerStorage(redis, !isProd)
            : new ThrottlerStorageService(),
        };
      },
    }),
    DatabaseModule,
    RedisModule,
    AuthModule,
    WorkspacesModule,
    StorageModule,
    AssetsModule,
    HandoversModule,
    TechDebtModule,
    ChangeRequestsModule,
    EventsModule,
    JitAccessModule,
    FirewallModule,
    DashboardModule,
    AuditModule,
    HealthModule,
    IncidentsModule,
  ],
  providers: [
    WorkspaceScopeGuard,
    RolesGuard,
    {
      provide: APP_PIPE,
      useClass: ZodValidationPipe,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ResponseEnvelopeInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
  ],
})
export class AppModule {}

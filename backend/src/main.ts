import { startOpenTelemetry } from './infrastructure/observability/otel';

startOpenTelemetry();

import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { apiReference } from '@scalar/nestjs-api-reference';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { cleanupOpenApiDoc } from 'nestjs-zod';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));

  const configService = app.get(ConfigService);
  const port = configService.get<number>('PORT') ?? 3001;
  const corsOrigin =
    configService.get<string>('CORS_ORIGIN') ?? 'http://localhost:3000';

  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: corsOrigin.split(',').map((o) => o.trim()),
    credentials: true,
  });

  app.setGlobalPrefix('api/v1', {
    exclude: ['health'],
  });

  const swaggerConfig = new DocumentBuilder()
    .setTitle('AegisOps API')
    .setDescription(
      'Engineering Governance & Discipline Operating System — OpenAPI 3.1 Contract',
    )
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();

  const document = cleanupOpenApiDoc(
    SwaggerModule.createDocument(app, swaggerConfig),
  );
  app.use(
    '/api/docs',
    apiReference({
      content: document,
    }),
  );

  await app.listen(port);
}

bootstrap().catch((error: unknown) => {
  console.error('Failed to start AegisOps backend:', error);
  process.exit(1);
});

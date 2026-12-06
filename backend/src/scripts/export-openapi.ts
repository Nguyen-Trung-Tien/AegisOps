import 'dotenv/config';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { cleanupOpenApiDoc } from 'nestjs-zod';
import { AppModule } from '../app.module';

async function exportOpenApi(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    abortOnError: false,
    logger: ['error'],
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
  const outPath = resolve(process.cwd(), 'openapi.json');
  writeFileSync(outPath, `${JSON.stringify(document, null, 2)}\n`, 'utf8');

  await app.close();
  console.log(`OpenAPI spec exported to ${outPath}`);
}

exportOpenApi().catch((error: unknown) => {
  console.error('Failed to export OpenAPI spec:', error);
  process.exit(1);
});

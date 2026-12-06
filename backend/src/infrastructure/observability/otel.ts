import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { NodeSDK } from '@opentelemetry/sdk-node';

let otelSdk: NodeSDK | null = null;

export function startOpenTelemetry(): void {
  if (process.env.OTEL_ENABLED !== 'true' || otelSdk !== null) {
    return;
  }

  const serviceName = process.env.OTEL_SERVICE_NAME ?? 'aegisops-backend';
  const otlpEndpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT;

  otelSdk = new NodeSDK({
    serviceName,
    ...(otlpEndpoint
      ? { traceExporter: new OTLPTraceExporter({ url: otlpEndpoint }) }
      : {}),
    instrumentations: [
      getNodeAutoInstrumentations({
        '@opentelemetry/instrumentation-fs': { enabled: false },
        '@opentelemetry/instrumentation-http': { enabled: true },
        '@opentelemetry/instrumentation-express': { enabled: true },
      }),
    ],
  });

  otelSdk.start();
}

export async function shutdownOpenTelemetry(): Promise<void> {
  if (otelSdk) {
    await otelSdk.shutdown();
    otelSdk = null;
  }
}

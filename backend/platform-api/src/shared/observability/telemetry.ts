import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { getConfig } from '../config/app-config.js';

let sdk: NodeSDK | null = null;

export async function startTelemetry(): Promise<void> {
  const config = getConfig();

  if (!config.OTEL_ENABLED) {
    return;
  }

  sdk = new NodeSDK({
    resource: resourceFromAttributes({
      'service.name': config.OTEL_SERVICE_NAME,
      'deployment.environment': config.NODE_ENV
    }),
    traceExporter: config.OTEL_EXPORTER_OTLP_ENDPOINT
      ? new OTLPTraceExporter({ url: config.OTEL_EXPORTER_OTLP_ENDPOINT })
      : undefined,
    instrumentations: [getNodeAutoInstrumentations()]
  });

  await sdk.start();
}

export async function stopTelemetry(): Promise<void> {
  if (sdk) {
    await sdk.shutdown();
  }
}

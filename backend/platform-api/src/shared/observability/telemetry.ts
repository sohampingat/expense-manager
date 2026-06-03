import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { Resource } from '@opentelemetry/resources';
import { getConfig } from '../config/app-config.js';

let sdk: NodeSDK | null = null;

export async function startTelemetry(): Promise<void> {
  const config = getConfig();

  if (!config.OTEL_ENABLED) {
    return;
  }

  const sdkOptions: ConstructorParameters<typeof NodeSDK>[0] = {
    resource: new Resource({
      'service.name': config.OTEL_SERVICE_NAME,
      'deployment.environment': config.NODE_ENV
    }),
    instrumentations: [getNodeAutoInstrumentations()]
  };

  if (config.OTEL_EXPORTER_OTLP_ENDPOINT) {
    sdkOptions.traceExporter = new OTLPTraceExporter({
      url: config.OTEL_EXPORTER_OTLP_ENDPOINT
    });
  }

  sdk = new NodeSDK(sdkOptions);

  await sdk.start();
}

export async function stopTelemetry(): Promise<void> {
  if (sdk) {
    await sdk.shutdown();
  }
}

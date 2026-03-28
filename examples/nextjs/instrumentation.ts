export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { NodeSDK } = await import("@opentelemetry/sdk-node");
    const { getNodeAutoInstrumentations } = await import(
      "@opentelemetry/auto-instrumentations-node"
    );
    const { OTLPTraceExporter } = await import(
      "@opentelemetry/exporter-trace-otlp-grpc"
    );
    const { OTLPLogExporter } = await import(
      "@opentelemetry/exporter-logs-otlp-grpc"
    );
    const { LoggerProvider, BatchLogRecordProcessor } = await import(
      "@opentelemetry/sdk-logs"
    );
    const { logs } = await import("@opentelemetry/api-logs");
    const { Resource } = await import("@opentelemetry/resources");

    const OTEL_ENDPOINT =
      process.env.OTEL_EXPORTER_OTLP_ENDPOINT || "http://localhost:4317";

    const resource = new Resource({ "service.name": "nextjs-service" });

    // --- Logs ---
    const loggerProvider = new LoggerProvider({ resource });
    loggerProvider.addLogRecordProcessor(
      new BatchLogRecordProcessor(new OTLPLogExporter({ url: OTEL_ENDPOINT }))
    );
    logs.setGlobalLoggerProvider(loggerProvider);

    // --- Traces (auto-instrumented) ---
    const sdk = new NodeSDK({
      resource,
      traceExporter: new OTLPTraceExporter({ url: OTEL_ENDPOINT }),
      instrumentations: [getNodeAutoInstrumentations()],
    });

    sdk.start();
    console.log("OpenTelemetry instrumentation started");
  }
}

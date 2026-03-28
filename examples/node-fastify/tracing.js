const { NodeSDK } = require("@opentelemetry/sdk-node");
const {
  getNodeAutoInstrumentations,
} = require("@opentelemetry/auto-instrumentations-node");
const {
  OTLPTraceExporter,
} = require("@opentelemetry/exporter-trace-otlp-grpc");
const { OTLPLogExporter } = require("@opentelemetry/exporter-logs-otlp-grpc");
const {
  BatchLogRecordProcessor,
  LoggerProvider,
} = require("@opentelemetry/sdk-logs");
const { logs } = require("@opentelemetry/api-logs");
const { Resource } = require("@opentelemetry/resources");

const OTEL_ENDPOINT =
  process.env.OTEL_EXPORTER_OTLP_ENDPOINT || "http://localhost:4317";

const resource = new Resource({ "service.name": "fastify-service" });

// --- Logs ---
const loggerProvider = new LoggerProvider({ resource });
loggerProvider.addLogRecordProcessor(
  new BatchLogRecordProcessor(new OTLPLogExporter({ url: OTEL_ENDPOINT }))
);
logs.setGlobalLoggerProvider(loggerProvider);

// --- Traces + Metrics (auto-instrumented) ---
const sdk = new NodeSDK({
  resource,
  traceExporter: new OTLPTraceExporter({ url: OTEL_ENDPOINT }),
  instrumentations: [getNodeAutoInstrumentations()],
});

sdk.start();

process.on("SIGTERM", () => {
  sdk
    .shutdown()
    .then(() => loggerProvider.shutdown())
    .then(() => process.exit(0));
});

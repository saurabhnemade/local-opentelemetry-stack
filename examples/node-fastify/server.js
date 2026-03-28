const { logs, SeverityNumber } = require("@opentelemetry/api-logs");
const { trace, context } = require("@opentelemetry/api");
const fastify = require("fastify")({ logger: true });

function emitLog(message, severityNumber = SeverityNumber.INFO, attributes = {}) {
  const logger = logs.getLogger("fastify-service");
  const activeSpan = trace.getSpan(context.active());
  const spanContext = activeSpan?.spanContext();
  logger.emit({
    body: message,
    severityNumber,
    severityText: severityNumber === SeverityNumber.ERROR ? "ERROR" : "INFO",
    attributes: {
      ...attributes,
      ...(spanContext && {
        "trace_id": spanContext.traceId,
        "span_id": spanContext.spanId,
      }),
    },
  });
}

fastify.get("/hello", async (request, reply) => {
  request.log.info("hello endpoint called");
  emitLog("hello endpoint called");
  return { message: "Hello from Node.js Fastify!" };
});

fastify.post("/echo", async (request, reply) => {
  request.log.info({ body: request.body }, "echo endpoint called");
  emitLog("echo endpoint called", SeverityNumber.INFO, { body: JSON.stringify(request.body) });
  return { echo: request.body };
});

fastify.listen({ port: 3001, host: "0.0.0.0" }, (err) => {
  if (err) {
    fastify.log.error(err);
    process.exit(1);
  }
  emitLog("Fastify server started on port 3001");
});

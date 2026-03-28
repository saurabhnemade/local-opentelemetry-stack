# Local OpenTelemetry Stack

Easiest way to test opentelemetry in your application! 
Getting your development experience from "it should work now" to "it is tested and working!" is more important than ever. Major players in the space, give you libraries to integrate but very few give a reliable way to test integration. Many developers waste hours, days and doing unnecessary testing on production to get tracing working. So this is a minimal step towards solving it!

One-command local observability stack — collect **traces**, **metrics**, and **logs** via OpenTelemetry, view them in Grafana.

Uses [`grafana/otel-lgtm`](https://github.com/grafana/docker-otel-lgtm) — an all-in-one image bundling:

| Component        | Purpose           | Port  |
|------------------|-------------------|-------|
| OTel Collector   | Receives OTLP     | 4317 (gRPC), 4318 (HTTP) |
| Tempo            | Trace storage     | —     |
| Prometheus       | Metrics storage   | —     |
| Loki             | Log storage       | —     |
| Grafana          | UI                | 3005  |

---

## Quick Start

```bash
# 1. Start the stack
docker compose down && docker compose up -d

# 2. Pick an example and run it (see sections below)

# 3. Generate traffic
curl http://localhost:3001/hello   # Node.js Fastify
curl http://localhost:3002/api/hello   # Next.js
curl http://localhost:8000/hello   # Python FastAPI
curl http://localhost:8080/hello   # Go

# 4. Open Grafana
open http://localhost:3005
```

---

## Node.js — Fastify

```bash
cd examples/node-fastify
bun install
bun start
```

The server runs on **port 3001**. Try it:

```bash
curl http://localhost:3001/hello
curl -X POST http://localhost:3001/echo -H 'Content-Type: application/json' -d '{"msg":"hi"}'
```

### How it works

**`tracing.js`** — loaded before the app via `--require`, sets up trace + log export:

```js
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
```

**`server.js`** — minimal Fastify server with logging:

```js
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
  emitLog("echo endpoint called", SeverityNumber.INFO, {
    body: JSON.stringify(request.body),
  });
  return { echo: request.body };
});

fastify.listen({ port: 3001, host: "0.0.0.0" }, (err) => {
  if (err) {
    fastify.log.error(err);
    process.exit(1);
  }
});
```

---

## Next.js — TypeScript

```bash
cd examples/nextjs
bun install
bun run dev
```

The server runs on **port 3002**. Try it:

```bash
curl http://localhost:3002/api/hello
curl -X POST http://localhost:3002/api/echo -H 'Content-Type: application/json' -d '{"message":"hi"}'
```

### How it works

Next.js has built-in support for OpenTelemetry via the `instrumentation.ts` hook. It runs once at server startup, before any requests are handled.

**`next.config.ts`** — enables the instrumentation hook:

```typescript
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    instrumentationHook: true,
  },
};

export default nextConfig;
```

**`instrumentation.ts`** — sets up trace + log export (only runs in Node.js runtime, not Edge):

```typescript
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
  }
}
```

**`app/api/hello/route.ts`** — API route (auto-traced by OTel HTTP instrumentation):

```typescript
import { NextResponse } from "next/server";
import { logs, SeverityNumber } from "@opentelemetry/api-logs";

export async function GET() {
  const logger = logs.getLogger("nextjs-service");
  logger.emit({
    body: "hello endpoint called",
    severityNumber: SeverityNumber.INFO,
    severityText: "INFO",
  });
  return NextResponse.json({ message: "Hello from Next.js!" });
}
```

---

## Python — FastAPI

```bash
cd examples/python-fastapi
uv sync
uv run uvicorn main:app --port 8000
```

The server runs on **port 8000**. Try it:

```bash
curl http://localhost:8000/hello
curl -X POST http://localhost:8000/echo -H 'Content-Type: application/json' -d '{"message":"hi"}'
```

### How it works

**`main.py`** — single file with programmatic OTel setup for traces + logs:

```python
import logging
import os

from fastapi import FastAPI
from pydantic import BaseModel

from opentelemetry import trace
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor
from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import OTLPSpanExporter
from opentelemetry.sdk._logs import LoggerProvider
from opentelemetry.sdk._logs.export import BatchLogRecordProcessor
from opentelemetry.exporter.otlp.proto.grpc._log_exporter import OTLPLogExporter
from opentelemetry.sdk._logs import LoggingHandler
from opentelemetry._logs import set_logger_provider
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor

OTEL_ENDPOINT = os.getenv("OTEL_EXPORTER_OTLP_ENDPOINT", "http://localhost:4317")

resource = Resource.create({"service.name": "fastapi-service"})

# --- Traces ---
tracer_provider = TracerProvider(resource=resource)
tracer_provider.add_span_processor(
    BatchSpanProcessor(OTLPSpanExporter(endpoint=OTEL_ENDPOINT, insecure=True))
)
trace.set_tracer_provider(tracer_provider)

# --- Logs ---
log_provider = LoggerProvider(resource=resource)
log_provider.add_log_record_processor(
    BatchLogRecordProcessor(OTLPLogExporter(endpoint=OTEL_ENDPOINT, insecure=True))
)
set_logger_provider(log_provider)

handler = LoggingHandler(level=logging.INFO, logger_provider=log_provider)
logging.basicConfig(level=logging.INFO, handlers=[handler])
logger = logging.getLogger(__name__)

# --- App ---
app = FastAPI()
FastAPIInstrumentor.instrument_app(app)


class EchoBody(BaseModel):
    message: str


@app.get("/hello")
async def hello():
    logger.info("hello endpoint called")
    return {"message": "Hello from Python FastAPI!"}


@app.post("/echo")
async def echo(body: EchoBody):
    logger.info("echo endpoint called with: %s", body.message)
    return {"echo": body.model_dump()}
```

---

## Go — net/http

```bash
cd examples/go-http
go run .
```

The server runs on **port 8080**. Try it:

```bash
curl http://localhost:8080/hello
curl -X POST http://localhost:8080/echo -H 'Content-Type: application/json' -d '{"msg":"hi"}'
```

### How it works

**`main.go`** — single file with trace + log export via gRPC, slog bridge for log correlation:

```go
package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"log/slog"
	"net/http"
	"os"
	"time"

	"go.opentelemetry.io/contrib/bridges/otelslog"
	"go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/exporters/otlp/otlplog/otlploggrpc"
	"go.opentelemetry.io/otel/exporters/otlp/otlptrace/otlptracegrpc"
	sdklog "go.opentelemetry.io/otel/sdk/log"
	"go.opentelemetry.io/otel/sdk/resource"
	sdktrace "go.opentelemetry.io/otel/sdk/trace"
	semconv "go.opentelemetry.io/otel/semconv/v1.26.0"
	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"
)

func endpoint() string {
	if e := os.Getenv("OTEL_EXPORTER_OTLP_ENDPOINT"); e != "" {
		return e
	}
	return "localhost:4317"
}

func initTracer(ctx context.Context, res *resource.Resource) (func(), error) {
	conn, err := grpc.NewClient(endpoint(),
		grpc.WithTransportCredentials(insecure.NewCredentials()))
	if err != nil {
		return nil, err
	}
	exporter, err := otlptracegrpc.New(ctx, otlptracegrpc.WithGRPCConn(conn))
	if err != nil {
		return nil, err
	}
	tp := sdktrace.NewTracerProvider(
		sdktrace.WithBatcher(exporter, sdktrace.WithBatchTimeout(5*time.Second)),
		sdktrace.WithResource(res),
	)
	otel.SetTracerProvider(tp)
	return func() { _ = tp.Shutdown(context.Background()) }, nil
}

func initLogger(ctx context.Context, res *resource.Resource) (func(), error) {
	exporter, err := otlploggrpc.New(ctx,
		otlploggrpc.WithEndpoint(endpoint()), otlploggrpc.WithInsecure())
	if err != nil {
		return nil, err
	}
	lp := sdklog.NewLoggerProvider(
		sdklog.WithProcessor(sdklog.NewBatchProcessor(exporter)),
		sdklog.WithResource(res),
	)
	slog.SetDefault(slog.New(
		otelslog.NewHandler("go-http-service", otelslog.WithLoggerProvider(lp))))
	return func() { _ = lp.Shutdown(context.Background()) }, nil
}

func main() {
	ctx := context.Background()
	res, _ := resource.New(ctx,
		resource.WithAttributes(semconv.ServiceName("go-http-service")))

	cleanupTracer, _ := initTracer(ctx, res)
	defer cleanupTracer()
	cleanupLogger, _ := initLogger(ctx, res)
	defer cleanupLogger()

	mux := http.NewServeMux()

	mux.HandleFunc("GET /hello", func(w http.ResponseWriter, r *http.Request) {
		slog.InfoContext(r.Context(), "hello endpoint called")
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]string{"message": "Hello from Go!"})
	})

	mux.HandleFunc("POST /echo", func(w http.ResponseWriter, r *http.Request) {
		var body map[string]any
		json.NewDecoder(r.Body).Decode(&body)
		slog.InfoContext(r.Context(), "echo endpoint called", "body", body)
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]any{"echo": body})
	})

	handler := otelhttp.NewHandler(mux, "go-http-service")
	fmt.Println("Go server listening on :8080")
	log.Fatal(http.ListenAndServe(":8080", handler))
}
```

---

## Viewing Traces & Logs in Grafana

Open [http://localhost:3005](http://localhost:3005) and:

### Traces

1. Go to **Explore** (compass icon)
2. Select **Tempo** as data source
3. Click **Search** tab → **Run query**
4. You'll see traces from your services with HTTP spans

### Logs

1. Go to **Explore** (compass icon)
2. Select **Loki** as data source
3. Run query: `{service_name="fastapi-service"}` (or `go-http-service`, etc.)
4. You'll see application logs correlated with trace IDs

### Correlating Traces and Logs

Click on any trace in Tempo → look for the **Logs** section to see correlated log entries for that request.

---

## Instrument Your Own Service

Point your OTLP exporter to the collector:

| Running where | Protocol | Endpoint |
|---------------|----------|----------|
| Host / bare metal | gRPC | `http://localhost:4317` |
| Host / bare metal | HTTP | `http://localhost:4318` |
| Docker (same machine) | gRPC | `http://host.docker.internal:4317` |
| Docker (shared network) | gRPC | `http://otel-lgtm:4317` |

Common environment variables:

```bash
export OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4317
export OTEL_SERVICE_NAME=my-service
```

### Connecting from your own Docker Compose setup

If your service runs in its own `docker-compose.yml`, add a shared network so it can reach the collector by container name:

**1. In your service's `docker-compose.yml`:**

```yaml
services:
  my-app:
    # ...
    environment:
      - OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-lgtm:4317
    networks:
      - otel-network

networks:
  otel-network:
    external: true
    name: otel-network
```

**2. Add the same network to this stack's `compose.yml`:**

```yaml
services:
  otel-collector:
    # ... existing config ...
    networks:
      - otel-network

networks:
  otel-network:
    name: otel-network
```

**3. Recreate the stack** so the shared network is created:

```bash
docker compose down && docker compose up -d
```

Your service can now reach the collector at `http://otel-lgtm:4317` (gRPC) or `http://otel-lgtm:4318` (HTTP).

---

## Architecture

```
Your Service (any language)
  │  OTLP gRPC (:4317) or HTTP (:4318)
  ▼
┌──────────────────────────────────┐
│  grafana/otel-lgtm container     │
│  ├─ OTel Collector (4317, 4318) │
│  ├─ Tempo       → traces        │
│  ├─ Prometheus  → metrics        │
│  ├─ Loki        → logs           │
│  └─ Grafana     → UI (3005)     │
└──────────────────────────────────┘
```

---

## Teardown

```bash
docker compose down
```

Data is stored inside the container — stopping it clears everything.

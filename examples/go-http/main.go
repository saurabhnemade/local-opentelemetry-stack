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
	conn, err := grpc.NewClient(endpoint(), grpc.WithTransportCredentials(insecure.NewCredentials()))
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
	return func() {
		_ = tp.Shutdown(context.Background())
	}, nil
}

func initLogger(ctx context.Context, res *resource.Resource) (func(), error) {
	exporter, err := otlploggrpc.New(ctx, otlploggrpc.WithEndpoint(endpoint()), otlploggrpc.WithInsecure())
	if err != nil {
		return nil, err
	}
	lp := sdklog.NewLoggerProvider(
		sdklog.WithProcessor(sdklog.NewBatchProcessor(exporter)),
		sdklog.WithResource(res),
	)
	// Bridge slog to OTel
	slog.SetDefault(slog.New(otelslog.NewHandler("go-http-service", otelslog.WithLoggerProvider(lp))))
	return func() {
		_ = lp.Shutdown(context.Background())
	}, nil
}

func main() {
	ctx := context.Background()

	res, err := resource.New(ctx,
		resource.WithAttributes(semconv.ServiceName("go-http-service")),
	)
	if err != nil {
		log.Fatal(err)
	}

	cleanupTracer, err := initTracer(ctx, res)
	if err != nil {
		log.Fatal(err)
	}
	defer cleanupTracer()

	cleanupLogger, err := initLogger(ctx, res)
	if err != nil {
		log.Fatal(err)
	}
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

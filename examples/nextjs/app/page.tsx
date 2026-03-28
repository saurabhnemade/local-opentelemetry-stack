export default function Home() {
  return (
    <main style={{ padding: "2rem", fontFamily: "monospace" }}>
      <h1>OpenTelemetry Next.js Example</h1>
      <p>
        Try: <code>curl http://localhost:3002/api/hello</code>
      </p>
      <p>
        Try:{" "}
        <code>
          {`curl -X POST http://localhost:3002/api/echo -H 'Content-Type: application/json' -d '{"message":"hi"}'`}
        </code>
      </p>
    </main>
  );
}

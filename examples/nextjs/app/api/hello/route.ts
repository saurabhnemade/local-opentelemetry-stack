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

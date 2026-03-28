import { NextRequest, NextResponse } from "next/server";
import { logs, SeverityNumber } from "@opentelemetry/api-logs";

export async function POST(request: NextRequest) {
  const body = await request.json();
  const logger = logs.getLogger("nextjs-service");
  logger.emit({
    body: "echo endpoint called",
    severityNumber: SeverityNumber.INFO,
    severityText: "INFO",
    attributes: { "request.body": JSON.stringify(body) },
  });
  return NextResponse.json({ echo: body });
}

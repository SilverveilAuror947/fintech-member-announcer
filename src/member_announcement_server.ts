import { createServer } from "node:http";
import { ZodError } from "zod";
import { announceToMembers, announcementRequestSchema } from "./announcement_policy.js";
import { InfraiError, InfraiRealtime } from "./infrai_realtime.js";

const apiKey = process.env.INFRAI_API_KEY;
if (!apiKey) throw new Error("Set INFRAI_API_KEY before starting the service");

const realtime = new InfraiRealtime(apiKey);
const port = Number(process.env.PORT ?? 3000);

createServer(async (request, response) => {
  if (request.method !== "POST" || request.url !== "/announcements") {
    return sendJson(response, 404, { error: "Route not found" });
  }

  try {
    const body = announcementRequestSchema.parse(await readJson(request));
    const result = await announceToMembers(body, realtime);
    return sendJson(response, result.status === "published" ? 202 : 409, result);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return sendJson(response, 400, { error: "Request body must be valid JSON" });
    }
    if (error instanceof ZodError) {
      return sendJson(response, 400, { error: "Invalid request", issues: error.issues });
    }
    if (error instanceof InfraiError) {
      const status = error.status >= 400 && error.status < 500 ? error.status : 502;
      return sendJson(response, status, { error: error.code, details: error.details });
    }
    return sendJson(response, 500, { error: "Request could not be processed" });
  }
}).listen(port, () => console.log(`Member announcement service listening on ${port}`));

async function readJson(request: import("node:http").IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function sendJson(
  response: import("node:http").ServerResponse,
  status: number,
  body: unknown,
): void {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
}

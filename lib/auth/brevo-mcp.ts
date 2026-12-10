const endpoint = "https://mcp.brevo.com/v1/brevo_transac_templates/mcp";
const protocolVersion = "2025-06-18";

export type BrevoMessage = {
  sender: { name: string; email: string };
  to: { email: string }[];
  subject: string;
  textContent: string;
};

async function readResult<T>(response: Response, id: number): Promise<T> {
  const body = await response.text();
  const messages = response.headers.get("content-type")?.startsWith("text/event-stream")
    ? body.split(/\r?\n\r?\n/).map((event) => event.split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).replace(/^ /, ""))
      .join("\n")).filter(Boolean)
    : [body];

  for (const message of messages) {
    const reply = JSON.parse(message);
    if (reply?.jsonrpc === "2.0" && reply.id === id && !reply.error && reply.result) {
      return reply.result;
    }
  }
  throw new Error("Brevo did not return an MCP result.");
}

export async function sendBrevoMcpEmail(key: string, message: BrevoMessage) {
  const headers = new Headers({
    authorization: `Bearer ${key}`,
    accept: "application/json, text/event-stream",
    "content-type": "application/json",
  });
  const signal = AbortSignal.timeout(10_000);

  async function send(body: { method: string; id?: number; params?: object }) {
    const response = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({ jsonrpc: "2.0", ...body }),
      cache: "no-store",
      redirect: "error",
      signal,
    });
    if (!response.ok) throw new Error("Brevo did not accept the MCP request.");
    return response;
  }

  const handshake = await send({
    id: 1,
    method: "initialize",
    params: { protocolVersion, capabilities: {}, clientInfo: { name: "Woff", version: "1.0.0" } },
  });
  const initialized = await readResult<{ protocolVersion?: string }>(handshake, 1);
  if (initialized.protocolVersion !== protocolVersion) throw new Error("Unsupported Brevo MCP version.");
  headers.set("MCP-Protocol-Version", protocolVersion);
  const session = handshake.headers.get("Mcp-Session-Id");
  if (session) headers.set("Mcp-Session-Id", session);
  const notification = await send({ method: "notifications/initialized" });
  if (notification.status !== 202) throw new Error("Brevo did not acknowledge MCP initialization.");

  const response = await send({ id: 2, method: "tools/call", params: { name: "send_transac_email", arguments: message } });
  const result = await readResult<{
    isError?: boolean;
    structuredContent?: { messageId?: string };
    content?: { type: string; text?: string }[];
  }>(response, 2);
  if (result.isError) throw new Error("Brevo did not accept the email.");

  const reply = result.content?.find((entry) => entry.type === "text")?.text;
  const messageId = result.structuredContent?.messageId ?? (reply && JSON.parse(reply)?.messageId);
  if (typeof messageId !== "string" || !messageId) throw new Error("Brevo did not confirm the email.");
}

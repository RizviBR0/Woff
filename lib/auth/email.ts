import { safeReturnPath } from "../account-helpers";
import { sendBrevoMcpEmail, type BrevoMessage } from "./brevo-mcp";

export function emailProviderConfigured() {
  return Boolean(process.env.BREVO_SENDER_EMAIL && (process.env.BREVO_API_KEY || process.env.BREVO_MCP_KEY));
}

export async function deliverMagicLink(
  origin: string,
  message: { email: string; token: string; metadata?: Record<string, unknown> },
) {
  const apiKey = process.env.BREVO_API_KEY;
  const mcpKey = process.env.BREVO_MCP_KEY;
  const senderEmail = process.env.BREVO_SENDER_EMAIL;
  if ((!apiKey && !mcpKey) || !senderEmail) throw new Error("Sign-in email delivery is not configured.");

  const confirmUrl = new URL("/auth/link", origin);
  confirmUrl.searchParams.set("token", message.token);
  confirmUrl.searchParams.set("next", safeReturnPath(message.metadata?.next));
  if (typeof message.metadata?.nonce === "string") {
    confirmUrl.searchParams.set("intent", message.metadata.nonce);
  }
  const email: BrevoMessage = {
    sender: { name: "Woff", email: senderEmail },
    to: [{ email: message.email }],
    subject: "Your Woff sign-in link",
    textContent: `Confirm your Woff sign-in:\n${confirmUrl}\n\nThis single-use link expires in 10 minutes.`,
  };
  try {
    if (apiKey) {
      const response = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": apiKey, "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(email),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error("Brevo did not accept the email.");
    } else if (mcpKey) {
      await sendBrevoMcpEmail(mcpKey, email);
    }
  } catch {
    throw new Error("Sign-in email delivery failed.");
  }
}

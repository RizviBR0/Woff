import { AUTH_BASE_PATH, authOrigin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export function GET() {
  const issuer = `${authOrigin()}${AUTH_BASE_PATH}`;
  return Response.json({ issuer, jwks_uri: `${issuer}/jwks`, id_token_signing_alg_values_supported: ["ES256"] });
}

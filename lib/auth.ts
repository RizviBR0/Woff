import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { anonymous, jwt, magicLink } from "better-auth/plugins";
import { PostgresDialect } from "kysely";
import { Pool } from "pg";
import { deliverMagicLink } from "./auth/email";
import { EMAIL_LINK_SECONDS } from "./auth/email-link";
import { legacySession } from "./auth/legacy-session";

export const AUTH_BASE_PATH = "/api/auth";

export function authOrigin() {
  const value = process.env.BETTER_AUTH_URL;
  if (!value) throw new Error("BETTER_AUTH_URL is required.");
  const url = new URL(value);
  const isLoopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash ||
      (url.protocol !== "https:" && !(isLoopback && url.protocol === "http:"))) {
    throw new Error("BETTER_AUTH_URL must be an HTTPS origin or an HTTP loopback origin.");
  }
  return url.origin;
}

export function googleAuthConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

let database: Pool | undefined;
export function authDatabase() {
  if (database) return database;
  const connectionString = process.env.WOFF_AUTH_DATABASE_URL;
  const ca = process.env.WOFF_AUTH_DATABASE_CA;
  if (!connectionString) throw new Error("Database not configured.");
  database = new Pool({
    connectionString,
    ssl: ca ? { ca, rejectUnauthorized: true } : undefined,
    max: 1,
    connectionTimeoutMillis: 5000,
  });
  return database;
}

function initializeAuth() {
  const origin = authOrigin();
  const issuer = `${origin}${AUTH_BASE_PATH}`;
  const connectionString = process.env.WOFF_AUTH_DATABASE_URL;
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!connectionString || !secret || secret.length < 32) {
    throw new Error("WOFF_AUTH_DATABASE_URL and a strong BETTER_AUTH_SECRET are required.");
  }
  const pool = authDatabase();

  return betterAuth({
    appName: "Woff",
    baseURL: origin,
    basePath: AUTH_BASE_PATH,
    secret,
    database: { dialect: new PostgresDialect({ pool }), type: "postgres", schemaName: "woff_auth" },
    advanced: {
      database: { generateId: "uuid" },
      cookiePrefix: "woff",
      ipAddress: { ipAddressHeaders: process.env.VERCEL ? ["x-vercel-forwarded-for"] : ["x-forwarded-for"] },
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 100,
      customRules: { "/sign-in/anonymous": { window: 60, max: 20 } },
    },
    session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
    account: {
      encryptOAuthTokens: true,
      accountLinking: { disableImplicitLinking: true, allowDifferentEmails: false },
    },
    socialProviders: googleAuthConfigured() ? {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID!,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
        disableIdTokenSignIn: true,
        mapProfileToUser: (profile) => {
          if (profile.email_verified !== true) {
            throw new APIError("FORBIDDEN", { message: "Google must verify your email." });
          }
          return {};
        },
      },
    } : {},
    onAPIError: { errorURL: `${origin}/sign-in?provider=google` },
    plugins: [
      anonymous({
        emailDomainName: "guest.woff.invalid",
        disableDeleteAnonymousUser: true,
        async onLinkAccount({ anonymousUser, newUser }) {
          if (!newUser.user.emailVerified || newUser.user.id === anonymousUser.user.id) return;
          try {
            await pool.query("select woff_auth.transfer_guest_rooms($1, $2)", [
              anonymousUser.user.id, newUser.user.id,
            ]);
          } catch {
            throw new APIError("CONFLICT", { code: "ROOM_TRANSFER_FAILED", message: "Could not transfer guest rooms." });
          }
        },
      }),
      legacySession(),
      magicLink({
        expiresIn: EMAIL_LINK_SECONDS,
        storeToken: "hashed",
        sendMagicLink: (message) => deliverMagicLink(origin, message),
      }),
      jwt({
        disableSettingJwtHeader: true,
        jwks: { keyPairConfig: { alg: "ES256" } },
        jwt: { issuer, audience: issuer, expirationTime: "5m", definePayload: () => ({ role: "authenticated" }) },
      }),
    ],
  });
}

let auth: ReturnType<typeof initializeAuth> | undefined;
export function getAuth() {
  if (auth) return auth;
  const instance = initializeAuth();
  auth = instance;
  void instance.$context.catch(() => {
    if (auth === instance) auth = undefined;
  });
  return instance;
}

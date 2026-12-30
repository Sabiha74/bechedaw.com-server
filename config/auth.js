import "dotenv/config";
import { betterAuth } from "better-auth";
import { MongoClient } from "mongodb";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { jwt } from "better-auth/plugins";
import SellerApplication from "../models/SellerApplication.js";

export const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;

if (!mongoUri) {
  throw new Error(
    "MongoDB URI is not configured: set MONGODB_URI (or MONGO_URI) in server/.env"
  );
}

const client = new MongoClient(mongoUri);

try {
  await client.connect();
} catch (error) {
  console.error(
    "MongoDB connection for Better Auth failed. Check MONGODB_URI, Atlas network access and DNS:"
  );
  console.error(error.message);
  throw error;
}

export const mongoClient = client;

const db = client.db();

// CLIENT_URL may hold one or more comma-separated frontend origins
// (local dev + deployed Vercel frontend). Only exact origins are ever
// trusted — there is intentionally no vercel.app wildcard: to let a
// Vercel preview deployment use auth, list its exact origin in
// CLIENT_URL on the server (e.g. https://<preview>.vercel.app).
// The deployed production frontend is always trusted so auth works
// even if the Render env var lags behind.
const envOrigins = (process.env.CLIENT_URL || "")
  .split(",")
  .map((origin) => origin.trim().replace(/\/$/, ""))
  .filter(Boolean);

export const PRODUCTION_FRONTEND_URL = "https://bechedaw-com-client.vercel.app";

export const trustedOrigins = [
  ...new Set([
    ...envOrigins,
    PRODUCTION_FRONTEND_URL,
    "http://localhost:3000",
    "http://127.0.0.1:3000",
  ]),
];

// OAuth (redirect-based) auth errors land here with a machine-readable
// ?error=<code> appended by Better Auth — never a code, token, secret
// or stack trace. Email/password failures are JSON API responses, not
// redirects, and are surfaced by the frontend from the response body.
const authErrorURL = `${envOrigins[0] || PRODUCTION_FRONTEND_URL}/sign-in`;

const isRender = Boolean(process.env.RENDER || process.env.RENDER_EXTERNAL_URL);
const rawAuthBaseUrl = (
  process.env.BETTER_AUTH_URL ||
  process.env.RENDER_EXTERNAL_URL ||
  ""
)
  .trim()
  .replace(/\/$/, "");
const isLocalAuthUrl = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(
  rawAuthBaseUrl
);
// On Render, ignore a missing or localhost BETTER_AUTH_URL so JWT iss/aud,
// OAuth callbacks, and cross-site cookie flags always use the live HTTPS URL.
const authBaseURL =
  isRender && (!rawAuthBaseUrl || isLocalAuthUrl)
    ? (
        process.env.RENDER_EXTERNAL_URL ||
        "https://bechedaw-com-server.onrender.com"
      )
        .trim()
        .replace(/\/$/, "")
    : rawAuthBaseUrl || undefined;
const isHttpsBaseUrl = isRender || (authBaseURL || "").startsWith("https://");

export const auth = betterAuth({
  database: mongodbAdapter(db, {
    client,
  }),

  emailAndPassword: { enabled: true, minPasswordLength: 6, maxPasswordLength: 128 },

  ...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET ? {
    socialProviders: { google: { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET } },
  } : {}),

  user: {
    additionalFields: {
      role: { type: ["user", "seller", "admin"], required: false, defaultValue: "user", input: true },
      sellerStatus: { type: ["none", "pending", "approved", "rejected"], required: false, defaultValue: "none", input: false },
      isBanned: { type: "boolean", required: false, defaultValue: false, input: false },
      isBlocked: { type: "boolean", required: false, defaultValue: false, input: false },
      businessName: { type: "string", required: false, input: true },
      businessDescription: { type: "string", required: false, input: true },
      phone: { type: "string", required: false, input: true },
      address: { type: "string", required: false, input: true },
    },
  },

  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const requested = user.role === "seller" ? "seller" : "user";
          return { data: { ...user, role: requested, sellerStatus: requested === "seller" ? "pending" : "none",
            isBanned: false, isBlocked: false, wishlist: [],
            businessName: requested === "seller" ? user.businessName || null : (user.businessName || null) } };
        },
        after: async (user) => {
          if (user?.role === "seller" && user?.sellerStatus === "pending") {
            try {
              const existing = await SellerApplication.findOne({ userId: String(user.id), status: "pending" });
              if (!existing) {
                await SellerApplication.create({
                  userId: String(user.id),
                  businessName: user.businessName || user.name || "Seller",
                  businessDescription: user.businessDescription || "",
                  nidOrDocument: "",
                  status: "pending",
                });
              }
            } catch (err) {
              console.error("Failed to create initial SellerApplication:", err.message);
            }
          }
        },
      },
    },
  },

  plugins: [jwt()],

  secret: process.env.BETTER_AUTH_SECRET,

  baseURL: authBaseURL,

  onAPIError: {
    // Redirect-based (Google OAuth) errors go to the frontend sign-in
    // page instead of the backend origin. Do not set `throw`: JSON API
    // errors (email/password) must keep returning JSON responses.
    errorURL: authErrorURL,
  },

  trustedOrigins,

  advanced: {
    // Production frontend (vercel.app) and backend (onrender.com) are
    // cross-site: session cookies must be SameSite=None; Secure to be
    // stored/sent on credentialed fetch requests. Local http dev keeps
    // the defaults.
    ...(isHttpsBaseUrl
      ? { defaultCookieAttributes: { sameSite: "none", secure: true } }
      : {}),
  },
});

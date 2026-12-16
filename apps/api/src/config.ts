const isProd = process.env.NODE_ENV === "production";

if (isProd && !process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET must be set in production");
}

export const config = {
  port: Number(process.env.PORT ?? 4000),
  jwtSecret: process.env.JWT_SECRET ?? "dev-only-secret-change-me",
  webOrigin: process.env.WEB_ORIGIN ?? "http://localhost:5173",
  // Allowed browser origins. Expo's web preview runs on :8081 during development only.
  corsOrigins: [process.env.WEB_ORIGIN ?? "http://localhost:5173", ...(isProd ? [] : ["http://localhost:8081", "http://localhost:19006"])],
  isProd,
};

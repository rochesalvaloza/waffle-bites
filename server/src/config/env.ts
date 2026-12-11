import "dotenv/config";

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === "") throw new Error(`Missing environment variable: ${name}`);
  return value;
}

export const env = {
  port: Number(process.env.PORT ?? 3001),
  nodeEnv: process.env.NODE_ENV ?? "development",
  clientOrigin: process.env.CLIENT_ORIGIN ?? "http://localhost:5173",
  dbHost: required("DB_HOST", "127.0.0.1"),
  dbPort: Number(process.env.DB_PORT ?? 3306),
  dbUser: required("DB_USER", "root"),
  dbPassword: process.env.DB_PASSWORD ?? "",
  dbName: required("DB_NAME", "waffly_bites"),
  jwtSecret: required("JWT_SECRET"),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "8h"
};

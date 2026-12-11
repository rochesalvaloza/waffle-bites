import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { env } from "./config/env.js";
import publicRoutes from "./routes/public.js";
import adminRoutes from "./routes/admin.js";

export const app = express();
app.use(helmet());
app.use(cors({ origin: env.clientOrigin.split(",").map(origin => origin.trim()), credentials: false }));
app.use(express.json({ limit: "1mb" }));
app.use("/api/admin/login", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ message: "Too many login attempts. Please wait 15 minutes and try again." })
}));
app.get("/api/health", (_req, res) => res.json({ status: "ok", service: "Waffly Bites API" }));
app.use("/api", publicRoutes);
app.use("/api/admin", adminRoutes);
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ message: "An unexpected server error occurred." });
});

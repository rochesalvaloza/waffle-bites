import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export type AdminRequest = Request & { adminId?: number };

export function requireAdmin(req: AdminRequest, res: Response, next: NextFunction) {
  const header = req.header("authorization");
  const token = header?.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return res.status(401).json({ message: "Admin login required." });

  try {
    const payload = jwt.verify(token, env.jwtSecret) as jwt.JwtPayload;
    if (payload.role !== "admin" || typeof payload.sub !== "string") {
      return res.status(401).json({ message: "Invalid admin session." });
    }
    req.adminId = Number(payload.sub);
    next();
  } catch {
    return res.status(401).json({ message: "Your session expired. Please log in again." });
  }
}

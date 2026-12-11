import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { pool } from "../config/db.js";
import { env } from "../config/env.js";
import { requireAdmin, type AdminRequest } from "../middleware/auth.js";
import { asyncHandler } from "../utils/http.js";

const router = Router();

router.post("/login", asyncHandler(async (req, res) => {
  const schema = z.object({ email: z.string().email(), password: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Enter a valid email and password." });
  const [rows] = await pool.execute<RowDataPacket[]>(
    "SELECT id, email, password_hash FROM admins WHERE email = ? AND is_active = 1 LIMIT 1",
    [parsed.data.email.toLowerCase()]
  );
  const admin = rows[0];
  if (!admin || !(await bcrypt.compare(parsed.data.password, String(admin.password_hash)))) {
    return res.status(401).json({ message: "Incorrect email or password." });
  }
  const token = jwt.sign({ role: "admin" }, env.jwtSecret, { subject: String(admin.id), expiresIn: env.jwtExpiresIn as jwt.SignOptions["expiresIn"] });
  res.json({ token, admin: { id: admin.id, email: admin.email } });
}));

router.use(requireAdmin);

router.get("/profile", asyncHandler(async (req, res) => {
  const adminId = Number((req as AdminRequest).adminId);
  const [rows] = await pool.execute<RowDataPacket[]>(
    "SELECT id, email, created_at AS createdAt FROM admins WHERE id = ? AND is_active = 1 LIMIT 1",
    [adminId]
  );
  if (!rows.length) return res.status(404).json({ message: "Admin account not found." });
  res.json(rows[0]);
}));

router.patch("/profile", asyncHandler(async (req, res) => {
  const schema = z.object({
    email: z.string().trim().email().optional(),
    currentPassword: z.string().min(1, "Enter your current password."),
    newPassword: z.string().min(12, "New password must be at least 12 characters.").optional()
  }).refine(data => Boolean(data.email || data.newPassword), {
    message: "Enter a new email or a new password."
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: parsed.error.issues[0]?.message || "Invalid profile details." });
  }

  const adminId = Number((req as AdminRequest).adminId);
  const [rows] = await pool.execute<RowDataPacket[]>(
    "SELECT id, email, password_hash FROM admins WHERE id = ? AND is_active = 1 LIMIT 1",
    [adminId]
  );
  const admin = rows[0];
  if (!admin) return res.status(404).json({ message: "Admin account not found." });

  if (!(await bcrypt.compare(parsed.data.currentPassword, String(admin.password_hash)))) {
    return res.status(401).json({ message: "Current password is incorrect." });
  }

  const nextEmail = parsed.data.email ? parsed.data.email.toLowerCase() : String(admin.email);
  if (nextEmail !== String(admin.email)) {
    const [taken] = await pool.execute<RowDataPacket[]>(
      "SELECT id FROM admins WHERE email = ? AND id <> ? LIMIT 1",
      [nextEmail, adminId]
    );
    if (taken.length) return res.status(409).json({ message: "That email is already in use." });
  }

  const nextHash = parsed.data.newPassword
    ? await bcrypt.hash(parsed.data.newPassword, 12)
    : String(admin.password_hash);

  await pool.execute<ResultSetHeader>(
    "UPDATE admins SET email = ?, password_hash = ? WHERE id = ?",
    [nextEmail, nextHash, adminId]
  );

  res.json({ message: "Admin profile updated.", email: nextEmail });
}));

router.get("/dashboard", asyncHandler(async (_req, res) => {
  const [[summary]] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(CASE WHEN order_status <> 'cancelled' THEN 1 END) AS totalOrders,
      COALESCE(SUM(CASE WHEN DATE(created_at) = CURDATE() AND order_status <> 'cancelled' THEN total ELSE 0 END), 0) AS todaySales,
      SUM(CASE WHEN order_status = 'pending' THEN 1 ELSE 0 END) AS pendingOrders
     FROM orders`
  );
  const [[products]] = await pool.query<RowDataPacket[]>("SELECT COUNT(*) AS activeProducts FROM products WHERE is_active = 1");
  res.json({ ...summary, ...products });
}));

router.get("/products", asyncHandler(async (_req, res) => {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT p.id, p.name, p.description, p.price, p.image_url AS imageUrl,
            p.stock_quantity AS stock, p.is_available AS isAvailable,
            p.is_active AS isActive, p.badge, p.category_id AS categoryId,
            c.name AS category
     FROM products p JOIN categories c ON c.id = p.category_id
     ORDER BY p.is_active DESC, p.sort_order, p.name`
  );
  res.json(rows);
}));

router.post("/products", asyncHandler(async (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(150),
    categoryId: z.number().int().positive(),
    description: z.string().max(1000).optional(),
    price: z.number().positive(),
    imageUrl: z.string().url().optional().or(z.literal("")),
    stock: z.number().int().min(0).default(0),
    badge: z.string().max(60).optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Invalid product details.", errors: parsed.error.flatten() });
  const p = parsed.data;
  const [result] = await pool.execute<ResultSetHeader>(
    `INSERT INTO products (category_id, name, description, price, image_url, stock_quantity, badge)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [p.categoryId, p.name, p.description || null, p.price, p.imageUrl || null, p.stock, p.badge || null]
  );
  res.status(201).json({ id: result.insertId, message: "Product created." });
}));

router.patch("/products/:id", asyncHandler(async (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(150).optional(),
    categoryId: z.number().int().positive().optional(),
    description: z.string().max(1000).optional(),
    price: z.number().positive().optional(),
    imageUrl: z.string().url().nullable().optional(),
    stock: z.number().int().min(0).optional(),
    isAvailable: z.boolean().optional(),
    isActive: z.boolean().optional(),
    badge: z.string().max(60).nullable().optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) return res.status(400).json({ message: "Provide valid product fields to update." });
  const fields: Record<string, string> = { name: "name", categoryId: "category_id", description: "description", price: "price", imageUrl: "image_url", stock: "stock_quantity", isAvailable: "is_available", isActive: "is_active", badge: "badge" };
  const sets: string[] = [];
  const values: any[] = [];
  for (const [key, value] of Object.entries(parsed.data)) { sets.push(`${fields[key]} = ?`); values.push(value); }
  values.push(Number(req.params.id));
  const [result] = await pool.execute<ResultSetHeader>(`UPDATE products SET ${sets.join(", ")} WHERE id = ?`, values);
  if (!result.affectedRows) return res.status(404).json({ message: "Product not found." });
  res.json({ message: "Product updated." });
}));

router.delete("/products/:id", asyncHandler(async (req, res) => {
  const [result] = await pool.execute<ResultSetHeader>("UPDATE products SET is_active = 0 WHERE id = ?", [Number(req.params.id)]);
  if (!result.affectedRows) return res.status(404).json({ message: "Product not found." });
  res.json({ message: "Product archived." });
}));

router.get("/orders", asyncHandler(async (req, res) => {
  const status = typeof req.query.status === "string" ? req.query.status : undefined;
  const params: unknown[] = [];
  let where = "";
  if (status) { where = "WHERE order_status = ?"; params.push(status); }
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT id, order_number AS orderNumber, customer_name AS customerName, phone, email,
      fulfillment_type AS fulfillmentType, delivery_type AS deliveryType,
      payment_method AS paymentMethod, payment_status AS paymentStatus,
      order_status AS orderStatus, total, created_at AS createdAt
     FROM orders ${where} ORDER BY created_at DESC LIMIT 100`, params
  );
  res.json(rows);
}));

router.get("/orders/:id", asyncHandler(async (req, res) => {
  const [orders] = await pool.execute<RowDataPacket[]>(
    `SELECT id, order_number AS orderNumber, customer_name AS customerName, phone, email,
      fulfillment_type AS fulfillmentType, delivery_type AS deliveryType,
      delivery_address AS deliveryAddress, landmark, payment_method AS paymentMethod,
      payment_reference AS paymentReference, payment_status AS paymentStatus,
      order_status AS orderStatus, subtotal, delivery_fee AS deliveryFee, total,
      customer_notes AS customerNotes, created_at AS createdAt
     FROM orders WHERE id = ? LIMIT 1`, [Number(req.params.id)]
  );
  if (!orders.length) return res.status(404).json({ message: "Order not found." });
  const [items] = await pool.execute<RowDataPacket[]>(
    `SELECT product_name AS productName, unit_price AS unitPrice, quantity, line_total AS lineTotal
     FROM order_items WHERE order_id = ? ORDER BY id`, [Number(req.params.id)]
  );
  res.json({ ...orders[0], items });
}));

router.patch("/orders/:id/status", asyncHandler(async (req, res) => {
  const schema = z.object({
    orderStatus: z.enum(["pending", "confirmed", "preparing", "ready", "out_for_delivery", "completed", "cancelled"]),
    paymentStatus: z.enum(["pending", "pending_verification", "paid", "failed", "refunded"]).optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Invalid order status." });

  const orderId = Number(req.params.id);
  const cancelling = parsed.data.orderStatus === "cancelled";
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [orders] = await connection.execute<RowDataPacket[]>(
      "SELECT stock_deducted FROM orders WHERE id = ? FOR UPDATE", [orderId]
    );
    if (!orders.length) {
      await connection.rollback();
      return res.status(404).json({ message: "Order not found." });
    }

    const wasDeducted = Boolean(orders[0].stock_deducted);
    const [items] = await connection.execute<RowDataPacket[]>(
      "SELECT product_id, quantity, pieces, product_name FROM order_items WHERE order_id = ?", [orderId]
    );

    const stockQty = (item: RowDataPacket) => {
      const namePieces = Number(String(item.product_name ?? "").match(/\((\d+)\s+pcs\)/)?.[1] || 0);
      return Number(item.pieces) || namePieces || Number(item.quantity);
    };

    if (cancelling && wasDeducted) {
      // Cancelled order: give the reserved pieces back to stock.
      for (const item of items) {
        if (item.product_id == null) continue;
        await connection.execute(
          "UPDATE products SET stock_quantity = stock_quantity + ? WHERE id = ?",
          [stockQty(item), item.product_id]
        );
      }
    } else if (!cancelling && !wasDeducted) {
      // Order reopened from cancelled: reserve the pieces again.
      for (const item of items) {
        if (item.product_id == null) continue;
        const qty = stockQty(item);
        const [products] = await connection.execute<RowDataPacket[]>(
          "SELECT stock_quantity FROM products WHERE id = ? FOR UPDATE", [item.product_id]
        );
        if (!products.length || Number(products[0].stock_quantity) < qty) {
          throw new Error("Insufficient stock to reopen this order.");
        }
        await connection.execute(
          "UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = ?",
          [qty, item.product_id]
        );
      }
    }

    await connection.execute(
      "UPDATE orders SET order_status = ?, payment_status = COALESCE(?, payment_status), stock_deducted = ? WHERE id = ?",
      [parsed.data.orderStatus, parsed.data.paymentStatus ?? null, cancelling ? 0 : 1, orderId]
    );
    await connection.commit();
    res.json({ message: cancelling ? "Order cancelled. Product stock was restored." : "Order updated." });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

router.get("/categories", asyncHandler(async (_req, res) => {
  const [rows] = await pool.query<RowDataPacket[]>("SELECT id, name, slug FROM categories WHERE is_active = 1 ORDER BY sort_order, name");
  res.json(rows);
}));

export default router;

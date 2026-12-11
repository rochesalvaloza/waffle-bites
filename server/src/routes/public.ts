import { Router } from "express";
import { z } from "zod";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { pool } from "../config/db.js";
import { asyncHandler } from "../utils/http.js";

const router = Router();

// Piece-count prices for Mini Donuts. Keep in sync with DONUT_TIERS in src/App.tsx.
const DONUT_TIER_PRICES: Record<number, number> = {
  100: 980,
  75: 730,
  50: 480,
  25: 250,
  12: 120,
  8: 85,
  6: 50,
  3: 25,
};

router.get("/categories", asyncHandler(async (_req, res) => {
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT id, name, slug FROM categories WHERE is_active = 1 ORDER BY sort_order, name"
  );
  res.json(rows);
}));

router.get("/products", asyncHandler(async (req, res) => {
  const category = typeof req.query.category === "string" ? req.query.category : undefined;
  const search = typeof req.query.search === "string" ? `%${req.query.search.trim()}%` : undefined;
  const clauses = ["p.is_active = 1"];
  const params: unknown[] = [];
  if (category && category !== "All") { clauses.push("c.name = ?"); params.push(category); }
  if (search) { clauses.push("(p.name LIKE ? OR p.description LIKE ?)"); params.push(search, search); }

  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT p.id, p.name, p.description, p.price, p.image_url AS image,
            p.stock_quantity AS stock, p.is_available AS isAvailable,
            c.name AS category, p.badge AS tag
     FROM products p JOIN categories c ON c.id = p.category_id
     WHERE ${clauses.join(" AND ")}
     ORDER BY p.sort_order, p.name`,
    params
  );
  res.json(rows);
}));

const orderSchema = z.object({
  customerName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(25),
  email: z.string().trim().email().optional().or(z.literal("")),
  fulfillmentType: z.enum(["pickup", "delivery"]),
  deliveryType: z.enum(["own", "third_party"]).nullable().optional(),
  address: z.string().trim().max(500).optional(),
  landmark: z.string().trim().max(200).optional(),
  paymentMethod: z.enum(["gcash", "cod"]),
  gcashReference: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(500).optional(),
  items: z.array(z.object({
    productId: z.number().int().positive(),
    quantity: z.number().int().min(1).max(50),
    pieces: z.number().int().positive().max(100).nullable().optional(),
    unitPrice: z.number().positive().max(100000).optional()
  })).min(1).max(30)
});

router.post("/orders", asyncHandler(async (req, res) => {
  const parsed = orderSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Please check the order details.", errors: parsed.error.flatten() });

  const data = parsed.data;
  if (data.fulfillmentType === "delivery" && !data.address) {
    return res.status(400).json({ message: "A delivery address is required." });
  }
  if (data.fulfillmentType === "delivery" && !data.deliveryType) {
    return res.status(400).json({ message: "Please choose a delivery arrangement." });
  }
  if (data.paymentMethod === "gcash" && !data.gcashReference) {
    return res.status(400).json({ message: "Please provide the GCash reference number. Payment will still need admin verification." });
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const productIds = data.items.map(item => item.productId);
    const [productRows] = await connection.query<RowDataPacket[]>(
      `SELECT p.id, p.name, p.price, p.stock_quantity, p.is_available, c.name AS category
       FROM products p JOIN categories c ON c.id = p.category_id
       WHERE p.id IN (${productIds.map(() => "?").join(",")}) FOR UPDATE`,
      productIds
    );
    const productMap = new Map(productRows.map(row => [Number(row.id), row]));
    let subtotal = 0;
    const orderLines: Array<{ id: number; name: string; price: number; quantity: number; pieces: number | null }> = [];

    for (const item of data.items) {
      const product = productMap.get(item.productId);
      if (!product || !product.is_available) throw new Error("One of the selected products is no longer available.");

      const pieces = item.pieces ?? null;
      const category = String(product.category ?? "");
      let price = Number(product.price);

      if (pieces !== null) {
        const tierPrice = DONUT_TIER_PRICES[pieces];
        if (category !== "Mini Donuts" || tierPrice === undefined) {
          throw new Error("That donut piece count is not available.");
        }
        if (item.unitPrice !== undefined && Number(item.unitPrice) !== tierPrice) {
          throw new Error("The selected donut price has changed. Please check your bag and try again.");
        }
        price = tierPrice;
      } else if (item.unitPrice !== undefined && Number(item.unitPrice) !== price) {
        throw new Error("A product price has changed. Please check your bag and try again.");
      }

      const stockNeeded = pieces ?? item.quantity;
      if (Number(product.stock_quantity) < stockNeeded) {
        throw new Error(`${product.name} has insufficient stock.`);
      }

      const productName = pieces !== null ? `${String(product.name)} (${pieces} pcs)` : String(product.name);
      subtotal += price * item.quantity;
      orderLines.push({ id: Number(product.id), name: productName, price, quantity: item.quantity, pieces });
    }

    const orderNumber = `WB-${new Date().toISOString().slice(0,10).replaceAll("-", "")}-${Math.random().toString(36).slice(2,7).toUpperCase()}`;
    const [insert] = await connection.execute<ResultSetHeader>(
      `INSERT INTO orders
       (order_number, customer_name, phone, email, fulfillment_type, delivery_type, delivery_address, landmark, payment_method, payment_reference, payment_status, order_status, subtotal, delivery_fee, total, stock_deducted, customer_notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, 0, ?, 1, ?)`,
      [orderNumber, data.customerName, data.phone, data.email || null, data.fulfillmentType,
       data.fulfillmentType === "delivery" ? data.deliveryType : null,
       data.fulfillmentType === "delivery" ? data.address : null,
       data.fulfillmentType === "delivery" ? data.landmark || null : null,
       data.paymentMethod, data.paymentMethod === "gcash" ? data.gcashReference : null,
       data.paymentMethod === "gcash" ? "pending_verification" : "pending",
       subtotal, subtotal, data.notes || null] as any
    );

    for (const line of orderLines) {
      await connection.execute(
        `INSERT INTO order_items (order_id, product_id, product_name, unit_price, quantity, pieces, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [insert.insertId, line.id, line.name, line.price, line.quantity, line.pieces, line.price * line.quantity]
      );
      await connection.execute("UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = ?", [line.pieces ?? line.quantity, line.id]);
    }

    await connection.commit();
    res.status(201).json({
      message: "Your order has been received.",
      orderNumber,
      total: subtotal,
      paymentStatus: data.paymentMethod === "gcash" ? "pending_verification" : "pending",
      orderStatus: "pending"
    });
  } catch (error) {
    await connection.rollback();
    const message = error instanceof Error ? error.message : "Unable to place your order.";
    res.status(400).json({ message });
  } finally {
    connection.release();
  }
}));

router.get("/orders/:orderNumber/status", asyncHandler(async (req, res) => {
  const phone = typeof req.query.phone === "string" ? req.query.phone.trim() : "";
  if (!phone) return res.status(400).json({ message: "Enter the phone number used for this order." });
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT order_number AS orderNumber, fulfillment_type AS fulfillmentType,
            order_status AS orderStatus, payment_method AS paymentMethod,
            payment_status AS paymentStatus, total, created_at AS createdAt
     FROM orders WHERE order_number = ? AND phone = ? LIMIT 1`,
    [req.params.orderNumber, phone]
  );
  if (!rows.length) return res.status(404).json({ message: "We couldn't find an order with those details." });
  res.json(rows[0]);
}));

export default router;

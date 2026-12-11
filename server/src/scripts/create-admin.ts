import bcrypt from "bcryptjs";
import { pool } from "../config/db.js";

const [emailArg, passwordArg] = process.argv.slice(2);
if (!emailArg || !passwordArg || passwordArg.length < 12) {
  console.error("Usage: npm run admin:create -- admin@example.com 'a-strong-password-12'");
  console.error("Password must contain at least 12 characters.");
  process.exit(1);
}

const email = emailArg.toLowerCase();
const hash = await bcrypt.hash(passwordArg, 12);
await pool.execute(
  `INSERT INTO admins (email, password_hash) VALUES (?, ?)
   ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), is_active = 1`,
  [email, hash]
);
console.log(`Admin account ready: ${email}`);
await pool.end();

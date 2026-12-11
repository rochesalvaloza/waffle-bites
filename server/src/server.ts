import { app } from "./app.js";
import { env } from "./config/env.js";
import { pool } from "./config/db.js";

async function start() {
  await pool.query("SELECT 1");
  app.listen(env.port, () => console.log(`Waffly Bites API running at http://localhost:${env.port}`));
}

start().catch(error => {
  console.error("Could not start Waffly Bites API:", error);
  process.exit(1);
});

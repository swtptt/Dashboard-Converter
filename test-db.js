// test-db.js
const db = require("./utils/db");

async function testConnection() {
  try {
    const conn = await db.getConnection();
    const [rows] = await conn.query("SELECT 1");
    console.log("✅ Database connected successfully!");
    conn.release();
  } catch (err) {
    console.error("❌ Failed to connect to database:", err);
  }
}

testConnection();

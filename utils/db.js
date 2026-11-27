// utils/db.js
const mysql = require("mysql2/promise");

const db = mysql.createPool({
  host: "localhost",
  user: "root",             // ganti sesuai phpMyAdmin kamu
  password: "",             // kosong kalau default
  database: "dashboard_converter",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

module.exports = db;

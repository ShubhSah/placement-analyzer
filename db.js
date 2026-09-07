const mysql = require("mysql2");

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  ssl: {
    rejectUnauthorized: false
  },
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  connectTimeout: 20000
});

pool.getConnection((err, connection) => {
  if (err) {
    console.error("MySQL Connection Error:", err.message);
    return;
  }

  console.log("MySQL Pool Connected ✅");
  connection.release();
});

module.exports = pool.promise();
const express = require("express");
const cors = require("cors");
const mysql = require("mysql2");
const jwt = require("jsonwebtoken");
require("dotenv").config();

const app = express();

app.use(cors());
app.use(express.json());

// Database Connection
const db = mysql.createConnection({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

db.connect((err) => {
  if (err) {
    console.log("Database Error ❌", err);
  } else {
    console.log("MySQL Connected ✅");
  }
});

// Home Route
app.get("/", (req, res) => {
  res.send("Server running 🚀");
});

// Register API
app.post("/register", (req, res) => {

  const { name, email, password } = req.body;

  const sql =
    "INSERT INTO users (name, email, password) VALUES (?, ?, ?)";

  db.query(sql, [name, email, password], (err, result) => {

    if (err) {
      console.log(err);
      return res.status(500).json({
        message: "Error ❌",
      });
    }

    res.json({
      message: "User Registered ✅",
    });

  });
});

// Login API
app.post("/login", (req, res) => {

  const { email, password } = req.body;

  const sql =
    "SELECT * FROM users WHERE email = ?";

  db.query(sql, [email], (err, result) => {

    if (err) {
      return res.status(500).json({
        message: "Database Error ❌",
      });
    }

    if (result.length === 0) {
      return res.status(400).json({
        message: "User not found ❌",
      });
    }

    const user = result[0];

    if (user.password !== password) {
      return res.status(400).json({
        message: "Wrong Password ❌",
      });
    }
res.json({
    message: "Login Successful ✅",

    user: {
        id: user.id,
        name: user.name,
        email: user.email,
    },
    });
app.post("/add-question", (req, res) => {

  const {
    title,
    topic,
    difficulty,
    status,
  } = req.body;

  const sql =
    "INSERT INTO questions (title, topic, difficulty, status) VALUES (?, ?, ?, ?)";

  db.query(
    sql,
    [title, topic, difficulty, status],
    (err, result) => {

      if (err) {
        console.log(err);

        return res.status(500).json({
          message: "Database Error ❌",
        });
      }

      res.json({
        message: "Question Added ✅",
      });

    }
  );
});
app.get("/questions", (req, res) => {

  const sql =
    "SELECT * FROM questions";

  db.query(sql, (err, result) => {

    if (err) {

      return res.status(500).json({
        message: "Error ❌",
      });
    }

    res.json(result);

  });
});

  });
});

app.listen(5000, () => {
  console.log("Server running on port 5000 🚀");
});
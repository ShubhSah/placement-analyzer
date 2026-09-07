const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
require("dotenv").config();

const db = require("./db");

const app = express();

app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 5000;

const generateToken = (user) => {
  return jwt.sign(
    {
      id: user.id,
      email: user.email
    },
    process.env.JWT_SECRET,
    {
      expiresIn: "7d"
    }
  );
};

const authenticateToken = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      message: "Access denied. Token required."
    });
  }

  const token = authHeader.split(" ")[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(403).json({
      message: "Invalid or expired token."
    });
  }
};

app.get("/", (req, res) => {
  res.json({
    message: "Placement Tracker API is running 🚀"
  });
});

app.get("/health", async (req, res) => {
  try {
    await db.query("SELECT 1");

    res.json({
      status: "OK",
      database: "Connected",
      message: "Placement Tracker API is healthy"
    });
  } catch (error) {
    res.status(500).json({
      status: "ERROR",
      database: "Disconnected"
    });
  }
});

app.post("/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        message: "Name, email and password are required."
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        message: "Password must contain at least 6 characters."
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const [existingUsers] = await db.query(
      "SELECT id FROM users WHERE email = ?",
      [normalizedEmail]
    );

    if (existingUsers.length > 0) {
      return res.status(409).json({
        message: "Email already registered."
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const [result] = await db.query(
      "INSERT INTO users (name, email, password) VALUES (?, ?, ?)",
      [name.trim(), normalizedEmail, hashedPassword]
    );

    res.status(201).json({
      message: "User registered successfully.",
      user: {
        id: result.insertId,
        name: name.trim(),
        email: normalizedEmail
      }
    });
  } catch (error) {
    console.error("Register Error:", error);

    res.status(500).json({
      message: "Server error during registration."
    });
  }
});

app.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        message: "Email and password are required."
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const [users] = await db.query(
      "SELECT id, name, email, password FROM users WHERE email = ?",
      [normalizedEmail]
    );

    if (users.length === 0) {
      return res.status(401).json({
        message: "Invalid email or password."
      });
    }

    const user = users[0];

    const passwordMatch = await bcrypt.compare(
      password,
      user.password
    );

    if (!passwordMatch) {
      return res.status(401).json({
        message: "Invalid email or password."
      });
    }

    const token = generateToken(user);

    res.json({
      message: "Login successful.",
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email
      }
    });
  } catch (error) {
    console.error("Login Error:", error);

    res.status(500).json({
      message: "Server error during login."
    });
  }
});

app.get("/profile", authenticateToken, async (req, res) => {
  try {
    const [users] = await db.query(
      "SELECT id, name, email, created_at FROM users WHERE id = ?",
      [req.user.id]
    );

    if (users.length === 0) {
      return res.status(404).json({
        message: "User not found."
      });
    }

    res.json(users[0]);
  } catch (error) {
    console.error("Profile Error:", error);

    res.status(500).json({
      message: "Server error."
    });
  }
});

app.get("/topics", authenticateToken, async (req, res) => {
  try {
    const [topics] = await db.query(
      "SELECT id, name FROM topics ORDER BY name"
    );

    res.json(topics);
  } catch (error) {
    console.error("Topics Error:", error);

    res.status(500).json({
      message: "Server error while fetching topics."
    });
  }
});

app.get("/companies", authenticateToken, async (req, res) => {
  try {
    const [companies] = await db.query(
      "SELECT id, name FROM companies ORDER BY name"
    );

    res.json(companies);
  } catch (error) {
    console.error("Companies Error:", error);

    res.status(500).json({
      message: "Server error while fetching companies."
    });
  }
});

app.post("/questions", authenticateToken, async (req, res) => {
  try {
    const {
      title,
      description,
      topic_id,
      company_id,
      difficulty,
      source,
      source_url
    } = req.body;

    if (!title || !topic_id || !difficulty) {
      return res.status(400).json({
        message: "Title, topic and difficulty are required."
      });
    }

    const [result] = await db.query(
      `INSERT INTO questions
      (title, description, topic_id, company_id, difficulty, source, source_url)
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        title,
        description || null,
        topic_id,
        company_id || null,
        difficulty,
        source || null,
        source_url || null
      ]
    );

    res.status(201).json({
      message: "Question added successfully.",
      questionId: result.insertId
    });
  } catch (error) {
    console.error("Add Question Error:", error);

    res.status(500).json({
      message: "Server error while adding question."
    });
  }
});

app.get("/questions", authenticateToken, async (req, res) => {
  try {
    const [questions] = await db.query(
      `
      SELECT
        q.id,
        q.title,
        q.description,
        q.difficulty,
        q.source,
        q.source_url,
        q.question_type,
        t.name AS topic,
        c.name AS company,
        COALESCE(up.status, 'Not Started') AS status,
        COALESCE(up.time_spent, 0) AS time_spent
      FROM questions q
      JOIN topics t
        ON q.topic_id = t.id
      LEFT JOIN companies c
        ON q.company_id = c.id
      LEFT JOIN user_progress up
        ON q.id = up.question_id
        AND up.user_id = ?
      ORDER BY q.id DESC
      `,
      [req.user.id]
    );

    res.json(questions);

  } catch (error) {
    console.error("Questions Error:", error);

    res.status(500).json({
      message: "Server error while fetching questions."
    });
  }
});
app.post("/progress", authenticateToken, async (req, res) => {
  try {
    const {
      question_id,
      status,
      time_spent,
      notes
    } = req.body;

    if (!question_id || !status) {
      return res.status(400).json({
        message: "Question ID and status are required."
      });
    }

    await db.query(
      `INSERT INTO user_progress
      (user_id, question_id, status, time_spent, notes, last_attempted_at)
      VALUES (?, ?, ?, ?, ?, NOW())
      ON DUPLICATE KEY UPDATE
        status = VALUES(status),
        time_spent = VALUES(time_spent),
        notes = VALUES(notes),
        last_attempted_at = NOW()`,
      [
        req.user.id,
        question_id,
        status,
        time_spent || 0,
        notes || null
      ]
    );

    const [previousProgress] = await db.query(
  `
  SELECT status
  FROM user_progress
  WHERE user_id = ?
    AND question_id = ?
  `,
  [req.user.id, question_id]
);

const wasAlreadySolved =
  previousProgress.length > 0 &&
  previousProgress[0].status === "Solved";
  if (
  status === "Solved" &&
  !wasAlreadySolved
) {
  const today = new Date()
    .toISOString()
    .split("T")[0];

  await db.query(
    `
    INSERT INTO daily_activity
    (user_id, activity_date, questions_solved, goal)
    VALUES (?, ?, 1, 5)
    ON DUPLICATE KEY UPDATE
      questions_solved = questions_solved + 1
    `,
    [req.user.id, today]
  );
}

    res.json({
      message: "Progress updated successfully."
    });
  } catch (error) {
    console.error("Progress Error:", error);

    res.status(500).json({
      message: "Server error while updating progress."
    });
  }
});

app.get("/progress", authenticateToken, async (req, res) => {
  try {
    const [progress] = await db.query(
      `SELECT
        up.id,
        up.question_id,
        q.title,
        q.difficulty,
        t.name AS topic,
        up.status,
        up.time_spent,
        up.notes,
        up.last_attempted_at
      FROM user_progress up
      JOIN questions q ON up.question_id = q.id
      JOIN topics t ON q.topic_id = t.id
      WHERE up.user_id = ?
      ORDER BY up.updated_at DESC`,
      [req.user.id]
    );

    res.json(progress);
  } catch (error) {
    console.error("Progress Fetch Error:", error);

    res.status(500).json({
      message: "Server error while fetching progress."
    });
  }
});

app.get("/analytics", authenticateToken, async (req, res) => {
  try {
    const [totalResult] = await db.query(
      "SELECT COUNT(*) AS total FROM questions"
    );

    const [progressResult] = await db.query(
      `SELECT
        COUNT(*) AS attempted,
        SUM(status = 'Solved') AS solved,
        COALESCE(SUM(time_spent), 0) AS total_time
      FROM user_progress
      WHERE user_id = ?`,
      [req.user.id]
    );

    const [topicResult] = await db.query(
      `SELECT
        t.name AS topic,
        COUNT(up.id) AS attempted,
        COALESCE(SUM(up.status = 'Solved'), 0) AS solved
      FROM topics t
      LEFT JOIN questions q ON t.id = q.topic_id
      LEFT JOIN user_progress up
        ON q.id = up.question_id
        AND up.user_id = ?
      GROUP BY t.id, t.name
      ORDER BY solved DESC`,
      [req.user.id]
    );

    res.json({
      totalQuestions: totalResult[0].total,
      attempted: progressResult[0].attempted || 0,
      solved: progressResult[0].solved || 0,
      totalTime: progressResult[0].total_time || 0,
      topicPerformance: topicResult
    });
  } catch (error) {
    console.error("Analytics Error:", error);

    res.status(500).json({
      message: "Server error while fetching analytics."
    });
  }
});
app.get("/companies", authenticateToken, async (req, res) => {
  try {
    const [companies] = await db.query(
      `
      SELECT
        c.id,
        c.name,
        COUNT(DISTINCT q.id) AS total_questions,
        COUNT(
          DISTINCT CASE
            WHEN up.status = 'Solved'
            THEN q.id
          END
        ) AS solved_questions,
        COUNT(
          DISTINCT CASE
            WHEN up.status = 'Attempted'
            THEN q.id
          END
        ) AS attempted_questions
      FROM companies c
      LEFT JOIN questions q
        ON c.id = q.company_id
      LEFT JOIN user_progress up
        ON q.id = up.question_id
        AND up.user_id = ?
      GROUP BY c.id, c.name
      ORDER BY c.name ASC
      `,
      [req.user.id]
    );

    const formattedCompanies = companies.map((company) => {
      const total = Number(company.total_questions);
      const solved = Number(company.solved_questions);
      const attempted = Number(company.attempted_questions);

      const progress =
        total > 0
          ? Number(((solved / total) * 100).toFixed(1))
          : 0;

      return {
        id: company.id,
        name: company.name,
        totalQuestions: total,
        solvedQuestions: solved,
        attemptedQuestions: attempted,
        progress,
      };
    });

    res.json(formattedCompanies);

  } catch (error) {
    console.error("Companies Error:", error);

    res.status(500).json({
      message: "Server error while fetching companies."
    });
  }
});
app.get("/topics/analytics", authenticateToken, async (req, res) => {
  try {
    const [topics] = await db.query(
      `
      SELECT
        t.id,
        t.name,

        COUNT(DISTINCT q.id) AS total_questions,

        COUNT(
          DISTINCT CASE
            WHEN up.status = 'Solved'
            THEN q.id
          END
        ) AS solved_questions,

        COUNT(
          DISTINCT CASE
            WHEN up.status = 'Attempted'
            THEN q.id
          END
        ) AS attempted_questions

      FROM topics t

      LEFT JOIN questions q
        ON t.id = q.topic_id

      LEFT JOIN user_progress up
        ON q.id = up.question_id
        AND up.user_id = ?

      GROUP BY t.id, t.name
      ORDER BY t.name ASC
      `,
      [req.user.id]
    );

    const formattedTopics = topics.map((topic) => {
      const total = Number(topic.total_questions);
      const solved = Number(topic.solved_questions);
      const attempted = Number(topic.attempted_questions);

      const progress =
        total > 0
          ? Number(((solved / total) * 100).toFixed(1))
          : 0;

      return {
        id: topic.id,
        name: topic.name,
        totalQuestions: total,
        solvedQuestions: solved,
        attemptedQuestions: attempted,
        progress,
      };
    });

    res.json(formattedTopics);

  } catch (error) {
    console.error("Topic Analytics Error:", error);

    res.status(500).json({
      message: "Server error while fetching topic analytics."
    });
  }
});

app.get("/daily-goal", authenticateToken, async (req, res) => {
  try {
    const [rows] = await db.query(
      `
      SELECT
        activity_date,
        questions_solved,
        goal
      FROM daily_activity
      WHERE user_id = ?
      ORDER BY activity_date DESC
      LIMIT 30
      `,
      [req.user.id]
    );

    const today = new Date()
      .toISOString()
      .split("T")[0];

    let todayActivity = rows.find(
      (row) =>
        new Date(row.activity_date)
          .toISOString()
          .split("T")[0] === today
    );

    if (!todayActivity) {
      await db.query(
        `
        INSERT INTO daily_activity
        (user_id, activity_date, questions_solved, goal)
        VALUES (?, ?, 0, 5)
        `,
        [req.user.id, today]
      );

      todayActivity = {
        activity_date: today,
        questions_solved: 0,
        goal: 5
      };
    }

    res.json({
      today: todayActivity,
      history: rows
    });

  } catch (error) {
    console.error("Daily Goal Error:", error);

    res.status(500).json({
      message: "Server error while fetching daily goal."
    });
  }
});

app.get("/streak", authenticateToken, async (req, res) => {
  try {
    const [rows] = await db.query(
      `
      SELECT activity_date, questions_solved
      FROM daily_activity
      WHERE user_id = ?
        AND questions_solved > 0
      ORDER BY activity_date DESC
      `,
      [req.user.id]
    );

    if (rows.length === 0) {
      return res.json({
        currentStreak: 0,
        bestStreak: 0,
      });
    }

    const dates = rows.map((row) => {
      const date = new Date(row.activity_date);
      return new Date(
        date.getUTCFullYear(),
        date.getUTCMonth(),
        date.getUTCDate()
      );
    });

    let currentStreak = 0;
    let bestStreak = 0;
    let streak = 0;

    const today = new Date();

    today.setHours(0, 0, 0, 0);

    const firstDate = dates[0];

    const differenceFromToday =
      Math.floor(
        (today.getTime() - firstDate.getTime()) /
          (1000 * 60 * 60 * 24)
      );

    if (
      differenceFromToday === 0 ||
      differenceFromToday === 1
    ) {
      currentStreak = 1;

      for (let i = 1; i < dates.length; i++) {
        const previous = dates[i - 1];
        const current = dates[i];

        const difference =
          Math.floor(
            (previous.getTime() -
              current.getTime()) /
              (1000 * 60 * 60 * 24)
          );

        if (difference === 1) {
          currentStreak++;
        } else {
          break;
        }
      }
    }

    streak = 1;

    for (let i = 1; i < dates.length; i++) {
      const previous = dates[i - 1];
      const current = dates[i];

      const difference =
        Math.floor(
          (previous.getTime() -
            current.getTime()) /
            (1000 * 60 * 60 * 24)
        );

      if (difference === 1) {
        streak++;
      } else {
        streak = 1;
      }

      if (streak > bestStreak) {
        bestStreak = streak;
      }
    }

    if (dates.length === 1) {
      bestStreak = 1;
    }

    res.json({
      currentStreak,
      bestStreak,
    });

  } catch (error) {
    console.error("Streak Error:", error);

    res.status(500).json({
      message: "Server error while calculating streak."
    });
  }
});
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT} 🚀`);
});
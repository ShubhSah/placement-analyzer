const fs = require("fs");
const path = require("path");
const { parse } = require("csv-parse/sync");

const db = require("../db");

const CSV_FILE = path.join(
  __dirname,
  "..",
  "data",
  "technical_questions.csv"
);

function normalizeDifficulty(value) {
  const difficulty = value?.trim();

  if (difficulty === "Easy") return "Easy";
  if (difficulty === "Medium") return "Medium";
  if (difficulty === "Hard") return "Hard";

  return null;
}

async function getTopicId(topicName) {
  const [rows] = await db.query(
    "SELECT id FROM topics WHERE LOWER(name) = LOWER(?) LIMIT 1",
    [topicName]
  );

  if (rows.length > 0) {
    return rows[0].id;
  }

  const [result] = await db.query(
    "INSERT INTO topics (name) VALUES (?)",
    [topicName]
  );

  return result.insertId;
}

async function importQuestions() {
  try {
    if (!fs.existsSync(CSV_FILE)) {
      throw new Error(
        `File not found: ${CSV_FILE}`
      );
    }

    const csv = fs.readFileSync(
      CSV_FILE,
      "utf8"
    );

    const records = parse(csv, {
      columns: true,
      skip_empty_lines: true,
      trim: true
    });

    console.log(
      `Found ${records.length} technical questions.`
    );

    let inserted = 0;
    let skipped = 0;

    for (const row of records) {
      const title = row.Question?.trim();
      const topicName = row.Topic?.trim();
      const difficulty =
        normalizeDifficulty(row.Difficulty);

      const source =
        row.Source?.trim() || "Interview";

      const sourceUrl =
        row["Source URL"]?.trim() || null;

      if (
        !title ||
        !topicName ||
        !difficulty
      ) {
        console.log(
          `Skipping invalid row: ${title || "Unknown"}`
        );

        skipped++;
        continue;
      }

      const topicId =
        await getTopicId(topicName);

      const [existing] = await db.query(
        `
        SELECT id
        FROM questions
        WHERE title = ?
          AND topic_id = ?
          AND question_type = 'Technical'
        LIMIT 1
        `,
        [title, topicId]
      );

      if (existing.length > 0) {
        skipped++;
        continue;
      }

      await db.query(
        `
        INSERT INTO questions
        (
          title,
          description,
          topic_id,
          company_id,
          difficulty,
          source,
          source_url,
          question_type
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [
          title,
          null,
          topicId,
          null,
          difficulty,
          source,
          sourceUrl,
          "Technical"
        ]
      );

      inserted++;
    }

    console.log("");
    console.log("Technical import completed.");
    console.log(`Inserted: ${inserted}`);
    console.log(`Skipped: ${skipped}`);

  } catch (error) {
    console.error(
      "Technical Import Error:",
      error.message
    );

  } finally {
    await db.end();
  }
}

importQuestions();
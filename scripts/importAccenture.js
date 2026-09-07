const fs = require("fs");
const path = require("path");
const { parse } = require("csv-parse/sync");

const db = require("../db");

const CSV_FILE = path.join(
  __dirname,
  "..",
  "data",
  "accenture.csv"
);

const COMPANY_NAME = "Accenture";
const SOURCE = "LeetCode";

function parsePercentage(value) {
  if (!value) {
    return null;
  }

  const number = parseFloat(
    String(value).replace("%", "")
  );

  return Number.isNaN(number) ? null : number;
}

async function getOrCreateTopic() {
  const [rows] = await db.query(
    "SELECT id FROM topics WHERE name = ?",
    ["General"]
  );

  if (rows.length > 0) {
    return rows[0].id;
  }

  const [result] = await db.query(
    "INSERT INTO topics (name) VALUES (?)",
    ["General"]
  );

  return result.insertId;
}

async function importQuestions() {
  try {
    if (!fs.existsSync(CSV_FILE)) {
      throw new Error(
        `CSV file not found: ${CSV_FILE}`
      );
    }

    const fileContent = fs.readFileSync(
      CSV_FILE,
      "utf8"
    );

    const records = parse(fileContent, {
      columns: true,
      skip_empty_lines: true,
      trim: true
    });

    console.log(
      `Found ${records.length} questions in CSV.`
    );

    const [companies] = await db.query(
      "SELECT id FROM companies WHERE name = ?",
      [COMPANY_NAME]
    );

    if (companies.length === 0) {
      throw new Error(
        `${COMPANY_NAME} does not exist in companies table.`
      );
    }

    const companyId = companies[0].id;

    const topicId = await getOrCreateTopic();

    let inserted = 0;
    let skipped = 0;

    for (const row of records) {
      const title = row.Title?.trim();
      const url = row.URL?.trim();
      const difficulty = row.Difficulty?.trim();

      const acceptanceRate = parsePercentage(
        row["Acceptance %"]
      );

      const frequency = parsePercentage(
        row["Frequency %"]
      );

      if (!title || !url || !difficulty) {
        console.log(
          "Skipping incomplete row:",
          row
        );

        skipped++;
        continue;
      }

      if (
        !["Easy", "Medium", "Hard"].includes(
          difficulty
        )
      ) {
        console.log(
          `Skipping invalid difficulty: ${title}`
        );

        skipped++;
        continue;
      }

      const [existing] = await db.query(
        `
        SELECT id
        FROM questions
        WHERE title = ?
          AND company_id = ?
        LIMIT 1
        `,
        [title, companyId]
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
          acceptance_rate,
          frequency
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [
          title,
          null,
          topicId,
          companyId,
          difficulty,
          SOURCE,
          url,
          acceptanceRate,
          frequency
        ]
      );

      inserted++;

      if (inserted % 100 === 0) {
        console.log(
          `Imported ${inserted} questions...`
        );
      }
    }

    console.log("");
    console.log("Import completed.");
    console.log(`Inserted: ${inserted}`);
    console.log(`Skipped: ${skipped}`);

  } catch (error) {
    console.error(
      "Import Error:",
      error.message
    );
  } finally {
    await db.end();
  }
}

importQuestions();
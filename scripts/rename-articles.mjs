#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const collection = getArgValue("--collection") ?? "articles";
const root = process.cwd();
const collectionDir = path.join(root, "src", "content", collection);

const files = (await fs.readdir(collectionDir)).filter(
  (file) => file.endsWith(".md") || file.endsWith(".mdx")
);

const planned = [];
const skipped = [];

for (const file of files) {
  const absPath = path.join(collectionDir, file);
  const ext = path.extname(file);
  const currentSlug = path.basename(file, ext);
  const raw = await fs.readFile(absPath, "utf8");
  const frontmatter = parseFrontmatter(raw);

  if (!frontmatter) {
    skipped.push({ file, reason: "missing frontmatter" });
    continue;
  }

  const title = getScalarValue(frontmatter.lines, "title");
  const publishDateRaw = getScalarValue(frontmatter.lines, "publishDate");

  if (!title) {
    skipped.push({ file, reason: "missing title" });
    continue;
  }

  if (!publishDateRaw) {
    skipped.push({ file, reason: "missing publishDate" });
    continue;
  }

  const dateString = extractDateString(publishDateRaw);
  if (!dateString) {
    skipped.push({ file, reason: `invalid publishDate (${publishDateRaw})` });
    continue;
  }

  const titleSlug = slugify(title);
  if (!titleSlug) {
    skipped.push({ file, reason: "title could not be slugified" });
    continue;
  }

  const existingSlug = getScalarValue(frontmatter.lines, "slug");
  const hasDatePrefix = /^\d{4}-\d{2}-\d{2}--/.test(currentSlug);
  const desiredSlug = existingSlug ?? (hasDatePrefix ? titleSlug : currentSlug);

  let contentChanged = false;
  let updatedContent = raw;

  if (!existingSlug) {
    const updatedLines = insertSlugLine(
      frontmatter.lines,
      desiredSlug
    );
    const updatedFrontmatter = updatedLines.join("\n");
    updatedContent = raw.replace(
      frontmatter.rawBlock,
      `---\n${updatedFrontmatter}\n---\n`
    );
    contentChanged = true;
  }

  const targetFilename = `${dateString}--${titleSlug}${ext}`;
  const targetPath = path.join(collectionDir, targetFilename);
  const renameNeeded = targetFilename !== file;

  planned.push({
    file,
    absPath,
    targetFilename,
    targetPath,
    renameNeeded,
    contentChanged,
    updatedContent,
  });
}

const targetCollisions = new Map();
for (const action of planned) {
  if (!action.renameNeeded) continue;
  const existing = targetCollisions.get(action.targetPath);
  if (existing) {
    action.skipReason = `target collision with ${existing.file}`;
    existing.skipReason = `target collision with ${action.file}`;
  } else {
    targetCollisions.set(action.targetPath, action);
  }
}

for (const action of planned) {
  if (!action.renameNeeded || action.skipReason) continue;
  try {
    await fs.access(action.targetPath);
    if (action.targetPath !== action.absPath) {
      action.skipReason = "target file already exists";
    }
  } catch {
    // target does not exist
  }
}

const renames = [];
const updates = [];
const blocked = [];

for (const action of planned) {
  if (action.skipReason) {
    blocked.push({ file: action.file, reason: action.skipReason });
    continue;
  }
  if (action.renameNeeded) {
    renames.push({ from: action.file, to: action.targetFilename });
  }
  if (action.contentChanged) {
    updates.push({ file: action.file, slugged: true });
  }
}

if (!apply) {
  printPlan({ renames, updates, skipped, blocked });
  process.exit(0);
}

for (const action of planned) {
  if (action.skipReason) continue;
  if (action.contentChanged) {
    await fs.writeFile(action.absPath, action.updatedContent, "utf8");
  }
  if (action.renameNeeded) {
    await fs.rename(action.absPath, action.targetPath);
  }
}

printPlan({ renames, updates, skipped, blocked }, true);

function getArgValue(flag) {
  const idx = args.indexOf(flag);
  if (idx === -1) return null;
  return args[idx + 1] ?? null;
}

function parseFrontmatter(content) {
  const match = content.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*\r?\n?/);
  if (!match) return null;
  return {
    rawBlock: match[0],
    lines: match[1].split(/\r?\n/),
  };
}

function getScalarValue(lines, key) {
  const idx = findKeyLine(lines, key);
  if (idx === -1) return null;
  const raw = lines[idx].replace(new RegExp(`^${key}\\s*:\\s*`), "").trim();
  if (!raw || raw.startsWith("|") || raw.startsWith(">")) return null;
  if (
    (raw.startsWith('"') && raw.endsWith('"')) ||
    (raw.startsWith("'") && raw.endsWith("'"))
  ) {
    return raw.slice(1, -1);
  }
  return raw;
}

function findKeyLine(lines, key) {
  return lines.findIndex((line) => new RegExp(`^${key}\\s*:`).test(line));
}

function insertSlugLine(lines, slugValue) {
  const updated = [...lines];
  const slugLine = `slug: ${slugValue}`;
  const publishIdx = findKeyLine(updated, "publishDate");
  const titleIdx = findKeyLine(updated, "title");
  const insertIdx =
    publishIdx !== -1 ? publishIdx + 1 : titleIdx !== -1 ? titleIdx + 1 : updated.length;
  updated.splice(insertIdx, 0, slugLine);
  return updated;
}

function extractDateString(value) {
  const match = value.match(/\d{4}-\d{2}-\d{2}/);
  if (match) return match[0];
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

function slugify(value) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

function printPlan({ renames, updates, skipped, blocked }, applied = false) {
  if (applied) {
    console.log("Done.");
  } else {
    console.log("Dry run (no files changed). Use --apply to make changes.");
  }

  if (renames.length) {
    console.log("\nRenames:");
    for (const item of renames) {
      console.log(`- ${item.from} -> ${item.to}`);
    }
  }

  if (updates.length) {
    console.log("\nFrontmatter updates:");
    for (const item of updates) {
      console.log(`- ${item.file} (added slug)`);
    }
  }

  if (skipped.length) {
    console.log("\nSkipped:");
    for (const item of skipped) {
      console.log(`- ${item.file} (${item.reason})`);
    }
  }

  if (blocked.length) {
    console.log("\nBlocked:");
    for (const item of blocked) {
      console.log(`- ${item.file} (${item.reason})`);
    }
  }
}

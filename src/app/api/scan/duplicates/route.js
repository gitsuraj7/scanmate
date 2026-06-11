import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import readline from "readline";
import crypto from "crypto";

const CACHE_DIR = path.join(process.cwd(), ".scanner-cache");

// Helper to hash the first 1MB of a file for blazing fast comparison
async function fastHash(filePath) {
  return new Promise((resolve) => {
    try {
      const stream = fs.createReadStream(filePath, { start: 0, end: 1024 * 1024 });
      const hash = crypto.createHash("md5");
      stream.on("data", (chunk) => hash.update(chunk));
      stream.on("end", () => resolve(hash.digest("hex")));
      stream.on("error", () => resolve(null));
    } catch (e) {
      resolve(null);
    }
  });
}

export async function GET(request) {
  try {
    const url = new URL(request.url);
    const jobId = url.searchParams.get("jobId");

    if (!jobId) return NextResponse.json({ error: "Missing jobId" }, { status: 400 });

    const logFile = path.join(CACHE_DIR, jobId, "files.ndjson");
    if (!fs.existsSync(logFile)) return NextResponse.json({ error: "Log not found" }, { status: 404 });

    const sizeMap = new Map();

    const fileStream = fs.createReadStream(logFile);
    const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

    // Step 1: Group by Size
    for await (const line of rl) {
      if (!line) continue;
      try {
        const data = JSON.parse(line);
        if (data.s > 1024 * 10) { // Only consider files > 10KB
          if (!sizeMap.has(data.s)) sizeMap.set(data.s, []);
          sizeMap.get(data.s).push(data);
        }
      } catch (err) {}
    }

    // Step 2: Filter groups with > 1 file, sort by size
    const potentialGroups = Array.from(sizeMap.entries())
      .filter(([size, files]) => files.length > 1)
      .sort((a, b) => b[0] - a[0])
      .slice(0, 50); // only check top 50 size groups for performance

    const duplicates = [];

    // Step 3: Fast hash the potential duplicates
    for (const [size, files] of potentialGroups) {
      const hashMap = new Map();
      for (const f of files) {
        const h = await fastHash(f.p);
        if (h) {
          if (!hashMap.has(h)) hashMap.set(h, []);
          hashMap.get(h).push(f);
        }
      }

      for (const [hash, hashedFiles] of hashMap.entries()) {
        if (hashedFiles.length > 1) {
          duplicates.push({
            hash,
            size,
            files: hashedFiles,
            wastedSpace: size * (hashedFiles.length - 1)
          });
        }
      }
    }

    duplicates.sort((a, b) => b.wastedSpace - a.wastedSpace);

    return NextResponse.json({ duplicates });
  } catch (error) {
    console.error("Duplicates error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

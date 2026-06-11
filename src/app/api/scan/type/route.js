import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import readline from "readline";

const CACHE_DIR = path.join(process.cwd(), ".scanner-cache");

export async function GET(request) {
  try {
    const url = new URL(request.url);
    const jobId = url.searchParams.get("jobId");
    const type = url.searchParams.get("type"); // e.g. ".txt"

    if (!jobId || !type) {
      return NextResponse.json({ error: "Missing jobId or type" }, { status: 400 });
    }

    const logFile = path.join(CACHE_DIR, jobId, "files.ndjson");
    
    // Check if the log file exists
    if (!fs.existsSync(logFile)) {
      return NextResponse.json({ error: "Log file not found or scan incomplete" }, { status: 404 });
    }

    const results = [];
    const LIMIT = 500; // Limit to 500 files for UI performance
    
    // Use readline to stream-process the ndjson without crashing memory
    const fileStream = fs.createReadStream(logFile);
    const rl = readline.createInterface({
      input: fileStream,
      crlfDelay: Infinity
    });

    for await (const line of rl) {
      if (!line) continue;
      try {
        const data = JSON.parse(line);
        // data looks like { p: '...', s: 1234, e: '.txt' }
        if (data.e === type) {
          results.push({
            path: data.p,
            size: data.s,
            ext: data.e
          });
          
          if (results.length >= LIMIT) {
            rl.close();
            break;
          }
        }
      } catch (err) {
        // ignore parse errors for partial lines
      }
    }

    // Sort descending by size
    results.sort((a, b) => b.size - a.size);

    return NextResponse.json({ files: results });
  } catch (error) {
    console.error("Error reading types:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

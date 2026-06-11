import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";

const CACHE_DIR = path.join(process.cwd(), ".scanner-cache");

// Mock definition for when the native module is not yet compiled
let mftScanner;
try {
  // The actual native module will be placed here by `napi build`
  mftScanner = require("../../../../../../mft-scanner/index.js");
} catch (e) {
  mftScanner = null;
}

export async function POST(request) {
  try {
    const { targetDrive = "C:" } = await request.json();

    if (!mftScanner) {
      return NextResponse.json({ 
        error: "Native MFT scanner module not compiled. Please run `npm run build` in the mft-scanner directory using Rust and napi-rs." 
      }, { status: 501 });
    }

    const jobId = crypto.createHash("md5").update("mft_" + targetDrive).digest("hex");
    const jobDir = path.join(CACHE_DIR, jobId);
    await fs.mkdir(jobDir, { recursive: true }).catch(() => {});
    const logFile = path.join(jobDir, 'files.ndjson');
    await fs.writeFile(logFile, '').catch(() => {});

    // Call the lightning-fast native Rust function
    const startTime = Date.now();
    const scannedFiles = mftScanner.scanMft(targetDrive);
    
    // Pipe the native results to the ndjson format for our frontend UI to consume
    const fileStream = require("fs").createWriteStream(logFile, { flags: "a" });
    
    let totalSize = 0;
    const typeDistribution = {};

    for (const file of scannedFiles) {
      totalSize += file.size;
      const ext = file.ext.toLowerCase();
      
      if (!typeDistribution[ext]) {
        typeDistribution[ext] = { count: 0, size: 0 };
      }
      typeDistribution[ext].count++;
      typeDistribution[ext].size += file.size;

      fileStream.write(JSON.stringify({ p: file.path, s: file.size, e: file.ext }) + "\n");
    }
    fileStream.end();

    const durationMs = Date.now() - startTime;

    return NextResponse.json({ 
      status: "complete", 
      jobId, 
      durationMs,
      stats: {
        totalSize,
        fileCount: scannedFiles.length,
        typeDistribution
      }
    });

  } catch (error) {
    console.error("MFT Scan Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

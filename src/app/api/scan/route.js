import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";

const CACHE_DIR = path.join(process.cwd(), ".scanner-cache");
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

// In-memory progress store — shared across requests in the same Node process
const scanJobs = globalThis.__scanJobs || (globalThis.__scanJobs = {});

function getCacheFilePath(targetPath) {
  const hash = crypto.createHash("md5").update(targetPath).digest("hex");
  return path.join(CACHE_DIR, `${hash}.json`);
}

function getJobId(targetPath) {
  return crypto.createHash("md5").update(targetPath).digest("hex");
}

export async function POST(request) {
  let parsedBody;
  try { parsedBody = await request.json(); } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const { targetPath, forceRefresh = false, quickScan = true } = parsedBody;
  if (!targetPath) {
    return NextResponse.json({ error: "targetPath is required" }, { status: 400 });
  }

  await fs.mkdir(CACHE_DIR, { recursive: true }).catch(() => {});
  const cacheFile = getCacheFilePath(targetPath);
  const jobId = getJobId(targetPath);

  // --- CACHE HIT ---
  if (!forceRefresh) {
    try {
      const cacheStat = await fs.stat(cacheFile);
      if (Date.now() - cacheStat.mtimeMs < CACHE_TTL_MS) {
        const stats = JSON.parse(await fs.readFile(cacheFile, "utf-8"));
        stats.cached = true;
        return NextResponse.json({ status: "complete", stats, jobId });
      }
    } catch { /* miss */ }
  }

  // --- ALREADY RUNNING? ---
  if (!forceRefresh && scanJobs[jobId] && scanJobs[jobId].status === "running") {
    return NextResponse.json({
      status: "running",
      jobId,
      progress: scanJobs[jobId].progress,
      stats: scanJobs[jobId].stats,
    });
  }

  // --- START NEW SCAN ---
  const initialStats = {
    totalSize: 0, fileCount: 0, folderCount: 0,
    typeDistribution: {},
    junkFiles: [], unusedFiles: [], largestFiles: [], allPaths: [],
  };

  const scanToken = crypto.randomBytes(8).toString("hex");

  scanJobs[jobId] = {
    status: "running",
    token: scanToken,
    progress: { filesScanned: 0, foldersScanned: 0, totalSize: 0, message: "Starting scan..." },
    stats: initialStats,
  };

  // Fire-and-forget — scan runs in background
  runScan(targetPath, jobId, cacheFile, quickScan, scanToken).catch((err) => {
    console.error("Scanner background error:", err);
    if (scanJobs[jobId] && scanJobs[jobId].token === scanToken) {
      scanJobs[jobId].status = "error";
      scanJobs[jobId].error = err.message;
    }
  });

  return NextResponse.json({
    status: "running",
    jobId,
    progress: scanJobs[jobId].progress,
    stats: scanJobs[jobId].stats
  });
}

// --- POLL ENDPOINT ---
export async function GET(request) {
  const url = new URL(request.url);
  const jobId = url.searchParams.get("jobId");

  if (!jobId || !scanJobs[jobId]) {
    return NextResponse.json({ status: "not_found" }, { status: 404 });
  }

  const job = scanJobs[jobId];

  if (job.status === "complete") {
    const result = { status: "complete", stats: job.stats };
    // Clean up after delivering
    delete scanJobs[jobId];
    return NextResponse.json(result);
  }

  if (job.status === "error") {
    const result = { status: "error", error: job.error };
    delete scanJobs[jobId];
    return NextResponse.json(result);
  }

  return NextResponse.json({
    status: "running",
    progress: job.progress,
    stats: job.stats
  });
}

// --- BACKGROUND ITERATIVE SCAN FUNCTION ---
async function runScan(targetPath, jobId, cacheFile, quickScan, scanToken) {
  const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
  const now = Date.now();
  const LARGE_FILE_SIZE = 500 * 1024 * 1024;

  const job = scanJobs[jobId];
  const stats = job.stats;

  const CONCURRENT_READDIR = 100;
  const CONCURRENT_STAT = 200;

  const dirQueue = [targetPath];
  const statQueue = [];
  const visited = new Set();

  const isWin = process.platform === "win32";
  const targetLower = targetPath.toLowerCase().replace(/\/$/, "").replace(/\\$/, "");
  visited.add(targetLower);
  
  // Set up job directory and log stream
  const jobDir = path.join(CACHE_DIR, jobId);
  await fs.mkdir(jobDir, { recursive: true }).catch(() => {});
  const logFile = path.join(jobDir, 'files.ndjson');
  // Overwrite log file for a fresh scan
  await fs.writeFile(logFile, '').catch(() => {});
  
  // Create a write stream for the log file
  const fsStream = require("fs").createWriteStream(logFile, { flags: "a" });

  const exactExclusions = isWin ? [
    "c:\\system volume information",
    "c:\\$recycle.bin",
    "c:\\$windows.~bt",
    "c:\\$winreagent",
  ] : [
    "/proc", "/sys", "/dev", "/run", "/var/run", "/var/lock", "/tmp",
  ];

  const quickExclusions = isWin ? [
    "c:\\windows",
    "c:\\program files",
    "c:\\program files (x86)",
    "c:\\programdata",
  ] : [
    "/System", "/private", "/usr/lib", "/usr/share",
  ];

  function shouldExclude(dirPath) {
    const lower = dirPath.toLowerCase().replace(/\/$/, "").replace(/\\$/, "");
    if (lower === targetLower) return false;

    if (exactExclusions.some(e => lower === e || lower.startsWith(e + "\\") || lower.startsWith(e + "/"))) {
      return true;
    }

    if (quickScan) {
      if (quickExclusions.some(e => lower === e || lower.startsWith(e + "\\") || lower.startsWith(e + "/"))) {
        return true;
      }
      const isAppOrSystemDir = lower.includes("\\appdata\\") || lower.includes("/library/") || lower.includes("/.cache/");
      const segments = lower.split(/[\\/]/);
      if (isAppOrSystemDir) {
        if (segments.some(s => s === "node_modules" || s === ".git" || s === ".next" || s.includes("cache") || s.includes("temp") || s.includes("tmp") || s === "packages" || s === "programs")) {
          return true;
        }
      } else {
        if (segments.some(s => s === "node_modules" || s === ".git" || s === ".next")) {
          return true;
        }
      }
    }

    const base = path.basename(dirPath);
    if (base.startsWith("$") && base !== "$recycle.bin") {
      return true;
    }
    return false;
  }

  let activeReaddirs = 0;
  let activeStats = 0;
  let isScanning = true;
  let lastProgressUpdate = 0;

  function updateProgress(message) {
    const time = Date.now();
    if (time - lastProgressUpdate > 100) {
      job.progress = {
        filesScanned: stats.fileCount,
        foldersScanned: stats.folderCount,
        totalSize: stats.totalSize,
        message: message ? message.substring(0, 80) : "",
      };
      lastProgressUpdate = time;
    }
  }

  let resolveDone;
  const scanPromise = new Promise(r => resolveDone = r);

  function pump() {
    if (!isScanning) return;
    if (scanJobs[jobId]?.token !== scanToken) {
      isScanning = false;
      fsStream.end();
      resolveDone();
      return;
    }

    // Layer 1: Directory Discovery
    while (activeReaddirs < CONCURRENT_READDIR && dirQueue.length > 0) {
      const dir = dirQueue.pop();

      if (shouldExclude(dir)) continue;

      activeReaddirs++;
      updateProgress(`Discovering: ${dir}`);

      fs.readdir(dir, { withFileTypes: true })
        .then(entries => {
          stats.folderCount++;

          for (const e of entries) {
            try {
              const fullPath = path.join(dir, e.name);
              if (e.isSymbolicLink()) continue;

              if (e.isDirectory()) {
                const lower = fullPath.toLowerCase();
                if (!visited.has(lower)) {
                  visited.add(lower);
                  dirQueue.push(fullPath);
                }
              } else if (e.isFile()) {
                stats.fileCount++;
                const ext = path.extname(e.name).toLowerCase() || "unknown";
                if (!stats.typeDistribution[ext]) {
                  stats.typeDistribution[ext] = { count: 0, size: 0 };
                }
                stats.typeDistribution[ext].count++;
                
                // Add to stat queue for Layer 2
                statQueue.push({ path: fullPath, ext });
              }
            } catch (err) {}
          }
        })
        .catch(() => {})
        .finally(() => {
          activeReaddirs--;
          pump();
        });
    }

    // Layer 2: File Stat Analysis
    while (activeStats < CONCURRENT_STAT && statQueue.length > 0) {
      const { path: filePath, ext } = statQueue.pop();
      activeStats++;

      fs.stat(filePath)
        .then(s => {
          if (s && s.isFile()) {
            stats.totalSize += s.size;
            stats.typeDistribution[ext].size += s.size;
            
            // Log file asynchronously to stream
            const logEntry = JSON.stringify({ p: filePath, s: s.size, e: ext }) + "\n";
            fsStream.write(logEntry);

            if (s.size === 0 && stats.junkFiles.length < 5000) {
              stats.junkFiles.push({ path: filePath, type: "empty_file", size: 0 });
            } else if (s.size >= LARGE_FILE_SIZE && stats.junkFiles.length < 5000) {
              stats.junkFiles.push({ path: filePath, type: "large_file", size: s.size });
            }

            if (now - s.mtimeMs > THIRTY_DAYS_MS && stats.unusedFiles.length < 5000) {
              stats.unusedFiles.push({ path: filePath, size: s.size, lastModified: s.mtimeMs });
            }

            stats.largestFiles.push({ path: filePath, size: s.size, ext });
            if (stats.largestFiles.length > 200) {
              stats.largestFiles.sort((a, b) => b.size - a.size);
              stats.largestFiles.length = 100;
            }

            if (stats.allPaths.length < 1000) {
              stats.allPaths.push(filePath);
            }
          }
        })
        .catch(() => {})
        .finally(() => {
          activeStats--;
          pump();
        });
    }

    if (dirQueue.length === 0 && statQueue.length === 0 && activeReaddirs === 0 && activeStats === 0) {
      isScanning = false;
      fsStream.end();
      resolveDone();
    }
  }

  pump();

  await scanPromise;

  stats.largestFiles.sort((a, b) => b.size - a.size);
  stats.largestFiles = stats.largestFiles.slice(0, 100);
  stats.cached = false;

  await fs.writeFile(cacheFile, JSON.stringify(stats), "utf-8").catch(() => {});

  // Save history
  try {
    const historyFile = path.join(CACHE_DIR, "history.json");
    let history = [];
    try {
      history = JSON.parse(await fs.readFile(historyFile, "utf-8"));
    } catch (e) {}
    history.push({
      timestamp: Date.now(),
      targetPath: targetPath,
      totalSize: stats.totalSize,
      fileCount: stats.fileCount,
      folderCount: stats.folderCount
    });
    // keep last 50
    if (history.length > 50) history = history.slice(-50);
    await fs.writeFile(historyFile, JSON.stringify(history), "utf-8");
  } catch (e) {
    console.error("Failed to save history:", e);
  }

  job.status = "complete";
  job.progress = {
    filesScanned: stats.fileCount,
    foldersScanned: stats.folderCount,
    totalSize: stats.totalSize,
    message: "Scan complete",
  };
  job.stats = stats;
}

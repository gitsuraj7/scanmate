import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";

const CACHE_DIR = path.join(process.cwd(), ".scanner-cache");

export async function GET() {
  try {
    const historyFile = path.join(CACHE_DIR, "history.json");
    const data = await fs.readFile(historyFile, "utf-8");
    return NextResponse.json({ history: JSON.parse(data) });
  } catch (error) {
    if (error.code === 'ENOENT') {
      return NextResponse.json({ history: [] });
    }
    return NextResponse.json({ error: "Failed to load history" }, { status: 500 });
  }
}

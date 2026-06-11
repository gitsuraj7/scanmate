import { NextResponse } from "next/server";
import { exec } from "child_process";
import path from "path";

export async function POST(request) {
  try {
    const { filePath } = await request.json();
    
    if (!filePath) {
      return NextResponse.json({ error: "No path provided" }, { status: 400 });
    }

    const isWin = process.platform === "win32";
    
    if (isWin) {
      // The extra quotes around the whole command are necessary for cmd.exe parsing in some environments,
      // but exec runs in cmd.exe by default on Windows.
      // explorer.exe /select,"C:\path\to\file.txt"
      const normalizedPath = path.normalize(filePath);
      exec(`explorer.exe /select,"${normalizedPath}"`, (error) => {
        if (error) {
          console.error("Failed to open explorer:", error);
        }
      });
      return NextResponse.json({ status: "success" });
    } else {
      // Mac / Linux fallback (not strictly required if app is Windows only, but good practice)
      const command = process.platform === 'darwin' ? 'open' : 'xdg-open';
      exec(`${command} -R "${filePath}"`, (error) => {
        if (error) {
          // Fallback to opening the directory if -R (reveal) fails
          exec(`${command} "${path.dirname(filePath)}"`);
        }
      });
      return NextResponse.json({ status: "success" });
    }
  } catch (error) {
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

export async function GET() {
  try {
    const { stdout } = await execAsync(
      'powershell -NoProfile -Command "Get-CimInstance Win32_LogicalDisk | Select-Object DeviceID, FreeSpace, Size, VolumeName | ConvertTo-Json"'
    );
    let disks = JSON.parse(stdout);
    if (!Array.isArray(disks)) {
      disks = [disks];
    }
    return NextResponse.json({ success: true, disks });
  } catch (error) {
    console.error("Failed to get disks:", error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}

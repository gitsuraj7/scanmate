import { NextResponse } from "next/server";
import trash from "trash";

export async function POST(request) {
  try {
    const { filePath } = await request.json();

    if (!filePath) {
      return NextResponse.json({ error: "No filePath provided" }, { status: 400 });
    }

    // Use trash to move file to the system Recycle Bin instead of permanent deletion
    await trash([filePath]);

    return NextResponse.json({ status: "success", message: "File moved to recycle bin" });
  } catch (error) {
    console.error("Delete Error:", error);
    return NextResponse.json({ error: "Failed to delete file: " + error.message }, { status: 500 });
  }
}

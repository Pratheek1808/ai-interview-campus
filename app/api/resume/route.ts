import { NextRequest, NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseResumePdf } from "@/lib/anthropic";

export async function POST(req: NextRequest) {
  const user = await getUser();
  if (!user || user.role !== "student") {
    return NextResponse.json({ error: "Not authorized" }, { status: 401 });
  }
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File) || file.type !== "application/pdf") {
    return NextResponse.json({ error: "Upload a PDF file" }, { status: 400 });
  }
  if (file.size > 10 * 1024 * 1024) {
    return NextResponse.json({ error: "PDF too large (max 10 MB)" }, { status: 400 });
  }
  try {
    const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
    const parsed = await parseResumePdf(base64);
    db().prepare("UPDATE users SET resume_json = ? WHERE id = ?").run(JSON.stringify(parsed), user.id);
    return NextResponse.json({ resume: parsed });
  } catch (err) {
    console.error("Resume parse failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to parse resume" },
      { status: 500 }
    );
  }
}

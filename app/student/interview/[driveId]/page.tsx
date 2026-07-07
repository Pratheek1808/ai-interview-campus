import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import InterviewRunner from "../../interview-runner";

export default async function DriveInterviewPage({
  params,
}: {
  params: Promise<{ driveId: string }>;
}) {
  const { driveId } = await params;
  const user = await requireUser("student");

  const drive = db().prepare(
    `SELECT d.id, d.name, d.company, d.role FROM drives d
     JOIN drive_batches db ON db.drive_id = d.id
     JOIN batch_students bs ON bs.batch_id = db.batch_id
     WHERE d.id = ? AND bs.user_id = ?`
  ).get(driveId, user.id) as unknown as
    | { id: string; name: string; company: string; role: string }
    | undefined;
  if (!drive) notFound();

  return (
    <InterviewRunner
      startBody={{ driveId }}
      hasResume={!!user.resume_json}
      title={drive.name}
      subtitle={`Mock interview for ${drive.company} — ${drive.role}`}
    />
  );
}

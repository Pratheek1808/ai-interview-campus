import { notFound } from "next/navigation";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Evaluation, TranscriptEntry } from "@/lib/anthropic";
import type { DriveConfig } from "@/lib/templates";
import ReportView from "@/components/report-view";
import PrintButton from "@/components/print-button";

export default async function AdminReportPage({
  params,
}: {
  params: Promise<{ id: string; reportId: string }>;
}) {
  const { id, reportId } = await params;
  const admin = await requireUser("admin");

  const row = db().prepare(
    `SELECT i.*, d.name AS drive_name, u.name AS student_name, u.roll_number
     FROM interviews i
     LEFT JOIN drives d ON d.id = i.drive_id
     JOIN users u ON u.id = i.user_id
     WHERE i.id = ? AND i.user_id = ? AND i.institution_id = ? AND i.status = 'evaluated'`
  ).get(reportId, id, admin.institution_id) as unknown as {
    evaluation_json: string; transcript_json: string; config_json: string;
    attempt: number; completed_at: string; drive_name: string | null;
    student_name: string; roll_number: string | null;
  } | undefined;
  if (!row) notFound();

  const evaluation = JSON.parse(row.evaluation_json) as Evaluation;
  const transcript = (JSON.parse(row.transcript_json) as TranscriptEntry[]).filter(
    (t) => t.answer !== null
  );
  const config = JSON.parse(row.config_json) as DriveConfig;

  return (
    <div className="space-y-4">
      <div className="no-print flex items-center justify-between">
        <Link href={`/admin/students/${id}`} className="text-sm text-slate-500 hover:underline">
          ← {row.student_name}
        </Link>
        <PrintButton />
      </div>
      <ReportView
        evaluation={evaluation}
        transcript={transcript}
        heading={`${row.student_name} — ${row.drive_name ?? "Free practice"}`}
        meta={`Roll ${row.roll_number ?? "—"} · ${config.company} · ${config.role} · attempt ${row.attempt} · ${row.completed_at?.slice(0, 16).replace("T", " ")}`}
      />
    </div>
  );
}

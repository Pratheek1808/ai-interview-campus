import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import DriveForm from "./drive-form";

export default async function NewDrivePage() {
  const admin = await requireUser("admin");
  // node:sqlite rows have null prototypes — copy to plain objects so they
  // can cross the server→client component boundary.
  const batches = (db().prepare(
    "SELECT id, name FROM batches WHERE institution_id = ? ORDER BY created_at DESC"
  ).all(admin.institution_id) as unknown as { id: string; name: string }[]).map((b) => ({ ...b }));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Create a mock drive</h1>
      <DriveForm batches={batches} />
    </div>
  );
}

import { requireUser, getInstitution } from "@/lib/auth";
import { db } from "@/lib/db";
import { updateInstitution, regenerateInviteCode, addCoAdmin } from "../actions";

export default async function SettingsPage() {
  const admin = await requireUser("admin");
  const inst = getInstitution(admin.institution_id);
  const admins = db().prepare(
    "SELECT name, email FROM users WHERE institution_id = ? AND role = 'admin' ORDER BY created_at"
  ).all(admin.institution_id) as unknown as { name: string; email: string }[];

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Settings</h1>

      <div className="card">
        <h2 className="font-semibold">Institution branding</h2>
        <form action={updateInstitution} className="mt-3 space-y-4">
          <div>
            <label className="label">Institution name</label>
            <input name="name" defaultValue={inst.name} required className="input" />
          </div>
          <div>
            <label className="label">Logo URL (optional)</label>
            <input name="logoUrl" defaultValue={inst.logo_url ?? ""} placeholder="https://…/logo.png" className="input" />
          </div>
          <div>
            <label className="label">Accent color</label>
            <input name="accentColor" type="color" defaultValue={inst.accent_color} className="h-10 w-24 rounded border border-slate-300" />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="leaderboard" defaultChecked={inst.leaderboard_enabled === 1} />
            Enable per-batch student leaderboard
          </label>
          <button className="btn">Save</button>
        </form>
      </div>

      <div className="card">
        <h2 className="font-semibold">Student invite code</h2>
        <p className="mt-2 text-2xl font-mono font-bold tracking-widest" style={{ color: "var(--accent)" }}>
          {inst.invite_code}
        </p>
        <form action={regenerateInviteCode} className="mt-3">
          <button className="btn-outline">Regenerate code (invalidates the old one)</button>
        </form>
      </div>

      <div className="card">
        <h2 className="font-semibold">Co-admins & faculty accounts</h2>
        <ul className="mt-2 space-y-1 text-sm text-slate-600">
          {admins.map((a) => (
            <li key={a.email}>
              {a.name} — {a.email}
            </li>
          ))}
        </ul>
        <form action={addCoAdmin} className="mt-4 grid gap-3 sm:grid-cols-3">
          <input name="name" required placeholder="Name" className="input" />
          <input name="email" required type="email" placeholder="Email" className="input" />
          <input name="password" required type="password" placeholder="Password (min 6)" className="input" />
          <div className="sm:col-span-3">
            <button className="btn-outline">Add co-admin</button>
          </div>
        </form>
      </div>

      <div className="card">
        <h2 className="font-semibold">Data export</h2>
        <p className="mt-1 text-sm text-slate-600">
          Download everything — students, batches, drives, transcripts, and evaluations.
        </p>
        <a href="/api/export/institution" className="btn-outline mt-3">
          Export all institution data (JSON)
        </a>
      </div>
    </div>
  );
}

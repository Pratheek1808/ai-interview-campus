import { requireUser } from "@/lib/auth";
import type { ParsedResume } from "@/lib/anthropic";
import ResumeUpload from "./resume-upload";

export default async function ProfilePage() {
  const user = await requireUser("student");
  const resume = user.resume_json ? (JSON.parse(user.resume_json) as ParsedResume) : null;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Profile</h1>

      <div className="card">
        <h2 className="font-semibold">Account</h2>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-slate-500">Name</dt>
            <dd className="font-medium">{user.name}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Email</dt>
            <dd className="font-medium">{user.email}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Roll number</dt>
            <dd className="font-medium">{user.roll_number ?? "—"}</dd>
          </div>
        </dl>
      </div>

      <div className="card">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Resume</h2>
          <span className={`badge ${resume ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-600"}`}>
            {resume ? "On file" : "Not uploaded"}
          </span>
        </div>
        {resume && (
          <div className="mt-3 space-y-2 text-sm">
            <p>
              <span className="font-semibold">Skills:</span> {resume.skills.join(", ") || "—"}
            </p>
            <p>
              <span className="font-semibold">Tech:</span> {resume.tech.join(", ") || "—"}
            </p>
            <div>
              <p className="font-semibold">Projects:</p>
              <ul className="mt-1 list-inside list-disc text-slate-700">
                {resume.projects.map((p, i) => (
                  <li key={i}>
                    <span className="font-medium">{p.title}</span> — {p.description}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
        <div className="mt-4">
          <ResumeUpload hasResume={!!resume} />
        </div>
      </div>
    </div>
  );
}

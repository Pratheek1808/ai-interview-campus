import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";

const FEATURES = [
  {
    icon: "🎯",
    title: "Company-targeted drives",
    text: "TCS NQT, Infosys, Wipro, Accenture, Cognizant, Capgemini and product-company DSA patterns as ready-made templates.",
  },
  {
    icon: "🤖",
    title: "Real interview engine",
    text: "Resume-aware, non-repeating questions with AI evaluation against a fixed rubric.",
  },
  {
    icon: "📊",
    title: "Cohort analytics",
    text: "Batch readiness, common weak areas, per-student drill-downs and exportable reports.",
  },
];

export default async function Home() {
  const user = await getUser();
  if (user) redirect(user.role === "admin" ? "/admin" : "/student");

  return (
    <main className="relative flex flex-1 flex-col items-center justify-center gap-10 overflow-hidden p-8">
      {/* Animated background blobs */}
      <div
        className="hero-blob h-72 w-72"
        style={{ top: "-4rem", left: "8%", background: "color-mix(in srgb, var(--accent) 45%, transparent)" }}
      />
      <div
        className="hero-blob h-80 w-80"
        style={{ bottom: "-6rem", right: "5%", background: "#a78bfa66", animationDelay: "-5s" }}
      />
      <div
        className="hero-blob h-56 w-56"
        style={{ top: "30%", right: "22%", background: "#38bdf855", animationDelay: "-9s" }}
      />

      <div className="fade-up relative max-w-3xl text-center">
        <span className="badge mb-4 border border-slate-200 bg-white/80 text-slate-600 shadow-sm backdrop-blur">
          ✨ AI-powered placement readiness
        </span>
        <h1 className="hero-title text-5xl font-extrabold tracking-tight sm:text-6xl">
          Campus AI Interviewer
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-slate-600">
          Company-targeted AI mock interviews for your students, and batch-wide placement
          readiness analytics for your placement cell.
        </p>
      </div>

      <div className="fade-up-1 relative flex flex-wrap items-center justify-center gap-3">
        <Link href="/signup" className="btn px-6 py-3 text-base">
          Set up your institution
        </Link>
        <Link href="/join" className="btn-outline px-6 py-3 text-base">
          Join as a student
        </Link>
        <Link href="/login" className="btn-outline px-6 py-3 text-base">
          Log in
        </Link>
      </div>

      <div className="relative grid max-w-4xl gap-4 sm:grid-cols-3">
        {FEATURES.map((f, i) => (
          <div key={f.title} className={`card card-hover fade-up-${i + 1}`}>
            <span className="text-2xl">{f.icon}</span>
            <h3 className="mt-2 font-semibold">{f.title}</h3>
            <p className="mt-1 text-sm text-slate-600">{f.text}</p>
          </div>
        ))}
      </div>
    </main>
  );
}

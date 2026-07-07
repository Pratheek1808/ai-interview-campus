import Link from "next/link";
import { requireUser, getInstitution } from "@/lib/auth";
import { db } from "@/lib/db";
import NavLinks from "@/components/nav-links";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("student");
  const inst = getInstitution(user.institution_id);
  const unread = (db().prepare(
    "SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read = 0"
  ).get(user.id) as unknown as { n: number }).n;

  const nav = [
    { href: "/student/drives", label: "My Drives", badge: unread || undefined },
    { href: "/student/practice", label: "Practice" },
    { href: "/student/leaderboard", label: "Leaderboard" },
    { href: "/student/reports", label: "My Reports" },
    { href: "/student/profile", label: "Profile" },
  ];

  return (
    <div className="flex min-h-screen flex-col" style={{ ["--accent" as string]: inst.accent_color }}>
      <header className="app-header no-print">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-4 px-4 py-3">
          <Link href="/student/drives" className="flex items-center gap-2 font-bold">
            {inst.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={inst.logo_url} alt="" className="h-8 w-8 rounded-lg object-contain" />
            ) : (
              <span className="logo-mark">{inst.name.charAt(0)}</span>
            )}
            <span className="max-w-48 truncate">{inst.name}</span>
          </Link>
          <NavLinks items={nav} rootHref="/student/drives" />
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-slate-500 sm:inline">{user.name}</span>
            <form action="/api/auth/logout" method="post">
              <button className="btn-outline px-3 py-1.5">Log out</button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
    </div>
  );
}

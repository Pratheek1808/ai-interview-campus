"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export interface NavItem {
  href: string;
  label: string;
  badge?: number;
}

export default function NavLinks({ items, rootHref }: { items: NavItem[]; rootHref: string }) {
  const pathname = usePathname();

  return (
    <nav className="flex flex-1 flex-wrap items-center gap-1 text-sm">
      {items.map((item) => {
        const active =
          item.href === rootHref
            ? pathname === rootHref
            : pathname === item.href || pathname.startsWith(item.href + "/");
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`nav-link ${active ? "nav-link-active" : ""}`}
          >
            {item.label}
            {item.badge ? (
              <span className="ml-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                {item.badge}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Settings,
  Search,
  Lightbulb,
  FileText,
  Scissors,
} from "lucide-react";

const tabs = [
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/research", label: "Research", icon: Search },
  { href: "/ideas", label: "Ideas", icon: Lightbulb },
  { href: "/scripts", label: "Scripts", icon: FileText },
  { href: "/repurpose", label: "Repurpose", icon: Scissors },
];

export function SideRail() {
  const pathname = usePathname();

  return (
    <nav className="flex flex-col w-48 shrink-0 border-r border-gray-200 bg-white h-full pt-6 pb-4">
      <div className="px-4 mb-8">
        <span className="text-xs font-semibold tracking-widest text-gray-400 uppercase">
          Clarity Thinker
        </span>
      </div>
      <ul className="flex flex-col gap-1 px-2">
        {tabs.map(({ href, label, icon: Icon }) => {
          const active = pathname.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={href}
                className={[
                  "flex items-center gap-3 px-3 py-2 rounded text-sm transition-colors",
                  active
                    ? "bg-gray-100 text-gray-900 font-medium"
                    : "text-gray-500 hover:bg-gray-50 hover:text-gray-800",
                ].join(" ")}
              >
                <Icon size={15} strokeWidth={1.5} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

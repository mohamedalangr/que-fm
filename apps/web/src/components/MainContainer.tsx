"use client";

import React from "react";
import { usePathname } from "next/navigation";

export function MainContainer({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith("/ctrl-admin");
  const isWide = pathname === "/" || pathname === "/wall";

  return (
    <main
      className={`mx-auto w-full min-w-0 px-3 sm:px-4 pt-4 pb-24 sm:pt-6 sm:pb-10 ${
        isAdmin ? "max-w-7xl" : isWide ? "max-w-5xl" : "max-w-4xl"
      }`}
    >
      {children}
    </main>
  );
}

"use client";

import React from "react";
import { usePathname } from "next/navigation";

export function MainContainer({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith("/ctrl-admin");
  const isLanding = pathname === "/";

  return (
    <main
      className={`mx-auto w-full px-3.5 sm:px-4 py-5 sm:py-6 ${
        isAdmin ? "max-w-7xl" : isLanding ? "max-w-5xl" : "max-w-4xl"
      }`}
    >
      {children}
    </main>
  );
}

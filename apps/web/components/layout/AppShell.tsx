"use client";

import { usePathname } from "next/navigation";
import { useCallback, useState } from "react";
import type { ReactNode } from "react";

import { AuthProvider } from "@/lib/auth/AuthProvider";
import { I18nProvider } from "@/lib/i18n/I18nProvider";

import { TraceDrawer } from "../trace/TraceDrawer";
import { AppHeader } from "./AppHeader";
import { BottomTabs } from "./BottomTabs";

/** The coach route gets the full width and no tab bar so the camera can breathe. */
const IMMERSIVE_PREFIX = "/coach/";

export function AppShell({ children }: { children: ReactNode }) {
  const [traceOpen, setTraceOpen] = useState(false);
  const closeTrace = useCallback(() => setTraceOpen(false), []);
  const immersive = usePathname()?.startsWith(IMMERSIVE_PREFIX) ?? false;
  return (
    <I18nProvider>
      <AuthProvider>
        <AppHeader traceOpen={traceOpen} onToggleTrace={() => setTraceOpen((open) => !open)} />
        <main className={`mx-auto w-full max-w-[1200px] px-4 pt-6 sm:px-6 ${immersive ? "pb-6" : "pb-28 lg:pb-16"}`}>
          {children}
        </main>
        {immersive ? null : <BottomTabs />}
        <TraceDrawer open={traceOpen} onClose={closeTrace} />
      </AuthProvider>
    </I18nProvider>
  );
}

"use client";

import { Home } from "@/components/landing/Home";
import { Hero } from "@/components/landing/Hero";
import { HowItWorks, ImpactStrip, Pillars } from "@/components/landing/Sections";
import { useAuth } from "@/lib/auth/AuthProvider";

export default function LandingPage() {
  const { status } = useAuth();
  if (status === "signedIn") return <Home />;
  return (
    <div className="flex flex-col gap-14 sm:gap-20">
      <Hero />
      <Pillars />
      <HowItWorks />
      <ImpactStrip />
    </div>
  );
}

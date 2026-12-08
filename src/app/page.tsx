"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { FeatureTabs } from "@/components/landing/feature-tabs";
import { Features } from "@/components/landing/features";
import { LandingFooter } from "@/components/landing/footer";
import { Hero } from "@/components/landing/hero";
import { LandingNav } from "@/components/landing/nav";
import { YourTrips } from "@/components/landing/your-trips";
import { NameDialog } from "@/components/name-dialog";
import { useAuth } from "@/components/providers";
import { createDemoTrip } from "@/lib/demo";
import { firebaseConfigured } from "@/lib/firebase";

/** Landing page. Sections live in src/components/landing; this file owns the "start the demo" flow. */
export default function Home() {
  const { user, ready, name, setName } = useAuth();
  const router = useRouter();
  const [demoLoading, setDemoLoading] = useState(false);
  const [askName, setAskName] = useState(false);

  async function startDemo(n?: string) {
    if (!firebaseConfigured) return toast.error("Firebase isn't configured on this deployment.");
    if (!user) return toast.error("Still connecting. Try again in a second.");
    const who = n ?? name;
    if (!who) return setAskName(true);
    setDemoLoading(true);
    try {
      const id = await createDemoTrip({ uid: user.uid, name: who });
      router.push(`/t/${id}?tour=1`);
    } catch (e) {
      toast.error(`Couldn't create the demo trip. ${(e as Error).message}`);
      setDemoLoading(false);
    }
  }

  const demo = { onDemo: () => startDemo(), demoLoading };

  return (
    <div className="min-h-dvh bg-bg">
      <LandingNav {...demo} />
      <Hero {...demo} />
      <YourTrips uid={ready ? user?.uid : undefined} />
      <FeatureTabs />
      <Features />
      <LandingFooter />

      <NameDialog
        open={askName}
        onClose={() => setAskName(false)}
        onDone={async (n) => {
          await setName(n);
          setAskName(false);
          startDemo(n);
        }}
      />
    </div>
  );
}

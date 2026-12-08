import { Suspense } from "react";
import { TripLayoutClient } from "@/components/trip-layout-client";
import { TripShellSkeleton } from "@/components/trip-shell";

export default function TripLayout({ children }: LayoutProps<"/t/[tripId]">) {
  return (
    <Suspense fallback={<TripShellSkeleton />}>
      <TripLayoutClient>{children}</TripLayoutClient>
    </Suspense>
  );
}

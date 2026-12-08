import { Suspense } from "react";
import { JoinClient } from "@/components/join-client";

export default function JoinPage() {
  return (
    <Suspense fallback={<main className="mx-auto min-h-dvh max-w-[440px] px-4 pt-16" />}>
      <JoinClient />
    </Suspense>
  );
}

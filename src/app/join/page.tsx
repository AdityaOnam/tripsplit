"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft } from "@phosphor-icons/react";
import Link from "next/link";
import { Button, Input } from "@/components/ui";

export default function JoinWithCode() {
  const [code, setCode] = useState("");
  const router = useRouter();
  const clean = code.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  return (
    <main className="mx-auto min-h-dvh max-w-[440px] px-4 pt-4">
      <Link href="/" className="press grid size-11 place-items-center rounded-full text-ink hover:bg-surface-2" aria-label="Back">
        <ArrowLeft size={22} />
      </Link>
      <h1 className="mt-6 font-display text-[28px] font-semibold">Join a trip</h1>
      <p className="mt-1 text-ink-3">Enter the 6-character code a trip-mate shared with you.</p>
      <form
        className="mt-6 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (clean.length >= 6) router.push(`/join/${clean}`);
        }}
      >
        <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="K7Q2XM" autoFocus aria-label="Join code" className="text-center font-display text-2xl font-bold tracking-[0.2em] uppercase" maxLength={10} autoCapitalize="characters" />
        <Button full type="submit" disabled={clean.length < 6}>
          Find trip
        </Button>
      </form>
    </main>
  );
}

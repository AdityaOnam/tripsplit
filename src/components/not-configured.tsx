import { Logo } from "./icons";

export function NotConfigured() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md place-items-center px-6">
      <div>
        <Logo size={40} />
        <h1 className="mt-5 font-display text-2xl font-semibold">Firebase isn&apos;t configured</h1>
        <p className="mt-2 text-ink-3">
          Copy <code className="rounded bg-surface-2 px-1">.env.example</code> to <code className="rounded bg-surface-2 px-1">.env.local</code>, fill in your Firebase
          web app config, enable Anonymous sign-in, and restart the dev server.
        </p>
      </div>
    </main>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Field } from "@/components/field";
import { Swap } from "@/components/swap";
import { Button } from "@/components/ui/button";
import { requestPasswordResetAction } from "@/lib/actions";
import { emailPattern } from "@/lib/auth-rules";

export function ForgotPasswordForm({ expired = false }: { expired?: boolean }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [pending, setPending] = useState(false);

  async function send(address: string) {
    if (!emailPattern.test(address)) {
      setError("Enter a valid email, like name@example.com.");
      return;
    }
    setPending(true);
    const result = await requestPasswordResetAction(address);
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setError(null);
    setSent(address);
    setCooldown(30);
  }

  // One timer per countdown, cleared on unmount.
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((current) => current - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  if (sent) {
    return (
      <div className="mt-8">
        <h1 className="page-title">Check your email</h1>
        <p className="mt-2 text-base leading-6 text-muted-foreground">
          If an account exists for {sent}, a reset link is on its way.
        </p>
        <Button
          type="button"
          variant="outline"
          className="mt-6 w-full tabular-nums"
          disabled={pending || cooldown > 0}
          onClick={() => void send(sent)}
        >
          <Swap index={cooldown > 0 ? 1 : 0} items={["Resend email", `Resend in ${cooldown}s`]} />
        </Button>
        {error ? (
          <p className="mt-3 text-sm leading-5 text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        <p className="sr-only" role="status">{cooldown === 30 ? "Reset link sent." : ""}</p>
        <p className="mt-4 text-sm leading-5">
          <Link href="/login" className="text-brand-text underline">
            Back to login
          </Link>
        </p>
      </div>
    );
  }

  return (
    <>
    <h1 className="page-title mt-8">Reset your password</h1>
    <p className="mt-2 text-base leading-6 text-muted-foreground">
      {"Enter the email on your account. You'll get the same message either way."}
    </p>
    {expired ? (
      <p className="mt-3 text-sm leading-5 text-destructive" role="alert">
        That reset link has expired or was already used. Request a new one.
      </p>
    ) : null}
    <form
      className="mt-6 grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void send(email.trim());
      }}
    >
      <Field label="Email" name="email" type="email" autoComplete="email" value={email} onChange={setEmail} error={error ?? undefined} />
      <Button type="submit" className="w-full" disabled={pending} aria-busy={pending}>
        <Swap index={pending ? 1 : 0} items={["Send reset link", "Sending"]} />
      </Button>
      <p className="text-sm leading-5">
        <Link href="/login" className="text-brand-text underline">
          Back to login
        </Link>
      </p>
    </form>
    </>
  );
}

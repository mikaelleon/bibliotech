import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

import { safeNext } from "@/lib/auth-rules";
import { markRecovery } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

/**
 * Landing point for Supabase email links (password reset now, more later).
 * Exchanges the one-time code (PKCE) or token hash (link opened in another browser) for a session,
 * then opens `next` on this site only. A reset link also marks the session as a recovery session.
 */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const next = safeNext(url.searchParams.get("next")) ?? "/browse";
  const recovery = next === "/reset-password";

  const supabase = await createClient();
  let failure: { code?: string; message: string } | null = null;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    failure = error;
  } else if (tokenHash && type === "recovery") {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: type as EmailOtpType });
    failure = error;
  } else {
    failure = { message: "missing code" };
  }

  if (!failure) {
    if (recovery) await markRecovery();
    return NextResponse.redirect(new URL(next, request.url));
  }
  console.error("[auth] email link failed", failure.code, failure.message);

  // A dead reset link goes where a new one can be requested.
  const failed = new URL(recovery ? "/forgot-password" : "/login", request.url);
  failed.searchParams.set("expired", "1");
  return NextResponse.redirect(failed);
}

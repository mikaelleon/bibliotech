import "server-only";

import { createHash } from "node:crypto";
import { cookies } from "next/headers";

import { GUEST_LIMIT } from "@/lib/quota";
import { DEVICE_COOKIE } from "@/lib/device-id";
import { createAdminClient } from "@/lib/supabase/admin";

const VALID = /^[A-Za-z0-9_-]{8,64}$/;

/** The id is stored only as this hash. Web and Android use the same table, so the same salt. */
export function hashDevice(id: string | null | undefined): string | null {
  const value = id?.trim() ?? "";
  if (!VALID.test(value)) return null;
  return createHash("sha256").update(`bibliotech-device:${value}`).digest("hex");
}

export type GuestStatus = { used: number; limit: number; resetsAt: string | null };

/** What the visitor's device has used, read from the device cookie. Zero when the device is new. */
export async function guestStatus(): Promise<GuestStatus> {
  const jar = await cookies();
  const device = hashDevice(jar.get(DEVICE_COOKIE)?.value);
  const empty = { used: 0, limit: GUEST_LIMIT, resetsAt: null };
  if (!device) return empty;
  const { data, error } = await createAdminClient().rpc("guest_download_status", { p_device: device });
  if (error || !data) return empty;
  const row = data as Partial<GuestStatus>;
  return {
    used: typeof row.used === "number" ? row.used : 0,
    limit: typeof row.limit === "number" ? row.limit : GUEST_LIMIT,
    resetsAt: typeof row.resetsAt === "string" ? row.resetsAt : null,
  };
}

/**
 * A stable id for this browser, sent with guest downloads so the guest limit follows the device
 * and not a session. Browsers have no hardware id, so it is a random one kept in localStorage and
 * mirrored to a one-year cookie: clearing only one of the two does not reset it. Clearing both does.
 * The server stores only a hash of it.
 */
export const DEVICE_COOKIE = "elib_device";
const KEY = "elib.device";
const YEAR = 60 * 60 * 24 * 365;
const VALID = /^[A-Za-z0-9_-]{8,64}$/;

function fromCookie(): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${DEVICE_COOKIE}=([^;]+)`));
  return match && VALID.test(match[1]) ? match[1] : null;
}

function fromStorage(): string | null {
  try {
    const value = window.localStorage.getItem(KEY);
    return value && VALID.test(value) ? value : null;
  } catch {
    return null;
  }
}

export function deviceId(): string {
  const id = fromStorage() ?? fromCookie() ?? crypto.randomUUID();
  try {
    window.localStorage.setItem(KEY, id);
  } catch {
    // Storage blocked: the cookie still carries it.
  }
  document.cookie = `${DEVICE_COOKIE}=${id}; max-age=${YEAR}; path=/; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
  return id;
}

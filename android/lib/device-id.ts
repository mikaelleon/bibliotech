import * as Application from "expo-application";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import "react-native-get-random-values";

const KEY = "elib.device";
let cached: string | null = null;

function randomId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * A stable id for this device, sent with guest downloads so the guest limit follows the device
 * instead of the app session. The Android ID survives reinstalling the app; the random id kept in
 * secure storage is the fallback (it does not). The server stores only a hash of it.
 */
export async function deviceId(): Promise<string | null> {
  if (cached) return cached;
  if (Platform.OS === "web") return null;
  try {
    const stored = await SecureStore.getItemAsync(KEY);
    if (stored) return (cached = stored);
    let id = Platform.OS === "android" ? Application.getAndroidId() : "";
    if (!id) id = randomId();
    await SecureStore.setItemAsync(KEY, id);
    return (cached = id);
  } catch {
    return null;
  }
}

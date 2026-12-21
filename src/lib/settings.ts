import { db } from "./db";

import { DEFAULT_SETTINGS, type PlatformSettings } from "./settings-defaults";

export { DEFAULT_SETTINGS, type PlatformSettings };

export async function getSettings(): Promise<PlatformSettings> {
  const row = await db.setting.findUnique({ where: { key: "platform" } });
  return deepMerge(DEFAULT_SETTINGS, (row?.value ?? {}) as Partial<PlatformSettings>);
}

export async function saveSettings(value: PlatformSettings, actorId: string) {
  await db.setting.upsert({ where: { key: "platform" }, create: { key: "platform", value, updatedBy: actorId }, update: { value, updatedBy: actorId } });
}

function deepMerge<T>(base: T, over: Partial<T>): T {
  if (typeof base !== "object" || base === null || Array.isArray(base)) return (over ?? base) as T;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(over ?? {})) {
    const b = (base as Record<string, unknown>)[k];
    out[k] = b && typeof b === "object" && !Array.isArray(b) && v && typeof v === "object" ? deepMerge(b, v as never) : v;
  }
  return out as T;
}

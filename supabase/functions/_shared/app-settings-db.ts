// 앱 설정값 읽기(서버 함수용, 2026-12-19). 관리자 화면 "앱 설정"에서 고친 apps.settings 를 범위·기본값에 맞춰 돌려준다.
//   const s = await appSettings(admin, "islands");   // { wrong_base_num: 8, wrong_rate_num: 0.5, ... }
// 60초 동안 이 함수 인스턴스 안에 기억한다(관리자가 바꾸면 길어도 1분 뒤 반영). 읽기 실패·칸 없음이면 기본값(오류를 던지지 않음).
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { settingsOf } from "./app-settings.js";

const TTL = 60_000;
const cache = new Map<string, { at: number; value: Record<string, number> }>();

export async function appSettings(admin: SupabaseClient, appSlug: string): Promise<Record<string, number>> {
  const hit = cache.get(appSlug);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  let stored: unknown = null;
  try {
    const { data, error } = await admin.from("apps").select("settings").eq("slug", appSlug).maybeSingle();
    if (!error) stored = data?.settings ?? null;
  } catch { /* 기본값으로 */ }
  const value = settingsOf(appSlug, stored) as Record<string, number>;
  cache.set(appSlug, { at: Date.now(), value });
  return value;
}

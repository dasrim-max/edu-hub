// 학생 가명 방식의 계산(Deno·Node 공통, 네트워크·DB 없음). 설계: docs/학생-가명-설계.md
//  - 서버에는 학년·반·번호·별명·비밀 그림 해시만. 실명은 교사 컴퓨터에만.
//  - 확인 방식: "picture" (나) 비밀 그림 2개 순서대로 / "none" (다) 확인 없음.
import { hmacHex } from "./code.ts";

export type VerifyLevel = "none" | "picture";
const RANK: Record<VerifyLevel, number> = { none: 0, picture: 1 };

export const PICTURE_COUNT = 12;        // 비밀 그림 12개 중 2개를 순서대로 → 132가지
export const MAX_SECRET_FAILS = 3;      // 학생 한 명당 3번 틀리면 그 번호 잠금(교사가 풀기)
export const NICKNAME_CHOICES = 6;      // 한 번에 보여 주는 별명 수

export const isLevel = (v: unknown): v is VerifyLevel => v === "none" || v === "picture";

/** 가장 엄격한 확인 수준. 모르는 값은 무시하고, 아무것도 없으면 "none" */
export function strictest(...levels: unknown[]): VerifyLevel {
  let out: VerifyLevel = "none";
  for (const l of levels) if (isLevel(l) && RANK[l] > RANK[out]) out = l;
  return out;
}
/** have 수준으로 확인한 세션이 need 수준을 채우는지 */
export const satisfies = (have: unknown, need: VerifyLevel) => RANK[isLevel(have) ? have : "none"] >= RANK[need];

/**
 * 입장할 때 확인할 수준: max(교사 선택 ?? 쌤허브 기본값, 링크가 가리키는 앱들의 최소 수준).
 * 쌤허브 기본값이 비었거나 이상하면 "picture"(안전한 쪽).
 */
export function requiredLevel(teacherChoice: unknown, siteDefault: unknown, appMins: unknown[]): VerifyLevel {
  const base = isLevel(teacherChoice) ? teacherChoice : isLevel(siteDefault) ? siteDefault : "picture";
  return strictest(base, ...appMins);
}

/** 번호 1~30 */
export function parseNumber(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d{1,2}$/.test(v) ? Number(v) : NaN;
  return Number.isInteger(n) && n >= 1 && n <= 30 ? n : null;
}

/** 비밀 그림 [a, b]: 0~11, 서로 다름(같은 그림 두 번 안 됨) */
export function parseSecret(v: unknown): [number, number] | null {
  if (!Array.isArray(v) || v.length !== 2) return null;
  const [a, b] = v;
  const ok = (x: unknown) => Number.isInteger(x) && (x as number) >= 0 && (x as number) < PICTURE_COUNT;
  return ok(a) && ok(b) && a !== b ? [a as number, b as number] : null;
}

/** 비밀 그림 해시: 서버 비밀 키 + 학생 id 에 묶는다(DB 가 새도 132가지를 대입해 볼 수 없고, 다른 학생 해시와 비교할 수 없음) */
export const secretMac = (key: string, studentId: string, s: [number, number]) =>
  hmacHex(key, `student-secret:v1:${studentId}:${s[0]}-${s[1]}`);

/** 화면에 보이는 학생 이름표: "7번 · 파란고래", 별명 전이면 "7번" */
export function studentLabel(s: { number?: number | null; nickname?: string | null } | null | undefined): string {
  if (!s) return "학생";
  if (!s.number) return s.nickname || "학생";   // 별명으로 입장한 학생(번호 없음)은 별명만
  return s.nickname ? `${s.number}번 · ${s.nickname}` : `${s.number}번`;
}

/** 꾸밈말 + 이름 → 별명 후보. 이 반에서 이미 쓰는 별명은 빼고 n개(겹치지 않게). rand 는 시험용 */
export function suggestNicknames(adjs: string[], nouns: string[], used: Iterable<string>, n = NICKNAME_CHOICES, rand: () => number = secureRandom): string[] {
  const taken = new Set(used);
  const out: string[] = [];
  const total = adjs.length * nouns.length;
  if (!total) return out;
  // 대부분 비어 있으므로 무작위로 뽑고, 너무 많이 실패하면 전부 훑는다
  for (let tries = 0; out.length < n && tries < n * 30; tries++) {
    const k = Math.floor(rand() * total);
    const w = adjs[Math.floor(k / nouns.length)] + nouns[k % nouns.length];
    if (!taken.has(w)) { taken.add(w); out.push(w); }
  }
  if (out.length < n) {
    for (const a of adjs) for (const b of nouns) {
      if (out.length >= n) break;
      const w = a + b;
      if (!taken.has(w)) { taken.add(w); out.push(w); }
    }
  }
  return out;
}

/** 학생이 보낸 별명이 단어 표의 꾸밈말 + 이름 조합인지(직접 지어낸 말은 받지 않는다) */
export function isListedNickname(adjs: string[], nouns: string[], nick: unknown): boolean {
  if (typeof nick !== "string" || nick.length < 2 || nick.length > 20) return false;
  return adjs.some((a) => nick.startsWith(a) && nouns.includes(nick.slice(a.length)));
}

function secureRandom(): number {
  const b = new Uint32Array(1);
  crypto.getRandomValues(b);
  return b[0] / 0x100000000;
}

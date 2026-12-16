// 실행: node --experimental-strip-types --test supabase/functions/_shared/school.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import {
  ALIAS_ADJS, ALIAS_NOUNS, NO_SCHOOL_LABEL, cleanQuery, isListedAlias, isSchoolCode, neisUrl, parseNeisSchools,
  publicLabel, sameCode, sameSchool, schoolOf, schoolsOf, suggestAliases, classLabel, homeroomsOf, isClassNickname,
} from "./school.ts";

const NEIS_OK = {
  schoolInfo: [
    { head: [{ list_total_count: 2 }, { RESULT: { CODE: "INFO-000", MESSAGE: "정상 처리되었습니다." } }] },
    { row: [
      { ATPT_OFCDC_SC_CODE: "J10", ATPT_OFCDC_SC_NM: "경기도교육청", SD_SCHUL_CODE: "7531001", SCHUL_NM: "다솔초등학교", SCHUL_KND_SC_NM: "초등학교", LCTN_SC_NM: "경기도", ORG_RDNMA: "경기도 어딘가로 1" },
      { ATPT_OFCDC_SC_CODE: "B10", ATPT_OFCDC_SC_NM: "서울특별시교육청", SD_SCHUL_CODE: "7010001", SCHUL_NM: " 다솔중학교 ", SCHUL_KND_SC_NM: "중학교", LCTN_SC_NM: "", ORG_RDNMA: null },
      { SD_SCHUL_CODE: "bad", SCHUL_NM: "이상한학교" },
    ] },
  ],
};

test("나이스 응답 → 학교 목록(잘못된 줄은 뺌, 지역이 비면 교육청)", () => {
  assert.deepEqual(parseNeisSchools(NEIS_OK), [
    { code: "7531001", name: "다솔초등학교", region: "경기도", kind: "초등학교", address: "경기도 어딘가로 1", office: "경기도교육청" },
    { code: "7010001", name: "다솔중학교", region: "서울특별시교육청", kind: "중학교", address: "", office: "서울특별시교육청" },
  ]);
});

test("나이스: 데이터 없음은 빈 목록, 그 밖의 오류는 던짐", () => {
  assert.deepEqual(parseNeisSchools({ RESULT: { CODE: "INFO-200", MESSAGE: "해당하는 데이터가 없습니다." } }), []);
  assert.throws(() => parseNeisSchools({ RESULT: { CODE: "ERROR-290", MESSAGE: "인증키가 유효하지 않습니다." } }), /neis_ERROR-290/);
  assert.throws(() => parseNeisSchools({}), /neis_bad_response/);
});

test("나이스 주소: 키가 있으면 30개, 없으면 샘플 5개", () => {
  const withKey = new URL(neisUrl({ name: "다솔", key: "K" }));
  assert.equal(withKey.searchParams.get("pSize"), "30");
  assert.equal(withKey.searchParams.get("KEY"), "K");
  assert.equal(withKey.searchParams.get("SCHUL_NM"), "다솔");
  const noKey = new URL(neisUrl({ code: "7531001" }));
  assert.equal(noKey.searchParams.get("pSize"), "5");
  assert.equal(noKey.searchParams.get("KEY"), null);
  assert.equal(noKey.searchParams.get("SD_SCHUL_CODE"), "7531001");
});

test("검색어·학교 코드 검사", () => {
  assert.equal(cleanQuery("  다솔   초 "), "다솔 초");
  assert.equal(cleanQuery("가"), null);
  assert.equal(cleanQuery("가".repeat(31)), null);
  assert.equal(cleanQuery(3), null);
  assert.ok(isSchoolCode("7531001"));
  assert.ok(!isSchoolCode("753100"));
  assert.ok(!isSchoolCode("75310a1"));
});

test("별명 학교: 단어 표 조합만, 겹치지 않는 후보", () => {
  assert.ok(isListedAlias("반짝별 학교"));
  assert.ok(isListedAlias("용감한해바라기 학교"));
  assert.ok(!isListedAlias("반짝별"));
  assert.ok(!isListedAlias("우리동네 학교"));
  assert.ok(!isListedAlias("다솔초등학교"));
  const used = ["반짝별 학교"];
  const c = suggestAliases(used, 6);
  assert.equal(c.length, 6);
  assert.equal(new Set(c).size, 6);
  for (const a of c) { assert.ok(isListedAlias(a), a); assert.notEqual(a, "반짝별 학교"); }
  // 모두 쓰였으면 후보 없음
  const all = ALIAS_ADJS.flatMap((a) => ALIAS_NOUNS.map((n) => `${a}${n} 학교`));
  assert.deepEqual(suggestAliases(all, 6), []);
});

test("보일 이름: 별명 > 학교 이름 > 학교 미등록, 같은 학교 판단", () => {
  assert.equal(publicLabel({ name: "다솔초등학교", alias: "반짝별 학교" }), "반짝별 학교");
  assert.equal(publicLabel({ name: "다솔초등학교", alias: null }), "다솔초등학교");
  assert.equal(publicLabel(null), NO_SCHOOL_LABEL);
  assert.ok(sameCode("7531001", "7531001"));
  assert.ok(!sameCode("7531001", "7531002"));
  assert.ok(!sameCode(null, null));
});

/** DB 흉내: from(t).select().in(col, vals) 만 */
function fakeAdmin(tables) {
  return {
    from: (t) => ({ select: () => ({ in: async (col, vals) => ({ data: (tables[t] ?? []).filter((r) => vals.includes(r[col])), error: null }) }) }),
  };
}
const DB = {
  profiles: [
    { id: "a", school_code: "7531001", school_name: "다솔초등학교", school_region: "경기도" },
    { id: "b", school_code: "7531001", school_name: "다솔초등학교", school_region: "경기도" },
    { id: "c", school_code: "7010001", school_name: "다솔중학교", school_region: "서울특별시" },
    { id: "d", school_code: null, school_name: null, school_region: null },
    { id: "e", school_code: null, school_name: null, school_region: null, homeroom_grade: 4, homeroom_class: 2, homeroom_nickname: "햇살반" },
    { id: "f", school_code: null, school_name: null, school_region: null, homeroom_grade: 5, homeroom_class: 1, homeroom_nickname: null, homeroom_nick_only: true },
    { id: "g", school_code: null, school_name: null, school_region: null, homeroom_grade: 6, homeroom_class: 3, homeroom_nickname: "꿈나무반", homeroom_nick_only: true },
  ],
  school_aliases: [{ school_code: "7010001", alias: "푸른고래 학교" }],
};

test("공통 함수: schoolOf / schoolsOf / sameSchool", async () => {
  const admin = fakeAdmin(DB);
  assert.deepEqual(await schoolOf(admin, "a"), { code: "7531001", name: "다솔초등학교", region: "경기도", alias: null, label: "다솔초등학교" });
  assert.equal((await schoolOf(admin, "c")).label, "푸른고래 학교");
  assert.equal(await schoolOf(admin, "d"), null);
  assert.equal(await schoolOf(admin, "없음"), null);
  const m = await schoolsOf(admin, ["a", "c", "d", "a"]);
  assert.deepEqual([...m.keys()].sort(), ["a", "c"]);
  assert.equal(await sameSchool(admin, "a", "b"), true);
  assert.equal(await sameSchool(admin, "a", "c"), false);
  assert.equal(await sameSchool(admin, "a", "d"), false);
  assert.equal(await sameSchool(admin, "d", "d"), false);
  assert.equal(await sameSchool(admin, "a", "a"), true);
});

test("우리 반 별명·학급 이름", async () => {
  assert.ok(isClassNickname("햇살반"));
  assert.ok(isClassNickname("Rainbow 3"));
  assert.ok(!isClassNickname(" 햇살반"));
  assert.ok(!isClassNickname("가".repeat(11)));
  assert.ok(!isClassNickname("꿈<b>반"));
  assert.ok(!isClassNickname(""));
  assert.equal(classLabel(4, 2, "햇살반"), "4학년 2반 · 햇살반");
  assert.equal(classLabel(4, 2, null), "4학년 2반");
  const m = await homeroomsOf(fakeAdmin(DB), ["e", "f", "a"]);
  assert.deepEqual(m.get("e"), { grade: 4, classNo: 2, nickname: "햇살반", nickOnly: false, label: "4학년 2반 · 햇살반" });
  assert.equal(m.get("f").label, "5학년 1반");          // 별명만 켰어도 별명이 없으면 학년·반
  assert.equal(m.get("f").nickOnly, false);
  assert.equal(classLabel(6, 3, "꿈나무반", true), "꿈나무반");
  assert.equal((await homeroomsOf(fakeAdmin(DB), ["g"])).get("g").label, "꿈나무반");
  assert.ok(!m.has("a"));
});

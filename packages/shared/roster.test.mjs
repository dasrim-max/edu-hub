// 실행: node --test packages/shared/roster.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { nameOf, realNameOf, hasRoster, encryptRoster, decryptRoster, _setRosterForTest, yearEndCutoff, yearEndSoon, encodeTabletPayload, decodeTabletPayload, tabletNameOf, TABLET_QR_MINUTES } from "./roster.js";
import { labelFor, setNameResolver } from "./util.js";

const A = { id: "a1", grade: 3, class_no: 2, number: 7, nickname: "파란고래" };

test("실명 표가 없으면 이름표(번호 · 별명), 별명 전이면 번호만", () => {
  _setRosterForTest([]);
  assert.equal(hasRoster(), false);
  assert.equal(nameOf(A), "7번 · 파란고래");
  assert.equal(nameOf({ ...A, nickname: null }), "7번");
  assert.equal(nameOf(null), "학생");
  assert.equal(realNameOf(A), "");
});

test("실명 표가 있으면 학생 id 로, 없으면 학년-반-번호로 찾는다", () => {
  _setRosterForTest([{ id: "a1", grade: 3, class_no: 2, number: 7, name: "김민준" }]);
  assert.equal(hasRoster(), true);
  assert.equal(nameOf(A), "김민준");
  assert.equal(nameOf({ ...A, id: "새id" }), "김민준");                      // 지웠다 다시 만든 같은 번호
  assert.equal(nameOf({ ...A, id: "b", class_no: 3 }), "7번 · 파란고래");   // 다른 반
});

test("백업: 비밀번호로 암호화하고 같은 비밀번호로만 열린다", async () => {
  const entries = [{ id: "a1", grade: 3, class_no: 2, number: 7, name: "김민준" }, { id: "a2", grade: 3, class_no: 2, number: 8, name: "이서연" }];
  const text = await encryptRoster(entries, "우리반2026", { iter: 2000 });
  assert.equal(text.includes("김민준"), false);                              // 파일 안에 실명이 그대로 보이지 않는다
  assert.equal(JSON.parse(text).kind, "ssroster");
  assert.deepEqual(await decryptRoster(text, "우리반2026"), entries);
  await assert.rejects(decryptRoster(text, "틀린비번"), /비밀번호가 맞지 않아요/);
  await assert.rejects(decryptRoster("{}", "x"), /백업 파일이 아니에요/);
  await assert.rejects(decryptRoster("아무 글", "x"), /백업 파일이 아니에요/);
  await assert.rejects(encryptRoster(entries, "12"), /4글자 이상/);
  const two = await encryptRoster(entries, "우리반2026", { iter: 2000 });
  assert.notEqual(JSON.parse(two).data, JSON.parse(text).data);              // 매번 다른 소금·IV
});

test("학년 말 자동 삭제 기준: 3월 1일부터 그해 2월 1일 전에 넣은 것을 지운다", () => {
  const d = (y, m, day) => new Date(y, m - 1, day);
  const iso = (x) => `${x.getFullYear()}-${x.getMonth() + 1}-${x.getDate()}`;
  assert.equal(iso(yearEndCutoff(d(2026, 12, 4))), "2026-2-1");
  assert.equal(iso(yearEndCutoff(d(2027, 2, 28))), "2026-2-1");   // 2월 말일까지는 지난 학년 명단도 남는다
  assert.equal(iso(yearEndCutoff(d(2027, 3, 1))), "2027-2-1");    // 3월 1일: 1월까지 넣은 것은 지움, 2월에 미리 넣은 것은 남김
  assert.equal(iso(yearEndCutoff(d(2028, 2, 29))), "2027-2-1");   // 윤년
  assert.equal(yearEndSoon(d(2027, 2, 10)), true);
  assert.equal(yearEndSoon(d(2027, 3, 1)), false);
});

test("교실 태블릿 실명 QR: 영문 대문자·숫자만, 넣고 풀기, 시간 지남, 엉뚱한 글", () => {
  const now = Date.UTC(2026, 11, 4, 1, 0, 0);
  const text = encodeTabletPayload({ grade: 3, class_no: 2, rows: [[1, "김민준"], [7, " 이,서#연*$ "], [9, ""], [12, "Kim Anna"], [13, "남궁민지😀"]] }, now);
  assert.ok(text.startsWith("R2*3*2*"));
  assert.match(text, /^[0-9A-Z $%*+\-./:]+$/);                    // QR 영숫자 모드에 들어가는 글자만(한글이 깨지지 않게)
  const got = decodeTabletPayload(encodeURIComponent(text), now + 60_000);
  assert.deepEqual(got, { grade: 3, class_no: 2, rows: [[1, "김민준"], [7, "이,서#연*$"], [12, "Kim Anna"], [13, "남궁민지"]] });   // 이름 없는 9번은 빠짐
  assert.deepEqual(decodeTabletPayload(text.toLowerCase(), now).rows[0], [1, "김민준"]);   // 카메라가 소문자로 바꿔도
  assert.throws(() => decodeTabletPayload(text, now + (TABLET_QR_MINUTES * 60 + 5) * 1000), /expired/);
  assert.throws(() => decodeTabletPayload("hello", now), /bad/);
  assert.throws(() => decodeTabletPayload("R2*9*2*ZZ", now), /bad/);   // 학년 범위 밖
  assert.throws(() => decodeTabletPayload("r1,3,2,zz,1김민준", now), /bad/);   // 예전 형식
  assert.equal(decodeTabletPayload("R2*3*2*ZZZZZZ*1:@@@", now).rows.length, 0);   // 깨진 이름은 넣지 않음
  assert.equal(tabletNameOf(null), "");
});

test("labelFor: 태블릿 실명이 있으면 실명, 없으면 이름표, 자기 줄은 ★ 나", () => {
  const me = { id: "me", grade: 3, class_no: 2 };
  setNameResolver((s) => (s.number === 1 ? "김민준" : ""));
  assert.equal(labelFor({ id: "a", number: 1, nickname: "파란고래" }, me), "김민준");
  assert.equal(labelFor({ id: "b", number: 2, nickname: "노란펭귄" }, me), "2번 · 노란펭귄");
  assert.equal(labelFor({ id: "me", number: 1 }, me), "★ 나");
  setNameResolver(null);
  assert.equal(labelFor({ id: "a", number: 1, nickname: "파란고래" }, me), "1번 · 파란고래");
});

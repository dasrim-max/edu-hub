-- 수업 흐름의 한 단계 = 앱 하나. 단계 번호(content_id)는 공통 번호 APP_ENTRY_ID 만 받는다.
--   예전 "특정 활동" 단계가 다시 섞이지 않게 DB 가 직접 막는다(/shared/config.js 의 APP_ENTRY_ID 와 같은 값).
--   적용 전 확인(2026-11-23): lesson_flow_steps 0행 → 기존 데이터와 부딪히지 않음.
alter table public.lesson_flow_steps
  add constraint lesson_flow_steps_app_entry_only
  check (content_id = '00000000-0000-4000-8000-00000000a99a'::uuid);

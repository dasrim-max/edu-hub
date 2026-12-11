-- 클릭모아(앱별 저장소 dasrim-max/edu-hub-clickmoa) 를 관리자 앱 등록 표에 올린다.
-- 학습용 앱 · 켜짐 · 스타일 번호 비움(애플 기본) · min_verify 기본값 · 내가 만든 활동 켬 · 학생 "앱 전체" 입장 켬.
-- 첫 화면 사진(shot)은 선생님이 관리자 화면에서 올린다(비어 있으면 "화면 준비 중").
insert into public.apps (slug, name, url, icon, category, sort_order, is_active, description, style_code, app_entry, show_activities)
values ('clickmoa', '클릭모아', '/clickmoa/', '📊', 'learning', 50, true,
        '질문을 넘기며 학생 의견·답을 실시간으로 모아요(단어 구름·객관식·척도·퀴즈·순위)', null, true, true)
on conflict (slug) do update set
  name = excluded.name, url = excluded.url, category = excluded.category, is_active = true,
  app_entry = true, show_activities = true;

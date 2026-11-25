-- 기상캐스터 스튜디오(/weathercast/)를 관리자 앱 등록 표에 올린다.
--   * 이 저장소 안의 앱(apps/weathercast). 찍은 영상은 학생 기기에만 저장하므로 앱 전용 표가 없다.
--   * 수업 흐름에 "앱 전체"로 넣을 수 있다(app_entry): 학생은 공통 번호로 들어와 앱 첫 화면(방송 준비)을 본다.
--   * 교사가 만들어 이어 쓰는 활동이 없으므로 "내가 만든 활동"에는 보이지 않는다(show_activities = false).
--   * 스타일 번호는 비워 둔다(애플 기본 스타일). 앱 카드 사진은 앱 폴더의 첫 화면 사진(600×800).
insert into public.apps (slug, name, url, category, sort_order, is_active, description, shot, app_entry, show_activities)
values ('weathercast', '기상캐스터 스튜디오', '/weathercast/', 'learning', 30, true,
        '가상 스튜디오에서 일기 예보를 찍어 태블릿에 저장해요', '/weathercast/img/shot.png', true, false)
on conflict (slug) do update set
  name = excluded.name, url = excluded.url, category = excluded.category, is_active = excluded.is_active,
  description = excluded.description, shot = excluded.shot, app_entry = excluded.app_entry, show_activities = excluded.show_activities;

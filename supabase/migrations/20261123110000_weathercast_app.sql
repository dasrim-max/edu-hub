-- 기상캐스터 스튜디오(weathercast): 가상 스튜디오 배경 위에서 학생이 일기 예보 영상을 찍어 태블릿에 저장하는 앱.
--   * 영상·사진은 서버에 올리지 않는다(기기 안에서만 처리·저장). 그래서 앱 전용 표가 없다.
--   * 학생은 공통 번호(APP_ENTRY_ID)로 앱 첫 화면에 들어온다(app_entry = true).
--   * 교사가 만들어 여러 차시에 이어 쓰는 활동이 없으므로 "내가 만든 활동"에는 보이지 않는다(show_activities = false).
--   * 스타일 번호는 비워 둔다(애플 기본 스타일).
insert into public.apps (slug, name, url, icon, category, sort_order, is_active, color, description, shot, app_entry, show_activities)
values ('weathercast', '기상캐스터 스튜디오', '/weathercast/', '🎙️', 'learning', 20, true, '#0071e3',
        '가상 스튜디오에서 일기 예보 영상을 찍고 태블릿에 저장', '/weathercast/img/shot.png', true, false)
on conflict (slug) do nothing;

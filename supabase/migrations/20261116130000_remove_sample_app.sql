-- 샘플 앱(공통 모듈 시험용) 제거. 화면 폴더(apps/sample)도 함께 지웠다.
-- 설문(poll)·보드(padlet)는 다른 기능 시험용으로 남겨 둔다.
delete from public.activity_index where app_slug = 'sample';
delete from public.share_links where app_slug = 'sample';
delete from public.apps where slug = 'sample';

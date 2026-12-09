-- 화면 용어 "앱 묶음" → "앱 바구니"(2026-12-09): 관리자 앱 등록 표의 수업 흐름(코드 이름 flow) 앱 이름도 화면 용어에 맞춘다.
update public.apps set name = '앱 바구니' where slug = 'flow';

-- 수업 흐름 학생 입장 뒤 이동할 주소: 새 학생 화면(/join.html 의 수업 중 화면). 예전 /flow.html 은 이 주소로 넘겨 준다.
update public.apps set url = '/join.html' where slug = 'flow';

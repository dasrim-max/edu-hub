-- 최근 활동 요약(activity_index) 입력 검사: url은 사이트 안 경로만, title은 1~100자.
-- 클라이언트(교사)가 직접 쓰는 테이블이라 DB에서도 막는다(공통 모듈의 검사와 같은 규칙).
alter table public.activity_index
  add constraint activity_index_url_relative
    check (left(url, 1) = '/' and left(url, 2) not in ('//', E'/\\') and url !~ '[[:space:][:cntrl:]]' and char_length(url) <= 500),
  add constraint activity_index_title_len
    check (char_length(btrim(title)) between 1 and 100);

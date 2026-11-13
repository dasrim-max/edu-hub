# edu-hub

교사용 앱 통합 플랫폼 (Netlify + Supabase). 한 저장소·한 Netlify 사이트, 앱별 경로 분리.

- `apps/portal` 포털 / `apps/padlet` / `apps/weather` / `apps/poll`
- `packages/shared` 공통 모듈
- `supabase/migrations` DB 마이그레이션 SQL
- `supabase/functions` 서버 함수(Supabase Edge Functions)

개발 환경: Supabase `edu-platform`(서울). 비밀 값은 Supabase Edge Functions 비밀에만 둔다(Netlify에는 공개 값만).

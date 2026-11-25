# edu-hub

교사용 앱 통합 플랫폼 (Netlify + Supabase). 한 저장소·한 Netlify 사이트, 앱별 경로 분리.

- `apps/portal` 포털(사이트 첫 화면·교사 홈·학생 입장). 각 앱은 앱별 저장소에서 만들어 `apps.external.json` 으로 합친다(예: 날씨 게임 → `/games/weather`)
- `apps/weathercast` 기상캐스터 스튜디오(`/weathercast/`): 가상 스튜디오 일기 예보 촬영·태블릿 저장. 쌤허브 앱 등록(교사 launch=hub·flow= → initHub, 학생 as=student → initStudent), 그 밖의 주소는 로그인 없이 단독으로 열림
- `packages/shared` 공통 모듈
- `supabase/migrations` DB 마이그레이션 SQL
- `supabase/functions` 서버 함수(Supabase Edge Functions)

개발 환경: Supabase `edu-platform`(서울). 비밀 값은 Supabase Edge Functions 비밀에만 둔다(Netlify에는 공개 값만).

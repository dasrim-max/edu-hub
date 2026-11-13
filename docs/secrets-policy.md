# 비밀 값 취급 규칙

Netlify 무료 요금제는 환경변수 범위(Scopes)를 나눌 수 없어 모든 변수가 빌드·함수·런타임에 모두 보인다. 그래서 아래 규칙을 지킨다.

1. 비밀 값(service role 키, CODE_HMAC_SECRET 등)은 Netlify에 넣을 때 반드시 "Contains secret values"를 체크한다.
2. 비밀 값의 변수 이름에는 `VITE_` 접두어를 절대 쓰지 않는다(브라우저 번들에 포함됨). 화면용은 `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`뿐이다.
3. 비밀 값은 서버 함수 코드에서만 읽고, 빌드 스크립트·화면 코드에서는 읽지 않는다.
4. 저장소와 로그, 대화, 문서에 비밀 값을 적지 않는다. `.env`는 git에 올리지 않는다.
5. `scripts/check-secrets.mjs`가 매 배포 때 위 규칙 위반(저장소 안 키, VITE_ 비밀 변수명)을 검사하고, 걸리면 배포를 실패시킨다. Netlify 기본 비밀 스캔도 끄지 않는다.
6. 키가 한 번이라도 노출되면 즉시 Supabase에서 재발급하고 Netlify 값을 교체한다.

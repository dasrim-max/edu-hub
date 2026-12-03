# 비밀 값 취급 규칙

## 구조 (확정)
- Netlify: 화면(정적 파일) 배포만 한다. 비밀 값을 넣지 않는다.
- 서버 함수(인증코드 발송·검증, 탈퇴 등): Supabase Edge Functions(`supabase/functions`).
- service role 키: Edge Functions 안에서만 쓰며 Supabase가 자동 제공한다. 저장소·Netlify·대화·문서에 적지 않는다.
- CODE_HMAC_SECRET, ALLOWED_EMAIL_DOMAINS, ENABLED_MAIL_KINDS 등 서버 설정: Supabase Edge Functions 비밀(Secrets)로 등록한다.

## 규칙
1. Netlify에 넣는 변수는 공개 가능한 `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`뿐이다.
2. 비밀 값 변수 이름에 `VITE_` 접두어를 쓰지 않는다(브라우저 번들에 포함됨).
3. 저장소와 로그, 대화, 문서에 비밀 값을 적지 않는다. `.env`는 git에 올리지 않는다.
4. `scripts/check-secrets.mjs`가 매 배포 때 저장소 안 키와 `VITE_` 비밀 변수명을 검사하고, 걸리면 배포를 실패시킨다. Netlify 기본 비밀 스캔도 끄지 않는다.
5. 키가 한 번이라도 노출되면 즉시 Supabase에서 재발급하고 Edge Functions 비밀을 교체한다.

## DB 권한 (2단계)
- 모든 테이블은 RLS를 켜고, anon에는 어떤 권한도 주지 않는다. 앞으로 만드는 테이블도 기본은 접근 불가이며 필요한 권한을 명시적으로 준다.
- 인증 상태·역할·요금제 컬럼(`teacher_status`, `role`, `plan`)과 참여 링크 토큰은 교사 화면에서 바꿀 수 없다(컬럼 단위 권한). 서버 함수만 바꾼다.
- `email_codes`, `participants`는 정책이 없다(서버 함수 전용). 의도한 상태이다.
- 권한 판별 함수 `private.is_verified_teacher()`, `private.is_admin()`은 외부 API로 노출되지 않는 `private` 스키마에 둔다.
- 검증: `supabase/tests/rls_test.sql`(개발 DB 전용, 가짜 사용자를 만들고 지운다).

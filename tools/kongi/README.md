# 할 일 콩이 (교사 개인용 Claude 데스크톱 앱, 시험판)

쌤허브 웹 화면이 아니다. CLAUDE.md 규칙대로, 다른 창 위를 걷는 펫 도우미는 쌤허브 밖 Claude 데스크톱 앱에서만 만든다.
이 폴더는 콩이 원본을 보관하는 곳이며, 쌤허브 사이트 배포에는 들어가지 않는다.

- 올린 곳: Claude 아티팩트 "할 일 콩이" (판 12/08-6)
- 쪽지 분석은 서버 없이 브라우저 안에서 규칙으로만 한다(쪽지 글을 밖으로 보내지 않음).

## 파일
| 파일 | 하는 일 |
|---|---|
| `index.html` | 화면 틀(`data-ver` = 화면에 보이는 판 번호, `?v=` = 캐시 번호) |
| `kongi.css` | 화면 꾸밈 |
| `kongi.js` | 앱 동작(바탕화면 펫, 할 일 창, 알림, 저장, 세부 보기) |
| `deadline.js` | 쪽지 분석(날짜·한 줄 요약·일정표·링크). 아티팩트에 올리는 판 |
| `deadline.mjs` | 같은 내용의 시험용 모듈(`export` 있음) |
| `test-parser.mjs` | 날짜 찾기 시험 문장 |
| `test-messages.mjs` + `test-messages/` | 실제 쪽지 모양 시험(이름은 ○○로 가림) |
| `콩이-수정-모음.md` | 수정 요청 모음과 반영한 판 |

## 시험
```
node tools/kongi/test-parser.mjs
node tools/kongi/test-messages.mjs
```

## 새 판 올리기
1. `deadline.mjs` 를 고친 뒤 `export ` 를 지운 것을 `deadline.js` 로 만든다.
2. 바뀐 `deadline.js`·`kongi.js`·`kongi.css` 를 먼저 올린다.
3. `index.html` 의 `data-ver` 와 `?v=` 를 올려서 "바로 바꾸기"로 올린다(열린 콩이가 저절로 새 판으로).

---
name: ssamhub-repo-cleanup
description: 쌤허브 저장소(edu-hub, edu-hub-*, kongi-download)의 열린 PR·원격 브랜치·최근 배포 결과를 GitHub 에서 직접 확인해 표로 보고하고, main 에 다 들어간 브랜치는 사용자 확인 후 지운다. 사용자가 /ssamhub-repo-cleanup 으로 부를 때만 쓴다.
disable-model-invocation: true
---

# 쌤허브 저장소 정리 (PR · 브랜치 · 배포)

브랜치(작업용 갈래)가 쌓이면 다음 세션이 지난 브랜치를 이어 쓰거나 버전이 섞인다. 이 스킬은 **확인 → 표로 보고 → 확인받고 지우기** 순서로만 한다.
상태는 늘 GitHub 에서 직접 읽는다. 클라우드 세션에서는 `gh pr list` 같은 GraphQL 명령이 막히므로 아래처럼 `gh api` REST 를 쓴다.

## 0. 대상 저장소

사용자가 정하지 않았으면 **지금 작업 중인 저장소 하나**만 한다. "전부"라고 하면:

```bash
gh api 'users/dasrim-max/repos?per_page=100' --jq '.[] | select(.name|test("^edu-hub|^kongi")) | .name'
```

클라우드 세션에서는 이 목록 조회가 막힌다(403). 그때는 포털 `docs/앱별-저장소-추가.md` "현재 앱 저장소" 표의 저장소 + `edu-hub` + `kongi-download` 를 대상으로 한다.
클라우드 세션에서 어떤 저장소가 "access not enabled"(403)로 막히면 그 저장소를 세션에 붙인다(add_repo). 붙일 수 없으면 표에 "확인 못 함"으로 적는다.

## 1. 열린 PR

```bash
R=dasrim-max/<저장소>
gh api "repos/$R/pulls?state=open" --jq '.[] | "#\(.number)  \(.head.ref)  \(.created_at[:10])  \(.title)"'
```

## 2. 브랜치마다 상태 나누기

```bash
for b in $(gh api "repos/$R/branches?per_page=100" --paginate --jq '.[].name' | grep -v '^main$'); do
  ahead=$(gh api "repos/$R/compare/main...$b" --jq .ahead_by 2>/dev/null || echo "?")
  pr=$(gh api "repos/$R/pulls?state=all&head=dasrim-max:$b" --jq '.[0] | if . then "#\(.number) \(.state) \(if .merged_at then "merged" else "-" end)" else "PR 없음" end')
  echo "$b | main에 없는 커밋 $ahead | $pr"
done
```

| 분류 | 조건 | 권장 |
|---|---|---|
| **지워도 됨** | main 에 없는 커밋 0개 (PR 합쳐짐 또는 PR 없음) | 삭제 |
| **확인 필요** | PR 은 합쳐졌는데 main 에 없는 커밋이 있음 (합친 뒤 더 올린 커밋, 또는 squash 합치기) | 그 커밋 내용을 보여 주고 사용자가 판단. `gh api "repos/$R/compare/main...$b" --jq '.commits[] | .commit.message | split("\n")[0]'` |
| **확인 필요(닫힘)** | PR 이 합치지 않고 닫혔는데(`closed -`) main 에 없는 커밋이 있음 | 버린 작업인지 사용자에게 물음. 커밋 제목을 함께 보여 줌 |
| **보존** | 열린 PR 이 있음 | 그대로 |
| **보존(진행 중)** | PR 없이 main 에 없는 커밋이 있음 (WIP 등) | 그대로. 무엇인지 커밋 제목으로 한 줄 요약 |
| 자동 생성 | `kongi-shots-*` 처럼 Actions 가 만든 브랜치 | 커밋 0개면 삭제 대상 |

`main` 과 GitHub 의 기본 브랜치는 절대 지우지 않는다.

## 3. 최근 배포 결과

```bash
gh api "repos/$R/actions/runs?branch=main&per_page=10" \
  --jq '.workflow_runs[] | "\(.name)  \(.conclusion // .status)  \(.created_at[:16])"'
```

워크플로마다 **가장 최근 것**만 본다. `failure` 가 있으면 실패한 단계 이름을 찾아 함께 보고한다:
```bash
gh api "repos/$R/actions/runs/<run_id>/jobs" --jq '.jobs[] | .name as $j | .steps[] | select(.conclusion=="failure") | "\($j): \(.name)"'
```

## 4. 보고 (지우기 전에)

```
## <저장소> 정리 (YYYY-MM-DD 확인)

열린 PR: #000 <제목> (없으면 "없음")

| 브랜치 | main 에 없는 커밋 | PR | 분류 |
|---|---|---|---|
| claude/… | 0 | #84 합침 | 지워도 됨 |
| claude/… | 3 | 없음 | 보존(진행 중): 콩이 그룹 화면 WIP |

최근 배포: deploy-functions success (12-15 05:41) · kongi-release success …

지워도 되는 브랜치 n개를 지울까요?
```

## 5. 지우기 (사용자가 "지워"라고 한 것만)

```bash
gh api -X DELETE "repos/$R/git/refs/heads/<브랜치>"
```

- 하나씩 지우고 결과(성공/실패)를 표로 다시 보여 준다.
- **클라우드 세션(claude.ai/code)에서는 브랜치 삭제가 막혀 있다**(2026-12-15 확인: `gh api -X DELETE` 는 "Write access … not permitted through this proxy" 403, `git push --delete` 는 연결이 끊김). 클라우드 세션이면 지우기를 시도하지 말고 바로 아래 안내로 간다. 선생님 PC 의 Claude Code 에서는 위 명령이 된다.
- 권한 문제로 실패하면(403 등) 다시 시도하지 말고, 사용자에게 **GitHub 저장소 → Branches 화면에서 휴지통 아이콘**으로 지우는 방법을 안내한다: `https://github.com/<R>/branches/all` 주소와 지울 브랜치 이름 목록을 함께 준다(브랜치 이름 앞 부분으로 검색 칸에 넣으면 찾기 쉽다).
- "확인 필요"·"보존" 브랜치는 사용자가 하나씩 이름을 대고 지우라고 한 경우에만 지운다.
- 지운 뒤 로컬에 남은 같은 이름의 브랜치는 `git branch -d <브랜치>` 로 정리한다(지금 작업 중인 브랜치는 건드리지 않는다).

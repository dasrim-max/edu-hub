// 쌤허브 공통 다시 읽기(폴링): 몇 초마다 서버에서 다시 읽어 화면을 고친다. 학교망은 실시간 연결이 막히는 일이 많아 이것을 기본으로 쓴다.
// (섬피스 바다모험 poll.js 를 옮김, 2026-12-19. 클릭모아 site/js/poll.js 도 이것으로 바꿀 수 있다)
//   import { startPolling } from "/shared/poll.js";
//   const p = startPolling(async () => { … 읽어서 그리기 … }, 3000, { onError: (e) => …, onOk: () => … });
//   p.now()   바로 한 번 더 읽기(답을 낸 직후 등)      p.stop()   멈추기(화면을 떠날 때 꼭)
// 화면이 보이지 않으면(탭이 가려지거나 휴대폰 화면이 꺼지면) 쉬고, 다시 보이면 곧바로 한 번 읽는다. 앞 읽기가 안 끝났으면 겹쳐 부르지 않는다.
// 나중에 공통 실시간 신호(live.js)가 생기면 이 함수 안만 바꾸면 된다(앱은 startPolling 만 부른다).

/**
 * @param {() => Promise<void>|void} fn  읽어서 그리는 함수
 * @param {number} [ms=3000]             간격(1초보다 짧으면 1초)
 * @param {{ onError?: (e: unknown) => void, onOk?: () => void }} [o]
 * @returns {{ now: () => Promise<void>, stop: () => void }}
 */
export function startPolling(fn, ms = 3000, { onError, onOk } = {}) {
  const gap = Math.max(1000, Number(ms) || 3000);
  const doc = typeof document === "undefined" ? null : document;
  let timer = null, busy = false, stopped = false;
  async function tick() {
    if (busy || stopped || doc?.hidden) return;
    busy = true;
    try { await fn(); onOk?.(); } catch (e) { onError?.(e); } finally { busy = false; }
  }
  function arm() {
    clearInterval(timer);
    timer = null;
    if (stopped || doc?.hidden) return;
    timer = setInterval(tick, gap);
    tick();
  }
  const onVis = () => arm();
  doc?.addEventListener("visibilitychange", onVis);
  arm();
  return {
    now: tick,
    stop() { stopped = true; clearInterval(timer); timer = null; doc?.removeEventListener("visibilitychange", onVis); },
  };
}

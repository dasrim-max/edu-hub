// 학생 입장의 비밀 그림 12개(글자 없이 그림만). 학생은 이 중 2개를 순서대로 골라 자기 번호를 확인한다(12×11 = 132가지).
// 서버에는 그림 번호(0~11)의 순서로 만든 해시만 간다. 고른 그림은 화면에 남기지 않는다(●○ 로만 표시).
// 그림 색은 CSS(.ss-pic--0 ~ --11, student.css)가 쌤허브 색 변수로 정한다. innerHTML 을 쓰지 않는다.
const NS = "http://www.w3.org/2000/svg";

// [이름(읽어 주기용), [모양…]] — 모양: ["path", d] | ["circle", cx, cy, r] | ["line", d](선) ; "hl" 이 붙으면 밝은 덧칠
export const PICTURES = [
  ["사과", [["path", "M12 8c-2-1.5-8-1.5-8 5 0 4.5 3 8.5 5.5 8.5 1.2 0 1.6-.6 2.5-.6s1.3.6 2.5.6c2.5 0 5.5-4 5.5-8.5 0-6.5-6-6.5-8-5z"], ["path", "M12 8c0-3 2-5 5-5 0 3-2 5-5 5z"]]],
  ["별", [["path", "M12 2l3 6.5 7 .8-5.2 4.8 1.5 7L12 17.6l-6.3 3.5 1.5-7L2 9.3l7-.8z"]]],
  ["하트", [["path", "M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z"]]],
  ["달", [["path", "M20 15A9 9 0 1 1 9 4a7 7 0 0 0 11 11z"]]],
  ["해", [["circle", 12, 12, 4.5], ["line", "M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1"]]],
  ["구름", [["path", "M7 19a5 5 0 0 1-.6-10A6 6 0 0 1 18 10a4.5 4.5 0 0 1-.5 9z"]]],
  ["나무", [["path", "M12 2 4 15h16z"], ["path", "M10 15h4v7h-4z"]]],
  ["꽃", [["circle", 12, 5.5, 3.6], ["circle", 18.2, 10, 3.6], ["circle", 15.8, 17.2, 3.6], ["circle", 8.2, 17.2, 3.6], ["circle", 5.8, 10, 3.6], ["circle", 12, 12, 2.6, "hl"]]],
  ["물고기", [["path", "M2 12c3-5 9-7 14-4l5-3v14l-5-3c-5 3-11 1-14-4z"], ["circle", 7.5, 11, 1.3, "hl"]]],
  ["자동차", [["path", "M2.5 16v-4l2.5-5h12l3.5 5v4z"], ["circle", 7, 17, 2.4], ["circle", 17, 17, 2.4], ["path", "M7 8.5h4v3H5.6zM12.5 8.5h4l1.6 3h-5.6z", "hl"]]],
  ["집", [["path", "M12 3 2 12h3v9h5v-6h4v6h5v-9h3z"]]],
  ["우산", [["path", "M12 3a10 10 0 0 0-10 9h20A10 10 0 0 0 12 3z"], ["line", "M12 12v7a2 2 0 0 1-4 0"]]],
];

/** 그림 하나(SVG 요소). i: 0~11 */
export function pictureSvg(i) {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", `ss-pic ss-pic--${i}`);
  for (const [tag, ...a] of PICTURES[i][1]) {
    let el;
    if (tag === "circle") {
      el = document.createElementNS(NS, "circle");
      el.setAttribute("cx", a[0]); el.setAttribute("cy", a[1]); el.setAttribute("r", a[2]);
      if (a[3] === "hl") el.setAttribute("class", "ss-pic__hl");
    } else {
      el = document.createElementNS(NS, "path");
      el.setAttribute("d", a[0]);
      if (tag === "line") el.setAttribute("class", "ss-pic__line");
      if (a[1] === "hl") el.setAttribute("class", "ss-pic__hl");
    }
    svg.append(el);
  }
  return svg;
}
export const pictureName = (i) => PICTURES[i][0];

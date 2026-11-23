# 기상캐스터 스튜디오 활동지(Word, A4). 손으로 적기 좋게 칸을 넉넉하게.
import sys
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ROW_HEIGHT_RULE
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

OUT = sys.argv[1]
FONT = "맑은 고딕"
BLUE = RGBColor(0x00, 0x71, 0xE3)
GRAY = RGBColor(0x6E, 0x6E, 0x73)

doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21), Cm(29.7)
sec.left_margin = sec.right_margin = Cm(1.8)
sec.top_margin = sec.bottom_margin = Cm(1.6)

def set_font(run, size=11, bold=False, color=None):
    run.font.name = FONT
    run._element.rPr.rFonts.set(qn("w:eastAsia"), FONT)
    run.font.size = Pt(size)
    run.font.bold = bold
    if color is not None:
        run.font.color.rgb = color

st = doc.styles["Normal"]
st.font.name = FONT
st.element.rPr.rFonts.set(qn("w:eastAsia"), FONT)
st.font.size = Pt(11)

def para(text="", size=11, bold=False, color=None, align=None, space_after=4):
    p = doc.add_paragraph()
    if text:
        set_font(p.add_run(text), size, bold, color)
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.space_before = Pt(0)
    if align:
        p.alignment = align
    return p

def heading(text, new_page=False):
    if new_page:
        doc.add_page_break()
    p = para(text, 15, True, BLUE, space_after=4)
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.keep_with_next = True
    return p

def shade(cell, hex_color):
    tcPr = cell._element.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear"); shd.set(qn("w:color"), "auto"); shd.set(qn("w:fill"), hex_color)
    tcPr.append(shd)

def cell_text(cell, text, size=10.5, bold=False, color=None):
    cell.text = ""
    p = cell.paragraphs[0]
    p.paragraph_format.space_after = Pt(0)
    if text:
        set_font(p.add_run(text), size, bold, color)

def table(headers, rows, widths, height=Cm(1.0), head_fill="DCEBFB", ex_col=None):
    t = doc.add_table(rows=1, cols=len(headers))
    t.style = "Table Grid"
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    for i, h in enumerate(headers):
        c = t.rows[0].cells[i]
        cell_text(c, h, 10.5, True)
        shade(c, head_fill)
    for r in rows:
        row = t.add_row()
        row.height = height
        row.height_rule = WD_ROW_HEIGHT_RULE.AT_LEAST
        for i, v in enumerate(r):
            cell_text(row.cells[i], v, 10 if i == ex_col else 10.5, i == 0, GRAY if i == ex_col else None)
    # 열 너비 고정(Word·한글·LibreOffice 모두 같게)
    t.autofit = False
    grid = t._tbl.tblGrid
    for i, gc in enumerate(grid.findall(qn("w:gridCol"))):
        gc.set(qn("w:w"), str(int(widths[i].twips)))
    for row in t.rows:
        for i, w in enumerate(widths):
            row.cells[i].width = w
    # 머리 줄이 다음 쪽에서도 반복되게
    trPr = t.rows[0]._tr.get_or_add_trPr()
    th = OxmlElement("w:tblHeader"); th.set(qn("w:val"), "true"); trPr.append(th)
    doc.add_paragraph().paragraph_format.space_after = Pt(2)
    return t

# 제목
para("기상캐스터 스튜디오 활동지", 20, True, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=2)
para("날씨를 조사하고, 장면별 대사를 써서 일기 예보 영상을 찍어요.", 11, False, GRAY, WD_ALIGN_PARAGRAPH.CENTER, 6)
table(["학년·반", "모둠", "이름"], [["      학년      반", "", ""]], [Cm(5), Cm(4), Cm(8.4)], Cm(1.0))

# 1
heading("1. 우리 모둠 방송 준비")
para("앱 1번 '방송 준비'와 3번 '시민 인터뷰'에 넣을 이름을 먼저 정해요. 장면마다 역할을 바꿔도 좋아요.", 10.5, color=GRAY)
table(["정할 것", "우리 모둠"], [
    ["모둠 이름", ""],
    ["방송 이름 (12자 이내, 예: 튼튼 뉴스)", ""],
    ["뉴스룸 색 (블루 · 나이트 · 퍼플 · 레드 · 그린)", ""],
], [Cm(7.4), Cm(10)], Cm(1.3))
table(["역할", "하는 일", "장면 1 스튜디오", "장면 2 날씨 정보", "장면 3 시민 인터뷰"], [
    ["기상캐스터", "날씨를 알려 줘요", "", "", "(나오지 않음)"],
    ["기자", "시민에게 질문해요", "(나오지 않음)", "(나오지 않음)", ""],
    ["시민", "기자 질문에 답해요", "(나오지 않음)", "(나오지 않음)", ""],
    ["카메라 담당", "태블릿 뒤 카메라로 찍어요", "", "", ""],
    ["원고 담당", "대사 종이를 카메라 옆에 들어 줘요", "", "", ""],
], [Cm(2.6), Cm(4.4), Cm(3.5), Cm(3.5), Cm(3.4)], Cm(1.4))

# 2
heading("2. 날씨 조사표", True)
para("조사한 내용을 아래 표에 적은 뒤, 앱 2번 '날씨 자료'에 위에서부터 차례대로 입력해요. 적은 내용은 장면 2 날씨 정보 화면에 그대로 나와요.", 10.5, color=GRAY)
table(["항목", "조사한 내용", "쓰는 방법"], [
    ["지역", "", "12자 이내 (예: 서울)"],
    ["날짜", "      월      일", "예보하는 날"],
    ["오늘 날씨", "", "아래 13가지 중 하나"],
    ["최저 기온 (℃)", "", "숫자만 (예: -2)"],
    ["최고 기온 (℃)", "", "숫자만 (예: 8)"],
    ["비 올 확률 (%)", "", "0~100"],
    ["습도 (%)", "", "0~100"],
    ["미세먼지", "좋음 · 보통 · 나쁨 · 매우 나쁨", "하나에 ○"],
    ["바람", "약함 · 보통 · 강함", "하나에 ○"],
    ["내일 날씨", "", "아래 13가지 중 하나"],
    ["내일 최저 기온 (℃)", "", "숫자만"],
    ["내일 최고 기온 (℃)", "", "숫자만"],
    ["생활 정보 한마디", "", "40자 이내 (예: 우산을 챙기세요)"],
    ["조사한 곳", "", "기상청 날씨누리, 뉴스, 날씨 앱 등"],
], [Cm(4.2), Cm(8.2), Cm(5)], Cm(1.35), ex_col=2)
p = para("", 10.5)
set_font(p.add_run("날씨 13가지: "), 10.5, True)
set_font(p.add_run("맑음 · 구름 조금 · 흐림 · 비 · 폭우 · 천둥번개 · 눈 · 안개 · 미세먼지 · 강풍 · 폭염 · 한파 · 비 갠 뒤"), 10.5)

def caption_box():
    table(["자막 (화면 아래 한 줄, 40자 이내)"], [[""]], [Cm(17.4)], Cm(1.1))

# 3
heading("3. 장면 1 스튜디오 대사", True)
para("기상캐스터가 뉴스룸 데스크에서 인사하고 오늘 날씨를 한 줄로 소개해요. 30초 안팎이 좋아요.", 10.5, color=GRAY)
table(["순서", "대사 (기상캐스터)", "예시"], [
    ["인사", "", "안녕하세요, 튼튼 뉴스 기상캐스터 김민준입니다."],
    ["오늘 날씨 한 줄", "", "오늘 서울은 하루 종일 비가 내리겠습니다."],
    ["다음 장면 연결", "", "자세한 날씨를 알아보겠습니다."],
], [Cm(2.8), Cm(9.6), Cm(5)], Cm(1.9), ex_col=2)
caption_box()

# 4
heading("4. 장면 2 날씨 정보 대사")
para("기상캐스터가 왼쪽 날씨 표를 가리키며 자세히 알려 줘요. 날씨 조사표의 숫자를 그대로 넣어요. 1분 안팎이 좋아요.", 10.5, color=GRAY)
table(["순서", "대사 (기상캐스터)", "예시"], [
    ["오늘 날씨·기온", "", "오늘은 비가 오고, 아침 최저 기온 3도, 낮 최고 기온 11도입니다."],
    ["비 올 확률·습도", "", "비 올 확률은 70%, 습도는 80%로 높겠습니다."],
    ["미세먼지·바람", "", "미세먼지는 나쁨, 바람은 약하게 불겠습니다."],
    ["내일 날씨", "", "내일은 눈이 오고 더 추워지겠습니다."],
    ["생활 정보", "", "외출할 때는 우산을 꼭 챙기세요."],
    ["마무리·다음 장면", "", "거리에 나간 기자를 연결하겠습니다."],
], [Cm(2.8), Cm(9.6), Cm(5)], Cm(1.65), ex_col=2)
caption_box()

# 5
heading("5. 장면 3 시민 인터뷰 대사", True)
para("기자가 거리에서 시민에게 날씨를 물어봐요. 두 사람이 나란히 서야 하니 태블릿을 가로로 들고 찍어요.", 10.5, color=GRAY)
table(["정할 것", "우리 모둠"], [
    ["인터뷰 (넣기 · 빼기)", ""],
    ["거리 배경 (오늘 날씨대로 · 13가지 날씨 중 하나 · 내 사진)", ""],
    ["내 사진이면 사진 위 날씨 효과 (없음 · 비 · 눈 등)", ""],
], [Cm(8.4), Cm(9)], Cm(1.0))
table(["순서", "누가", "대사", "예시"], [
    ["1", "기자", "", "네, 저는 지금 거리에 나와 있습니다. 시민 한 분께 여쭤보겠습니다."],
    ["2", "기자", "", "오늘 날씨 어떻게 느끼세요?"],
    ["3", "시민", "", "비가 많이 와서 우산을 챙겨 나왔어요."],
    ["4", "기자", "", "날씨 때문에 준비한 것이 있나요?"],
    ["5", "시민", "", "장화를 신고 따뜻한 옷을 입었어요."],
    ["6", "기자", "", "지금까지 거리에서 전해 드렸습니다."],
], [Cm(1.2), Cm(1.6), Cm(9.6), Cm(5)], Cm(1.8), ex_col=3)
caption_box()

# 6
heading("6. 촬영 전 확인")
for item in [
    "날씨 조사표를 다 채웠고, 앱 2번 '날씨 자료'에 입력했어요",
    "장면 1·2·3 대사를 종이에 크게 적었어요",
    "역할(기상캐스터·기자·시민·카메라·원고)을 나눴어요",
    "태블릿에서 카메라·마이크를 '허용'했어요",
    "뒤 카메라를 고르고, 머리 위에 여유가 있게 화면을 맞췄어요",
    "장면 3은 태블릿을 가로로 들고 찍어요",
    "다 찍은 뒤 '영상 합치기' → '태블릿에 저장' → 패들렛에 올려요",
]:
    p = para("", 11, space_after=3)
    set_font(p.add_run("☐  "), 13)
    set_font(p.add_run(item), 11)

doc.core_properties.title = "기상캐스터 스튜디오 활동지"
doc.save(OUT)
print("saved", OUT)

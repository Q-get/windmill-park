# -*- coding: utf-8 -*-
"""风车乐园·项目书 —— 排版助手

一套很小的排版 DSL：颜色取自原型的设计变量（纸 / 石 / 光），
字体全部落在 Windows 自带字体上（宋体 / 微软雅黑），不依赖外网字体。
"""
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT, WD_TAB_LEADER
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

# ---- 设计变量（取自 assets/css/style.css） -------------------------------
PAPER   = "F7F3EA"
PAPER2  = "F1EBDE"
PAPER3  = "EAE3D3"
CARD    = "FFFDF8"
INK     = "1E2A24"
INK2    = "38473D"
MUTED   = "79857A"
MUTED2  = "98A096"
LINE    = "E1DACA"
MOSS    = "41604D"
MOSSD   = "2A4034"
MOSSS   = "DDE6DC"
GOLD    = "AE8752"
GOLDS   = "D9BE92"
GOLDW   = "F0E5CF"
BLUSH   = "C69B97"
WHITE   = "FFFFFF"

SERIF, SERIF_EA = "SimSun", "宋体"
SANS,  SANS_EA  = "Microsoft YaHei", "微软雅黑"
MONO,  MONO_EA  = "Courier New", "微软雅黑"

CONTENT_W = 15.9  # 版心宽度 cm


# ---- 底层工具 -----------------------------------------------------------
def _insert_spacing(rPr, pts):
    sp = OxmlElement("w:spacing")
    sp.set(qn("w:val"), str(int(round(pts * 20))))
    sz = rPr.find(qn("w:sz"))
    if sz is not None:
        sz.addprevious(sp)
    else:
        rPr.append(sp)


def set_font(run, size=10.5, bold=False, color=INK, latin=SANS, ea=SANS_EA,
             italic=False, spacing=None):
    f = run.font
    f.name = latin
    f.size = Pt(size)
    f.bold = bold
    f.italic = italic
    if color:
        f.color.rgb = RGBColor.from_string(color)
    rPr = run._element.get_or_add_rPr()
    rFonts = rPr.find(qn("w:rFonts"))
    if rFonts is None:
        rFonts = OxmlElement("w:rFonts")
        rPr.insert(0, rFonts)
    rFonts.set(qn("w:ascii"), latin)
    rFonts.set(qn("w:hAnsi"), latin)
    rFonts.set(qn("w:eastAsia"), ea)
    rFonts.set(qn("w:cs"), latin)
    if spacing is not None:
        _insert_spacing(rPr, spacing)


def _emit(p, text, size=10.5, color=INK, bold=False, latin=SANS, ea=SANS_EA,
          italic=False):
    """把 **加粗** 标记渲染成多段 run。"""
    pieces = text.split("**")
    for i, piece in enumerate(pieces):
        if not piece:
            continue
        r = p.add_run(piece)
        set_font(r, size, bold or (i % 2 == 1), color, latin, ea, italic)


def para(container, text="", size=10.5, bold=False, color=INK, align=None,
         before=0, after=6, line=1.55, left=None, first=None, right=None,
         keep_next=False, latin=SANS, ea=SANS_EA, italic=False, spacing=None):
    p = container.add_paragraph()
    pf = p.paragraph_format
    pf.space_before = Pt(before)
    pf.space_after = Pt(after)
    pf.line_spacing = line
    if align is not None:
        p.alignment = align
    if left is not None:
        pf.left_indent = Cm(left)
    if first is not None:
        pf.first_line_indent = Cm(first)
    if right is not None:
        pf.right_indent = Cm(right)
    pf.keep_with_next = keep_next
    pf.widow_control = True
    if text:
        if spacing is not None or latin == SERIF:
            r = p.add_run(text)
            set_font(r, size, bold, color, latin, ea, italic, spacing)
        else:
            _emit(p, text, size, color, bold, latin, ea, italic)
    return p


def spacer(doc, pts=8):
    p = doc.add_paragraph()
    pf = p.paragraph_format
    pf.space_before = Pt(0)
    pf.space_after = Pt(0)
    pf.line_spacing = Pt(pts)
    r = p.add_run("")
    set_font(r, 2, False, INK)
    return p


def _bottom_border(p, color=GOLDS, sz=8, space=4):
    pPr = p._p.get_or_add_pPr()
    pBdr = pPr.find(qn("w:pBdr"))
    if pBdr is None:
        pBdr = OxmlElement("w:pBdr")
        pPr.append(pBdr)
    b = OxmlElement("w:bottom")
    b.set(qn("w:val"), "single")
    b.set(qn("w:sz"), str(sz))
    b.set(qn("w:space"), str(space))
    b.set(qn("w:color"), color)
    pBdr.append(b)


def _left_border(p, color=GOLD, sz=18, space=8):
    pPr = p._p.get_or_add_pPr()
    pBdr = pPr.find(qn("w:pBdr"))
    if pBdr is None:
        pBdr = OxmlElement("w:pBdr")
        pPr.append(pBdr)
    b = OxmlElement("w:left")
    b.set(qn("w:val"), "single")
    b.set(qn("w:sz"), str(sz))
    b.set(qn("w:space"), str(space))
    b.set(qn("w:color"), color)
    pBdr.append(b)


# ---- 标题 ---------------------------------------------------------------
def h1(doc, num, title, first=False):
    p = doc.add_paragraph()
    pf = p.paragraph_format
    pf.page_break_before = not first
    pf.space_before = Pt(0)
    pf.space_after = Pt(3)
    pf.line_spacing = 1.15
    pf.keep_with_next = True
    r = p.add_run(num)
    set_font(r, 19, True, GOLDS, SERIF, SERIF_EA)
    r2 = p.add_run("   " + title)
    set_font(r2, 19, True, MOSSD, SERIF, SERIF_EA)
    _bottom_border(p, GOLD, 8, 6)
    spacer(doc, 10)
    return p


def h2(doc, num, title):
    p = para(doc, "", before=13, after=6, line=1.25, keep_next=True)
    r = p.add_run(num)
    set_font(r, 12, True, GOLD, SERIF, SERIF_EA)
    r2 = p.add_run("  " + title)
    set_font(r2, 12, True, INK, SERIF, SERIF_EA)
    return p


def h3(doc, title):
    p = para(doc, "", before=10, after=3, line=1.3, keep_next=True)
    r = p.add_run(title)
    set_font(r, 10.5, True, MOSS, SANS, SANS_EA)
    return p


def kicker(doc, text, color=GOLD):
    p = para(doc, "", after=4, line=1.2, keep_next=True)
    r = p.add_run(text)
    set_font(r, 8, True, color, SANS, SANS_EA, spacing=1.6)
    return p


# ---- 文本块 -------------------------------------------------------------
def body(doc, text, after=6, before=0):
    return para(doc, text, size=10.5, after=after, before=before, line=1.6)


def lead(doc, text):
    p = para(doc, text, size=11.5, color=INK2, after=10, line=1.6)
    return p


def bullets(doc, items, size=10.5, after=3.5, left=0.6):
    out = []
    for it in items:
        over = {}
        if isinstance(it, tuple):
            it, over = it
        p = para(doc, "", size=size, after=after, line=1.5, left=left, first=-left)
        r = p.add_run("·")
        set_font(r, size, True, GOLDS, SANS, SANS_EA)
        r2 = p.add_run("   ")
        set_font(r2, size, False, INK)
        _emit(p, it, over.get("size", size), over.get("color", INK2),
              over.get("bold", False))
        out.append(p)
    return out


def steps(doc, items, size=10.5, after=4, left=0.95):
    for i, it in enumerate(items, 1):
        p = para(doc, "", size=size, after=after, line=1.5, left=left, first=-left)
        r = p.add_run(f"{i:02d}")
        set_font(r, size - 0.5, True, GOLD, SERIF, SERIF_EA)
        r2 = p.add_run("   ")
        set_font(r2, size, False, INK)
        _emit(p, it, size, INK2)


def quote(doc, text, source=None):
    p = para(doc, "", before=6, after=6, line=1.55, left=0.9)
    _left_border(p, GOLDS, 14, 10)
    _emit(p, text, 11, INK, latin=SERIF, ea=SERIF_EA)
    if source:
        p2 = para(doc, source, size=8.5, color=MUTED, before=2, after=8, left=0.9)
    return p


def note(doc, text):
    p = para(doc, text, size=8, color=MUTED, before=2, after=10, line=1.4)
    return p


def source_line(doc, text):
    p = para(doc, text, size=7.8, color=MUTED2, before=1, after=8, line=1.35)
    return p


# ---- 表格 ---------------------------------------------------------------
def _shade(cell, color):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), color)
    tcPr.append(shd)


def _cell_margins(table, top=70, bottom=70, left=110, right=110):
    tblPr = table._tbl.tblPr
    mar = OxmlElement("w:tblCellMar")
    for tag, val in (("top", top), ("left", left), ("bottom", bottom), ("right", right)):
        el = OxmlElement(f"w:{tag}")
        el.set(qn("w:w"), str(val))
        el.set(qn("w:type"), "dxa")
        mar.append(el)
    tblPr.append(mar)


def _borders(table, color=LINE, sz=4, inside=True):
    tblPr = table._tbl.tblPr
    b = OxmlElement("w:tblBorders")
    tags = ["top", "left", "bottom", "right"]
    if inside:
        tags += ["insideH", "insideV"]
    for tag in tags:
        el = OxmlElement(f"w:{tag}")
        el.set(qn("w:val"), "single")
        el.set(qn("w:sz"), str(sz))
        el.set(qn("w:space"), "0")
        el.set(qn("w:color"), color)
        b.append(el)
    tblPr.append(b)


def _cell_border(cell, **kwargs):
    tcPr = cell._tc.get_or_add_tcPr()
    b = OxmlElement("w:tcBorders")
    for tag, (val, sz, color) in kwargs.items():
        el = OxmlElement(f"w:{tag}")
        el.set(qn("w:val"), val)
        el.set(qn("w:sz"), str(sz))
        el.set(qn("w:space"), "0")
        el.set(qn("w:color"), color)
        b.append(el)
    tcPr.append(b)


def _fixed_layout(table, widths):
    tblPr = table._tbl.tblPr
    layout = OxmlElement("w:tblLayout")
    layout.set(qn("w:type"), "fixed")
    tblPr.append(layout)
    total = int(sum(widths) * 567)
    tblW = tblPr.find(qn("w:tblW"))
    if tblW is None:
        tblW = OxmlElement("w:tblW")
        tblPr.append(tblW)
    tblW.set(qn("w:w"), str(total))
    tblW.set(qn("w:type"), "dxa")
    grid = table._tbl.find(qn("w:tblGrid"))
    if grid is not None:
        for gc, w in zip(grid.findall(qn("w:gridCol")), widths):
            gc.set(qn("w:w"), str(int(round(w * 567))))


def _write_cell(cell, text, size, bold=False, color=INK, align=None,
                latin=SANS, ea=SANS_EA):
    cell.text = ""
    lines = str(text).split("\n")
    for i, line in enumerate(lines):
        p = cell.paragraphs[0] if i == 0 else cell.add_paragraph()
        pf = p.paragraph_format
        pf.space_before = Pt(1.5)
        pf.space_after = Pt(1.5)
        pf.line_spacing = 1.35
        pf.first_line_indent = Cm(0)
        if align is not None:
            p.alignment = align
        if line:
            _emit(p, line, size, color, bold, latin, ea)


def table(doc, headers, rows, widths, font=8.8, aligns=None, header_fill=MOSSD,
          header_color=WHITE, zebra=True, first_bold=False, space_after=12,
          caption=None, source=None, header_font=None):
    if caption:
        kicker(doc, caption)
    ncol = len(headers)
    aligns = aligns or ["l"] * ncol
    amap = {"l": WD_ALIGN_PARAGRAPH.LEFT, "c": WD_ALIGN_PARAGRAPH.CENTER,
            "r": WD_ALIGN_PARAGRAPH.RIGHT}
    t = doc.add_table(rows=1 + len(rows), cols=ncol)
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    _fixed_layout(t, widths)
    _borders(t, LINE, 4)
    _cell_margins(t)

    # 表头
    hdr = t.rows[0]
    trPr = hdr._tr.get_or_add_trPr()
    tblHeader = OxmlElement("w:tblHeader")
    trPr.append(tblHeader)
    cant = OxmlElement("w:cantSplit")
    trPr.append(cant)
    for i, h in enumerate(headers):
        c = hdr.cells[i]
        _shade(c, header_fill)
        _write_cell(c, h, header_font or font, True, header_color, amap[aligns[i]])
        c.vertical_alignment = 1

    for r_i, row in enumerate(rows):
        tr = t.rows[r_i + 1]
        cant = OxmlElement("w:cantSplit")
        tr._tr.get_or_add_trPr().append(cant)
        for c_i, val in enumerate(row):
            c = tr.cells[c_i]
            if zebra and r_i % 2 == 1:
                _shade(c, PAPER)
            bold = first_bold and c_i == 0
            color = INK if c_i == 0 else INK2
            _write_cell(c, val, font, bold, color, amap[aligns[c_i]])
            c.vertical_alignment = 1

    for row in t.rows:
        for i, w in enumerate(widths):
            row.cells[i].width = Cm(w)

    if source:
        source_line(doc, source)
    else:
        spacer(doc, space_after)
    return t


def callout(doc, label, text, fill=PAPER2, label_color=GOLD, space=12):
    t = doc.add_table(rows=1, cols=1)
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    _fixed_layout(t, [CONTENT_W])
    _borders(t, fill, 4, inside=False)
    _cell_margins(t, 150, 150, 260, 220)
    c = t.rows[0].cells[0]
    c.width = Cm(CONTENT_W)
    _shade(c, fill)
    _cell_border(c, left=("single", 18, GOLDS), top=("single", 4, fill),
                 bottom=("single", 4, fill), right=("single", 4, fill))
    c.text = ""
    p = c.paragraphs[0]
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(3)
    if label:
        r = p.add_run(label)
        set_font(r, 7.8, True, label_color, SANS, SANS_EA, spacing=1.4)
    p2 = c.add_paragraph()
    p2.paragraph_format.space_before = Pt(0)
    p2.paragraph_format.space_after = Pt(0)
    p2.paragraph_format.line_spacing = 1.5
    _emit(p2, text, 10, INK2)
    spacer(doc, space)
    return t


def code_block(doc, lines, fill=PAPER2):
    t = doc.add_table(rows=1, cols=1)
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    _fixed_layout(t, [CONTENT_W])
    _borders(t, LINE, 4, inside=False)
    _cell_margins(t, 140, 140, 240, 200)
    c = t.rows[0].cells[0]
    c.width = Cm(CONTENT_W)
    _shade(c, fill)
    c.text = ""
    for i, line in enumerate(lines):
        p = c.paragraphs[0] if i == 0 else c.add_paragraph()
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.line_spacing = 1.4
        r = p.add_run(line)
        set_font(r, 9, False, MOSS, MONO, MONO_EA)
    spacer(doc, 12)
    return t


# ---- 图 -----------------------------------------------------------------
def _frame(p, color=LINE, sz=4):
    pPr = p._p.get_or_add_pPr()
    pBdr = OxmlElement("w:pBdr")
    for tag in ("top", "left", "bottom", "right"):
        el = OxmlElement(f"w:{tag}")
        el.set(qn("w:val"), "single")
        el.set(qn("w:sz"), str(sz))
        el.set(qn("w:space"), "6")
        el.set(qn("w:color"), color)
        pBdr.append(el)
    pPr.append(pBdr)


def figure(doc, path, caption, width=15.6, source=None):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    pf = p.paragraph_format
    pf.space_before = Pt(4)
    pf.space_after = Pt(3)
    pf.keep_with_next = True
    r = p.add_run()
    r.add_picture(path, width=Cm(width))
    _frame(p)
    cp = para(doc, caption, size=8.2, color=MUTED, before=2, after=2,
              align=WD_ALIGN_PARAGRAPH.CENTER, line=1.35, keep_next=bool(source))
    if source:
        source_line(doc, source)
        source_line(doc, "").paragraph_format.space_after = Pt(6)
    else:
        spacer(doc, 12)
    return p


def figure_row(doc, items, caption, width=CONTENT_W, pad=0.35):
    """两张图并排：items = [(path, width_cm), ...]"""
    n = len(items)
    t = doc.add_table(rows=1, cols=n)
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    _borders(t, WHITE, 0, inside=False)
    _cell_margins(t, 0, 0, 60, 60)
    total = sum(w for _, w in items) + pad * (n - 1)
    widths = [w + pad * (n - 1) / n for _, w in items]
    _fixed_layout(t, widths)
    for i, (path, w) in enumerate(items):
        c = t.rows[0].cells[i]
        c.width = Cm(widths[i])
        c.text = ""
        p = c.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        p.add_run().add_picture(path, width=Cm(w))
        c.vertical_alignment = 1
    para(doc, caption, size=8.2, color=MUTED, before=4, after=10,
         align=WD_ALIGN_PARAGRAPH.CENTER, line=1.35)
    return t


# ---- 页面与文档 ---------------------------------------------------------
def new_doc():
    doc = Document()
    sec = doc.sections[0]
    sec.page_width = Cm(21.0)
    sec.page_height = Cm(29.7)
    sec.left_margin = Cm(2.55)
    sec.right_margin = Cm(2.55)
    sec.top_margin = Cm(2.3)
    sec.bottom_margin = Cm(2.15)
    sec.header_distance = Cm(1.25)
    sec.footer_distance = Cm(1.2)
    sec.different_first_page_header_footer = True

    normal = doc.styles["Normal"]
    normal.font.name = SANS
    normal.font.size = Pt(10.5)
    normal.element.rPr.rFonts.set(qn("w:eastAsia"), SANS_EA)
    normal.paragraph_format.space_before = Pt(0)
    normal.paragraph_format.space_after = Pt(0)
    normal.paragraph_format.line_spacing = 1.55

    # 中日韩断行与标点
    settings = doc.settings.element
    return doc


def add_header_footer(doc, header_text="风车乐园 · 项目书　　V1.0 / 2026.11"):
    sec = doc.sections[0]
    hp = sec.header.paragraphs[0]
    hp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    hp.paragraph_format.space_after = Pt(0)
    hp.paragraph_format.line_spacing = 1.0
    r = hp.add_run(header_text)
    set_font(r, 7.8, False, MUTED, SANS, SANS_EA)
    _bottom_border(hp, LINE, 4, 4)

    fp = sec.footer.paragraphs[0]
    fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    fp.paragraph_format.space_before = Pt(0)
    fp.paragraph_format.space_after = Pt(0)
    r = fp.add_run("—  ")
    set_font(r, 8, False, MUTED2, SANS, SANS_EA)
    r = fp.add_run()
    set_font(r, 8, True, MOSS, SANS, SANS_EA)
    fld = OxmlElement("w:fldSimple")
    fld.set(qn("w:instr"), " PAGE ")
    inner = OxmlElement("w:r")
    rPr = OxmlElement("w:rPr")
    sz = OxmlElement("w:sz")
    sz.set(qn("w:val"), "16")
    rPr.append(sz)
    inner.append(rPr)
    tt = OxmlElement("w:t")
    tt.text = "1"
    inner.append(tt)
    fld.append(inner)
    fp._p.append(fld)
    r = fp.add_run("  —")
    set_font(r, 8, False, MUTED2, SANS, SANS_EA)


def toc_entry(doc, num, title, page, indent=0.0, page_w=CONTENT_W):
    p = doc.add_paragraph()
    pf = p.paragraph_format
    pf.space_before = Pt(0)
    pf.space_after = Pt(7.5)
    pf.line_spacing = 1.2
    pf.left_indent = Cm(indent)
    pf.tab_stops.add_tab_stop(Cm(page_w), WD_TAB_ALIGNMENT.RIGHT, WD_TAB_LEADER.DOTS)
    r = p.add_run(num)
    set_font(r, 9.5, True, GOLD, SERIF, SERIF_EA)
    r = p.add_run("   " + title + "\t")
    set_font(r, 10.5, False, INK, SANS, SANS_EA)
    r = p.add_run(str(page))
    set_font(r, 9.5, True, MOSS, SERIF, SERIF_EA)
    return p

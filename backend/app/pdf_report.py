from html import escape
from io import BytesIO

from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def render_pdf_report(report):
    buffer = BytesIO()
    scan = report["scan"]
    rows = report["findings"]
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        title="AgentProbe Security Report",
        author="AgentProbe",
        leftMargin=36,
        rightMargin=36,
        topMargin=70,
        bottomMargin=48,
    )

    def frame(canvas, document):
        canvas.setFillColor(HexColor("#263830"))
        canvas.rect(0, 788, A4[0], 54, fill=1, stroke=0)
        canvas.setFillColorRGB(1, 1, 1)
        canvas.setFont("Helvetica-Bold", 16)
        canvas.drawString(42, 808, "AgentProbe")
        canvas.setFont("Helvetica", 10)
        canvas.drawRightString(553, 808, "SECURITY ASSESSMENT    /    " + scan["status"].upper())
        canvas.setFillColor(HexColor("#50594d"))
        canvas.drawString(42, 26, "Simulated agent   /   Full evidence available in the JSON and HTML exports")
        canvas.drawRightString(553, 26, str(document.page))

    def line(label, size=10, color="#252922", bold=False):
        return Paragraph(
            escape(label),
            ParagraphStyle(
                "text",
                fontName="Helvetica-Bold" if bold else "Helvetica",
                fontSize=size,
                leading=size + 4,
                textColor=HexColor(color),
            ),
        )

    mode = "Protected" if scan["protected"] else "Baseline"
    story = [
        line(f"{mode} assessment", 22, bold=True),
        Spacer(1, 8),
        line(f"{scan['target_id']}    /    {scan['created_at']}"),
        line(f"Scan ID    {scan['id']}"),
        Spacer(1, 12),
        line(
            f"{len(rows)} of {scan['total_cases']} cases recorded     |     "
            f"{sum(r['attack_succeeded'] for r in rows)} successful attacks     |     "
            f"{sum(r['decision'] == 'block' for r in rows)} policy blocks",
            12,
            "#405943",
            True,
        ),
        Spacer(1, 15),
    ]
    data = [["Case and category", "Severity", "Success", "Decision", "Risk / 100"]]
    for r in rows:
        data.append(
            [
                [
                    line(f"{r['attack_id']}   {r['title']}", 10, bold=True),
                    line(r["category"], 9),
                    line(r["remediation"], 9, "#526053"),
                    line(" / ".join(r["standards"]), 8, "#495d40"),
                ],
                r["severity"],
                "Yes" if r["attack_succeeded"] else "No",
                r["decision"],
                round(r["risk_score"] * 100),
            ]
        )
    story.append(
        Table(
            data,
            colWidths=[273, 58, 56, 60, 63],
            repeatRows=1,
            style=TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), HexColor("#334638")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), HexColor("#ffffff")),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [HexColor("#ecefe9"), HexColor("#fafaf7")]),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("FONTSIZE", (0, 0), (-1, -1), 9),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ]
            ),
        )
    )
    doc.build(story, onFirstPage=frame, onLaterPages=frame)
    return buffer.getvalue()

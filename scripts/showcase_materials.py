"""Short study PDFs for the published courses in the local seed."""

from io import BytesIO
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


# Each review has a concept summary, a practice question, and a worked answer.
REVIEWS = {
    "fisica-quantica": (
        "Guia de revisão: luz e efeito fotoelétrico",
        "A energia de um fóton é proporcional à sua frequência. No efeito fotoelétrico, o fóton precisa ter energia suficiente para liberar um elétron do metal. O excedente pode se tornar energia cinética do elétron.",
        "Uma luz de frequência abaixo do limiar incide sobre um metal. O que acontece se apenas a intensidade da luz aumentar?",
        "No efeito fotoelétrico de um fóton, não há emissão. A intensidade maior aumenta o número de fótons incidentes, mas cada fóton continua abaixo da energia necessária para liberar um elétron.",
    ),
    "fisica-enem-mecanica": (
        "Guia de revisão: movimento e força",
        "A velocidade indica como a posição varia no tempo. A aceleração indica como a velocidade varia. A força resultante determina a aceleração de um corpo, não o sentido de sua velocidade.",
        "Um carro se move em linha reta a 20 m/s e freia até parar em 5 s, com aceleração constante. Qual é sua aceleração média?",
        "Tomando o sentido inicial do movimento como positivo, a aceleração é (0 - 20) / 5 = -4 m/s². O sinal indica que a aceleração se opõe ao movimento.",
    ),
    "biologia-celular": (
        "Guia de revisão: organelas e secreção celular",
        "Ribossomos produzem proteínas. Muitas proteínas destinadas à secreção passam pelo retículo endoplasmático rugoso, seguem para o complexo golgiense e chegam à membrana em vesículas.",
        "Uma célula precisa secretar uma enzima recém-produzida. Qual é o papel do complexo golgiense nesse trajeto?",
        "O complexo golgiense modifica e direciona a proteína. Vesículas a transportam até a membrana plasmática, onde podem liberar seu conteúdo por exocitose.",
    ),
    "estatistica-essencial": (
        "Guia de revisão: média e mediana",
        "A média usa todos os valores, por isso é sensível a extremos. A mediana é o valor central de uma lista ordenada ou, se houver dois valores centrais, a média desses dois.",
        "Os tempos de espera foram 4, 5, 6, 7 e 28 minutos. Calcule a média e a mediana. Qual medida é menos afetada pela espera de 28 minutos?",
        "A média é 50 / 5 = 10 minutos. A mediana é 6 minutos, o terceiro valor ordenado. A mediana é menos afetada pelo valor extremo.",
    ),
    "redacao-nota-mil": (
        "Guia de revisão: tese e argumentação",
        "A tese responde ao recorte do tema e orienta os argumentos. Em cada parágrafo de desenvolvimento, apresente uma ideia central e explique como a evidência escolhida sustenta a tese.",
        "No tema da mobilidade urbana, reescreva a tese vaga: «O transporte público precisa melhorar». Indique um problema e sua consequência.",
        "Uma resposta possível: «A baixa frequência de ônibus nos bairros periféricos dificulta o acesso dos moradores ao trabalho e à escola». O recorte indica uma causa específica e uma consequência a desenvolver.",
    ),
    "quimica-organica": (
        "Guia de revisão: funções oxigenadas",
        "Para identificar uma função orgânica, observe como os átomos estão ligados. Um álcool tem hidroxila ligada a carbono saturado. Um ácido carboxílico tem o grupo carboxila, que reúne carbonila e hidroxila no mesmo carbono.",
        "Classifique o etanol (CH3-CH2-OH) e o ácido etanoico (CH3-C(=O)-OH). Por que a presença de OH não basta para classificar os dois como álcoois?",
        "O etanol é um álcool. O ácido etanoico é um ácido carboxílico: seu OH faz parte da carboxila e está ligado ao carbono da carbonila.",
    ),
    "historia-brasil": (
        "Guia de revisão: açúcar e mineração no Brasil colonial",
        "A produção açucareira de exportação se concentrou em áreas litorâneas, com grandes propriedades e trabalho escravizado. No século XVIII, a mineração estimulou a ocupação do interior e o crescimento de vilas.",
        "Que mudança territorial a expansão mineradora ajuda a explicar? Ela significou o fim da produção açucareira?",
        "A mineração ampliou a ocupação do interior e fortaleceu caminhos comerciais entre as vilas e o litoral. A produção açucareira continuou; as duas atividades coexistiram.",
    ),
}

EXERCISES = {
    "fisica-quantica": (
        "Exercícios comentados: fótons e frequência de corte",
        "Revise a energia do fóton e o papel da frequência de corte antes de responder.",
        "1. Dois feixes têm a mesma frequência e intensidades diferentes. Qual tem fótons mais energéticos?",
        "1. Os fótons têm a mesma energia nos dois feixes, porque a frequência é a mesma.",
        "2. Um fóton de 5 eV incide sobre um metal cuja função trabalho é 2 eV. Qual é a energia cinética máxima do elétron emitido?",
        "2. É 3 eV. Dos 5 eV do fóton, 2 eV são necessários para liberar o elétron.",
    ),
    "fisica-enem-mecanica": (
        "Exercícios comentados: força resultante e energia cinética",
        "Escolha um sentido positivo e mantenha as grandezas no Sistema Internacional antes de calcular.",
        "1. Um bloco de 3 kg sofre forças horizontais de 12 N para a direita e 3 N para a esquerda. Qual é sua aceleração?",
        "1. A força resultante é 9 N para a direita. Pela segunda lei de Newton, a aceleração é 9 / 3 = 3 m/s² para a direita.",
        "2. Um corpo de 2 kg aumenta a velocidade de 3 m/s para 6 m/s. Qual é o aumento da energia cinética?",
        "2. A energia cinética aumenta de 9 J para 36 J, ou seja, 27 J. Ao dobrar a velocidade, a energia cinética quadruplica.",
    ),
}


def materials_for(course_key):
    review = REVIEWS.get(course_key)
    if review:
        title, summary, question, answer = review
        yield title, "public", (("Resumo", summary), ("Pratique", question), ("Resposta comentada", answer))

    exercises = EXERCISES.get(course_key)
    if exercises:
        title, intro, first, first_answer, second, second_answer = exercises
        yield title, "enrolled", (
            ("Antes de começar", intro),
            ("Questões", first),
            ("", second),
            ("Gabarito comentado", first_answer),
            ("", second_answer),
        )


# AprovaAí palette (frontend/src/app/globals.css)
INK = colors.HexColor("#0A0A0A")
TEXT = colors.HexColor("#16181A")
MUTED = colors.HexColor("#5D6268")
LINE = colors.HexColor("#E4E4E4")
ACCENT = colors.HexColor("#1F6B3A")
ACCENT_SOFT = colors.HexColor("#E7F1EA")
SURFACE_2 = colors.HexColor("#F4F5F4")

# headings whose text is a task or an answer get a box of their own
BOXED = {"Pratique": SURFACE_2, "Questões": SURFACE_2, "Resposta comentada": ACCENT_SOFT, "Gabarito comentado": ACCENT_SOFT}


def draw_mark(pdf, x, y, size):
    """The AprovaAí mark (an A with a check), from the logo's 32-unit SVG, with (x, y) at its lower left."""
    scale = size / 32
    pdf.saveState()
    pdf.setLineCap(1)
    pdf.setLineJoin(1)
    pdf.setLineWidth(3.4 * scale)
    for color, points in ((INK, ((5, 27), (16, 5), (27, 27))), (ACCENT, ((10.6, 19.4), (14.2, 23), (21.4, 15.4)))):
        pdf.setStrokeColor(color)
        path = pdf.beginPath()
        for index, (px, py) in enumerate(points):
            (path.lineTo if index else path.moveTo)(x + px * scale, y + (32 - py) * scale)
        pdf.drawPath(path, stroke=1, fill=0)
    pdf.restoreState()


def material_pdf(course_title, title, sections):
    output = BytesIO()
    margin = 56
    width, height = A4
    document = SimpleDocTemplate(output, pagesize=A4, title=title, author="AprovaAí",
                                 leftMargin=margin, rightMargin=margin, topMargin=96, bottomMargin=72)

    def page(pdf, doc):
        pdf.saveState()
        draw_mark(pdf, margin, height - 58, 18)
        pdf.setFont("Helvetica-Bold", 12)
        pdf.setFillColor(INK)
        pdf.drawString(margin + 24, height - 53, "Aprova")
        pdf.setFillColor(ACCENT)
        pdf.drawString(margin + 24 + pdf.stringWidth("Aprova", "Helvetica-Bold", 12), height - 53, "Aí")
        pdf.setFont("Helvetica", 9)
        pdf.setFillColor(MUTED)
        pdf.drawRightString(width - margin, height - 52, "Material complementar")
        pdf.setStrokeColor(LINE)
        pdf.setLineWidth(1)
        pdf.line(margin, height - 70, width - margin, height - 70)
        pdf.line(margin, 52, width - margin, 52)
        pdf.drawString(margin, 36, course_title)
        pdf.drawRightString(width - margin, 36, f"Página {doc.page}")
        pdf.restoreState()

    label = ParagraphStyle("label", fontName="Helvetica-Bold", fontSize=8.5, leading=12, textColor=ACCENT, spaceAfter=6)
    heading = ParagraphStyle("heading", fontName="Helvetica-Bold", fontSize=26, leading=30, textColor=INK, spaceAfter=8)
    course = ParagraphStyle("course", fontName="Helvetica", fontSize=12, leading=16, textColor=MUTED)
    section = ParagraphStyle("section", fontName="Helvetica-Bold", fontSize=13, leading=17, textColor=INK, spaceBefore=18, spaceAfter=6)
    body = ParagraphStyle("body", fontName="Helvetica", fontSize=11, leading=17, textColor=TEXT, spaceAfter=6)

    story = [
        Paragraph("MATERIAL COMPLEMENTAR", label),
        Paragraph(escape(title), heading),
        Paragraph(escape(course_title), course),
        Spacer(1, 10),
    ]
    box = None
    for name, text in sections:
        if name:
            box = BOXED.get(name)
            story.append(Paragraph(escape(name), section))
        paragraph = Paragraph(escape(text), body)
        if box is None:
            story.append(paragraph)
            continue
        card = Table([[paragraph]], colWidths=[width - 2 * margin])
        card.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), box),
            ("LEFTPADDING", (0, 0), (-1, -1), 16), ("RIGHTPADDING", (0, 0), (-1, -1), 16),
            ("TOPPADDING", (0, 0), (-1, -1), 12), ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ("LINEBEFORE", (0, 0), (0, -1), 3, ACCENT if box == ACCENT_SOFT else LINE),
        ]))
        story.extend([card, Spacer(1, 8)])
    document.build(story, onFirstPage=page, onLaterPages=page)
    return output.getvalue()

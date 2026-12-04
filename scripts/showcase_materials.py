"""Short study PDFs for the published courses in the local seed."""

from io import BytesIO
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer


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


def material_pdf(course_title, title, sections):
    output = BytesIO()
    document = SimpleDocTemplate(output, pagesize=A4, title=title, author="AprovaAí")
    styles = getSampleStyleSheet()
    styles["Title"].textColor = colors.HexColor("#075A76")
    story = [
        Paragraph("AprovaAí · Material complementar", styles["Heading2"]),
        Paragraph(escape(title), styles["Title"]),
        Paragraph(escape(course_title), styles["Normal"]),
        Spacer(1, 16),
    ]
    for heading, text in sections:
        if heading:
            story.append(Paragraph(escape(heading), styles["Heading2"]))
        story.append(Paragraph(escape(text), styles["BodyText"]))
    document.build(story)
    return output.getvalue()

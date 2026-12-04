# Prompt: redesign da identidade visual e da landing page da AprovaAí

> Cole tudo abaixo da linha no seu assistente de IA (Claude Code, Cursor etc.), aberto na raiz do repositório `labsoft`.

---

Você vai redesenhar a cara do front-end da **AprovaAí**, uma plataforma de cursos online voltada para quem está estudando para o **ENEM e os vestibulares**. O público é principalmente de jovens de 16 a 20 anos, muitos no 3º ano do ensino médio ou em cursinho, e também os pais, que muitas vezes pagam o plano.

O foco principal é:
1. **Nova logo**, mantendo o nome "AprovaAí". Apresente pelo menos 3 opções.
2. **Nova landing page**, a tela inicial de quem ainda não tem conta. Hoje ela é simples demais e pouco atraente.
3. **Uma identidade visual** (cores, tipografia, componentes).
4. **Aplicar a nova identidade e as boas práticas nas áreas logadas** do aluno, do professor e do admin, revendo inclusive o modelo de navegação (a barra lateral atual com ícones).

Trabalhe em etapas e me mostre o resultado de cada uma antes de seguir para a próxima.

## Etapa 0: entenda o projeto antes de mexer

- O front fica em `frontend/`, em Next.js. **Leia `frontend/AGENTS.md` primeiro.** Essa versão do Next tem mudanças incompatíveis com o que você conhece, então consulte a documentação em `frontend/node_modules/next/dist/docs/` antes de escrever código.
- O estilo usa CSS Modules (`*.module.css`) e variáveis em `frontend/src/app/globals.css`. Hoje a cor primária é `#075a76` e a fonte é Rubik, via `next/font` em `src/app/layout.tsx`. Não há Tailwind nem biblioteca de componentes. As dependências são só `next`, `react` e `react-dom`.
- A landing está em `frontend/src/app/page.tsx` (função `LandingPage`), com estilos em `page.module.css`. A lógica do topo do arquivo deve continuar funcionando: aluno logado vê o `HomeDashboard` e professor ou admin são redirecionados.
- A landing busca cursos de exemplo em `GET /api/landing` (`sample_courses`) e mostra cada um com `CatalogCourseCard`. Se a API falhar, a página precisa continuar bonita e funcional, sem quebrar.
- A logo atual está em `frontend/public/aprova-ai-logo.svg` e é usada pelo componente `src/components/brand/Logo.tsx`.
- Os links `/login`, `/cadastro`, `/planos`, `/explorar-cursos` e `/certificados/verificar` precisam continuar existindo.
- Rode `npm run lint` e `npm run typecheck` dentro de `frontend/` ao terminar cada etapa com código.

## Etapa 1: pesquisa de referência (entregue um resumo curto antes de desenhar)

Pesquise e analise as landing pages abaixo: estrutura, estética, tom de voz e técnicas de conversão. Se puder abrir os sites, abra. Faça capturas ou anotações do que funciona.

**Plataformas de cursos (referência de produto e estética):**
- **Alura** (alura.com.br):
  - Fundo escuro com acentos em verde neon e azul, fonte Encode Sans.
  - Barra de oferta no topo com contador regressivo, mega menu por carreira e área de interesse.
  - Seção de planos em 3 cards, com o plano recomendado destacado e os benefícios em cascata ("tudo do Plus, mais…").
  - Garantia de 7 dias e parcelamento em destaque ("12x de…").
  - Prova social em camadas: "+6 milhões de alunos", logos de empresas em faixa animada, depoimentos com foto, selo do Reclame Aqui.
  - FAQ em acordeão e CTA repetido ao longo da página.
  - Mascote em ilustração 3D (a Luri).
  - Animações com botão para pausar.
- **Udemy** (udemy.com/pt):
  - Fundo claro e limpo, roxo vibrante nos botões, fonte própria (Udemy Sans).
  - Hero com foto de pessoa real estudando, título com palavras em itálico de destaque ("Aprenda habilidades *essenciais*…") e carrossel de categorias com ilustrações 3D coloridas.
  - Busca em destaque no cabeçalho.
  - Cards de curso com nota em estrelas, número de avaliações e preço.
  - Depoimentos curtos ligados a um curso específico.

**Concorrentes diretos do vestibular (referência de tom e marketing):**
- **Descomplica** (descomplica.com.br):
  - "Preparação completa Enem 2027".
  - Números de aprovados ("+250 mil aprovados"), mosaico de aprovados com o nome da universidade e professores como autoridade.
  - Correção de redação, teste de 24 h sem cartão e guias grátis em troca de e-mail.
  - "Seguro Aprovação".
  - Simulador do Sisu comparando a nota com a nota de corte.
- **Stoodi**: planos por carreira (Medicina, Engenharia, Direito), selos "Mais vendido" e "Mais recomendado", preço ancorado "De 12x R$ 139,90 por 12x R$ 79,90" e botão "Ver aula gratuita".
- Se possível, veja também **Me Salva!**, **Poliedro**, **Estratégia Vestibulares** e **Khan Academy** (este último pelo visual amigável e acessível).

**Boas práticas do nicho que quero ver aplicadas:**
- **Falar a língua do vestibulando:** ENEM, Sisu, nota de corte, redação nota 1000, "a vaga é sua". Tom próximo e motivador, em segunda pessoa ("você"), sem infantilizar.
- **Reconhecer as dores reais:** não saber por onde começar, falta de rotina, ansiedade com a prova, medo da redação, estudar sozinho.
- **Ter um CTA principal claro e repetido**, como "Comece a estudar grátis" ou "Criar minha conta", mais um secundário ("Ver como funciona" ou "Ver planos").
- **Diminuir o risco percebido:** "comece grátis", "sem cartão", "cancele quando quiser".
- **Usar o calendário como motivação:** contagem regressiva para o ENEM ("faltam X dias para o ENEM"). Calcule a data em código e deixe a data da prova numa constante fácil de trocar.
- **Mostrar o produto real:** capturas ou mockups das telas da plataforma (player de aula, progresso, histórico, playlists, certificado), e não só fotos de banco de imagens.
- **Usar prova social** de forma honesta (veja a regra abaixo).
- **Responder objeções num FAQ:** preço, certificado, se serve para o meu vestibular, se dá para estudar pelo celular.

> **Regra importante sobre números e depoimentos:** a AprovaAí ainda é um projeto em fase de protótipo. **Não invente estatísticas, aprovados, notas nem depoimentos de pessoas reais.** Onde a seção precisar desse tipo de dado, use números reais que a API possa fornecer (como a quantidade de cursos) ou textos claramente marcados como exemplo/placeholder, por exemplo com um comentário `// TODO: substituir por dado real` no código. Também não copie logo, mascote, textos ou layout de nenhum concorrente. Use-os só como inspiração.

## Etapa 2: logo (no mínimo 3 opções)

Crie **pelo menos 3 conceitos de logo** diferentes entre si para "AprovaAí", em SVG, cada um com:
- **Versão completa** (símbolo + nome), **versão só do símbolo** (para favicon, app e avatar) e **versão sobre fundo escuro**.
- **Uma explicação curta do conceito**: o que o símbolo representa e por que conversa com o vestibulando.
- **Um teste de legibilidade em tamanho pequeno** (32 px de altura e favicon de 16 px).

Sugestões de direção (pode propor outras):
- **Check / aprovado:** um "✓" ou carimbo de aprovação integrado à tipografia (o "Aí" como uma comemoração).
- **Caminho / seta para cima:** progresso, subir de nível, chegar à universidade.
- **Capelo, livro ou marcador de página** estilizado de forma moderna, sem clichê.
- **Monograma "A"** que também funciona como ícone de app.

Salve as opções em `frontend/public/brand/` (por exemplo `logo-opcao-1.svg`, `logo-opcao-1-simbolo.svg`…). Monte também uma página simples de comparação, como `docs/brand/logos.html` ou uma rota temporária, para eu ver todas lado a lado em fundo claro e escuro. **Só troque a logo oficial (`aprova-ai-logo.svg` e o favicon) depois que eu escolher uma.**

## Etapa 3: identidade visual

Proponha um mini design system em `globals.css`, usando variáveis CSS:
- **Paleta:** primária, secundária, um acento energético para CTAs e cores de sucesso, alerta e erro, além de neutros. Pode evoluir a cor atual ou mudar, mas justifique. Pense num visual jovem, confiante e "de estudo", que não pareça corporativo nem infantil. Garanta contraste AA (4.5:1 em textos).
- **Tipografia:** uma fonte de título com personalidade e uma de texto bem legível, carregadas via `next/font`. Defina uma escala de tamanhos.
- **Tokens de raio, sombra, espaçamento e duração de animação.**
- **Estilo de ilustração ou imagem:** ícones, formas, texturas, eventual mascote. Sem usar imagens com direitos autorais. Prefira SVG próprio, CSS ou imagens livres com licença indicada.

Mostre 2 propostas de paleta e tipografia antes de aplicar.

## Etapa 4: nova landing page com motion graphics

Reescreva a `LandingPage` com uma estrutura de alta conversão. Sugestão de seções, que você pode ajustar e justificar:

1. **Barra de topo opcional** com a contagem regressiva para o ENEM.
2. **Cabeçalho:**
   - logo, links "Cursos", "Planos" e "Como funciona" (âncoras);
   - "Entrar" e o botão de destaque "Criar conta grátis";
   - fica fixo ao rolar, com fundo que aparece suavemente, e tem menu hambúrguer no mobile.
3. **Hero:**
   - título forte focado em aprovação ("Sua vaga na federal começa aqui" ou algo melhor), subtítulo, CTA principal e secundário, e uma linha de confiança ("Grátis para começar · Sem cartão");
   - ao lado, uma **composição animada**: um mockup da plataforma (player de aula, barra de progresso subindo, cards flutuando com "Aula concluída ✓", "+1 dia de sequência", "Redação: 920") se movendo com leveza.
4. **Faixa de matérias/áreas do ENEM** (Linguagens, Humanas, Natureza, Matemática, Redação) em marquee animado e pausável.
5. **"Como funciona"** em 3 ou 4 passos (crie sua conta → escolha seus cursos → estude no seu ritmo → acompanhe seu progresso), com ícones animados ao entrar na tela.
6. **Funcionalidades reais da plataforma**, mostradas com mockups:
   - videoaulas com progresso salvo;
   - histórico e painel de estudos;
   - playlists e favoritos;
   - dúvidas com professores;
   - materiais complementares;
   - certificados verificáveis.
7. **Cursos em destaque**, vindos da API (`/api/landing`), com o card redesenhado e uma animação de entrada.
8. **Professores** (pode usar as imagens de `public/teacher-*.png`) como autoridade.
9. **Planos**, com destaque no recomendado, mantendo o link para `/planos`.
10. **Prova social e depoimentos** com placeholders honestos (ver a regra acima).
11. **FAQ** em acordeão acessível (`<details>`/`<summary>` ou equivalente).
12. **CTA final** com bastante contraste ("Bora começar? Sua aprovação não espera.").
13. **Rodapé completo:** links, "Verificar certificado" e redes sociais como placeholder.

**Regras para os motion graphics:**
- O movimento deve **ajudar a contar a história** (progresso, conquista, foco), e não ficar piscando à toa. Use animações de entrada ao rolar, o mockup flutuante no hero, contadores, marquee e microinterações em botões e cards.
- Prefira **CSS (keyframes, `animation-timeline`/scroll-driven quando suportado), SVG animado e `IntersectionObserver`**. Se precisar de uma biblioteca (por exemplo `motion` ou `lottie-web`), **pergunte antes de instalar** e justifique o peso.
- **Respeite `prefers-reduced-motion`**: sem animações grandes ou em loop para quem pede movimento reduzido. Qualquer animação contínua (marquee, carrossel) precisa ter botão de pausar.
- **Performance:** anime só `transform` e `opacity`, não bloqueie a primeira renderização e mantenha o LCP bom. A landing continua sendo Server Component; isole as partes animadas em componentes client pequenos.

## Etapa 5: áreas logadas (aluno, professor e admin)

Depois da landing aprovada, leve a nova identidade e as boas práticas das plataformas de referência para dentro do produto. A ideia é que o site inteiro pareça uma coisa só: hoje a landing vai ficar bonita e o resto continua com cara de protótipo.

**Como as áreas estão hoje:**
- As três usam a mesma "casca", `src/components/layout/WorkspaceShell.tsx` (com `WorkspaceShell.module.css`, `NavIcon.tsx` e `WorkspaceSidebarState.tsx`). É uma **barra lateral fixa com ícones**, que pode ser recolhida para mostrar só os ícones.
- Cada área tem sua lista de itens:
  - **Aluno:** `AppShell.tsx` com Início, Meus cursos, Dúvidas, Explorar, Materiais, Certificados e Meu perfil.
  - **Professor:** `src/components/teacher/TeacherShell.tsx`.
  - **Admin:** `src/components/admin/AdminShell.tsx`.
- A página de aula usa `LearningPageShell.tsx`.

**1. Reavalie a navegação (eu não gosto muito da barra lateral atual).** Antes de mudar, compare pelo menos 3 modelos e recomende um para cada perfil, com prós e contras e um esboço (wireframe simples ou protótipo navegável):
- **Navegação no topo** (estilo Udemy e Alura): logo, busca, poucos itens principais e menu do usuário no avatar (Perfil, Certificados, Compras, Sair). Costuma ser a melhor opção para o **aluno**, que tem poucas seções e passa a maior parte do tempo vendo conteúdo.
- **Barra lateral repensada:** rótulos sempre visíveis no desktop, itens agrupados por seção (por exemplo "Estudar", "Minha conta"), ícones de um mesmo conjunto consistente e indicação clara da página atual. Tende a funcionar melhor para **professor e admin**, que são áreas de trabalho com muitas telas.
- **Híbrido:** topo no desktop e **barra inferior de abas no celular** (4 ou 5 itens mais usados), como apps de estudo. A navegação no celular precisa ser revista de qualquer forma.

Critérios: quantos cliques até "continuar a aula de onde parei", clareza do item ativo, uso no celular, espaço para o conteúdo (principalmente na página de aula) e consistência entre os três perfis. Se trocar os ícones, use um conjunto único e coerente (desenhado em SVG próprio ou de biblioteca com licença livre; pergunte antes de instalar dependência).

**2. Aluno**, onde mais vale caprichar porque é quem usa todo dia:
- **Início com foco em retomar:** um card grande "Continuar de onde parou", progresso da semana, sequência de dias estudando e próximo passo sugerido.
- **Contagem para o ENEM** discreta, reaproveitando o componente da landing.
- **Cards de curso** no mesmo estilo da landing: capa, barra de progresso e selo de "você tem acesso".
- **Recompensas visuais leves:** microanimação ao concluir uma aula, estados vazios amigáveis ("Nenhum favorito ainda — toque no ♥ numa aula") com ilustração e um CTA.
- **Explorar cursos:** filtros claros, busca em destaque e cards com nota e número de alunos quando houver dado real.

**3. Professor e admin**, telas de trabalho:
- **Prioridade é clareza:** hierarquia tipográfica, tabelas legíveis, estados de carregamento e vazio, botões de ação bem visíveis e confirmação em ações destrutivas.
- **Dashboards** com cards de indicador e gráficos consistentes com a nova paleta (`src/components/admin/AdminDashboard.tsx` e o dashboard do professor).
- **Fila de moderação e listas** com filtros e badges de status no novo estilo.
- **Menos motion:** só microinterações e transições suaves, nada de animação chamativa.

**4. Como fazer:**
- Primeiro mostre a proposta de navegação e 2 ou 3 telas-chave redesenhadas (Início do aluno, página de aula e dashboard do admin) e espere minha aprovação.
- Depois aplique tela por tela, reaproveitando os tokens da Etapa 3 e criando componentes compartilhados (botão, card, badge, campo, tabela, estado vazio) em vez de repetir CSS.
- **Não mude regras de negócio, rotas nem chamadas de API.** É uma mudança de visual e navegação.
- Confira os três perfis em desktop e celular ao final.

## Requisitos gerais

- **Totalmente responsivo**, pensado primeiro para o celular (é onde o vestibulando está). Teste em 375 px, 768 px e 1280 px+.
- **Acessível:** HTML semântico, headings em ordem, `alt` nas imagens, foco visível, navegação por teclado e contraste AA.
- **Todo o texto em português do Brasil**, revisado.
- **SEO básico:** `metadata` com title e description bons e Open Graph.
- **Não quebre as outras páginas.** Se mudar tokens globais antes da Etapa 5, confira rapidamente login, cadastro, explorar cursos e meus cursos.
- **Ao final de cada etapa**, mostre capturas (desktop e mobile) e liste o que mudou e por quê.

Comece pela Etapa 0 e pela Etapa 1 e me mande o resumo da pesquisa junto com as 3 opções de logo antes de mexer na landing.

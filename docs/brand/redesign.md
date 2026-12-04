# Redesign da AprovaAí

## Referências

- [Alura](https://www.alura.com.br/) organiza cursos por objetivo e dá visibilidade aos planos. A AprovaAí aproveita a clareza de categorias e a hierarquia de ações.
- [Udemy](https://www.udemy.com/pt/) destaca a busca e dá contexto aos cursos. A busca fica no topo da área do aluno e a landing mostra uma seleção real do catálogo.
- [Descomplica](https://descomplica.com.br/) apresenta a preparação para o ENEM junto dos recursos disponíveis. A AprovaAí apresenta uma aula e explica como funciona a retomada dos estudos.
- [Stoodi](https://stoodi.com.br/) oferece uma aula como porta de entrada e organiza o acesso por objetivo. A prévia de aula e o link para planos cumprem esses papéis na landing.

## Identidade visual

As duas direções consideradas mantêm o destaque do projeto, #075a76, e as superfícies claras.

| Direção | Títulos | Texto | Superfícies |
|---|---|---|---|
| Aplicada | Manrope | Rubik | Fundo #f6f8f9, branco e destaque suave #e8f3f6 |
| Alternativa | Fira Sans | Rubik | Fundo branco, seções alternadas em #f6f8f9 |

Manrope distingue títulos e números dos painéis. Rubik dá continuidade às telas que já existiam. O lettering da marca Trilha foi desenhado a partir de Fira Sans Bold, com o visto integrado ao acento. A comparação reúne Trilha, Impulso e Página. Os SVGs usam contornos vetoriais e dispensam carregamento de fonte.

## Navegação

| Modelo | Vantagem | Limitação | Aplicação |
|---|---|---|---|
| Topo | Dá a largura da página para o player e o conteúdo | Uma lista longa pode exigir rolagem em telas pequenas | Aluno no desktop |
| Lateral | Expõe as telas de trabalho e os itens pendentes | Consome largura quando expandida | Professor e admin no desktop |
| Híbrido | Mantém os destinos do aluno perto do polegar | As últimas abas exigem rolagem horizontal | Aluno no celular, com barra inferior |

```text
Aluno no desktop           Aula no celular        Professor e admin

[Marca] [Busca] [Conta]    [Marca] [Conta]        [Marca] [Título] [Conta]
[Início] [Cursos] [...]    [Busca]                [Menu] [Indicadores]
[Retomar aula]             [Player]               [...]  [Filtros e tabelas]
[Progresso e catálogo]     [Fila de aulas]
                           [Abas inferiores]
```

O cartão de retomada leva à aula com um clique. Professor e admin mantêm os rótulos no menu expandido e os avisos de pendência. No celular, as áreas de trabalho exibem navegação horizontal junto do cabeçalho.

## Dados da landing

A página usa cursos e nomes do catálogo. A prévia de aula está identificada como exemplo. A contagem passa a ser exibida quando a data oficial do primeiro dia é configurada em `NEXT_PUBLIC_ENEM_DATE`. A página de planos é a fonte de preços e condições da oferta.

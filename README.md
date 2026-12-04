# AprovaAí

Protótipo inicial da interface da AprovaAí.

## Estrutura do repositório

- `frontend/`: aplicação Next.js, arquivos públicos e testes Selenium.
- `backend/services/learning/`: API de vídeo e aprendizagem em Python com FastAPI. Veja as [instruções de execução](backend/services/learning/README.md).
- `backend/services/identity/`: implementação de identidade de Renan, preservada para integração.
- `backend/services/catalog/`: catálogo e cursos de Lucas.
- `backend/services/engagement/`: biblioteca, interação e comunicação de Daniel.
- `backend/apps/`: processos comerciais de João.

Cada backend usa seu próprio diretório de trabalho e ambiente. Não copie banco, `.env` ou mídia de outro ambiente automaticamente.

## Requisitos

### PostgreSQL de integração

Em um banco novo e exclusivo de integração, um administrador executa `backend/infrastructure/learning.sql` com `psql`, fornecendo `LEARNING_MIGRATION_PASSWORD` e `LEARNING_RUNTIME_PASSWORD` pelo ambiente. Esse provisionamento inicial cria schema e permissões; não roda no startup.

Na pasta do serviço, aplique `uv run --locked alembic upgrade head` com `DATABASE_URL` da role `aa_learning_migration`. Inicie a aplicação com a role `aa_learning_runtime`. As tabelas continuam sendo gerenciadas pelo Alembic; credenciais ficam fora do Git.

Para identidade, execute `backend/infrastructure/identity.sql` com `IDENTITY_MIGRATION_PASSWORD` e `IDENTITY_RUNTIME_PASSWORD`; use as roles correspondentes `aa_identity_migration` e `aa_identity_runtime` na pasta `backend/services/identity/`.

Catálogo e matrícula seguem o mesmo padrão em `catalog.sql` e `subscription.sql`, com prefixos `CATALOG_*`/`aa_catalog_*` e `SUBSCRIPTION_*`/`aa_subscription_*`. As migrações de matrícula ficam em `backend/apps/SubscriptionService/`; o runtime não cria tabelas.

O Checkout usa `LEARNING_URL` para consultar a duração dos vídeos na compra
individual. A taxa estimada padrão é R$ 864,71 ÷ 750 horas; para mudar a
referência, configure `CHECKOUT_INFRASTRUCTURE_BRL_PER_HOUR` (decimal com ponto)
no Checkout. A migração `c003` preserva as compras antigas e deve ser aplicada
antes de iniciar o serviço atualizado. Os comprovantes ficam em **Perfil →
Minhas compras**; compras anteriores à mudança exibem o total já registrado.

No serviço Payment, `TEACHER_SHARE` define a fração da receita mensal destinada
ao fundo docente (padrão `0.70`). Configure também `IDENTITY_URL` e aplique a
migração `p003` para habilitar a consulta da taxa e do histórico em **Monetização**.
O fechamento interno `POST /api/internal/payout-closures/AAAA-MM` exige
`X-Service-Token` e aceita meses já encerrados em UTC. Ele registra a base em
centavos, a taxa e o valor do fundo uma única vez. A chamada registra o cálculo,
sem enviar transferências nem agendar fechamentos.

Para autenticação HTTP em aprendizagem, configure `IDENTITY_URL` e `FRONTEND_ORIGIN`; em identidade, use a mesma origem em `AA_FRONTEND_ORIGIN`. Login/refresh emitem o access cookie HttpOnly. Bearer explícito prevalece sobre cookie. Configurar identidade real não configura catálogo ou matrícula automaticamente.

### Frontend

- Node.js 24
- npm

## Comandos

Execute os comandos abaixo dentro de `frontend/`:

```bash
cd frontend
```

- `npm install`: instala as dependências.
- `npm run dev`: inicia o ambiente de desenvolvimento.
- `npm run lint`: verifica o código.
- `npm run typecheck`: verifica os tipos TypeScript.
- `npm run test:api`: verifica o cliente HTTP e a coordenação de sessão.
- `npm run build`: gera a versão de produção.
- `npm run test:e2e`: executa os testes Selenium em paralelo no Chromium, com a aplicação já iniciada em `http://localhost:3000`.
- `npm run test:e2e:sequential`: executa os testes um de cada vez, sem pausas.
- `npm run test:e2e:visual`: executa os testes um de cada vez, com pausas para acompanhar o navegador.

Para executar os testes, inicie a aplicação em um terminal, dentro de `frontend/`:

```bash
npm run dev
```

Em outro terminal, também dentro de `frontend/`, execute os testes:

```bash
npm run test:e2e
```

Para autenticação real, use `frontend/.env.example`: `NEXT_PUBLIC_AUTH_ENABLED=true`, `IDENTITY_URL` e `BACKEND_URL`. O navegador chama `/api` na própria origem; os destinos ficam no servidor. Configure essa origem em `AA_FRONTEND_ORIGIN` e `FRONTEND_ORIGIN` dos backends. Sem a flag, permanece o modo demo. E-mails exigem provedor/outbox configurados. `NEXT_PUBLIC_API_URL` foi substituída pelo roteamento same-origin.

Abra `/` sem perfil demo para ver a landing, com cursos de exemplo e links para entrar ou criar conta. Depois de entrar como aluno, `/` mostra a Home de estudos. Professor e administrador são direcionados às suas áreas em `/professor/cursos` e `/admin`. O menu da conta permite trocar de perfil ou sair. Dúvidas do aluno ficam em `/duvidas`; dúvidas recebidas pelo professor, em `/professor/duvidas`.

Sem a API, o papel escolhido fica em um cookie de demonstração, usado para mostrar o menu e a área correspondentes. Esse cookie pode ser alterado pelo navegador e **não é uma autenticação segura**. Com a API configurada, o login usa o usuário e o papel retornados pelo banco; ao abrir a aplicação, a sessão é restaurada e validada por `/api/v1/auth/me`. O cookie de papel continua servindo apenas à navegação da interface. A autorização efetiva de operações e dados privados é verificada pela API a partir da sessão e do papel atual no banco. Os demais dados demonstrativos continuam no armazenamento local do navegador.

Para acompanhar o navegador, use `npm run test:e2e:visual`. Os testes serão executados um de cada vez, com pausas de 1,5 segundo. Use `E2E_SLOW_MS` para definir outro intervalo em milissegundos.

Use `BASE_URL` se a aplicação estiver em outra porta. Use `CHROME_BINARY` se o Chromium estiver em outro caminho.

O Chromium executa sem janela por padrão, inclusive nos modos sequencial e com pausas. Para uma demonstração visível, use `E2E_HEADLESS=false npm run test:e2e:visual`.

Os testes percorrem descoberta e detalhes de cursos, contratação demonstrativa, navegação entre aulas e playlists, estudo da videoaula, organização de aulas, dúvidas entre aluno e professor, perfil, avisos, certificados, criação de cursos, seleção de arquivos, métricas e moderação. Também verificam os fluxos demonstrativos de entrada, solicitação docente e denúncia.

Para testar cadastro de aluno e publicação no modo integrado, use um banco
descartável com o seed local e os fluxos de e-mail desligados. Na pasta
`frontend/`, exporte `E2E_TEACHER_EMAIL` e `E2E_TEACHER_PASSWORD` com a conta
docente do seed e rode:

```sh
E2E_INTEGRATED=true node --test --test-concurrency=1 tests/e2e/integrated-onboarding.test.ts
```

Para incluir a candidatura docente nessa rodada, exporte também
`E2E_ADMIN_EMAIL` e `E2E_ADMIN_PASSWORD` com a conta administrativa do seed.

### Seed da demonstração

Use `scripts/local.sh seed` no ambiente local. Para carregar o mesmo cenário no
deploy, execute na máquina do PostgreSQL, com `uv` e `ffmpeg` instalados:

```sh
scripts/deploy.sh seed --env-file /etc/aprovaai/deploy-seed.env
```

O arquivo deve definir `DATABASE_URL` com conexão pelo loopback ao banco
`aprovaai` e `search_path=identity`, `FRONTEND_ORIGIN` e as URLs HTTPS
`IDENTITY_URL`, `LEARNING_URL`, `CATALOG_URL`, `SUBSCRIPTION_URL`, `ACCESS_URL`,
`ENGAGEMENT_URL`, `PSP_URL`, `PAYMENT_URL` e `CHECKOUT_URL`. `PSP_URL` deve
identificar o Mock PSP. Mantenha esse arquivo fora do Git.

Os dois comandos aceitam `--video-dir /caminho/dos/mp4`. A pasta deve conter os
dez arquivos enumerados em `scripts/showcase_videos.py`, para as cinco
primeiras aulas de Mecânica e as cinco de Física Quântica. Com a opção, o
seed troca a mídia dessas aulas sem recriá-las; repetir com os mesmos
arquivos mantém os vínculos. Sem a opção, vídeos existentes são preservados e
apenas aulas sem mídia recebem o vídeo sintético.

Os dois comandos usam as contas `*.local@exemplo.com` e a senha
`Teste-local-123456`. Se a demonstração já foi carregada com outras senhas,
informe `PREVIOUS_DEMO_PASSWORD` e `PREVIOUS_ADMIN_PASSWORD` até concluir a
troca. O seed verifica a credencial anterior e revoga as sessões das contas
cujas senhas mudam, preservando os demais registros.

As cinco contribuições foram incorporadas com histórico preservado. Identidade, catálogo, aulas, matrícula gratuita e acesso já se comunicam por HTTP. Pagamentos/planos e engajamento ainda estão em integração; esta branch não representa o produto completo.

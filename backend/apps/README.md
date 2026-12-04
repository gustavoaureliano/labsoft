# Serviços de Pagamentos e de Acesso

Responsável: João. Cobrem F11 a F15 (matrícula gratuita, compra, assinatura, cancelamento e consulta de acessos).

| Pasta                | Porta | Papel                                                                          |
|----------------------|-------|--------------------------------------------------------------------------------|
| `PaymentService`     | 8004  | **Pagamentos**: checkout (`checkout.py`), PSP, webhook e reconciliação (`payment.py`) |
| `AccessService`      | 8001  | **Acesso**: matrículas, assinatura e renovação (`subscription.py`), verificação (`access.py`) |
| `ContentMockService` | 8006  | **Mock** do serviço de conteúdo: só entrega a URL se houver acesso             |
| `MockPSPService`     | 8007  | **Mock** do provedor de pagamento externo                                      |

Cada pasta tem `app/`, `Dockerfile` e dependências próprias. Os dois serviços usam schemas separados (`payment` e `access`) no mesmo PostgreSQL e conversam por HTTP. A documentação interativa de cada API fica em `http://localhost:<porta>/docs`.

## Executar

Dentro de `backend/`, com containers (PostgreSQL):

```bash
podman compose -f container-compose.yml up --build      # ou docker compose
podman compose -f container-compose.yml down            # encerra e remove os containers
```

Sem containers (SQLite descartável, apagado ao encerrar):

```bash
uv run python demo/subir_local.py
```

Use uma forma por vez: as duas ocupam as mesmas portas.

## Publicar no Render

O [`render.yaml`](../../render.yaml), na raiz do repositório, cria os quatro serviços (via Docker) e um PostgreSQL, todos no plano gratuito.

1. Envie a branch `branch_joao` para o GitHub.
2. No [painel do Render](https://dashboard.render.com), escolha **New > Blueprint**, conecte o repositório e selecione a branch `branch_joao`.
3. Confirme em **Apply** e aguarde os serviços ficarem *Live*.
4. Teste com as URLs que o painel mostrar (os nomes podem ganhar um sufixo). Dentro de `backend/`:

```bash
PAYMENT_URL=https://aprovaai-pagamentos.onrender.com \
ACCESS_URL=https://aprovaai-acesso.onrender.com \
CONTENT_URL=https://aprovaai-conteudo-mock.onrender.com \
PSP_URL=https://aprovaai-psp-mock.onrender.com \
uv run python demo/cenario.py
```

Para usar o frontend local com os serviços publicados, defina `PAYMENT_URL`, `ACCESS_URL` e `CONTENT_URL` ao executá-lo.

Limites do plano gratuito:

- o serviço dorme após 15 minutos sem requisições e leva cerca de um minuto para acordar; nesse intervalo as chamadas entre serviços podem falhar (502/503) e a reconciliação fica parada enquanto o Pagamentos dorme. Rode o cenário (ele espera todos acordarem) antes de uma demonstração;
- o PSP mock guarda as cobranças em memória: se reiniciar, um pagamento ainda `pending` fica sem desfecho;
- as 750 horas mensais são divididas entre todos os serviços do workspace;
- o PostgreSQL expira 30 dias após a criação, e só é permitido um banco gratuito por workspace.

> **Atenção:** no Render as URLs são públicas e não há autenticação (ver limitações abaixo). Qualquer pessoa com o endereço pode consultar e alterar dados, aprovar pagamentos e usar as rotas `/admin`. Use apenas dados fictícios.

## Cenário de negócio

Testa os serviços direto pela API, sem o frontend:

```bash
uv run python demo/cenario.py          # pausa entre as cenas
uv run python demo/cenario.py --auto   # roda tudo e sai com erro se algo falhar
```

## Garantias

- **Idempotência**: `Idempotency-Key` obrigatória no checkout e no pagamento. O mesmo pedido repetido devolve o mesmo resultado; a mesma chave com outro corpo recebe 409.
- **Confirmação assíncrona**: o acesso só é liberado depois que o PSP confirma e a assinatura é atualizada.
- **Recuperação**: a cada 2 s o pagamento reenvia cobranças não enviadas, consulta cobranças sem webhook e repete avisos não entregues.
- **Sem efeito duplicado**: a transição `pending → paid/failed` é atômica e o serviço de Acesso aplica cada `payment_id` uma vez.
- **Recompra**: o checkout recusa um item que o aluno já pode acessar.

## Controles do mock de PSP

| Chamada                                      | Efeito                                         |
|----------------------------------------------|------------------------------------------------|
| `GET /admin/charges`                         | Cobranças recebidas e histórico de webhooks    |
| `POST /admin/fail-next {"count": 1}`         | Recusa a próxima cobrança                      |
| `POST /admin/drop-webhooks {"count": 1}`     | A próxima cobrança não envia webhook           |
| `POST /admin/outage {"on": true}`            | `/v1/*` responde 503                           |
| `POST /admin/reset-controls`                 | Desliga os três controles                      |

## Configuração

`DATABASE_URL`, `PSP_URL`, `PAYMENT_URL`, `ACCESS_URL`, `PAYMENT_SELF_URL` (destino dos webhooks; no Render usa `RENDER_EXTERNAL_URL`), `PSP_SETTLE_DELAY_S` (2), `RECONCILE_INTERVAL_S` (2), `RECONCILE_MIN_AGE_S` (5), `BILLING_PERIOD_DAYS` (30). Sem variáveis, os serviços apontam para `localhost` nas portas acima.

## Limitações conhecidas

Protótipo de demonstração. Ainda faltam:

- autenticação: o `user_id` vem da requisição e as rotas internas (eventos, cobrança, reconciliação, `/admin`) são abertas;
- assinatura do webhook: qualquer cliente pode declarar um pagamento aprovado;
- preço vindo do catálogo: o checkout confia no `amount` enviado, e a matrícula gratuita não verifica se o curso é gratuito;
- bloqueio de duas compras simultâneas do mesmo item com chaves diferentes;
- cancelamento ao fim do período pago (hoje o acesso termina na hora) e limite de tentativas de renovação;
- agendamento da renovação (`POST /api/billing/run` é chamado manualmente);
- fila de mensagens e migrações de banco (as tabelas são criadas na inicialização);
- monetização do professor (F42).

## Diagramas

Em [`docs/`](../../docs/), em PlantUML. Para gerar as imagens: `plantuml -tpng docs/*.puml`.

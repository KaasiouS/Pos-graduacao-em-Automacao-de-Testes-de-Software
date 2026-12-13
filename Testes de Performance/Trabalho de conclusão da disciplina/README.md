# Desafio de Testes de Performance com k6 – API de eCommerce

Projeto de teste de carga com **k6** sobre a [API de eCommerce (Performance Lab)](https://github.com/tiagotaq/ecommerce_performance_lab_api), disponibilizada para a disciplina.

O teste executa **dois cenários em paralelo**:

| Cenário | Modelo de carga | O que simula |
|---|---|---|
| `jornada_de_compra` | **Fechado** (`ramping-vus`) | Cliente novo: cadastro → login → navegação → carrinho → pedido → lista de pedidos |
| `navegacao_catalogo` | **Aberto** (`ramping-arrival-rate`) | Visitante anônimo: listagem de produtos → busca → detalhe do produto |

Todos os endpoints são avaliados contra o **SLO da API**: latência média ≤ **400 ms** e taxa de erros ≤ **1%**.

---

## 1. Pré-requisitos

- [Node.js](https://nodejs.org/) 18 ou superior (para subir a API)
- [k6](https://grafana.com/docs/k6/latest/set-up/install-k6/) v0.49 ou superior (testado com **k6 v1.4.2**)

## 2. Como executar

### 2.1 Subir a API (terminal 1)

```bash
git clone https://github.com/tiagotaq/ecommerce_performance_lab_api.git
cd ecommerce_performance_lab_api
npm install
npm start          # API disponível em http://localhost:3000
```

> A API guarda os dados em memória. Para repetir o teste com a massa inicial, reinicie a API (`Ctrl+C` e `npm start`).

### 2.2 Executar o teste (terminal 2, nesta pasta)

```bash
# Execução padrão (≈ 2min20s)
k6 run test/k6/main.test.js

# Execução gerando o relatório HTML do Web Dashboard
K6_WEB_DASHBOARD=true K6_WEB_DASHBOARD_EXPORT=reports/dashboard.html k6 run test/k6/main.test.js
```

No Windows (PowerShell):

```powershell
$env:K6_WEB_DASHBOARD="true"; $env:K6_WEB_DASHBOARD_EXPORT="reports/dashboard.html"; k6 run test/k6/main.test.js
```

Durante a execução, o dashboard em tempo real fica em <http://localhost:5665>.

> **Atenção:** o k6 termina com **código de saída 99** porque alguns thresholds falham. Isso é esperado: a API tem endpoints que violam o SLO sob carga, e o teste foi feito para mostrar isso (ver [seção 5](#5-bônus--endpoints-fora-do-slo)).

### 2.3 Variáveis de ambiente disponíveis

Todas têm valor padrão e podem ser alteradas com `-e CHAVE=valor`:

| Variável | Padrão | Descrição |
|---|---|---|
| `BASE_URL` | `http://localhost:3000` | Endereço da API |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | `admin@ecommerce.local` / `123456` | Usuário usado na função `setup()` |
| `PEAK_VUS` | `20` | VUs no platô do modelo fechado |
| `ARRIVAL_RATE` | `40` | Iterações/s no platô do modelo aberto |
| `PRE_ALLOCATED_VUS` / `MAX_VUS` | `30` / `120` | VUs disponíveis para o modelo aberto |
| `RAMP_UP` / `PLATEAU` / `RAMP_DOWN` | `30s` / `1m30s` / `20s` | Duração de cada estágio (ambos os cenários) |
| `THINK_MIN` / `THINK_MAX` | `0.5` / `1.5` | Intervalo do think time, em segundos |
| `SLO_AVG_MS` / `SLO_ERROR_RATE` | `400` / `0.01` | Limites do SLO usados nos thresholds |

Exemplo com carga baixa, abaixo do ponto em que a API degrada:

```bash
k6 run -e PEAK_VUS=1 -e ARRIVAL_RATE=1 -e PLATEAU=20s test/k6/main.test.js
```

---

## 3. Estrutura do projeto

```
Trabalho de conclusão da disciplina/
├── README.md
├── reports/
│   ├── dashboard.html          # Web Dashboard exportado de uma execução (entregável 2)
│   └── summary.json            # Resumo da mesma execução (--summary-export)
├── evidencias/
│   ├── EVIDENCIAS-BONUS.md     # Documento do bônus (entregável 3)
│   ├── EVIDENCIAS-BONUS.pdf    # Mesmo documento em PDF
│   ├── k6-console-output.txt   # Saída completa do k6 na execução com carga
│   ├── k6-baseline-baixa-carga.txt
│   └── img/                    # Prints usados nas evidências
└── test/
    └── k6/
        ├── main.test.js        # Ponto de entrada: options, setup() e exports dos cenários
        ├── config/
        │   ├── env.js          # Variáveis de ambiente
        │   └── options.js      # Cenários (fechado/aberto), stages e thresholds
        ├── data/
        │   ├── catalog-filters.json   # Massa de dados: termos de busca e filtros
        │   └── shopper-profiles.json  # Massa de dados: perfis de compradores
        ├── helpers/
        │   ├── http-client.js  # URL base, headers, tags e leitura de JSON
        │   ├── test-data.js    # SharedArray e geração de dados únicos
        │   └── think-time.js   # Função de think time (sleep)
        ├── metrics/
        │   └── custom-metrics.js # Métricas customizadas
        ├── requests/           # Uma função por endpoint, com seus checks
        │   ├── auth.requests.js
        │   ├── catalog.requests.js
        │   ├── cart.requests.js
        │   └── orders.requests.js
        └── scenarios/          # Fluxos de negócio executados pelos cenários
            ├── shopper-journey.js
            └── catalog-browsing.js
```

---

## 4. Onde cada conceito foi aplicado

### 4.1 Ramp-up e ramp-down (`stages`)
**Arquivo:** [`test/k6/config/options.js`](test/k6/config/options.js)  
**Linhas:** [`options.js (fechado)` L37-41](test/k6/config/options.js#L37-L41), [`options.js (aberto)` L55-59](test/k6/config/options.js#L55-L59)

Os dois cenários usam `stages` com três fases: **ramp-up** de 0 até o alvo em `RAMP_UP`, **platô** em `PLATEAU` e **ramp-down** até 0 em `RAMP_DOWN`.
- No cenário fechado (`jornada_de_compra`), o `target` é a quantidade de VUs (0 → 20 → 20 → 0).
- No cenário aberto (`navegacao_catalogo`), o `target` é a taxa de iterações por segundo (1 → 40 → 40 → 0).

```js
stages: [
  { duration: ENV.rampUp, target: ENV.peakVus },   // ramp-up
  { duration: ENV.plateau, target: ENV.peakVus },  // platô
  { duration: ENV.rampDown, target: 0 },           // ramp-down
],
```

### 4.2 Think time (`sleep`)  
**Arquivos:** [`test/k6/helpers/think-time.js`](test/k6/helpers/think-time.js), [`test/k6/scenarios/shopper-journey.js`](test/k6/scenarios/shopper-journey.js), [`test/k6/scenarios/catalog-browsing.js`](test/k6/scenarios/catalog-browsing.js)
**Linhas:** [`think-time.js` L5-7](test/k6/helpers/think-time.js#L5-L7), [`shopper-journey.js` L28](test/k6/scenarios/shopper-journey.js#L28), [`shopper-journey.js` L37](test/k6/scenarios/shopper-journey.js#L37), [`shopper-journey.js` L52](test/k6/scenarios/shopper-journey.js#L52), [`shopper-journey.js` L62](test/k6/scenarios/shopper-journey.js#L62), [`catalog-browsing.js` L15](test/k6/scenarios/catalog-browsing.js#L15), [`catalog-browsing.js` L21](test/k6/scenarios/catalog-browsing.js#L21)

A função `thinkTime()` chama `sleep()` com um tempo **aleatório** entre `THINK_MIN` e `THINK_MAX`, simulando a pausa de uma pessoa entre uma ação e outra. Ela é chamada entre os grupos da jornada de compra (cadastro → catálogo → carrinho → pedido) e entre as páginas da navegação no catálogo, com um intervalo menor (0,2 s a 0,6 s).
  
### 4.3 Checks
**Arquivos:** [`test/k6/requests/*.requests.js`](test/k6/requests) e [`test/k6/main.test.js`](test/k6/main.test.js)
**Linhas:** [`auth.requests.js` L7-10](test/k6/requests/auth.requests.js#L7-L10), [`auth.requests.js` L17-20](test/k6/requests/auth.requests.js#L17-L20), [`auth.requests.js` L26-29](test/k6/requests/auth.requests.js#L26-L29), [`catalog.requests.js` L14-17](test/k6/requests/catalog.requests.js#L14-L17), [`catalog.requests.js` L24-27](test/k6/requests/catalog.requests.js#L24-L27), [`cart.requests.js` L11-15](test/k6/requests/cart.requests.js#L11-L15), [`orders.requests.js` L9-12](test/k6/requests/orders.requests.js#L9-L12), [`main.test.js` L16](test/k6/main.test.js#L16), [`options.js` L68](test/k6/config/options.js#L68)

Cada função de request valida a resposta com `check()`: o **status HTTP** e o **conteúdo** do corpo. Exemplos: o e-mail devolvido no cadastro é o mesmo enviado, o login retorna um token JWT, `/auth/me` identifica o usuário do token, o carrinho contém o produto adicionado e o pedido nasce com status `PENDING`. O `setup()` também usa um check para confirmar que a API está no ar. O threshold `checks: ['rate>0.95']` exige que pelo menos 95% dos checks passem.  

### 4.4 Thresholds
**Arquivo:** [`test/k6/config/options.js`](test/k6/config/options.js)
**Linhas:** [`sloThresholds()` L20-27](test/k6/config/options.js#L20-L27), [`options.thresholds` L64-77](test/k6/config/options.js#L64-L77), [`tag endpoint` L10](test/k6/helpers/http-client.js#L10)

Os thresholds traduzem o **SLO da API** em critérios de aprovação:
- **Globais:** `http_req_duration: avg<400` e `http_req_failed: rate<0.01`.
- **Por endpoint:** a função `sloThresholds()` cria automaticamente, para cada endpoint da lista `ENDPOINTS`, um threshold de latência média (`http_req_duration{endpoint:X}`) e um de taxa de erro (`http_req_failed{endpoint:X}`). Para isso, toda request recebe a tag `endpoint` em [`helpers/http-client.js`](test/k6/helpers/http-client.js). É assim que o teste aponta **exatamente qual endpoint** violou o SLO.  
- **Sobre métricas customizadas:** `checkout_duration`, `checkout_success` e `shopper_journey_duration`.

### 4.5 Geração dinâmica de dados únicos
**Arquivo:** [`test/k6/helpers/test-data.js`](test/k6/helpers/test-data.js) (função `buildUniqueShopper`)
**Linhas:** [`buildUniqueShopper()` L20-30](test/k6/helpers/test-data.js#L20-L30), [`uso no cadastro` L14](test/k6/scenarios/shopper-journey.js#L14)

Cada iteração da jornada cadastra um **cliente novo** em `POST /auth/register`. A API recusa e-mails repetidos com `409`, então o e-mail e a senha são montados com:
- `exec.scenario.iterationInTest`, um número de iteração único em toda a execução;
- `Date.now()` em base 36;
- um sufixo aleatório.  

O nome vem da massa de dados (ver 4.8) e os acentos são removidos do e-mail. Resultado: e-mails como `joao.cardoso.42mj3k9q1a8b2c@perf.k6.test`, nunca repetidos entre VUs nem entre execuções.

### 4.6 Reaproveitamento de dados de outra request
**Arquivos:** [`test/k6/scenarios/shopper-journey.js`](test/k6/scenarios/shopper-journey.js), [`test/k6/scenarios/catalog-browsing.js`](test/k6/scenarios/catalog-browsing.js), [`test/k6/main.test.js`](test/k6/main.test.js)
**Linhas:** [`token extraído` L21](test/k6/requests/auth.requests.js#L21), [`token reutilizado` L22-23](test/k6/scenarios/shopper-journey.js#L22-L23), [`header Authorization` L9](test/k6/helpers/http-client.js#L9), [`estoque → carrinho` L44-46](test/k6/scenarios/shopper-journey.js#L44-L46), [`listagem → detalhe` L18-22](test/k6/scenarios/catalog-browsing.js#L18-L22), [`setupData` L40](test/k6/scenarios/shopper-journey.js#L40)

- **Token de autenticação:** `login()` extrai o `token` da resposta de `POST /auth/login`. Esse token vai no header `Authorization: Bearer` de `/auth/me`, `/cart/items`, `/cart`, `POST /orders` e `GET /orders`.
- **Dados do cadastro:** o e-mail e a senha usados no cadastro são reaproveitados no login, e o check de `/auth/me` confirma que o token pertence ao usuário criado.  
- **Estoque → carrinho:** a quantidade enviada ao carrinho é limitada pelo estoque retornado em `GET /products/:id/stock`.
- **Listagem → detalhe:** no cenário aberto, o `id` de um produto retornado por `GET /products` é usado na request seguinte, `GET /products/:id`.
- **`setup()` → VUs:** os IDs de produtos coletados no `setup()` são repassados aos VUs pelo parâmetro `setupData`.

### 4.7 Variáveis de ambiente  
**Arquivo:** [`test/k6/config/env.js`](test/k6/config/env.js)
**Linhas:** [`env.js` L9-33](test/k6/config/env.js#L9-L33)

Todas as configurações são lidas de `__ENV`, com valores padrão: URL da API, credenciais, VUs, taxa de chegada, durações, think time e limites do SLO. A lista completa está na [seção 2.3](#23-variáveis-de-ambiente-disponíveis). Com isso, o mesmo script roda em outro ambiente ou com outra carga sem alteração no código, por exemplo `k6 run -e BASE_URL=http://outro-host:3000 -e PEAK_VUS=50 test/k6/main.test.js`.

### 4.8 Massa de dados em arquivo externo com SharedArray (Data Driven Test)
**Arquivos:** [`test/k6/helpers/test-data.js`](test/k6/helpers/test-data.js), [`test/k6/data/catalog-filters.json`](test/k6/data/catalog-filters.json), [`test/k6/data/shopper-profiles.json`](test/k6/data/shopper-profiles.json)
**Linhas:** [`SharedArray` L6-12](test/k6/helpers/test-data.js#L6-L12), [`perfil sorteado` L13](test/k6/scenarios/shopper-journey.js#L13), [`filtro sorteado` L9](test/k6/scenarios/catalog-browsing.js#L9)
  
Dois arquivos JSON são lidos com `open()` dentro de um `new SharedArray(...)`. Assim, a massa é carregada **uma única vez** e compartilhada, somente para leitura, entre todos os VUs, o que economiza memória.
- `catalog-filters.json` traz termo de busca, categoria e faixa de preço. Esses dados alimentam `GET /search/products` e `GET /products`.
- `shopper-profiles.json` traz nome, sobrenome e quantidade a comprar. Esses dados alimentam o cadastro e o carrinho.

Cada iteração sorteia um registro com `pickRandom()`.

### 4.9 Função `setup`
**Arquivo:** [`test/k6/main.test.js`](test/k6/main.test.js)
**Linhas:** [`setup()` L14-35](test/k6/main.test.js#L14-L35), [`parâmetro setupData` L12](test/k6/scenarios/shopper-journey.js#L12)  

O `setup()` roda **uma vez**, antes dos cenários:
1. Verifica se a API está disponível (`GET /status`) e interrompe o teste com `fail()` se não estiver.
2. Faz login com o usuário administrador e valida o token em `/auth/me`.
3. Percorre 5 páginas de `GET /products` e guarda os IDs dos produtos com estoque.
4. Retorna `{ productIds }`, que o k6 entrega como argumento (`setupData`) à função `shopperJourney`.

### 4.10 Métricas customizadas
**Arquivo:** [`test/k6/metrics/custom-metrics.js`](test/k6/metrics/custom-metrics.js)
**Linhas:** [`declaração` L4-16](test/k6/metrics/custom-metrics.js#L4-L16), [`checkout_*` L14-16](test/k6/requests/orders.requests.js#L14-L16), [`registered_shoppers` L21](test/k6/scenarios/shopper-journey.js#L21), [`shopper_journey_duration` L61](test/k6/scenarios/shopper-journey.js#L61)
  
| Métrica | Tipo | Onde é alimentada | Significado |
|---|---|---|---|
| `checkout_duration` | Trend | `requests/orders.requests.js` | Tempo de resposta do fechamento de pedido |
| `checkout_success` | Rate | `requests/orders.requests.js` | % de pedidos criados com sucesso |
| `shopper_journey_duration` | Trend | `scenarios/shopper-journey.js` | Tempo da jornada de compra somando só as requests, sem o think time |  
| `registered_shoppers` | Counter | `scenarios/shopper-journey.js` | Clientes cadastrados no teste |
| `server_errors` | Counter | `requests/orders.requests.js` | Respostas 5xx recebidas nos endpoints de pedido |

### 4.11 Carga com modelo fechado (quantidade de usuários virtuais)
**Arquivo:** [`test/k6/config/options.js`](test/k6/config/options.js) (cenário `jornada_de_compra`)  
**Linhas:** [`jornada_de_compra` L33-44](test/k6/config/options.js#L33-L44)

Usa o executor **`ramping-vus`**: a carga é definida pela **quantidade de VUs** simultâneos. Cada VU só começa uma nova iteração quando termina a anterior. Por isso, se a API fica lenta, o throughput cai, que é o comportamento de um sistema fechado.

### 4.12 Carga com modelo aberto (throughput)
**Arquivo:** [`test/k6/config/options.js`](test/k6/config/options.js) (cenário `navegacao_catalogo`)
**Linhas:** [`navegacao_catalogo` L48-61](test/k6/config/options.js#L48-L61)

Usa o executor **`ramping-arrival-rate`**: a carga é definida pela **taxa de chegada** (iterações por segundo, com `timeUnit: '1s'`), independente do tempo de resposta. O k6 aloca VUs entre `preAllocatedVUs` e `maxVUs` para manter a taxa. Quando a API degrada e não há VUs livres, o k6 registra `dropped_iterations`, o que mostra que o sistema não sustentou a vazão pedida.

### 4.13 Modularização
**Pasta:** [`test/k6/`](test/k6)
**Linhas:** [`reexport dos módulos` L8-10](test/k6/main.test.js#L8-L10), [`exec` L35](test/k6/config/options.js#L35), [`exec` L50](test/k6/config/options.js#L50)

O teste é dividido em módulos ES6 com responsabilidades separadas:
- `config/`: o que e quanto executar (variáveis de ambiente, cenários, thresholds).
- `requests/`: **como** chamar cada endpoint, com seus checks.
- `scenarios/`: **o fluxo de negócio**, que combina requests.
- `helpers/`: utilitários (cliente HTTP, massa de dados, think time).
- `metrics/`: métricas customizadas.
- `data/`: arquivos de massa de dados.

O [`main.test.js`](test/k6/main.test.js) só reexporta `options` e as funções dos cenários, referenciadas por `exec` em cada cenário, e define o `setup()`.

---

## 5. Bônus – endpoints fora do SLO

Na execução padrão (≈ 95 req/s no total), **4 endpoints** violaram o SLO. O detalhe completo, com requests, trechos de código, métricas, prints e comparação com uma execução de baixa carga, está em [`evidencias/EVIDENCIAS-BONUS.md`](evidencias/EVIDENCIAS-BONUS.md) e em PDF.

| Endpoint | Métrica violada | Resultado | SLO |
|---|---|---|---|
| `GET /search/products` | Latência média | **1,84 s** | ≤ 400 ms |
| `GET /products` | Latência média | **1,60 s** | ≤ 400 ms |
| `POST /orders` | Taxa de erros (HTTP 503) | **87,34%** | ≤ 1% |
| `GET /orders` | Taxa de erros (HTTP 503) | **50,86%** | ≤ 1% |

## 6. Entregáveis

1. **Repositório:** este projeto.
2. **Web Dashboard (HTML):** [`reports/dashboard.html`](reports/dashboard.html). Baixe e abra no navegador.
3. **Bônus:** [`evidencias/EVIDENCIAS-BONUS.md`](evidencias/EVIDENCIAS-BONUS.md) / [`evidencias/EVIDENCIAS-BONUS.pdf`](evidencias/EVIDENCIAS-BONUS.pdf).

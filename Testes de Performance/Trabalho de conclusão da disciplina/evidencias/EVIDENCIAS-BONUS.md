# Relatório de evidências: endpoints fora do SLO

- **Sistema avaliado:** API de eCommerce (Performance Lab), executada localmente em `http://localhost:3000`
- **Ferramenta:** k6 v1.4.2, com o script `test/k6/main.test.js` deste repositório
- **Data da execução:** 13/12/2026

**SLO de referência (todos os endpoints):**
- latência média ≤ **400 ms**
- taxa de erros da aplicação ≤ **1%**

---

## 1. Resumo

Com carga moderada, cerca de **95 requisições/s** somando os dois cenários, **4 endpoints** violaram o SLO. Os mesmos endpoints ficam em ≈50 ms e 0% de erro quando a carga é baixa (≈5 req/s). Isso mostra que o problema **depende da carga** e não da request enviada.

| # | Endpoint | Problema | Medido | SLO | Resultado |
|---|---|---|---|---|---|
| 1 | `GET /search/products` | Latência | **avg 1,84 s** (p95 2,01 s) | avg ≤ 400 ms | ❌ 4,6× acima |
| 2 | `GET /products` | Latência | **avg 1,60 s** (p95 2,51 s) | avg ≤ 400 ms | ❌ 4× acima |
| 3 | `POST /orders` | Erros HTTP 503 | **87,34%** (352 de 403) | ≤ 1% | ❌ |
| 4 | `GET /orders` | Erros HTTP 503 | **50,86%** (205 de 403) | ≤ 1% | ❌ |

Os demais endpoints testados ficaram dentro do SLO, com média abaixo de 20 ms e 0% de erros: `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `GET /categories`, `GET /products/:id`, `GET /products/:id/stock`, `POST /cart/items` e `GET /cart`.

---

## 2. Como o problema foi detectado

### 2.1 Cenários executados

| Cenário | Executor | Carga | Endpoints |
|---|---|---|---|
| `jornada_de_compra` (modelo fechado) | `ramping-vus` | 0 → 20 VUs (30 s) → 20 VUs (1m30s) → 0 (20 s) | register, login, me, categories, search, product, stock, cart, **POST /orders**, **GET /orders** |
| `navegacao_catalogo` (modelo aberto) | `ramping-arrival-rate` | 1 → 40 it/s (30 s) → 40 it/s (1m30s) → 0 (20 s) | **GET /products**, **GET /search/products**, GET /products/:id |

Duração total: **≈2min20s**, **13.563 requisições**, **95,19 req/s** em média.

### 2.2 Thresholds por endpoint

Cada request recebe a tag `endpoint`, e o arquivo `test/k6/config/options.js` cria dois thresholds por endpoint, um de latência e um de erros:

```js
// test/k6/config/options.js
function sloThresholds() {
  const thresholds = {};
  for (const name of ENDPOINTS) {
    thresholds[`http_req_duration{endpoint:${name}}`] = [`avg<${ENV.sloAvgMs}`];   // avg < 400ms
    thresholds[`http_req_failed{endpoint:${name}}`]   = [`rate<${ENV.sloErrorRate}`]; // < 1%
  }
  return thresholds;
}
```

```js
// test/k6/helpers/http-client.js
export function params(endpoint, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return { headers, tags: { endpoint } };
}
```

### 2.3 Comando executado

```bash
# Terminal 1 – API
cd ecommerce_performance_lab_api && npm install && npm start

# Terminal 2 – teste
K6_WEB_DASHBOARD=true K6_WEB_DASHBOARD_EXPORT=reports/dashboard.html \
  k6 run --summary-export reports/summary.json test/k6/main.test.js
```

O k6 terminou com **exit code 99** (thresholds violados):

```
level=error msg="thresholds on metrics 'checkout_success, http_req_duration,
http_req_duration{endpoint:products_list}, http_req_duration{endpoint:search_products},
http_req_failed, http_req_failed{endpoint:orders_create},
http_req_failed{endpoint:orders_list}' have been crossed"
```

---

## 3. Evidências por endpoint

### 3.1 `GET /search/products`: latência média de 1,84 s

**Request enviada** (cenários `navegacao_catalogo` e `jornada_de_compra`). Os filtros vêm da massa `data/catalog-filters.json`.

```http
GET http://localhost:3000/search/products?q=notebook&category=Computers&minPrice=500&maxPrice=5000&limit=10
Content-Type: application/json
```

```js
// test/k6/requests/catalog.requests.js
export function searchProducts({ q, category, minPrice, maxPrice, limit = 10 }) {
  const query = toQuery({ q, category, minPrice, maxPrice, limit });
  const res = http.get(url(`/search/products?${query}`), params('search_products'));
  check(res, {
    'busca: status 200': (r) => r.status === 200,
    'busca: retorna lista de itens': (r) => Array.isArray(safeJson(r, 'items')),
  });
  return res;
}
```

**Métricas** (3.506 requests):

| avg | min | med | p90 | p95 | max | erros |
|---|---|---|---|---|---|---|
| **1,84 s** | 49 ms | 2,00 s | 2,00 s | 2,01 s | 2,03 s | 0% |

**Análise:** a mediana fica em exatamente ≈2 s, com pouca variação. A latência **salta de uma vez** de ≈50 ms para ≈2 s quando a vazão total da API passa de um limite, por volta de 60 req/s. É uma degradação **abrupta**: sem erro, mas com resposta 40× mais lenta. Os checks de status passaram, então o problema é só de desempenho e não aparece em testes funcionais.

### 3.2 `GET /products`: latência média de 1,60 s

**Request enviada** (cenário `navegacao_catalogo`):

```http
GET http://localhost:3000/products?category=Audio&minPrice=50&maxPrice=2000&page=2&limit=20
Content-Type: application/json
```

```js
// test/k6/requests/catalog.requests.js
export function listProducts({ category, minPrice, maxPrice, page = 1, limit = 20 }) {
  const query = toQuery({ category, minPrice, maxPrice, page, limit });
  const res = http.get(url(`/products?${query}`), params('products_list'));
  check(res, {
    'produtos: status 200': (r) => r.status === 200,
    'produtos: resposta paginada': (r) => Array.isArray(safeJson(r, 'items')) && safeJson(r, 'page') === page,
  });
  return res;
}
```

**Métricas** (3.108 requests):

| avg | min | med | p90 | p95 | max | erros |
|---|---|---|---|---|---|---|
| **1,60 s** | 49 ms | 2,49 s | 2,50 s | 2,51 s | 2,54 s | 0% |

**Análise:** aqui a latência cresce em **degraus** à medida que a vazão aumenta durante o ramp-up: ≈50 ms, depois ≈200 ms, ≈800 ms e chega a ≈2,5 s no platô. A média de 1,6 s inclui o início do teste, ainda rápido; no platô praticamente todas as requests levam ≈2,5 s (mediana de 2,49 s). É uma degradação **gradual**.

### 3.3 `POST /orders`: 87,34% de erros (HTTP 503)

**Request enviada** (cenário `jornada_de_compra`, depois de adicionar um item ao carrinho). Usa o token obtido no login do usuário recém-cadastrado.

```http
POST http://localhost:3000/orders
Content-Type: application/json
Authorization: Bearer <token retornado por POST /auth/login>
```

```js
// test/k6/requests/orders.requests.js
export function createOrder(token) {
  const res = http.post(url('/orders'), null, params('orders_create', token));
  const created = check(res, {
    'pedido: criado (201)': (r) => r.status === 201,
    'pedido: status inicial PENDING': (r) => safeJson(r, 'status') === 'PENDING',
  });
  checkoutDuration.add(res.timings.duration);
  checkoutSuccess.add(created);
  if (res.status >= 500) serverErrors.add(1, { endpoint: 'orders_create' });
  return safeJson(res, 'id');
}
```

**Resposta recebida nas falhas:**

```http
HTTP/1.1 503 Service Unavailable
{"error":"Falha temporária ao processar a solicitação"}
```

**Métricas:**

| Métrica | Valor |
|---|---|
| `http_req_failed{endpoint:orders_create}` | **87,34%** (352 de 403) |
| `checkout_success` (métrica customizada) | **12,65%** (51 de 403) |
| check `pedido: criado (201)` | 12% ✓ 51 / ✗ 352 |
| latência média | 52 ms (dentro do SLO) |

**Por que são erros da aplicação e não do teste:**
1. Cada pedido é feito por um usuário **novo**, com token válido. O `GET /auth/me` anterior passou em 100% dos casos.
2. O carrinho **não estava vazio**: `POST /cart/items` teve 100% de sucesso (201) e o check `carrinho: contém o produto` passou.
3. O produto **tinha estoque**: a quantidade é limitada pelo `GET /products/:id/stock`, que passou em 100%.
4. O código retornado é **503** (erro do servidor), não 400 (carrinho vazio) nem 409 (sem estoque), que seriam erros de negócio causados pela request.
5. Com baixa carga, **a mesma request tem 0% de erro** (seção 4).

**Análise:** é o endpoint mais crítico, porque é o **fechamento da compra**. A API passa a recusar quase 9 em cada 10 pedidos assim que a vazão passa de um limite baixo, de cerca de 10 req/s.

### 3.4 `GET /orders`: 50,86% de erros (HTTP 503)

**Request enviada** (cenário `jornada_de_compra`, logo depois de criar o pedido):

```http
GET http://localhost:3000/orders
Content-Type: application/json
Authorization: Bearer <token retornado por POST /auth/login>
```

```js
// test/k6/requests/orders.requests.js
export function listOrders(token) {
  const res = http.get(url('/orders'), params('orders_list', token));
  check(res, {
    'pedidos: status 200': (r) => r.status === 200,
    'pedidos: lista retornada': (r) => Array.isArray(safeJson(r, 'items')),
  });
  if (res.status >= 500) serverErrors.add(1, { endpoint: 'orders_list' });
  return res;
}
```

**Métricas:**

| Métrica | Valor |
|---|---|
| `http_req_failed{endpoint:orders_list}` | **50,86%** (205 de 403) |
| check `pedidos: status 200` | 49% ✓ 198 / ✗ 205 |
| latência média | 51,8 ms (dentro do SLO) |

**Análise:** é uma consulta simples e sem parâmetros, com token válido, que deveria sempre retornar 200, mesmo com lista vazia. Metade das chamadas retornou **503**. A taxa de erro cresce conforme a vazão aumenta, em degradação **gradual**. Somando os dois endpoints de pedido, o contador customizado `server_errors` registrou **557 respostas 5xx**.

---

## 4. Prova de que o problema depende da carga (baseline)

O mesmo script foi executado com **carga mínima**: 1 VU e 1 iteração/s, cerca de 5 req/s.

```bash
k6 run -e PEAK_VUS=1 -e ARRIVAL_RATE=1 -e RAMP_UP=5s -e PLATEAU=20s -e RAMP_DOWN=5s test/k6/main.test.js
```

| Endpoint | Baixa carga (≈5 req/s) | Carga moderada (≈95 req/s) |
|---|---|---|
| `GET /search/products` | avg **51,6 ms**, 0% erros | avg **1,84 s**, 0% erros |
| `GET /products` | avg **51,9 ms**, 0% erros | avg **1,60 s**, 0% erros |
| `POST /orders` | avg 51,9 ms, **0% erros** | avg 52 ms, **87,34% erros** |
| `GET /orders` | avg 51,3 ms, **0% erros** | avg 51,8 ms, **50,86% erros** |

Na baseline **todos os thresholds passaram** (exit code 0). As requests, os dados e o fluxo são idênticos; só a carga mudou. Portanto, as violações são **problemas de desempenho e resiliência da API sob carga**, e não falhas do script de teste.

---

## 5. Prints

### 5.1 Thresholds violados (saída do k6)
![Thresholds](img/02-thresholds-carga.png)

### 5.2 Métricas HTTP por endpoint (os 4 endpoints com problema estão destacados)
![Métricas por endpoint](img/03-metricas-por-endpoint-carga.png)

### 5.3 Baseline com baixa carga (mesmos endpoints dentro do SLO)
![Baseline](img/04-baseline-baixa-carga.png)

### 5.4 Web Dashboard: visão geral
Os gráficos mostram a duração p95 subindo para ≈2,5 s e a taxa de falhas em torno de 4%, junto com o aumento da vazão durante o ramp-up.

![Dashboard](img/05-dashboard-overview-topo.png)

### 5.5 Web Dashboard completo
![Dashboard completo](img/01-dashboard-overview.png)

---

## 6. Sintomas secundários observados

- **`dropped_iterations` ≈ 1.500 no modelo aberto:** com `GET /products` e `GET /search/products` levando ≈2 s, os 120 VUs máximos não deram conta da taxa de 40 iterações/s. Parte das iterações planejadas não foi executada, ou seja, a API **não sustentou a vazão solicitada**.
- **`shopper_journey_duration`:** p95 de 2,18 s, contra ≈190 ms na baseline, puxado pela busca lenta dentro da jornada de compra.
- **`checks`:** 95,8% de sucesso. Todas as falhas estão nos endpoints de pedido.

## 7. Arquivos de evidência

| Arquivo | Conteúdo |
|---|---|
| `reports/dashboard.html` | Web Dashboard exportado da execução com carga |
| `reports/summary.json` | Resumo completo da execução (`--summary-export`) |
| `evidencias/k6-console-output.txt` | Saída completa do k6 na execução com carga |
| `evidencias/k6-baseline-baixa-carga.txt` | Saída completa do k6 na execução de baseline |
| `evidencias/img/` | Prints usados neste documento |

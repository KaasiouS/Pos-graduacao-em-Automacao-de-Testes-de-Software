import http from 'k6/http';
import { check, fail } from 'k6';
import { ENV } from './config/env.js';
import { login, whoAmI } from './requests/auth.requests.js';
import { listProducts } from './requests/catalog.requests.js';
import { safeJson, url } from './helpers/http-client.js';

export { options } from './config/options.js';
export { shopperJourney } from './scenarios/shopper-journey.js';
export { catalogBrowsing } from './scenarios/catalog-browsing.js';

// Executada uma única vez, antes dos cenários. Valida o ambiente e prepara
// os dados compartilhados por todos os VUs (IDs de produtos com estoque).
export function setup() {
  const health = http.get(url('/status'), { tags: { endpoint: 'status' } });
  if (!check(health, { 'setup: API disponível': (r) => r.status === 200 })) {
    fail(`API indisponível em ${ENV.baseUrl}. Suba a API antes de executar o teste.`);
  }

  const adminToken = login(ENV.adminEmail, ENV.adminPassword);
  if (!adminToken) fail('Não foi possível autenticar o usuário administrador.');
  whoAmI(adminToken, ENV.adminEmail);

  const productIds = [];
  for (let page = 1; page <= 5; page++) {
    const res = listProducts({ page, limit: 100 });
    for (const product of safeJson(res, 'items') || []) {
      if (product.stock >= 20) productIds.push(product.id);
    }
  }
  if (productIds.length === 0) fail('Nenhum produto com estoque encontrado.');

  console.log(`setup: ${productIds.length} produtos disponíveis para a jornada de compra em ${ENV.baseUrl}`);
  return { productIds };
}

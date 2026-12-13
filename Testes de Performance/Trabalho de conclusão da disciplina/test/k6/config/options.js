import { ENV } from './env.js';

// Endpoints monitorados individualmente. Cada request recebe a tag `endpoint`
// com um destes nomes e ganha thresholds próprios baseados no SLO.
export const ENDPOINTS = [
  'auth_register',
  'auth_login',
  'auth_me',
  'categories_list',
  'products_list',
  'product_detail',
  'product_stock',
  'search_products',
  'cart_add_item',
  'cart_get',
  'orders_create',
  'orders_list',
];

function sloThresholds() {
  const thresholds = {};
  for (const name of ENDPOINTS) {
    thresholds[`http_req_duration{endpoint:${name}}`] = [`avg<${ENV.sloAvgMs}`];
    thresholds[`http_req_failed{endpoint:${name}}`] = [`rate<${ENV.sloErrorRate}`];
  }
  return thresholds;
}

export const options = {
  scenarios: {
    // Modelo FECHADO: a carga é definida pela quantidade de VUs.
    // Rampup -> platô -> Rampdown através de `stages`.
    jornada_de_compra: {
      executor: 'ramping-vus',
      exec: 'shopperJourney',
      startVUs: 0,
      stages: [
        { duration: ENV.rampUp, target: ENV.peakVus },
        { duration: ENV.plateau, target: ENV.peakVus },
        { duration: ENV.rampDown, target: 0 },
      ],
      gracefulRampDown: '10s',
      tags: { modelo: 'fechado' },
    },

    // Modelo ABERTO: a carga é definida pelo throughput (iterações por segundo),
    // independentemente do tempo de resposta da API.
    navegacao_catalogo: {
      executor: 'ramping-arrival-rate',
      exec: 'catalogBrowsing',
      startRate: 1,
      timeUnit: '1s',
      preAllocatedVUs: ENV.preAllocatedVus,
      maxVUs: ENV.maxVus,
      stages: [
        { duration: ENV.rampUp, target: ENV.arrivalRate },
        { duration: ENV.plateau, target: ENV.arrivalRate },
        { duration: ENV.rampDown, target: 0 },
      ],
      tags: { modelo: 'aberto' },
    },
  },

  thresholds: {
    // Visão global do SLO
    http_req_duration: [`avg<${ENV.sloAvgMs}`],
    http_req_failed: [`rate<${ENV.sloErrorRate}`],
    checks: ['rate>0.95'],

    // Métricas customizadas
    checkout_duration: [`avg<${ENV.sloAvgMs}`],
    checkout_success: ['rate>0.99'],
    shopper_journey_duration: ['p(95)<8000'],

    // SLO por endpoint
    ...sloThresholds(),
  },

  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)'],
};

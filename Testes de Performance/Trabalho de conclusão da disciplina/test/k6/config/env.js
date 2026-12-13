// Centraliza a leitura das variáveis de ambiente (__ENV) com valores padrão,
// permitindo executar o teste sem nenhum parâmetro ou sobrescrevendo via `-e CHAVE=valor`.

function asNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export const ENV = {
  baseUrl: (__ENV.BASE_URL || 'http://localhost:3000').replace(/\/$/, ''),

  adminEmail: __ENV.ADMIN_EMAIL || 'admin@ecommerce.local',
  adminPassword: __ENV.ADMIN_PASSWORD || '123456',

  // Modelo fechado (usuários virtuais)
  peakVus: asNumber(__ENV.PEAK_VUS, 20),
  rampUp: __ENV.RAMP_UP || '30s',
  plateau: __ENV.PLATEAU || '1m30s',
  rampDown: __ENV.RAMP_DOWN || '20s',

  // Modelo aberto (throughput)
  arrivalRate: asNumber(__ENV.ARRIVAL_RATE, 40),
  preAllocatedVus: asNumber(__ENV.PRE_ALLOCATED_VUS, 30),
  maxVus: asNumber(__ENV.MAX_VUS, 120),

  // Think time (segundos)
  thinkMin: asNumber(__ENV.THINK_MIN, 0.5),
  thinkMax: asNumber(__ENV.THINK_MAX, 1.5),

  // SLO definido para a API
  sloAvgMs: asNumber(__ENV.SLO_AVG_MS, 400),
  sloErrorRate: asNumber(__ENV.SLO_ERROR_RATE, 0.01),
};

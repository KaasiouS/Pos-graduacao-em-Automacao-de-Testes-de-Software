import { SharedArray } from 'k6/data';
import exec from 'k6/execution';

// Massa de dados externa carregada UMA vez e compartilhada (somente leitura)
// entre todos os VUs, economizando memória (Data Driven Test).
export const catalogFilters = new SharedArray('filtros do catálogo', () =>
  JSON.parse(open('../data/catalog-filters.json')),
);

export const shopperProfiles = new SharedArray('perfis de compradores', () =>
  JSON.parse(open('../data/shopper-profiles.json')),
);

export function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

// Gera dados únicos para o cadastro: combina o id global da iteração (único em
// toda a execução), o timestamp e um sufixo aleatório, evitando e-mail duplicado.
export function buildUniqueShopper(profile) {
  const uniqueId = `${exec.scenario.iterationInTest}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  return {
    name: `${profile.firstName} ${profile.lastName}`,
    email: `${profile.firstName}.${profile.lastName}.${uniqueId}@perf.k6.test`
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase(),
    password: `Pwd#${uniqueId}`,
  };
}

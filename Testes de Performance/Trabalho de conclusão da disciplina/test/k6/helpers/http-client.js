import { ENV } from '../config/env.js';

export const url = (path) => `${ENV.baseUrl}${path}`;

// Monta os parâmetros de cada request: tag `endpoint` (usada nos thresholds por
// endpoint) e, quando informado, o header Authorization com o token JWT.
export function params(endpoint, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return { headers, tags: { endpoint } };
}

export function safeJson(response, selector) {
  try {
    return response.json(selector);
  } catch (_) {
    return undefined;
  }
}

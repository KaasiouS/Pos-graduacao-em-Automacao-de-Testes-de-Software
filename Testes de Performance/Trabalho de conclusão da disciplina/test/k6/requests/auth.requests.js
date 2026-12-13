import http from 'k6/http';
import { check } from 'k6';
import { params, safeJson, url } from '../helpers/http-client.js';

export function registerShopper(shopper) {
  const res = http.post(url('/auth/register'), JSON.stringify(shopper), params('auth_register'));
  check(res, {
    'cadastro: status 201': (r) => r.status === 201,
    'cadastro: e-mail retornado igual ao enviado': (r) => safeJson(r, 'user.email') === shopper.email,
  });
  return res;
}

// Retorna o token JWT para ser reaproveitado nas próximas requests.
export function login(email, password) {
  const res = http.post(url('/auth/login'), JSON.stringify({ email, password }), params('auth_login'));
  check(res, {
    'login: status 200': (r) => r.status === 200,
    'login: token JWT recebido': (r) => typeof safeJson(r, 'token') === 'string',
  });
  return safeJson(res, 'token');
}

export function whoAmI(token, expectedEmail) {
  const res = http.get(url('/auth/me'), params('auth_me', token));
  check(res, {
    'auth/me: status 200': (r) => r.status === 200,
    'auth/me: token pertence ao usuário cadastrado': (r) => safeJson(r, 'user.email') === expectedEmail,
  });
  return res;
}

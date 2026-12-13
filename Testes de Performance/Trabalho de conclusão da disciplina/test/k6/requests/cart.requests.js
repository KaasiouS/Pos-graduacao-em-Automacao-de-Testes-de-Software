import http from 'k6/http';
import { check } from 'k6';
import { params, safeJson, url } from '../helpers/http-client.js';

export function addItemToCart(token, productId, quantity) {
  const res = http.post(
    url('/cart/items'),
    JSON.stringify({ productId, quantity }),
    params('cart_add_item', token),
  );
  check(res, {
    'carrinho: item adicionado (201)': (r) => r.status === 201,
    'carrinho: contém o produto': (r) =>
      (safeJson(r, 'items') || []).some((item) => item.productId === productId),
  });
  return res;
}

export function getCart(token) {
  const res = http.get(url('/cart'), params('cart_get', token));
  check(res, {
    'carrinho: status 200': (r) => r.status === 200,
  });
  return safeJson(res, 'items') || [];
}

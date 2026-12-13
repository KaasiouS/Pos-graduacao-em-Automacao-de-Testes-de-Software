import http from 'k6/http';
import { check } from 'k6';
import { params, safeJson, url } from '../helpers/http-client.js';
import { checkoutDuration, checkoutSuccess, serverErrors } from '../metrics/custom-metrics.js';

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

export function listOrders(token) {
  const res = http.get(url('/orders'), params('orders_list', token));
  check(res, {
    'pedidos: status 200': (r) => r.status === 200,
    'pedidos: lista retornada': (r) => Array.isArray(safeJson(r, 'items')),
  });
  if (res.status >= 500) serverErrors.add(1, { endpoint: 'orders_list' });
  return res;
}

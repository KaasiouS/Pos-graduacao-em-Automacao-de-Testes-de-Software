import http from 'k6/http';
import { check } from 'k6';
import { params, safeJson, url } from '../helpers/http-client.js';

function toQuery(filters) {
  return Object.entries(filters)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&');
}

export function listCategories() {
  const res = http.get(url('/categories'), params('categories_list'));
  check(res, {
    'categorias: status 200': (r) => r.status === 200,
    'categorias: lista não vazia': (r) => (safeJson(r, 'items') || []).length > 0,
  });
  return res;
}

export function listProducts({ category, minPrice, maxPrice, page = 1, limit = 20 }) {
  const query = toQuery({ category, minPrice, maxPrice, page, limit });
  const res = http.get(url(`/products?${query}`), params('products_list'));
  check(res, {
    'produtos: status 200': (r) => r.status === 200,
    'produtos: resposta paginada': (r) => Array.isArray(safeJson(r, 'items')) && safeJson(r, 'page') === page,
  });
  return res;
}

export function searchProducts({ q, category, minPrice, maxPrice, limit = 10 }) {
  const query = toQuery({ q, category, minPrice, maxPrice, limit });
  const res = http.get(url(`/search/products?${query}`), params('search_products'));
  check(res, {
    'busca: status 200': (r) => r.status === 200,
    'busca: retorna lista de itens': (r) => Array.isArray(safeJson(r, 'items')),
  });
  return res;
}

export function getProduct(productId) {
  const res = http.get(url(`/products/${productId}`), params('product_detail'));
  check(res, {
    'produto: status 200': (r) => r.status === 200,
    'produto: id corresponde ao solicitado': (r) => safeJson(r, 'id') === productId,
  });
  return res;
}

export function getStock(productId) {
  const res = http.get(url(`/products/${productId}/stock`), params('product_stock'));
  check(res, {
    'estoque: status 200': (r) => r.status === 200,
    'estoque: quantidade numérica': (r) => typeof safeJson(r, 'stock') === 'number',
  });
  return safeJson(res, 'stock');
}

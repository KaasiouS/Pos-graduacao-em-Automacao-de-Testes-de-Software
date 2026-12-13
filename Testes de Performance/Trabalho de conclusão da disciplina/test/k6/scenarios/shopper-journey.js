import { group } from 'k6';
import { login, registerShopper, whoAmI } from '../requests/auth.requests.js';
import { getProduct, getStock, listCategories, searchProducts } from '../requests/catalog.requests.js';
import { addItemToCart, getCart } from '../requests/cart.requests.js';
import { createOrder, listOrders } from '../requests/orders.requests.js';
import { buildUniqueShopper, catalogFilters, pickRandom, shopperProfiles } from '../helpers/test-data.js';
import { thinkTime } from '../helpers/think-time.js';
import { registeredShoppers, shopperJourneyDuration } from '../metrics/custom-metrics.js';

// Jornada completa de um cliente novo (executada no modelo fechado):
// cadastro -> login -> navegação -> carrinho -> pedido.
export function shopperJourney(setupData) {
  const profile = pickRandom(shopperProfiles);
  const shopper = buildUniqueShopper(profile);
  let token;
  let busyTime = 0; // tempo gasto em requests, sem o think time

  group('01. Cadastro e autenticação', () => {
    const start = Date.now();
    const res = registerShopper(shopper);
    if (res.status === 201) registeredShoppers.add(1);
    token = login(shopper.email, shopper.password);
    if (token) whoAmI(token, shopper.email);
    busyTime += Date.now() - start;
  });

  if (!token) return;
  thinkTime();

  group('02. Navegação no catálogo', () => {
    const start = Date.now();
    listCategories();
    searchProducts(pickRandom(catalogFilters));
    busyTime += Date.now() - start;
  });

  thinkTime();

  // Produto escolhido entre os IDs coletados na função setup().
  const productId = pickRandom(setupData.productIds);

  group('03. Produto e carrinho', () => {
    const start = Date.now();
    getProduct(productId);
    const stock = getStock(productId);
    const quantity = Math.min(profile.quantity, stock || 1);
    addItemToCart(token, productId, quantity);
    getCart(token);
    busyTime += Date.now() - start;
  });

  thinkTime();

  group('04. Fechamento do pedido', () => {
    const start = Date.now();
    createOrder(token);
    listOrders(token);
    busyTime += Date.now() - start;
  });

  shopperJourneyDuration.add(busyTime);
  thinkTime();
}

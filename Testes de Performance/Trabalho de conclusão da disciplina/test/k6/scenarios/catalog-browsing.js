import { group } from 'k6';
import { getProduct, listProducts, searchProducts } from '../requests/catalog.requests.js';
import { catalogFilters, pickRandom } from '../helpers/test-data.js';
import { safeJson } from '../helpers/http-client.js';
import { thinkTime } from '../helpers/think-time.js';

// Visitante anônimo navegando pela vitrine (executado no modelo aberto).
export function catalogBrowsing() {
  const filter = pickRandom(catalogFilters);

  group('Vitrine: listagem, busca e detalhe', () => {
    const page = 1 + Math.floor(Math.random() * 3);
    const listing = listProducts({ category: filter.category, minPrice: filter.minPrice, maxPrice: filter.maxPrice, page });

    thinkTime(0.2, 0.6);
    searchProducts(filter);

    // Reaproveita o ID de um produto retornado pela listagem anterior.
    const items = safeJson(listing, 'items') || [];
    if (items.length > 0) {
      thinkTime(0.2, 0.6);
      getProduct(pickRandom(items).id);
    }
  });
}

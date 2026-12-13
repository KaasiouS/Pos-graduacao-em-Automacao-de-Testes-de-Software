import { Counter, Rate, Trend } from 'k6/metrics';

// Tempo de resposta do fechamento de pedido (POST /orders) – métrica de negócio.
export const checkoutDuration = new Trend('checkout_duration', true);

// Percentual de pedidos criados com sucesso.
export const checkoutSuccess = new Rate('checkout_success');

// Tempo total da jornada de compra (cadastro -> pedido), sem contar o think time.
export const shopperJourneyDuration = new Trend('shopper_journey_duration', true);

// Quantidade de clientes cadastrados durante o teste.
export const registeredShoppers = new Counter('registered_shoppers');

// Quantidade de respostas 5xx recebidas (falhas da aplicação).
export const serverErrors = new Counter('server_errors');

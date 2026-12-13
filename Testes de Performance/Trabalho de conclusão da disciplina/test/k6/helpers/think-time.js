import { sleep } from 'k6';
import { ENV } from '../config/env.js';

// Simula a pausa de um usuário real entre uma ação e outra (Think Time).
export function thinkTime(min = ENV.thinkMin, max = ENV.thinkMax) {
  sleep(min + Math.random() * (max - min));
}

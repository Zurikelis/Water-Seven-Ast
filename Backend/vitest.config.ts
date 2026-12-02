import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    globalSetup: ['./test/setup-integration-template.ts'],
    // El primer arranque de la app en cada archivo tarda varios segundos con workers en paralelo;
    // el límite por defecto (5000 ms) producía fallos intermitentes sin relación con el código probado.
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});

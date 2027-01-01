import { test as base, expect } from '@playwright/test';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { isAllowedRequest, isViteSocket } = require('./policy.cjs');

export * from '@playwright/test';
export { expect };

export const test = base.extend<{ networkGuard: void }>({
  networkGuard: [
    async ({ context }, use) => {
      const blocked: string[] = [];
      const origin = `http://localhost:${process.env.E2E_PORT}`;

      await context.route('**/*', async (route) => {
        const request = route.request();

        if (isAllowedRequest(request.url(), request.method(), request.resourceType(), origin)) {
          await route.continue();
        } else {
          blocked.push(`${request.method()} ${request.url()}`);
          await route.abort('blockedbyclient');
        }
      });
      await context.routeWebSocket('**/*', (socket) => {
        if (isViteSocket(socket.url(), process.env.E2E_PORT)) {
          socket.connectToServer();
        } else {
          blocked.push(`WebSocket ${socket.url()}`);
          socket.close();
        }
      });
      await use();
      expect(blocked, `Guard blocked unexpected network requests:\n${blocked.join('\n')}`).toEqual(
        []
      );
    },
    { auto: true },
  ],
});

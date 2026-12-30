import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'real-stack-instance-proof',
      configureServer(server) {
        server.middlewares.use('/__real_stack_ready', (_req, res) => {
          res.end(process.env.REAL_STACK_INSTANCE);
        });
      },
    },
  ],
});

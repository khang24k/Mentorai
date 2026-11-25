import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const gatewayTarget = env.VITE_API_GATEWAY_URL || 'http://localhost:8000';

  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 3000,
      host: '127.0.0.1',
      fs: {
        allow: ['..', '../..'],
      },
      proxy: {
        '/api': {
          target: gatewayTarget,
          changeOrigin: true,
        },
      },
    },
  };
});

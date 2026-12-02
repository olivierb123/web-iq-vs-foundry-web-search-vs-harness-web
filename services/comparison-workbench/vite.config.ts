import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export function resolveGatewayTarget(value = 'http://127.0.0.1:8787'): string {
  const invalidConfiguration = () => new Error('Invalid local gateway proxy configuration. Use an HTTP 127.0.0.1 origin with a valid port.');
  if (!/^http:\/\/127\.0\.0\.1(?::[1-9]\d{0,4})?\/?$/.test(value)) throw invalidConfiguration();
  try {
    const target = new URL(value);
    if (target.port && (Number(target.port) < 1 || Number(target.port) > 65535)) throw invalidConfiguration();
    return target.origin;
  } catch {
    throw invalidConfiguration();
  }
}

const proxy = {
  '/api': {
    target: resolveGatewayTarget(process.env.COMPARISON_GATEWAY_URL),
    changeOrigin: false,
    followRedirects: false,
    ws: false,
  },
};

export default defineConfig({
  plugins: [react()],
  server: { host: true, allowedHosts: true, strictPort: false, proxy },
  preview: { host: '127.0.0.1', proxy },
});
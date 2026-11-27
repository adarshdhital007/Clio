import { createAuthMiddleware } from './server/auth.mjs';

export default function authPlugin() {
  const handler = createAuthMiddleware();

  return {
    name: 'clio-auth-plugin',
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler);
    },
  };
}
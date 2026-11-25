import { Router } from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { env } from '../config/env';
import { matchesRoutePrefix, proxyConfigs } from '../config/proxy.config';
import { ApiResponse } from '../types';
import { logger } from '../utils/logger';

export const proxyRoutes = Router();

proxyConfigs.forEach((config) => {
  proxyRoutes.use(
    createProxyMiddleware({
      target: config.target,
      changeOrigin: true,
      pathFilter: (pathname) => matchesRoutePrefix(pathname, config.context),
      on: {
        proxyReq: (proxyReq, req) => {
          const userIdHeader = req.headers['x-user-id'];
          const userId = Array.isArray(userIdHeader) ? userIdHeader[0] : userIdHeader;

          if (typeof userId === 'string' && userId.trim()) {
            proxyReq.setHeader('X-User-Id', userId.trim());
          } else {
            proxyReq.removeHeader('x-user-id');
          }

          if (env.NODE_ENV !== 'production') {
            logger.info(`Proxying ${req.method} ${req.url} -> ${config.target}${req.url}`);
          }
        },
        proxyRes: (proxyRes, _req, res) => {
          if (config.isSSE) {
            proxyRes.headers['x-accel-buffering'] = 'no';
            res.setHeader('X-Accel-Buffering', 'no');
            if (!proxyRes.headers['cache-control']) {
              proxyRes.headers['cache-control'] = 'no-cache';
              res.setHeader('Cache-Control', 'no-cache');
            }
          }
        },
        error: (err, _req, res: any) => {
          logger.error(`Proxy error on ${config.context}: ${err.message}`);
          if (res.headersSent) return;

          const response: ApiResponse = {
            success: false,
            error: {
              code: 'ERR_SYS_503',
              message: 'Service Unavailable',
              ...(env.NODE_ENV !== 'production' ? { details: err.message } : {}),
            },
          };

          if (typeof res.status === 'function') {
            res.status(503).json(response);
          } else if (typeof res.writeHead === 'function') {
            res.writeHead(503, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(response));
          }
        },
      },
    })
  );
});

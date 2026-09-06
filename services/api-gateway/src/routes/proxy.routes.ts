import { Router } from 'express';
import { createProxyMiddleware, fixRequestBody } from 'http-proxy-middleware';
import { proxyConfigs } from '../config/proxy.config';
import { logger } from '../utils/logger';
import { ApiResponse } from '../types';

export const proxyRoutes = Router();

proxyConfigs.forEach(config => {
  proxyRoutes.use(
    createProxyMiddleware({
      target: config.target,
      changeOrigin: true,
      pathFilter: config.context,
      pathRewrite: config.pathRewrite,
      on: {
        proxyReq: (proxyReq, req: any, res) => {
          logger.info(`Proxying request: ${req.method} ${req.url} -> ${config.target}${req.url}`);
          // Fix body parser issues if bodyParser was used before proxy
          fixRequestBody(proxyReq, req);
        },
        proxyRes: (proxyRes, req, res) => {
          if (config.isSSE) {
            res.setHeader('X-Accel-Buffering', 'no');
          }
        },
        error: (err, req, res: any) => {
          logger.error(`Proxy Error on ${config.context}: ${err.message}`);
          if (!res.headersSent) {
            const response: ApiResponse = {
              success: false,
              error: {
                code: 'ERR_SYS_503',
                message: 'Service Unavailable',
                details: err.message,
              }
            };
            res.status(503).json(response);
          }
        }
      }
    })
  );
});

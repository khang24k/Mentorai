import { env } from './env';

export interface ProxyConfig {
  context: string;
  target: string;
  pathRewrite?: Record<string, string>;
  isSSE?: boolean;
}

export const proxyConfigs: ProxyConfig[] = [
  {
    context: '/api/v1/auth',
    target: env.AUTH_SERVICE_URL,
  },
  {
    context: '/api/v1/academic',
    target: env.ACADEMIC_SERVICE_URL,
  },
  {
    context: '/api/v1/tasks',
    target: env.ACADEMIC_SERVICE_URL,
  },
  {
    context: '/api/v1/ai',
    target: env.AI_SERVICE_URL,
    isSSE: true,
  },
  {
    context: '/api/v1/notifications',
    target: env.ACADEMIC_SERVICE_URL,
  },
  {
    context: '/api/v1/study-sessions',
    target: env.ACADEMIC_SERVICE_URL,
  },
  {
    context: '/api/v1/analytics',
    target: env.ACADEMIC_SERVICE_URL,
  }
];

import { env } from './env';

export interface ProxyRouteConfig {
  context: string;
  target: string;
  isSSE?: boolean;
}

export const proxyConfigs: ProxyRouteConfig[] = [
  {
    context: '/api/v1/auth',
    target: env.AUTH_SERVICE_URL,
  },
  {
    context: '/api/v1/users',
    target: env.AUTH_SERVICE_URL,
  },
  {
    context: '/api/v1/academic',
    target: env.ACADEMIC_SERVICE_URL,
  },
  {
    context: '/api/v1/tasks',
    target: env.TASK_SERVICE_URL,
  },
  {
    context: '/api/v1/calendar',
    target: env.TASK_SERVICE_URL,
  },
  {
    context: '/api/v1/ai',
    target: env.AI_SERVICE_URL,
    isSSE: true,
  },
];

/** Matches an exact segment boundary so `/api/v1/tasks-evil` does not match `/api/v1/tasks`. */
export const matchesRoutePrefix = (pathname: string, context: string): boolean => {
  const cleanPath = pathname.split('?')[0];
  return cleanPath === context || cleanPath.startsWith(`${context}/`);
};

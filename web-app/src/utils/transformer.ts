export const snakeToCamel = (str: string): string =>
  str.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());

export const camelToSnake = (str: string): string =>
  str.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

export const mapStatusToFrontend = (status: string): string => {
  if (status === 'todo') return 'Todo';
  if (status === 'in_progress') return 'In Progress';
  if (status === 'completed') return 'Completed';
  return status;
};

export const mapStatusToBackend = (status: string): string => {
  if (status === 'Todo') return 'todo';
  if (status === 'In Progress') return 'in_progress';
  if (status === 'Completed') return 'completed';
  return status;
};

export const mapPriorityToFrontend = (priority: string): string => {
  if (priority === 'low') return 'Low';
  if (priority === 'medium') return 'Medium';
  if (priority === 'high') return 'High';
  return priority;
};

export const mapPriorityToBackend = (priority: string): string => {
  if (priority === 'Low') return 'low';
  if (priority === 'Medium') return 'medium';
  if (priority === 'High') return 'high';
  return priority;
};

export const transformKeys = (obj: any, fn: (key: string) => string): any => {
  if (obj === null || typeof obj !== 'object' || obj instanceof Date) {
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map(item => transformKeys(item, fn));
  }

  const result: Record<string, any> = {};
  for (const key in obj) {
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      if (key === '_count' && fn === snakeToCamel) {
        if (obj[key] && typeof obj[key].tasks === 'number') {
          result['taskCount'] = obj[key].tasks;
        }
        continue;
      }

      if (key === 'subject' && obj[key] && typeof obj[key].name === 'string' && fn === snakeToCamel) {
        result['subjectName'] = obj[key].name;
      }

      let newKey = fn(key);
      let value = obj[key];

      if (newKey === 'status' && typeof value === 'string') {
        value = fn === snakeToCamel ? mapStatusToFrontend(value) : mapStatusToBackend(value);
      } else if (newKey === 'priority' && typeof value === 'string') {
        value = fn === snakeToCamel ? mapPriorityToFrontend(value) : mapPriorityToBackend(value);
      }

      result[newKey] = transformKeys(value, fn);
    }
  }
  return result;
};

export const toFrontend = (data: any): any => {
  return transformKeys(data, snakeToCamel);
};

export const toBackend = (data: any): any => {
  return transformKeys(data, camelToSnake);
};

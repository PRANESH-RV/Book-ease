export function getApiErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (['ECONNABORTED', 'ETIMEDOUT'].includes(error?.code)) {
    return 'The request timed out. Please check your connection and try again.';
  }
  if (error?.request && !error.response) {
    return 'Unable to reach BookEase. Please check your connection and try again.';
  }

  const data = error?.response?.data;
  if (typeof data?.detail === 'string') {
    return data.detail;
  }
  if (data && typeof data === 'object') {
    for (const value of Object.values(data)) {
      if (typeof value === 'string') {
        return value;
      }
      if (Array.isArray(value) && value.length > 0) {
        return String(value[0]);
      }
    }
  }
  return fallback;
}

import Redis from "ioredis";

export function createNativeRedis(url: string) {
  const client = new Redis(url, {
    lazyConnect: true,
    enableOfflineQueue: false,
    enableReadyCheck: false,
    connectTimeout: 1500,
    socketTimeout: 2000,
    commandTimeout: 2000,
    maxRetriesPerRequest: 0,
    retryStrategy: () => null
  });
  client.on("error", () => {
    // Callers report sanitized errors instead of logging connection details.
  });
  return client;
}

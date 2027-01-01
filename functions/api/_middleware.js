export function onRequest({ request, env, next }) {
  const { hostname } = new URL(request.url);
  const kv = env.HOTPICK_EVENTS;
  if (kv && hostname.endsWith(".hotpick-radar.pages.dev")) {
    // Preview와 운영이 같은 KV를 사용해도 집계 키를 공유하지 않는다.
    env.HOTPICK_EVENTS = {
      get: (key, ...args) => kv.get("preview:coupang-search:" + key, ...args),
      put: (key, ...args) => kv.put("preview:coupang-search:" + key, ...args)
    };
  }
  return next();
}

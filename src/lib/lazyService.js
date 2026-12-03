// Stand-in for a service module whose methods are all async: the module (and what it pulls in, such as
// supabase-js, fuse.js and the profanity filter) loads on the first call instead of with the app shell.
export const lazyService = (load) =>
  new Proxy(
    {},
    {
      get:
        (_target, method) =>
        async (...args) => {
          const service = (await load()).default;
          return service[method](...args);
        },
    },
  );

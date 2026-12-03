import { lazy, useState } from "react";
import { loadSupabase } from "./supabase/client.js";

// Route pages that can be fetched ahead of time (on hover, on idle, and before the first render).
// A page whose chunk is already loaded renders directly. `lazy` alone always suspends once, even from cache,
// and React then holds the real page back for ~300ms behind the skeleton.
const routes = [];

/** `live`: the page talks to the database on mount, so supabase-js is fetched alongside its chunk. */
export function lazyPage(pattern, load, { live = false } = {}) {
  let Loaded = null;
  let loading = null;
  const preload = () => {
    loading ??= load().then((module) => {
      Loaded = module.default;
    });
    return loading;
  };
  const Lazy = lazy(() => preload().then(() => ({ default: Loaded })));

  function Page(props) {
    const [Component] = useState(() => Loaded || Lazy); // fixed per mount, so it never remounts mid-use
    return <Component {...props} />;
  }
  if (pattern) routes.push([pattern, preload, live]);
  return Page;
}

export function prefetchRoute(href) {
  const path = String(href).split(/[?#]/)[0].replace(/(.)\/+$/, "$1");
  const route = routes.find(([pattern]) => pattern.test(path));
  if (!route) return Promise.resolve();
  if (route[2]) loadSupabase().catch(() => {});
  return route[1]().catch(() => {});
}

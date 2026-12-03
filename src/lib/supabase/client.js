import clientConfig from "../../config/client.js";

const supabaseUrl = String(clientConfig.supabaseUrl || "").trim();
const supabaseAnonKey = String(clientConfig.supabaseAnonKey || "").trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

let clientPromise = null;

/** Loads supabase-js (about 46 kB gzipped) and creates the client on first use. */
export function loadSupabase() {
  clientPromise ??= import("@supabase/supabase-js").then(({ createClient }) =>
    createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    }),
  );
  return clientPromise;
}

// `supabase.from("x").select().eq(...)` and `supabase.auth.getUser()` keep working unchanged, but nothing
// is downloaded until a chain is awaited: calls are recorded here and replayed on the real client.
// Chains that are never awaited never run, so fire-and-forget calls must use loadSupabase() directly.
function deferred(steps = []) {
  return new Proxy(function deferredChain() {}, {
    get(_target, prop) {
      if (typeof prop === "symbol") return undefined;
      if (prop === "then") {
        if (!steps.length) return undefined; // the root client itself is not a promise
        return (resolve, reject) => replay(steps).then(resolve, reject);
      }
      return deferred([...steps, { prop }]);
    },
    apply(_target, _this, args) {
      return deferred([...steps, { args }]);
    },
  });
}

async function replay(steps) {
  let owner = null;
  let value = await loadSupabase();
  for (const step of steps) {
    if ("prop" in step) {
      owner = value;
      value = value[step.prop];
    } else {
      value = Reflect.apply(value, owner, step.args);
    }
  }
  return value;
}

export const supabase = isSupabaseConfigured ? deferred() : null;

export default supabase;

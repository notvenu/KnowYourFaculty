// Every in-app link click runs inside a View Transition: the old page cross-fades into the new one, and any
// element marked [data-vt="name"] inside the clicked link morphs into the same-named element on the next page
// (the faculty card photo and name become the profile photo and name). Browsers without the API, and users
// who prefer reduced motion, navigate instantly.
// Not imported from motion.js: that file pulls in GSAP, and every link in the app loads this one.
import { prefetchRoute } from "./pageRegistry.jsx";

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Pages register themselves in pageRegistry (App.jsx), so a prefetched page is ready when it renders.
export { prefetchRoute };

// Resolves once the DOM has stopped changing for 40ms (cap 350ms). Not requestAnimationFrame: the browser
// pauses rendering while a view transition's update callback runs, so rAF would never fire.
const domSettled = () =>
  new Promise((resolve) => {
    let quiet;
    const done = () => {
      observer.disconnect();
      clearTimeout(quiet);
      clearTimeout(cap);
      resolve();
    };
    const observer = new MutationObserver(() => {
      clearTimeout(quiet);
      quiet = setTimeout(done, 40);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    quiet = setTimeout(done, 120); // nothing changed yet: the route may still be committing
    const cap = setTimeout(done, 350);
  });

function preloadImage(url) {
  const img = new Image();
  img.src = url;
  return img.decode().catch(() => {});
}

let running = false;

/** Navigate with a view transition. `source` is the clicked element (its [data-vt] children get shared names). */
export async function transitionTo(navigate, to, source) {
  if (!document.startViewTransition || prefersReducedMotion() || running) {
    navigate(to);
    return;
  }
  running = true;
  // A lazy page or photo that is not downloaded yet would flash empty mid-transition: wait for it, but not long.
  const image = source?.dataset?.vtImage;
  await Promise.race([
    Promise.all([prefetchRoute(to), image ? preloadImage(image) : null]),
    new Promise((r) => setTimeout(r, 400)),
  ]);

  const named = [...(source?.querySelectorAll?.("[data-vt]") || [])];
  for (const el of named) el.style.viewTransitionName = el.dataset.vt;

  try {
    const transition = document.startViewTransition(async () => {
      const settled = domSettled();
      navigate(to);
      await settled; // the router commits on a later task, and effects (scroll to top) run after it
    });
    await transition.finished;
  } catch {
    // an interrupted transition still navigated
  } finally {
    for (const el of named) el.style.viewTransitionName = "";
    running = false;
  }
}

import { Link as RouterLink, NavLink as RouterNavLink, useNavigate } from "react-router-dom";
import { prefetchRoute, transitionTo } from "../../lib/viewTransition.js";

// Drop-in replacements for react-router's Link and NavLink that navigate inside a view transition.
function useTransitionLink(to, onClick, onMouseEnter, onFocus, target) {
  const navigate = useNavigate();
  const href = typeof to === "string" ? to : null;
  const internal = href && href.startsWith("/");
  const warm = (event) => {
    if (!internal) return;
    prefetchRoute(href);
    const image = event.currentTarget?.dataset?.vtImage; // card photo -> profile photo
    if (image) new Image().src = image;
  };
  return {
    onClick: (event) => {
      onClick?.(event);
      if (event.defaultPrevented || !internal) return;
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (target && target !== "_self") return;
      const current = window.location.pathname + window.location.search;
      if (href.split("#")[0] === current) return; // same page: let the router handle hashes and repeats
      event.preventDefault();
      transitionTo(navigate, href, event.currentTarget);
    },
    onMouseEnter: (event) => {
      onMouseEnter?.(event);
      warm(event);
    },
    onFocus: (event) => {
      onFocus?.(event);
      warm(event);
    },
  };
}

export function Link({ to, onClick, onMouseEnter, onFocus, target, ...props }) {
  const handlers = useTransitionLink(to, onClick, onMouseEnter, onFocus, target);
  return <RouterLink to={to} target={target} {...props} {...handlers} />;
}

export function NavLink({ to, onClick, onMouseEnter, onFocus, target, ...props }) {
  const handlers = useTransitionLink(to, onClick, onMouseEnter, onFocus, target);
  return <RouterNavLink to={to} target={target} {...props} {...handlers} />;
}

export default Link;

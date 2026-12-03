// Drop-in for @fortawesome/react-fontawesome's FontAwesomeIcon (icon + className only, which is all this app uses).
// Renders the icon definition's SVG path directly, so the react-fontawesome and svg-core runtimes are not shipped.
export function FontAwesomeIcon({ icon, className = "", ...rest }) {
  const [width, height, , , path] = icon.icon;
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      role="img"
      viewBox={`0 0 ${width} ${height}`}
      fill="currentColor"
      className={`svg-inline--fa ${className}`}
      {...rest}
    >
      <path d={path} />
    </svg>
  );
}

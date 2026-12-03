import { useEffect, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCheckCircle,
  faExclamationCircle,
  faExclamationTriangle,
  faInfoCircle,
  faTimes,
} from "@fortawesome/free-solid-svg-icons";
import { removeToast } from "../../store/uiSlice.js";

const TOAST_ICONS = {
  success: faCheckCircle,
  error: faExclamationCircle,
  warning: faExclamationTriangle,
  info: faInfoCircle,
};

const TOAST_COLORS = {
  success: "text-(--success)",
  error: "text-(--danger)",
  warning: "text-(--warning)",
  info: "text-(--info)",
};

export default function ToastContainer() {
  const dispatch = useDispatch();
  const toasts = useSelector((state) => state.ui.toasts);

  // Schedule each toast's auto-dismiss once; the old effect re-armed every timer
  // on each toasts change and never cleared them.
  const scheduledIds = useRef(new Set());
  useEffect(() => {
    toasts.forEach((toast) => {
      if (scheduledIds.current.has(toast.id)) return;
      scheduledIds.current.add(toast.id);
      setTimeout(() => {
        scheduledIds.current.delete(toast.id);
        dispatch(removeToast(toast.id));
      }, toast.duration);
    });
  }, [toasts, dispatch]);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 left-4 right-4 z-9999 flex flex-col gap-3 sm:left-auto sm:max-w-sm">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="flex items-center gap-3 rounded-(--radius) border border-(--line) bg-(--bg-elev) px-4 py-3 text-(--text) shadow-(--shadow-pop) animate-slide-in-right"
          role="alert"
        >
          <FontAwesomeIcon
            icon={TOAST_ICONS[toast.type]}
            className={`h-4 w-4 shrink-0 ${TOAST_COLORS[toast.type]}`}
          />
          <p className="min-w-0 flex-1 break-words text-sm font-medium">{toast.message}</p>
          <button
            type="button"
            onClick={() => dispatch(removeToast(toast.id))}
            className="-my-2 -mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-(--radius) text-(--muted) transition-colors hover:text-(--text)"
            aria-label="Close notification"
          >
            <FontAwesomeIcon icon={faTimes} />
          </button>
        </div>
      ))}
    </div>
  );
}

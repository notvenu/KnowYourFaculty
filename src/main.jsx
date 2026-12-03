import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Provider } from "react-redux";
import { store } from "./store/store.js";
import { loadCurrentUser } from "./store/authSlice.js";
import { prefetchRoute } from "./lib/pageRegistry.jsx";
import "./index.css";
import App from "./App.jsx";

// Start auth check immediately before React renders to minimize the delay
// where the app shows the user as logged out.
store.dispatch(loadCurrentUser());

// Fetch the page's chunk before the first render. Rendering first paints the skeleton, and React then holds the
// real page back for about 300ms so the skeleton does not flash; with the chunk ready it renders straight away.
// The cap keeps a stalled chunk from leaving the screen blank.
Promise.race([prefetchRoute(location.pathname), new Promise((resolve) => setTimeout(resolve, 4000))]).then(() => {
  createRoot(document.getElementById("root")).render(
    <StrictMode>
      <Provider store={store}>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </Provider>
    </StrictMode>,
  );
});

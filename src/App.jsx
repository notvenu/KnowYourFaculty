import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigationType,
} from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import SiteNav from "./components/layout/SiteNav.jsx";
import SiteFooter from "./components/layout/SiteFooter.jsx";
import {
  googleSignIn,
  logout,
  setShowLoginOverlay,
  setAuthError,
} from "./store/authSlice.js";
import {
  setShowNavbar,
  setIsSetupMode,
  setSetupChecked,
  toggleTheme,
} from "./store/uiSlice.js";
import {
  clearPendingAuthCheck,
  ALLOWED_EMAIL_DOMAIN,
} from "./lib/firebase/auth.js";
import clientConfig from "./config/client.js";
import { lazyService } from "./lib/lazyService.js";
import { lazyPage } from "./lib/pageRegistry.jsx";

const websiteFeedbackService = lazyService(() => import("./services/websiteFeedbackService.js"));
import { applySeo, getStaticSeo } from "./lib/seo.js";
import "./App.css";
import { Analytics } from "@vercel/analytics/react";

const SetupHelper = lazy(() => import("./components/admin/SetupHelper.jsx"));
const AdminPanel = lazy(() => import("./components/admin/AdminPanel.jsx"));
const LoginOverlay = lazy(
  () => import("./components/overlays/LoginOverlay.jsx"),
);
const WebsiteFeedbackOverlay = lazy(
  () => import("./components/overlays/WebsiteFeedbackOverlay.jsx"),
);
const ToastContainer = lazy(() => import("./components/ui/ToastContainer.jsx"));
const LandingPage = lazyPage(/^\/$/, () => import("./pages/LandingPage.jsx"));
const FacultyDirectoryPage = lazyPage(/^\/faculty$/, () => import("./pages/FacultyDirectoryPage.jsx"));
const FacultyDetailPage = lazyPage(/^\/faculty\/[^/]+$/, () => import("./pages/FacultyDetailPage.jsx"), { live: true });
const UserDashboardPage = lazyPage(/^\/dashboard$/, () => import("./pages/UserDashboardPage.jsx"), { live: true });
const RankingPage = lazyPage(/^\/rankings$/, () => import("./pages/RankingPage.jsx"));
const PollPage = lazyPage(/^\/polls$/, () => import("./pages/PollPage.jsx"), { live: true });
const NotFoundPage = lazyPage(null, () => import("./pages/NotFoundPage.jsx"));
const ContactPage = lazyPage(/^\/contact$/, () => import("./pages/ContactPage.jsx"));
const PrivacyPage = lazyPage(/^\/privacy-policy$/, () => import("./pages/PrivacyPage.jsx"));
const TermsPage = lazyPage(/^\/terms-and-conditions$/, () => import("./pages/TermsPage.jsx"));
const AboutPage = lazyPage(/^\/about$/, () => import("./pages/AboutPage.jsx"));
const DepartmentPage = lazyPage(/^\/departments\/[^/]+$/, () => import("./pages/DepartmentPage.jsx"));
const NOT_FOUND_SEO = {
  title: "Page not found | KnowYourFaculty",
  description: "This page does not exist.",
  path: "/404",
  noindex: true,
};
const USER_SEEN_PREFIX = "kyf.userSeen.v1";
const USER_FEEDBACK_DONE_PREFIX = "kyf.userFeedbackDone.v1";

function AppShellSkeleton({ fullScreen = false }) {
  return (
    <div
      className={`mx-auto w-full max-w-7xl ${fullScreen ? "min-h-screen px-3 py-6 sm:px-6 sm:py-8" : "min-h-[40vh]"}`}
    >
      <div className="animate-pulse space-y-5">
        <div className="h-9 w-full max-w-md rounded-lg bg-(--panel)" />
        <div className="h-4 w-full max-w-xl rounded bg-(--panel)" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={`app-skeleton-card-${index}`}
              className="rounded-xl border border-(--line) bg-(--bg-elev) p-4"
            >
              <div className="mb-3 h-4 w-2/3 rounded bg-(--panel)" />
              <div className="mb-2 h-3 w-full rounded bg-(--panel)" />
              <div className="h-3 w-5/6 rounded bg-(--panel)" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function App() {
  const dispatch = useDispatch();
  const location = useLocation();
  const navigationType = useNavigationType();
  const scrollRestoreTimeoutRef = useRef(null);
  const [showWebsiteFeedbackOverlay, setShowWebsiteFeedbackOverlay] =
    useState(false);

  // Redux selectors
  const {
    currentUser,
    authChecked,
    authError,
    showLoginOverlay,
    loginInProgress,
  } = useSelector((state) => state.auth);
  const { theme, showNavbar, isSetupMode, setupChecked } = useSelector(
    (state) => state.ui,
  );

  // Setup mode used to hinge on a database ping, but both outcomes ended in "not setup mode" and the ping
  // cost a Supabase round trip on every page load, so it just settles the flags now.
  useEffect(() => {
    dispatch(setIsSetupMode(false));
    dispatch(setSetupChecked(true));
  }, [dispatch]);

  useEffect(() => {
    const path = (location.pathname || "/").replace(/\/+$/, "") || "/";
    // Profile and department pages set their own SEO once their data has loaded.
    if (/^\/(faculty|departments)\/[^/]+$/.test(path)) return;
    applySeo(getStaticSeo(path) || NOT_FOUND_SEO);
  }, [location.pathname]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const routeKey = `${location.pathname || "/"}${location.search || ""}`;
    const storageKey = `kyf.scroll:${routeKey}`;
    const restoreTo = Number(window.sessionStorage.getItem(storageKey) || 0);

    if (scrollRestoreTimeoutRef.current) {
      clearTimeout(scrollRestoreTimeoutRef.current);
      scrollRestoreTimeoutRef.current = null;
    }

    scrollRestoreTimeoutRef.current = setTimeout(() => {
      if (
        navigationType === "POP" &&
        Number.isFinite(restoreTo) &&
        restoreTo > 0
      ) {
        window.scrollTo(0, restoreTo);
      } else {
        window.scrollTo(0, 0);
      }
      scrollRestoreTimeoutRef.current = null;
    }, 0);

    const saveScroll = () => {
      try {
        window.sessionStorage.setItem(storageKey, String(window.scrollY || 0));
      } catch {
        // ignore storage failures
      }
    };

    const onScroll = () => saveScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      saveScroll();
      window.removeEventListener("scroll", onScroll);
      if (scrollRestoreTimeoutRef.current) {
        clearTimeout(scrollRestoreTimeoutRef.current);
        scrollRestoreTimeoutRef.current = null;
      }
    };
  }, [location.pathname, location.search, navigationType]);

  // Set initial theme on document element
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const pageUrl = new URL(window.location.href);
    if (pageUrl.searchParams.get("auth") !== "failed") return;
    dispatch(
      setAuthError(
        `Login failed. Please sign in using your @${ALLOWED_EMAIL_DOMAIN} account.`,
      ),
    );
    dispatch(setShowLoginOverlay(true));
    clearPendingAuthCheck();
    pageUrl.searchParams.delete("auth");
    const cleanUrl = `${pageUrl.pathname}${pageUrl.search}${pageUrl.hash}`;
    window.history.replaceState({}, "", cleanUrl);
  }, [dispatch]);

  /* eslint-disable react-hooks/set-state-in-effect -- the prompt must close whenever the user signs out or the login overlay opens */
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!authChecked || !currentUser?.$id || showLoginOverlay) {
      setShowWebsiteFeedbackOverlay(false);
      return;
    }

    const userId = String(currentUser.$id || "").trim();
    if (!userId) return;

    const seenKey = `${USER_SEEN_PREFIX}:${userId}`;
    const doneKey = `${USER_FEEDBACK_DONE_PREFIX}:${userId}`;

    const alreadySeen = window.localStorage.getItem(seenKey) === "1";
    const alreadyCompleted = window.localStorage.getItem(doneKey) === "1";

    if (!alreadySeen) {
      window.localStorage.setItem(seenKey, "1");
      setShowWebsiteFeedbackOverlay(false);
      return;
    }

    if (alreadyCompleted) {
      setShowWebsiteFeedbackOverlay(false);
      return;
    }

    const timeoutId = setTimeout(() => {
      setShowWebsiteFeedbackOverlay(true);
    }, 900);

    return () => clearTimeout(timeoutId);
  }, [authChecked, currentUser, showLoginOverlay]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const completeWebsiteFeedbackPrompt = () => {
    if (typeof window === "undefined") return;
    const userId = String(currentUser?.$id || "").trim();
    if (!userId) return;
    const doneKey = `${USER_FEEDBACK_DONE_PREFIX}:${userId}`;
    window.localStorage.setItem(doneKey, "1");
    setShowWebsiteFeedbackOverlay(false);
  };

  const handleWebsiteFeedbackSubmit = async ({ rating, suggestions }) => {
    await websiteFeedbackService.submitFeedback({
      authUserId: String(currentUser?.uid || "").trim(),
      appUserId: String(currentUser?.$id || "").trim(),
      email: String(currentUser?.email || "").trim(),
      rating,
      suggestions,
      pagePath:
        typeof window !== "undefined" ? window.location.pathname || "/" : "/",
    });

    completeWebsiteFeedbackPrompt();
  };

  useLayoutEffect(() => {
    // Ensure first paint has correct navbar visibility to avoid CLS.
    if (location.pathname !== "/") {
      dispatch(setShowNavbar(true));
      return;
    }

    const handleScroll = () => {
      dispatch(setShowNavbar(window.scrollY > 50));
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [location.pathname, dispatch]);

  const handleGoogleLogin = async () => {
    dispatch(googleSignIn());
  };

  const handleLogout = async () => {
    dispatch(logout());
  };

  // The landing page lays itself out edge to edge; inner pages share one container.
  const isLanding = location.pathname === "/";

  const isAdminUser = useMemo(() => {
    const email = String(currentUser?.email || "")
      .trim()
      .toLowerCase();
    if (!email) return false;
    // Fail closed: an empty VITE_ADMIN_EMAILS means no admins (the database enforces the real check).
    return clientConfig.adminEmails.includes(email);
  }, [currentUser]);

  const needsAuthCheckForRoute =
    location.pathname === "/dashboard" ||
    location.pathname === "/admin";
  if (needsAuthCheckForRoute && !authChecked) {
    return (
      <div className="bg-(--bg) text-(--text) transition-colors duration-300">
        <AppShellSkeleton fullScreen />
      </div>
    );
  }

  if (isSetupMode && setupChecked) {
    return (
      <Suspense
        fallback={
          <div className="bg-(--bg) text-(--text)">
            <AppShellSkeleton fullScreen />
          </div>
        }
      >
        <SetupHelper />
      </Suspense>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-(--bg) text-(--text) transition-colors duration-300">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-100 focus:rounded-lg focus:bg-(--text) focus:px-4 focus:py-2 focus:text-sm focus:text-(--bg)"
      >
        Skip to content
      </a>
      {showNavbar && (
        <SiteNav
          currentUser={currentUser}
          authError={authError}
          isAdminUser={isAdminUser}
          onOpenLoginOverlay={() => dispatch(setShowLoginOverlay(true))}
          onLogout={handleLogout}
          theme={theme}
          onToggleTheme={() => dispatch(toggleTheme())}
        />
      )}

      <main
        id="main"
        tabIndex={-1}
        className={`min-h-svh flex-1 w-full ${
          showNavbar && !isLanding ? "py-5 sm:py-8" : ""
        }`}
      >
        <div
          className={
            showNavbar && !isLanding ? "mx-auto max-w-7xl px-4 sm:px-6" : ""
          }
        >
          <Suspense
            fallback={
              <AppShellSkeleton />
            }
          >
            <Routes>
              <Route
                path="/"
                element={
                  <LandingPage
                    onOpenLogin={() => dispatch(setShowLoginOverlay(true))}
                  />
                }
              />
              <Route
                path="/faculty"
                element={<FacultyDirectoryPage currentUser={currentUser} />}
              />
              <Route
                path="/faculty/:facultyId"
                element={<FacultyDetailPage currentUser={currentUser} />}
              />
              <Route
                path="/dashboard"
                element={
                  currentUser ? (
                    <UserDashboardPage
                      currentUser={currentUser}
                      onLogout={handleLogout}
                    />
                  ) : (
                    <Navigate to="/faculty" replace />
                  )
                }
              />
              <Route
                path="/rankings"
                element={<RankingPage currentUser={currentUser} />}
              />
              <Route path="/polls" element={<PollPage />} />
              <Route
                path="/departments/:slug"
                element={<DepartmentPage />}
              />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/privacy-policy" element={<PrivacyPage />} />
              <Route path="/terms-and-conditions" element={<TermsPage />} />
              <Route
                path="/admin"
                element={
                  isAdminUser ? (
                    <AdminPanel />
                  ) : (
                    <Navigate to="/faculty" replace />
                  )
                }
              />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </div>
      </main>

      <SiteFooter />
      {showLoginOverlay ? (
        <Suspense fallback={null}>
          <LoginOverlay
            open={showLoginOverlay}
            onClose={() => dispatch(setShowLoginOverlay(false))}
            authError={authError}
            onSignIn={handleGoogleLogin}
            signingIn={loginInProgress}
          />
        </Suspense>
      ) : null}
      {showWebsiteFeedbackOverlay ? (
        <Suspense fallback={null}>
          <WebsiteFeedbackOverlay
            open={showWebsiteFeedbackOverlay}
            onClose={completeWebsiteFeedbackPrompt}
            onSubmit={handleWebsiteFeedbackSubmit}
            userName={currentUser?.name}
          />
        </Suspense>
      ) : null}
      <Suspense fallback={null}>
        <ToastContainer />
      </Suspense>
      <Analytics />
    </div>
  );
}

export default App;

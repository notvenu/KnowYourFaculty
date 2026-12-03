import { useState, useEffect } from "react";
import publicFacultyService from "../../services/publicFacultyService.js";

function SetupHelper() {
  const [connectionStatus, setConnectionStatus] = useState("checking");
  const [facultyData, setFacultyData] = useState(null);
  const [errorDetails, setErrorDetails] = useState(null);

  const checkConnection = async () => {
    try {
      setConnectionStatus("checking");
      const data = await publicFacultyService.getFacultyList({ limit: 5 });
      setFacultyData(data);
      setConnectionStatus("connected");
    } catch (error) {
      setErrorDetails(error);
      if (error.message?.includes("not authorized") || error.code === 401) {
        setConnectionStatus("permissions");
      } else {
        setConnectionStatus("error");
      }
    }
  };

  useEffect(() => {
    const id = setTimeout(() => checkConnection(), 0);
    return () => clearTimeout(id);
  }, []);

  const statusStyles = {
    checking: "border-(--primary)/40 bg-(--primary-soft) text-(--accent-text)",
    connected: "border-(--success)/40 bg-(--success-light) text-(--success)",
    permissions: "border-(--warning)/40 bg-(--warning-light) text-(--warning)",
    error: "border-(--danger)/40 bg-(--danger-light) text-(--danger)",
  };

  const statusContent = {
    checking: (
      <div className="flex items-center gap-3">
        <div className="size-6 shrink-0 animate-spin rounded-full border-2 border-(--primary) border-t-transparent" />
        <h2 className="text-base font-medium text-(--text)">
          Checking database connection…
        </h2>
      </div>
    ),
    connected: (
      <>
        <h2 className="text-base font-medium text-(--success)">
          Database connected
        </h2>
        <p className="mt-2 text-sm text-(--success)">
          Found {facultyData?.total ?? 0} faculty. You can use the directory
          now.
        </p>
      </>
    ),
    permissions: (
      <>
        <h2 className="text-base font-medium text-(--warning)">
          Permissions needed
        </h2>
        <div className="mt-4 space-y-4 text-sm text-(--warning)">
          <p className="font-medium">
            The database is reachable but public read access must be set.
          </p>
          <div className="rounded-2xl border border-(--warning)/40 bg-(--bg-elev) p-4">
            <h3 className="mb-2 font-medium">Steps</h3>
            <ol className="list-decimal space-y-1 pl-5">
              <li>Open Appwrite Console</li>
              <li>Databases → your DB → faculty_profiles</li>
              <li>Settings → Permissions</li>
              <li>
                Add: Role{" "}
                <code className="break-all rounded bg-(--warning-light) px-1 font-mono">
                  Any
                </code>{" "}
                with{" "}
                <code className="break-all rounded bg-(--warning-light) px-1 font-mono">
                  Read
                </code>
              </li>
              <li>Save and refresh this page</li>
            </ol>
          </div>
        </div>
      </>
    ),
    error: (
      <>
        <h2 className="text-base font-medium text-(--danger)">
          Connection error
        </h2>
        <p className="mt-2 break-words text-sm font-medium">
          {errorDetails?.message}
        </p>
        <div className="mt-4 rounded-2xl border border-(--danger)/40 bg-(--bg-elev) p-4 text-sm">
          <h3 className="mb-2 font-medium">Check</h3>
          <ul className="list-disc space-y-1 pl-5">
            <li>Correct VITE_* in .env</li>
            <li>Appwrite project and database IDs</li>
            <li>Collection name &quot;faculty_profiles&quot;</li>
          </ul>
        </div>
      </>
    ),
  };

  const buttonBase =
    "inline-flex min-h-11 items-center justify-center rounded-(--radius) px-5 text-sm font-medium whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--primary) focus-visible:ring-offset-2 focus-visible:ring-offset-(--bg) sm:min-h-10";

  return (
    <div className="min-h-screen min-w-0 bg-(--bg) px-4 py-10 sm:py-14">
      <div className="mx-auto w-full max-w-2xl min-w-0 space-y-8">
        <header className="text-center">
          <h1 className="break-words text-2xl font-medium tracking-[-0.03em] text-(--text) sm:text-3xl">
            KnowYourFaculty – Setup
          </h1>
          <p className="mt-2 text-sm text-(--muted)">
            Checking database connection and access…
          </p>
        </header>

        <div
          role="status"
          aria-live="polite"
          className={`min-w-0 rounded-2xl border p-4 sm:p-6 ${statusStyles[connectionStatus]}`}
        >
          {statusContent[connectionStatus]}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={checkConnection}
            className={`${buttonBase} bg-(--primary) text-white hover:opacity-90`}
          >
            Recheck connection
          </button>
          {connectionStatus === "connected" && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className={`${buttonBase} border border-(--line) bg-(--panel) text-(--text) hover:border-(--muted)`}
            >
              Launch directory
            </button>
          )}
        </div>

        {connectionStatus === "permissions" && (
          <section className="min-w-0 border-t border-(--line) pt-8">
            <h2 className="text-base font-medium text-(--text)">
              Sample preview
            </h2>
            <p className="mt-1 text-sm text-(--muted)">
              Faculty cards will look like this once permissions are set.
            </p>
            <SampleFacultyPreview />
          </section>
        )}

        <section className="min-w-0 border-t border-(--line) pt-8">
          <h2 className="text-base font-medium text-(--text)">System info</h2>
          <dl className="mt-4 grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="font-medium text-(--text)">Scraper</dt>
              <dd className="text-(--muted)">
                Runs weekly (e.g. Sunday 1:00 AM)
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="font-medium text-(--text)">Access</dt>
              <dd className="text-(--muted)">
                Public read once permissions are set
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="font-medium text-(--text)">Features</dt>
              <dd className="text-(--muted)">
                Search, filter, feedback, analytics
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="font-medium text-(--text)">Security</dt>
              <dd className="text-(--muted)">Read-only public faculty data</dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
}

function SampleFacultyPreview() {
  const sampleData = [
    {
      name: "Dr. Karthika Natarajan",
      designation: "Associate Professor",
      department: "SCOPE",
      researchArea: "AI, ML, Deep Learning",
    },
    {
      name: "Dr. Jagadish Chandra Mudiganti",
      designation: "Professor",
      department: "SENSE",
      researchArea: "IoT, Embedded Systems",
    },
  ];

  return (
    <div className="mt-4 grid gap-4 sm:grid-cols-2">
      {sampleData.map((faculty, index) => (
        <div
          key={index}
          className="min-w-0 rounded-2xl border border-(--line) bg-(--bg-elev) p-4"
        >
          <div className="mb-3 flex h-28 items-center justify-center rounded-(--radius) bg-(--panel) text-sm text-(--muted)">
            Photo
          </div>
          <h3 className="break-words font-medium text-(--text)">
            {faculty.name}
          </h3>
          <p className="break-words text-sm text-(--muted)">
            {faculty.designation}
          </p>
          <p className="break-words text-sm font-medium text-(--accent-text)">
            {faculty.department}
          </p>
          <p className="mt-1 break-words text-xs text-(--muted)">
            {faculty.researchArea}
          </p>
        </div>
      ))}
    </div>
  );
}

export default SetupHelper;

import { useState } from "react";
import {
  Routes,
  Route,
  NavLink,
  Navigate,
  Outlet,
  useNavigate,
  useLocation,
  Link,
} from "react-router-dom";
import { Navbar, Nav, Container, Button, Badge } from "react-bootstrap";
import { AuthCard } from "./component/AuthCard";
import { Stepper } from "./component/Stepper";
import { TargetJobCard } from "./component/TargetJobCard";
import { UploadResumeCard } from "./component/UploadResumeCard";
import { ReviewInfoCard } from "./component/ReviewInfoCard";
import { GeneratedResumeCard } from "./component/GeneratedResumeCard";
import { JobRecommenderView } from "./component/JobRecommenderView";
import { HistoryView } from "./component/HistoryView";
import { QuestionPrepView } from "./component/QuestionPrepView";
import { API_BASE } from "./lib/api";
import { LogOut, LogIn, FileCheck2, Compass, History, BookOpen } from "lucide-react";

const STEP_PATHS = [
  "/analyzer/target-job",
  "/analyzer/upload",
  "/analyzer/review",
  "/analyzer/tailor",
];

function AnalyzerLayout() {
  const { pathname } = useLocation();
  const stepIdx = STEP_PATHS.findIndex((p) => pathname.startsWith(p));
  const currentStep = stepIdx >= 0 ? stepIdx + 1 : 1;

  return (
    <div className="w-100 mx-auto" style={{ maxWidth: "820px" }}>
      <Stepper currentStep={currentStep} />
      <Outlet />
    </div>
  );
}

function ProtectedRoute({ user, children }) {
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

export const App = () => {
  const navigate = useNavigate();

  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem("ats_user");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [jdText, setJdText] = useState("");
  const [selectedJobMeta, setSelectedJobMeta] = useState(null);
  const [uploadedFile, setUploadedFile] = useState(null);
  const [resumeText, setResumeText] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState(null);
  const [analysisResult, setAnalysisResult] = useState(null);

  const handleAuthSuccess = (authenticatedUser) => {
    localStorage.setItem("ats_user", JSON.stringify(authenticatedUser));
    setUser(authenticatedUser);
    navigate("/analyzer/target-job", { replace: true });
  };

  const handleLogout = () => {
    localStorage.removeItem("ats_user");
    setUser(null);
    setJdText("");
    setSelectedJobMeta(null);
    setUploadedFile(null);
    setResumeText("");
    setAnalysisResult(null);
    navigate("/login", { replace: true });
  };

  const handleStartAnalysis = async (file) => {
    if (!file || !jdText.trim()) return;

    setUploadedFile(file);
    setAnalysisError(null);
    setAnalyzing(true);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("jd", jdText);
    if (selectedJobMeta?.job_title) formData.append("job_title", selectedJobMeta.job_title);
    if (selectedJobMeta?.years_required != null) {
      formData.append("years_required", String(selectedJobMeta.years_required));
    }

    const startTime = Date.now();
    const MIN_SCAN_TIME = 1200;

    try {
      const fetchPromise = fetch(`${API_BASE}/ats/analyze`, {
        method: "POST",
        body: formData,
      });

      const [res] = await Promise.all([
        fetchPromise,
        new Promise((resolve) => setTimeout(resolve, MIN_SCAN_TIME)),
      ]);

      if (!res.ok) {
        const errorData = await res.json().catch(() => null);
        throw new Error(errorData?.detail || `Server error: ${res.status}`);
      }

      const data = await res.json();
      setAnalysisResult(data.analysis);
      if (data.resume_text) setResumeText(data.resume_text);
      navigate("/analyzer/review");
    } catch (err) {
      console.error("Upload & Analysis error:", err);
      const elapsed = Date.now() - startTime;
      if (elapsed < MIN_SCAN_TIME) {
        await new Promise((resolve) => setTimeout(resolve, MIN_SCAN_TIME - elapsed));
      }
      setAnalysisError(err.message || "Failed to analyze resume. Please try again.");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleTailorFromRecommender = async (job, recommendedResumeText) => {
    const textToUse = recommendedResumeText || resumeText;
    setJdText(job.job_description || "");
    setSelectedJobMeta({
      job_title: job.job_title,
      company: job.category,
      years_required: job.years_required ?? null,
    });
    if (textToUse) setResumeText(textToUse);

    if (textToUse && job.job_description) {
      try {
        const res = await fetch(`${API_BASE}/ats/rescore`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            resume_text: textToUse,
            jd: job.job_description,
            job_title: job.job_title,
            years_required: job.years_required ?? null,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          setAnalysisResult(data.analysis);
          navigate("/analyzer/review");
          return;
        }
      } catch (e) {
        console.error("Quick analyze failed:", e);
      }
    }
    navigate("/analyzer/upload");
  };

  const handleResetWorkflow = () => {
    setJdText("");
    setSelectedJobMeta(null);
    setUploadedFile(null);
    setAnalysisResult(null);
    setAnalysisError(null);
    navigate("/analyzer/target-job");
  };

  const isGuest = Boolean(user?.isGuest || user?.email === "guest@siliconfriends.com");

  const navItems = [
    { to: "/analyzer", label: "ATS Analyzer & Tailor", icon: FileCheck2 },
    { to: "/jobs", label: "Best-Fit Jobs", icon: Compass },
    { to: "/prep", label: "Question Prep", icon: BookOpen },
    { to: "/history", label: "History", icon: History },
  ];

  return (
    <div className="min-vh-100 d-flex flex-column bg-light">
      <Navbar bg="white" expand="lg" sticky="top" className="border-bottom shadow-sm py-2">
        <Container fluid className="px-3 px-md-4">
          <Navbar.Brand
            as={Link}
            to={user ? "/analyzer/target-job" : "/login"}
            className="fw-bold d-flex align-items-center gap-2"
          >
            <span>SiliconFriends</span>
            <Badge bg="primary-subtle" text="primary" className="fw-semibold d-none d-md-inline">
              ATS Suite
            </Badge>
          </Navbar.Brand>

          {user && <Navbar.Toggle aria-controls="main-navbar-nav" />}

          <Navbar.Collapse id="main-navbar-nav">
            {user && (
              <Nav variant="pills" className="mx-auto my-2 my-lg-0 gap-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Nav.Link
                      key={item.to}
                      as={NavLink}
                      to={item.to}
                      className="d-flex align-items-center gap-1.5 px-3 py-1.5 small fw-semibold"
                    >
                      <Icon size={15} className="me-1" />
                      {item.label}
                    </Nav.Link>
                  );
                })}
              </Nav>
            )}

            <div className="ms-auto d-flex align-items-center gap-2">
              {user ? (
                <>
                  <Badge bg="light" text="dark" className="border py-2 px-3 fw-medium">
                    {user.name}
                  </Badge>
                  {isGuest ? (
                    <Button
                      variant="outline-primary"
                      size="sm"
                      onClick={handleLogout}
                      className="d-flex align-items-center gap-1"
                    >
                      <LogIn size={14} />
                      <span>Sign In</span>
                    </Button>
                  ) : (
                    <Button
                      variant="outline-danger"
                      size="sm"
                      onClick={handleLogout}
                      className="d-flex align-items-center gap-1"
                    >
                      <LogOut size={14} />
                      <span>Sign Out</span>
                    </Button>
                  )}
                </>
              ) : (
                <span className="small text-muted">Not signed in</span>
              )}
            </div>
          </Navbar.Collapse>
        </Container>
      </Navbar>

      <Container as="main" className="py-4 flex-grow-1 d-flex flex-column align-items-center">
        <Routes>
          <Route
            path="/login"
            element={
              user ? (
                <Navigate to="/analyzer/target-job" replace />
              ) : (
                <div className="w-100 d-flex flex-column align-items-center pt-4 gap-3" style={{ maxWidth: "440px" }}>
                  <AuthCard onSuccess={handleAuthSuccess} />
                  <Button
                    variant="link"
                    size="sm"
                    className="text-decoration-none text-secondary"
                    onClick={() =>
                      handleAuthSuccess({
                        name: "Guest User",
                        email: "guest@siliconfriends.com",
                        isGuest: true,
                      })
                    }
                  >
                    Skip login &amp; continue as Guest →
                  </Button>
                </div>
              )
            }
          />

          <Route
            path="/analyzer"
            element={
              <ProtectedRoute user={user}>
                <AnalyzerLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="target-job" replace />} />
            <Route
              path="target-job"
              element={
                <TargetJobCard
                  jdText={jdText}
                  setJdText={setJdText}
                  selectedJobMeta={selectedJobMeta}
                  setSelectedJobMeta={setSelectedJobMeta}
                  onContinue={() => navigate("/analyzer/upload")}
                />
              }
            />
            <Route
              path="upload"
              element={
                jdText.trim() ? (
                  <UploadResumeCard
                    onBack={() => navigate("/analyzer/target-job")}
                    onFileUploaded={handleStartAnalysis}
                    analyzing={analyzing}
                    error={analysisError}
                  />
                ) : (
                  <Navigate to="/analyzer/target-job" replace />
                )
              }
            />
            <Route
              path="review"
              element={
                analysisResult ? (
                  <ReviewInfoCard
                    analysis={analysisResult}
                    filename={uploadedFile?.name || "Uploaded Resume"}
                    onBack={() => navigate("/analyzer/upload")}
                    onContinue={() => navigate("/analyzer/tailor")}
                  />
                ) : (
                  <Navigate to="/analyzer/target-job" replace />
                )
              }
            />
            <Route
              path="tailor"
              element={
                analysisResult ? (
                  <GeneratedResumeCard
                    analysis={analysisResult}
                    jdText={jdText}
                    resumeText={resumeText}
                    selectedJobMeta={selectedJobMeta}
                    onReset={handleResetWorkflow}
                    onBack={() => navigate("/analyzer/review")}
                  />
                ) : (
                  <Navigate to="/analyzer/target-job" replace />
                )
              }
            />
          </Route>

          <Route
            path="/jobs"
            element={
              <ProtectedRoute user={user}>
                <JobRecommenderView
                  existingResumeText={resumeText}
                  onTailorForJob={handleTailorFromRecommender}
                />
              </ProtectedRoute>
            }
          />

          <Route
            path="/prep"
            element={
              <ProtectedRoute user={user}>
                <QuestionPrepView analysis={analysisResult} />
              </ProtectedRoute>
            }
          />

          <Route
            path="/history"
            element={
              <ProtectedRoute user={user}>
                <HistoryView />
              </ProtectedRoute>
            }
          />

          <Route
            path="*"
            element={<Navigate to={user ? "/analyzer/target-job" : "/login"} replace />}
          />
        </Routes>
      </Container>
    </div>
  );
};

export default App;

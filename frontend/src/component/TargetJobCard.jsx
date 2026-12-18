import { useEffect, useState } from "react";
import { Card, Nav, Form, Button, Badge, Spinner, ListGroup, Alert, Row, Col } from "react-bootstrap";
import { ChevronRight, Search, Globe, Database, FileText, Briefcase } from "lucide-react";
import { API_BASE } from "../lib/api";

export function TargetJobCard({ jdText, setJdText, selectedJobMeta, setSelectedJobMeta, onContinue }) {
  const [mode, setMode] = useState("paste");
  const [searchQuery, setSearchQuery] = useState("");
  const [category, setCategory] = useState("ALL");
  const [categories, setCategories] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(false);

  const isValid = (jdText || "").trim().length >= 20;

  useEffect(() => {
    fetch(`${API_BASE}/jobs/categories`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.categories) setCategories(data.categories);
      })
      .catch(() => {});
  }, []);

  const fetchDatasetJobs = async (cat = category, query = searchQuery) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: "12", page: "1" });
      if (cat && cat !== "ALL") params.set("category", cat);
      if (query.trim()) params.set("title", query.trim());
      const res = await fetch(`${API_BASE}/jobs/?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setJobs(data.jobs || []);
      }
    } catch (err) {
      console.error("Failed to fetch dataset jobs:", err);
    } finally {
      setLoading(false);
    }
  };

  const fetchLiveJobs = async (query = searchQuery) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: "12" });
      if (query.trim()) params.set("search", query.trim());
      const res = await fetch(`${API_BASE}/jobs/live?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setJobs(data.jobs || []);
      }
    } catch (err) {
      console.error("Failed to fetch live jobs:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleModeChange = (nextMode) => {
    setMode(nextMode);
    if (nextMode === "dataset") fetchDatasetJobs(category, searchQuery);
    if (nextMode === "live") fetchLiveJobs(searchQuery);
  };

  const handleSelectJob = (job) => {
    setJdText(job.job_description || "");
    setSelectedJobMeta?.({
      job_title: job.job_title,
      company: job.company || job.category,
      years_required: typeof job.years_required === "number" ? job.years_required : null,
    });
    setMode("paste");
  };

  return (
    <Card className="shadow-sm border">
      <Card.Body className="p-4">
        <div className="mb-3">
          <h4 className="fw-bold mb-1">Choose Target Job</h4>
          <p className="text-muted small mb-0">
            Select a job from the dataset/live feed or paste a custom job description
          </p>
        </div>

        <Nav variant="tabs" activeKey={mode} onSelect={(k) => k && handleModeChange(k)} className="mb-4">
          <Nav.Item>
            <Nav.Link eventKey="paste" className="small fw-semibold d-flex align-items-center gap-1">
              <FileText size={14} /> Paste Custom JD
            </Nav.Link>
          </Nav.Item>
          <Nav.Item>
            <Nav.Link eventKey="dataset" className="small fw-semibold d-flex align-items-center gap-1">
              <Database size={14} /> Job Dataset
            </Nav.Link>
          </Nav.Item>
          <Nav.Item>
            <Nav.Link eventKey="live" className="small fw-semibold d-flex align-items-center gap-1">
              <Globe size={14} /> Live Tech Jobs
            </Nav.Link>
          </Nav.Item>
        </Nav>

        {mode === "paste" ? (
          <>
            {selectedJobMeta?.job_title && (
              <Alert variant="primary" className="py-2 px-3 d-flex justify-content-between align-items-center small">
                <span className="d-flex align-items-center gap-2">
                  <Briefcase size={14} />
                  Target Role: <strong>{selectedJobMeta.job_title}</strong>
                  {selectedJobMeta.company ? ` (${selectedJobMeta.company})` : ""}
                </span>
                <Button variant="link" size="sm" className="p-0" onClick={() => setSelectedJobMeta?.(null)}>
                  Clear
                </Button>
              </Alert>
            )}

            <Form.Group className="mb-3">
              <Form.Label className="small fw-bold text-uppercase text-muted">
                Job Description
              </Form.Label>
              <Form.Control
                as="textarea"
                rows={8}
                value={jdText}
                onChange={(e) => setJdText(e.target.value)}
                placeholder="Paste the full job description here..."
              />
              <div className="d-flex justify-content-between text-muted small mt-1">
                <span>Minimum 20 characters</span>
                <span>{(jdText || "").length} characters</span>
              </div>
            </Form.Group>

            <Button
              variant="primary"
              disabled={!isValid}
              onClick={onContinue}
              className="d-inline-flex align-items-center gap-1"
            >
              <span>Continue</span>
              <ChevronRight size={16} />
            </Button>
          </>
        ) : (
          <div className="d-flex flex-column gap-3">
            <Row className="g-2">
              <Col sm={mode === "dataset" ? 6 : 9}>
                <Form.Control
                  size="sm"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") mode === "dataset" ? fetchDatasetJobs() : fetchLiveJobs();
                  }}
                  placeholder="Search role title or skill (e.g. Python, React)..."
                />
              </Col>
              {mode === "dataset" && (
                <Col sm={4}>
                  <Form.Select
                    size="sm"
                    value={category}
                    onChange={(e) => {
                      const nextCat = e.target.value;
                      setCategory(nextCat);
                      fetchDatasetJobs(nextCat, searchQuery);
                    }}
                  >
                    <option value="ALL">All Categories</option>
                    {categories.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name} ({c.count})
                      </option>
                    ))}
                  </Form.Select>
                </Col>
              )}
              <Col sm={mode === "dataset" ? 2 : 3}>
                <Button
                  size="sm"
                  variant="primary"
                  className="w-100 d-flex align-items-center justify-content-center gap-1"
                  onClick={() => (mode === "dataset" ? fetchDatasetJobs() : fetchLiveJobs())}
                >
                  <Search size={13} /> Search
                </Button>
              </Col>
            </Row>

            {loading ? (
              <div className="text-center py-5 text-muted small">
                <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                Loading jobs...
              </div>
            ) : jobs.length === 0 ? (
              <Alert variant="light" className="border text-center small text-muted">
                No matching jobs found. Try another keyword.
              </Alert>
            ) : (
              <ListGroup style={{ maxHeight: "380px", overflowY: "auto" }}>
                {jobs.map((job) => (
                  <ListGroup.Item
                    key={job.job_id}
                    className="d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-3 py-3"
                  >
                    <div className="flex-grow-1">
                      <div className="d-flex align-items-center gap-2 flex-wrap mb-1">
                        <span className="fw-bold">{job.job_title}</span>
                        <Badge bg="secondary">{job.company || job.category}</Badge>
                        {job.source && <Badge bg="success">{job.source}</Badge>}
                      </div>
                      <p className="small text-muted mb-2" style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                        {job.job_description}
                      </p>
                      {job.skills?.length > 0 && (
                        <div className="d-flex flex-wrap gap-1">
                          {job.skills.slice(0, 6).map((s) => (
                            <Badge key={s} bg="light" text="dark" className="border fw-normal">
                              {s}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>
                    <Button
                      size="sm"
                      variant="primary"
                      className="flex-shrink-0"
                      onClick={() => handleSelectJob(job)}
                    >
                      Use This JD →
                    </Button>
                  </ListGroup.Item>
                ))}
              </ListGroup>
            )}
          </div>
        )}
      </Card.Body>
    </Card>
  );
}

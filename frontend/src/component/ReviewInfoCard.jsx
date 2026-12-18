import { Card, Row, Col, ProgressBar, Badge, ListGroup, Button } from "react-bootstrap";
import { Check, Plus, ChevronRight, Award } from "lucide-react";

const FACTOR_META = [
  { key: "skills", label: "Skill Coverage", weight: "42%" },
  { key: "semantic", label: "Semantic Relevance", weight: "28%" },
  { key: "experience", label: "Experience Fit", weight: "12%" },
  { key: "education", label: "Education Fit", weight: "8%" },
  { key: "quality", label: "ATS Structure & Impact", weight: "10%" },
];

export function ReviewInfoCard({ analysis, filename, onBack, onContinue }) {
  if (!analysis) return null;

  const factors = analysis.factor_scores || {
    skills: analysis.keyword_match_score,
    semantic: analysis.similarity_score,
    experience: analysis.experience_score ?? 80,
    education: analysis.education_score ?? 80,
    quality: analysis.quality_score ?? 75,
  };

  return (
    <Card className="shadow-sm border">
      <Card.Body className="p-4">
        <div className="d-flex justify-content-between align-items-center pb-3 mb-4 border-bottom">
          <div>
            <h4 className="fw-bold mb-1">Multi-Factor ATS Analysis</h4>
            <p className="text-muted small mb-0">
              Document: <strong>{filename}</strong>
            </p>
          </div>
          <Button variant="link" size="sm" onClick={onBack} className="text-decoration-none text-secondary p-0">
            ← Back
          </Button>
        </div>

        {/* Score Summary & 5 Factors */}
        <Card bg="light" className="border mb-4">
          <Card.Body>
            <Row className="align-items-center g-4">
              <Col md={4} className="text-center">
                <div className="display-6 fw-bold text-primary">{analysis.score}%</div>
                <Badge bg="primary" className="mb-2">
                  {analysis.match_level}
                </Badge>
                {analysis.benchmark?.summary && (
                  <div className="small text-muted d-flex align-items-center justify-content-center gap-1 mt-1">
                    <Award size={14} className="text-warning" />
                    <span>
                      {analysis.benchmark.percentile >= 50
                        ? `Top ${(100 - analysis.benchmark.percentile).toFixed(1)}% vs. Benchmark`
                        : `Outperforms ${analysis.benchmark.percentile.toFixed(1)}% of Benchmark`}
                    </span>
                  </div>
                )}
              </Col>

              <Col md={8}>
                <div className="d-flex flex-column gap-2">
                  {FACTOR_META.map((f) => {
                    const val = Math.round(factors[f.key] ?? 0);
                    const variant =
                      val >= 75 ? "success" : val >= 50 ? "primary" : val >= 30 ? "warning" : "danger";
                    return (
                      <div key={f.key}>
                        <div className="d-flex justify-content-between small mb-1">
                          <span>
                            {f.label} <span className="text-muted">({f.weight})</span>
                          </span>
                          <strong>{val}%</strong>
                        </div>
                        <ProgressBar now={Math.max(4, val)} variant={variant} style={{ height: "7px" }} />
                      </div>
                    );
                  })}
                </div>
              </Col>
            </Row>
          </Card.Body>
        </Card>

        {/* Quick Metrics */}
        <Row className="g-2 mb-4">
          <Col xs={6} sm={3}>
            <Card className="h-100 text-center">
              <Card.Body className="py-2 px-2">
                <div className="small text-muted">Skills Found</div>
                <div className="fs-5 fw-bold text-success">{analysis.total_matched}</div>
              </Card.Body>
            </Card>
          </Col>
          <Col xs={6} sm={3}>
            <Card className="h-100 text-center">
              <Card.Body className="py-2 px-2">
                <div className="small text-muted">Missing Skills</div>
                <div className="fs-5 fw-bold text-warning">{analysis.total_missing}</div>
              </Card.Body>
            </Card>
          </Col>
          <Col xs={6} sm={3}>
            <Card className="h-100 text-center">
              <Card.Body className="py-2 px-2">
                <div className="small text-muted">Experience</div>
                <div className="fw-bold small mt-1">
                  {analysis.experience_summary?.candidate_years ?? 0} yrs /{" "}
                  {analysis.experience_summary?.required_years || "Any"}
                </div>
              </Card.Body>
            </Card>
          </Col>
          <Col xs={6} sm={3}>
            <Card className="h-100 text-center">
              <Card.Body className="py-2 px-2">
                <div className="small text-muted">Education</div>
                <div className="fw-bold small mt-1 text-truncate">
                  {analysis.education_summary?.candidate_level || "Detected"}
                </div>
              </Card.Body>
            </Card>
          </Col>
        </Row>

        {/* Matched vs Missing Skills */}
        <Row className="g-3 mb-4">
          <Col md={6}>
            <Card className="h-100">
              <Card.Header className="bg-white small fw-bold text-success">
                MATCHING SKILLS ({analysis.matching_keywords?.length || 0})
              </Card.Header>
              <Card.Body className="d-flex flex-wrap gap-1 align-content-start">
                {analysis.matching_keywords?.map((kw) => (
                  <Badge key={kw} bg="success-subtle" text="success" className="border d-inline-flex align-items-center gap-1 fw-medium py-1 px-2">
                    <Check size={12} /> {kw}
                  </Badge>
                ))}
              </Card.Body>
            </Card>
          </Col>

          <Col md={6}>
            <Card className="h-100">
              <Card.Header className="bg-white small fw-bold text-warning">
                MISSING SKILLS ({analysis.missing_keywords?.length || 0})
              </Card.Header>
              <Card.Body className="d-flex flex-wrap gap-1 align-content-start" style={{ maxHeight: "180px", overflowY: "auto" }}>
                {analysis.missing_keywords?.map((kw) => (
                  <Badge key={kw} bg="warning-subtle" text="warning-emphasis" className="border d-inline-flex align-items-center gap-1 fw-medium py-1 px-2">
                    <Plus size={12} /> {kw}
                  </Badge>
                ))}
              </Card.Body>
            </Card>
          </Col>
        </Row>

        {/* Structural Audit */}
        {analysis.audit_checks?.length > 0 && (
          <Card className="mb-4">
            <Card.Header className="bg-white small fw-bold">
              RESUME STRUCTURE &amp; IMPACT AUDIT
            </Card.Header>
            <ListGroup variant="flush">
              {analysis.audit_checks.map((chk) => (
                <ListGroup.Item key={chk.label} className="d-flex justify-content-between align-items-center small">
                  <div>
                    <div className="fw-semibold">{chk.label}</div>
                    <div className="text-muted">{chk.detail}</div>
                  </div>
                  <Badge bg={chk.status === "pass" ? "success" : chk.status === "warn" ? "warning" : "danger"}>
                    {chk.status.toUpperCase()}
                  </Badge>
                </ListGroup.Item>
              ))}
            </ListGroup>
          </Card>
        )}

        <div className="d-flex justify-content-between align-items-center pt-3 border-top">
          <Button variant="outline-secondary" size="sm" onClick={onBack}>
            ← Upload Another Resume
          </Button>
          <Button variant="primary" size="sm" onClick={onContinue} className="d-inline-flex align-items-center gap-1">
            <span>Tailor &amp; Export Resume</span>
            <ChevronRight size={15} />
          </Button>
        </div>
      </Card.Body>
    </Card>
  );
}

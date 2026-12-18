import { useEffect, useState } from "react";
import { Card, ListGroup, Badge, Button, Spinner, Alert } from "react-bootstrap";
import { History, RefreshCw, FileText } from "lucide-react";
import { API_BASE } from "../lib/api";

export function HistoryView() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadHistory = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/ats/submissions?limit=20`);
      if (res.ok) {
        const data = await res.json();
        setItems(data.submissions || []);
      }
    } catch (e) {
      console.error("Failed to fetch history:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE}/ats/submissions?limit=20`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) setItems(data.submissions || []);
      })
      .catch((e) => console.error("Failed to fetch history:", e))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <Card className="w-100 mx-auto shadow-sm border" style={{ maxWidth: "820px" }}>
      <Card.Body className="p-4">
        <div className="d-flex justify-content-between align-items-center pb-3 mb-3 border-bottom">
          <div>
            <h4 className="fw-bold mb-1 d-flex align-items-center gap-2">
              <History size={20} className="text-primary" />
              Analysis History
            </h4>
            <p className="text-muted small mb-0">
              Track your past resume evaluations and score progression
            </p>
          </div>
          <Button
            size="sm"
            variant="outline-secondary"
            onClick={loadHistory}
            className="d-inline-flex align-items-center gap-1"
          >
            <RefreshCw size={13} /> Refresh
          </Button>
        </div>

        {loading ? (
          <div className="text-center py-5 text-muted small">
            <Spinner animation="border" size="sm" variant="primary" className="me-2" />
            Loading analysis history...
          </div>
        ) : items.length === 0 ? (
          <Alert variant="light" className="border text-center small text-muted mb-0">
            No resume analyses recorded yet. Run an analysis in ATS Analyzer first!
          </Alert>
        ) : (
          <ListGroup>
            {items.map((item, idx) => {
              const a = item.analysis || {};
              return (
                <ListGroup.Item
                  key={item._id || idx}
                  className="d-flex justify-content-between align-items-center gap-3 py-3"
                >
                  <div className="d-flex align-items-start gap-2">
                    <FileText size={18} className="text-primary mt-1 flex-shrink-0" />
                    <div>
                      <div className="fw-semibold small">
                        {item.job_title || "Target Job"} — {item.filename}
                      </div>
                      <div className="text-muted" style={{ fontSize: "12px" }}>
                        Matched: {a.total_matched ?? 0} • Missing: {a.total_missing ?? 0} •{" "}
                        {item.created_at ? new Date(item.created_at).toLocaleString() : "Recent"}
                      </div>
                    </div>
                  </div>

                  <div className="text-end flex-shrink-0">
                    <Badge bg="primary" className="fs-6">
                      {a.score ?? 0}%
                    </Badge>
                    <div className="text-muted" style={{ fontSize: "11px" }}>
                      {a.match_level}
                    </div>
                  </div>
                </ListGroup.Item>
              );
            })}
          </ListGroup>
        )}
      </Card.Body>
    </Card>
  );
}

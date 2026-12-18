import { useEffect, useState } from "react";
import { Card, Form, Button, Badge, Spinner, Row, Col, Alert, Collapse } from "react-bootstrap";
import { BookOpen, CheckCircle2, ChevronDown, ChevronUp, Sparkles } from "lucide-react";
import { API_BASE } from "../lib/api";

export function QuestionPrepView({ analysis }) {
  const [topics, setTopics] = useState([]);
  const [selectedTopic, setSelectedTopic] = useState("ALL");
  const [difficulty, setDifficulty] = useState("ALL");
  const [search, setSearch] = useState("");
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [revealedIds, setRevealedIds] = useState({});
  const [practicedIds, setPracticedIds] = useState({});
  const [gapNote, setGapNote] = useState("");

  useEffect(() => {
    fetch(`${API_BASE}/questions/topics`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.topics) setTopics(data.topics);
      })
      .catch(() => {});
  }, []);

  const loadQuestions = async (topicVal = selectedTopic, diffVal = difficulty, qVal = search) => {
    setLoading(true);
    setGapNote("");
    try {
      const params = new URLSearchParams({ limit: "30" });
      if (topicVal && topicVal !== "ALL") params.set("topic", topicVal);
      if (diffVal && diffVal !== "ALL") params.set("difficulty", diffVal);
      if (qVal.trim()) params.set("search", qVal.trim());
      const res = await fetch(`${API_BASE}/questions/?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setQuestions(data.questions || []);
      }
    } catch (e) {
      console.error("Failed to fetch questions:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE}/questions/?limit=30`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.questions) setQuestions(data.questions);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadFromAtsGaps = async () => {
    const skills = [
      ...(analysis?.missing_keywords || []),
      ...(analysis?.matching_keywords || []),
    ];
    if (!skills.length) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/questions/from-gaps`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ skills, limit: 15 }),
      });
      if (res.ok) {
        const data = await res.json();
        setQuestions(data.questions || []);
        setSelectedTopic("ALL");
        setGapNote(
          data.matched_topics?.length
            ? `Filtered from your ATS analysis topics: ${data.matched_topics.join(", ")}`
            : "Showing general preparation questions"
        );
      }
    } catch (e) {
      console.error("Gap questions error:", e);
    } finally {
      setLoading(false);
    }
  };

  const toggleReveal = (id) => setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  const togglePracticed = (id) => setPracticedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  const practicedCount = Object.values(practicedIds).filter(Boolean).length;

  return (
    <div className="w-100 mx-auto d-flex flex-column gap-3" style={{ maxWidth: "900px" }}>
      <Card className="shadow-sm border">
        <Card.Body className="p-4">
          <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
            <div>
              <h4 className="fw-bold mb-1 d-flex align-items-center gap-2">
                <BookOpen size={20} className="text-primary" />
                Topic-Wise Question Preparation
              </h4>
              <p className="text-muted small mb-0">
                Select a topic from questions.csv to practice key points and sample answers.
              </p>
            </div>

            <div className="d-flex align-items-center gap-2">
              <Badge bg="success-subtle" text="success" className="border py-2 px-3">
                {practicedCount} / {questions.length} Practiced
              </Badge>
              {analysis?.missing_keywords?.length > 0 && (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={loadFromAtsGaps}
                  className="d-inline-flex align-items-center gap-1"
                >
                  <Sparkles size={14} /> From My ATS Skills
                </Button>
              )}
            </div>
          </div>

          {/* Topic Pills */}
          <div className="d-flex flex-wrap gap-1 mb-3">
            <Button
              size="sm"
              variant={selectedTopic === "ALL" ? "dark" : "outline-secondary"}
              onClick={() => {
                setSelectedTopic("ALL");
                loadQuestions("ALL", difficulty, search);
              }}
            >
              All Topics
            </Button>
            {topics.map((t) => (
              <Button
                key={t.name}
                size="sm"
                variant={selectedTopic === t.name ? "primary" : "outline-secondary"}
                onClick={() => {
                  setSelectedTopic(t.name);
                  loadQuestions(t.name, difficulty, search);
                }}
              >
                {t.name} ({t.count})
              </Button>
            ))}
          </div>

          {/* Filter Row */}
          <Row className="g-2">
            <Col sm={7}>
              <Form.Control
                size="sm"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") loadQuestions(selectedTopic, difficulty, search);
                }}
                placeholder="Search questions or keywords..."
              />
            </Col>
            <Col sm={3}>
              <Form.Select
                size="sm"
                value={difficulty}
                onChange={(e) => {
                  const nextDiff = e.target.value;
                  setDifficulty(nextDiff);
                  loadQuestions(selectedTopic, nextDiff, search);
                }}
              >
                <option value="ALL">All Difficulties</option>
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </Form.Select>
            </Col>
            <Col sm={2}>
              <Button
                size="sm"
                variant="dark"
                className="w-100"
                onClick={() => loadQuestions(selectedTopic, difficulty, search)}
              >
                Filter
              </Button>
            </Col>
          </Row>

          {gapNote && (
            <Alert variant="info" className="py-2 small mt-3 mb-0">
              {gapNote}
            </Alert>
          )}
        </Card.Body>
      </Card>

      {loading ? (
        <Card className="shadow-sm border text-center py-5">
          <Spinner animation="border" variant="primary" className="mx-auto mb-2" />
          <div className="small text-muted">Loading questions...</div>
        </Card>
      ) : questions.length === 0 ? (
        <Alert variant="light" className="border text-center small text-muted">
          No questions matched your filters.
        </Alert>
      ) : (
        questions.map((item, idx) => {
          const isOpen = !!revealedIds[item.id];
          const isDone = !!practicedIds[item.id];
          const diffVariant =
            item.difficulty === "Easy" ? "success" : item.difficulty === "Hard" ? "danger" : "warning";

          return (
            <Card key={item.id} className={`shadow-sm ${isDone ? "border-success" : "border"}`}>
              <Card.Body className="p-3 p-sm-4">
                <div className="d-flex flex-column flex-sm-row justify-content-between align-items-sm-start gap-3">
                  <div>
                    <div className="d-flex align-items-center gap-2 mb-1 flex-wrap">
                      <span className="small fw-bold text-muted">Q{idx + 1}</span>
                      <Badge bg="primary-subtle" text="primary">{item.topic}</Badge>
                      <Badge bg={diffVariant}>{item.difficulty}</Badge>
                    </div>
                    <h6 className="fw-bold mb-0">{item.question}</h6>
                  </div>

                  <div className="d-flex align-items-center gap-2 flex-shrink-0">
                    <Button
                      size="sm"
                      variant={isDone ? "success" : "outline-secondary"}
                      onClick={() => togglePracticed(item.id)}
                      className="d-inline-flex align-items-center gap-1"
                    >
                      <CheckCircle2 size={13} />
                      <span>{isDone ? "Practiced" : "Mark Done"}</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="light"
                      className="border d-inline-flex align-items-center gap-1"
                      onClick={() => toggleReveal(item.id)}
                    >
                      <span>{isOpen ? "Hide Answer" : "Show Answer"}</span>
                      {isOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    </Button>
                  </div>
                </div>

                <Collapse in={isOpen}>
                  <div>
                    <div className="pt-3 mt-3 border-top">
                      {item.key_points_list?.length > 0 && (
                        <div className="d-flex flex-wrap gap-1 align-items-center mb-2">
                          <span className="small fw-bold text-muted me-1">Key Points:</span>
                          {item.key_points_list.map((kp) => (
                            <Badge key={kp} bg="light" text="dark" className="border fw-normal">
                              {kp}
                            </Badge>
                          ))}
                        </div>
                      )}
                      <Alert variant="light" className="border small mb-0">
                        <strong>Sample Answer: </strong>
                        {item.sample_answer}
                      </Alert>
                    </div>
                  </div>
                </Collapse>
              </Card.Body>
            </Card>
          );
        })
      )}
    </div>
  );
}

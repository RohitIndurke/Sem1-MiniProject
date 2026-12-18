import { useEffect, useRef, useState } from "react";
import { Users, UploadCloud, Download, Loader2, Database, FileStack } from "lucide-react";
import { API_BASE } from "../lib/api";

export function RecruiterScreeningView() {
  const [jd, setJd] = useState("");
  const [mode, setMode] = useState("pool"); // "pool" | "uploads"
  const [category, setCategory] = useState("ALL");
  const [categories, setCategories] = useState([]);
  const [minYears, setMinYears] = useState(0);
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [results, setResults] = useState(null);
  const fileRef = useRef(null);

  useEffect(() => {
    fetch(`${API_BASE}/candidates/categories`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.categories && setCategories(d.categories))
      .catch(() => {});
  }, []);

  const handleScreen = async () => {
    if (jd.trim().length < 20) {
      setError("Please enter a Job Description (at least 20 characters).");
      return;
    }
    setLoading(true);
    setError("");

    try {
      let res;
      if (mode === "pool") {
        res = await fetch(`${API_BASE}/candidates/screen-pool`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            jd,
            category,
            min_years: Number(minYears) || 0,
            limit: 15,
          }),
        });
      } else {
        if (!files.length) {
          setError("Please select one or more PDF resumes to screen.");
          setLoading(false);
          return;
        }
        const fd = new FormData();
        fd.append("jd", jd);
        files.forEach((f) => fd.append("files", f));
        res = await fetch(`${API_BASE}/candidates/screen-uploads`, {
          method: "POST",
          body: fd,
        });
      }

      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.detail || "Screening failed");
      }
      const data = await res.json();
      setResults(data);
    } catch (e) {
      setError(e.message || "Failed to screen candidates");
    } finally {
      setLoading(false);
    }
  };

  const handleExportCsv = () => {
    if (!results?.candidates?.length) return;
    const headers = [
      "Rank",
      "Candidate",
      "Role/Category",
      "Years",
      "Overall Score",
      "Skill Score",
      "Semantic Score",
      "Status",
      "Matched Skills",
      "Missing Skills",
    ];
    const rows = results.candidates.map((c, idx) => [
      idx + 1,
      `"${(c.name || c.candidate_id).replace(/"/g, '""')}"`,
      `"${(c.target_position || c.category || "").replace(/"/g, '""')}"`,
      c.years_experience ?? 0,
      c.score,
      c.skill_score,
      c.semantic_score,
      c.status,
      `"${(c.matched_skills || []).join("; ")}"`,
      `"${(c.missing_skills || []).join("; ")}"`,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "candidate_shortlist.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="w-full max-w-4xl space-y-5">
      <div className="bg-white rounded-2xl shadow-xs border border-slate-200/80 p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
              Recruiter & Placement Bulk Screening
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Screen multiple uploaded PDF resumes or rank candidates from the talent pool against one Job Description.
            </p>
          </div>

          <div className="flex gap-1.5 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setMode("pool")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                mode === "pool" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"
              }`}
            >
              <Database className="size-3.5" />
              Talent Pool (cv.csv)
            </button>
            <button
              type="button"
              onClick={() => setMode("uploads")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                mode === "uploads" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"
              }`}
            >
              <FileStack className="size-3.5" />
              Bulk PDF Upload
            </button>
          </div>
        </div>

        <textarea
          rows={5}
          value={jd}
          onChange={(e) => setJd(e.target.value)}
          placeholder="Paste the Job Description you are hiring for (skills, experience, responsibilities)..."
          className="w-full p-3.5 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-blue-600"
        />

        {mode === "pool" ? (
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-700 bg-white"
            >
              <option value="ALL">All Candidate Categories</option>
              {categories.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({c.count})
                </option>
              ))}
            </select>

            <label className="text-xs text-slate-600 flex items-center gap-2">
              Min Years:
              <input
                type="number"
                min={0}
                max={20}
                value={minYears}
                onChange={(e) => setMinYears(e.target.value)}
                className="w-16 px-2 py-1.5 rounded-lg border border-slate-200 text-xs"
              />
            </label>

            <button
              type="button"
              onClick={handleScreen}
              disabled={loading}
              className="ml-auto px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Users className="size-3.5" />
              <span>{loading ? "Screening..." : "Rank Candidates"}</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-2 cursor-pointer"
            >
              <UploadCloud className="size-4 text-blue-600" />
              <span>
                {files.length ? `${files.length} PDF(s) selected` : "Select Multiple Resume PDFs"}
              </span>
            </button>
            <input
              ref={fileRef}
              type="file"
              multiple
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={(e) => setFiles(Array.from(e.target.files || []))}
            />

            <button
              type="button"
              onClick={handleScreen}
              disabled={loading}
              className="ml-auto px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Users className="size-3.5" />
              <span>{loading ? "Screening..." : "Screen Uploaded Resumes"}</span>
            </button>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}
      </div>

      {loading && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-10 flex flex-col items-center gap-2">
          <Loader2 className="size-6 animate-spin text-blue-600" />
          <span className="text-xs text-slate-500">Ranking candidates across skills, semantics & experience...</span>
        </div>
      )}

      {!loading && results && (
        <div className="bg-white rounded-2xl shadow-xs border border-slate-200/80 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Ranked Candidate Leaderboard
              </h3>
              <p className="text-xs text-slate-500">
                Screened {results.total_screened} candidates • Top {results.candidates?.length || 0} shown
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3.5 py-2 border border-slate-200 hover:bg-slate-50 rounded-lg text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="size-3.5" />
              <span>Export Shortlist CSV</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {results.candidates?.map((cand, idx) => (
              <div
                key={`${cand.candidate_id}-${idx}`}
                className="p-4 rounded-xl border border-slate-200/90 hover:border-blue-300 bg-slate-50/40 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="size-7 rounded-lg bg-slate-900 text-white text-xs font-bold flex items-center justify-center">
                      #{idx + 1}
                    </span>
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        {cand.name}{" "}
                        <span className="text-xs font-medium text-slate-500">
                          • {cand.target_position} ({cand.years_experience} yrs)
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Skill: <strong>{cand.skill_score}%</strong> | Semantic: <strong>{cand.semantic_score}%</strong> | Exp Fit: <strong>{cand.experience_score}%</strong>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                        cand.status === "Shortlisted"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : cand.status === "Review"
                          ? "bg-blue-50 text-blue-700 border border-blue-200"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {cand.status}
                    </span>
                    <span className="text-lg font-extrabold text-blue-600">{cand.score}%</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  {cand.matched_skills?.slice(0, 6).map((s) => (
                    <span key={s} className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">
                      ✓ {s}
                    </span>
                  ))}
                  {cand.missing_skills?.slice(0, 4).map((s) => (
                    <span key={s} className="px-2 py-0.5 rounded bg-amber-50 text-amber-700">
                      + {s}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}


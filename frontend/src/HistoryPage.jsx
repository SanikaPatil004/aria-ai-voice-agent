import { useEffect, useState } from "react";

import {
  History,
  Search,
  PhoneCall,
  CheckCircle,
  Clock,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  FileText,
  Wrench,
  MessageSquare,
  X,
  RefreshCw
} from "lucide-react";

const API_URL = "http://127.0.0.1:5000/api/history";


// ================================================
// SAFE ARRAY CONVERSION
// ================================================

function toArray(value) {
  if (Array.isArray(value)) {
    return value;
  }

  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);

      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  return [];
}


// ================================================
// NORMALIZE DATABASE RECORDS
// ================================================

function normalizeCall(call) {
  const transcript = toArray(
    call.transcript ?? call.transcripts
  );

  const tools = toArray(
    call.tools ?? call.tool_events ?? call.toolEvents
  );

  return {
    id: String(
      call.id ?? call.call_id ?? "Unknown"
    ),

    orderId:
      call.orderId ?? call.order_id ?? null,

    intent: call.intent ?? null,

    language: call.language ?? null,

    verified:
      call.verified ?? call.is_verified ?? null,

    resolution: call.resolution ?? null,

    durationSeconds:
      call.durationSeconds ??
      call.duration_seconds ??
      null,

    startedAt:
      call.startedAt ??
      call.started_at ??
      call.created_at ??
      null,

    endedAt:
      call.endedAt ?? call.ended_at ?? null,

    summary: call.summary ?? null,

    sentiment: call.sentiment ?? null,

    transcript: transcript.map((item) => ({
      id: item.id ?? null,

      role:
        item.role ??
        item.speaker ??
        "Unknown",

      text:
        item.text ??
        item.message ??
        item.content ??
        "",

      timestamp:
        item.timestamp ??
        item.created_at ??
        null
    })),

    tools: tools.map((item) => ({
      id: item.id ?? null,

      name:
        item.name ??
        item.tool_name ??
        "Unknown tool",

      success:
        item.success ?? null,

      timestamp:
        item.timestamp ??
        item.created_at ??
        null
    }))
  };
}


// ================================================
// FORMAT CALL DURATION
// ================================================

function formatDuration(seconds) {
  if (seconds === null || seconds === undefined) {
    return "In progress";
  }

  const total = Math.max(0, Number(seconds) || 0);

  const minutes = Math.floor(total / 60);

  const remainingSeconds = Math.floor(total % 60);

  return `${String(minutes).padStart(2, "0")}:${String(
    remainingSeconds
  ).padStart(2, "0")}`;
}


// ================================================
// FORMAT DATE
// ================================================

function formatDate(value) {
  if (!value) {
    return "Not available";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}


// ================================================
// VERIFICATION LABEL
// ================================================

function getVerification(verified) {
  if (verified === true) {
    return "Verified";
  }

  if (verified === false) {
    return "Not Verified";
  }

  return "Pending";
}


// ================================================
// SPEAKER LABEL
// ================================================

function getSpeaker(role) {
  const value = String(role || "").toLowerCase();

  if (
    value === "assistant" ||
    value === "aria" ||
    value === "agent"
  ) {
    return "Aria";
  }

  if (
    value === "user" ||
    value === "customer"
  ) {
    return "Customer";
  }

  return role || "Unknown";
}


// ================================================
// RESOLUTION BADGE
// ================================================

function getResolutionClass(resolution) {
  const value = String(resolution || "").toLowerCase();

  if (value === "resolved") {
    return "success";
  }

  if (
    value === "unresolved" ||
    value === "failed"
  ) {
    return "danger";
  }

  return "warning";
}


// ================================================
// MAIN HISTORY PAGE
// ================================================

export default function HistoryPage() {
  const [calls, setCalls] = useState([]);

  const [search, setSearch] = useState("");

  const [filter, setFilter] = useState("All");

  const [selectedCall, setSelectedCall] =
    useState(null);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");


  // ==============================================
  // FETCH REAL HISTORY
  // ==============================================

  const fetchHistory = async (signal) => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(API_URL, {
        signal
      });

      const data = await response.json();

      if (!response.ok || data.success === false) {
        throw new Error(
          data.error ||
          data.message ||
          "Unable to load call history"
        );
      }

      const records = Array.isArray(data)
        ? data
        : data.calls ?? data.history;

      if (!Array.isArray(records)) {
        throw new Error(
          "The server returned an unexpected history format."
        );
      }

      const normalizedCalls =
        records.map(normalizeCall);

      setCalls(normalizedCalls);

      setSelectedCall((previous) => {
        if (!previous) {
          return null;
        }

        return (
          normalizedCalls.find(
            (call) => call.id === previous.id
          ) ?? null
        );
      });

    } catch (err) {
      if (err.name !== "AbortError") {
        setError(
          err.message || "Could not connect to the backend."
        );
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  };


  // ==============================================
  // LOAD ON PAGE OPEN
  // ==============================================

  useEffect(() => {
    const controller = new AbortController();

    fetchHistory(controller.signal);

    return () => {
      controller.abort();
    };
  }, []);


  // ==============================================
  // SEARCH AND FILTER
  // ==============================================

  const filteredCalls = calls.filter((call) => {
    const query = search.toLowerCase().trim();

    const matchesSearch = [
      call.id,
      call.orderId,
      call.intent,
      call.language,
      call.summary,
      call.sentiment
    ].some((value) =>
      String(value ?? "")
        .toLowerCase()
        .includes(query)
    );

    const resolution = String(
      call.resolution ??
      (call.endedAt ? "" : "In Progress")
    ).toLowerCase();

    const matchesFilter =
      filter === "All" ||
      resolution === filter.toLowerCase();

    return matchesSearch && matchesFilter;
  });


  // ==============================================
  // STATISTICS
  // ==============================================

  const totalCalls = calls.length;

  const resolvedCount = calls.filter(
    (call) =>
      String(call.resolution || "").toLowerCase() ===
      "resolved"
  ).length;

  const unresolvedCount = calls.filter(
    (call) =>
      String(call.resolution || "").toLowerCase() ===
      "unresolved"
  ).length;

  const verifiedCount = calls.filter(
    (call) => call.verified === true
  ).length;


  // ==============================================
  // UI
  // ==============================================

  return (
    <div className="history-page">

      {/* PAGE HEADER */}

      <div className="page-title">

        <div>
          <h1>Call History</h1>

          <p>
            Review customer conversations and support activity.
          </p>
        </div>

        <button
          className="secondary-button"
          onClick={() => fetchHistory()}
          disabled={loading}
        >
          <RefreshCw size={17} />

          {loading ? "Loading..." : "Refresh History"}
        </button>

      </div>


      {/* STATISTICS */}

      <div className="history-stats">

        <div className="page-card history-stat">

          <div className="history-stat-icon purple">
            <PhoneCall size={22} />
          </div>

          <div>
            <p>Total Calls</p>
            <h2>{totalCalls}</h2>
          </div>

        </div>


        <div className="page-card history-stat">

          <div className="history-stat-icon green">
            <CheckCircle size={22} />
          </div>

          <div>
            <p>Resolved</p>
            <h2>{resolvedCount}</h2>
          </div>

        </div>


        <div className="page-card history-stat">

          <div className="history-stat-icon blue">
            <Clock size={22} />
          </div>

          <div>
            <p>Verified</p>
            <h2>{verifiedCount}</h2>
          </div>

        </div>


        <div className="page-card history-stat">

          <div className="history-stat-icon orange">
            <AlertCircle size={22} />
          </div>

          <div>
            <p>Unresolved</p>
            <h2>{unresolvedCount}</h2>
          </div>

        </div>

      </div>


      {/* ERROR STATE */}

      {error && (
        <div
          className="page-card"
          style={{
            marginTop: "20px",
            padding: "20px",
            color: "#dc2626"
          }}
        >

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px"
            }}
          >
            <AlertCircle size={22} />

            <strong>
              Unable to load call history
            </strong>
          </div>

          <p style={{ marginTop: "10px" }}>
            {error}
          </p>

          <button
            className="secondary-button"
            style={{ marginTop: "15px" }}
            onClick={() => fetchHistory()}
          >
            Try Again
          </button>

        </div>
      )}


      {/* HISTORY TABLE */}

      <div className="page-card history-table-card">

        <div className="history-table-header">

          <div>
            <h2>Recent Conversations</h2>

            <p>
              Search and inspect individual calls.
            </p>
          </div>


          <div className="history-filters">

            <div className="history-search">

              <Search size={18} />

              <input
                placeholder="Search calls..."
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
              />

            </div>


            <select
              value={filter}
              onChange={(event) =>
                setFilter(event.target.value)
              }
            >

              <option>All</option>
              <option>Resolved</option>
              <option>Not Eligible</option>
              <option>Unresolved</option>
              <option>Pending</option>
              <option>In Progress</option>
              <option>Failed</option>

            </select>

          </div>

        </div>


        <div className="history-table-wrapper">

          <table className="history-table">

            <thead>
              <tr>
                <th>Call ID</th>
                <th>Intent</th>
                <th>Order ID</th>
                <th>Verification</th>
                <th>Resolution</th>
                <th>Duration</th>
                <th>Details</th>
              </tr>
            </thead>


            <tbody>

              {!loading &&
                !error &&
                filteredCalls.map((call) => (

                  <tr key={call.id}>

                    {/* CALL ID */}

                    <td>

                      <strong
                        title={call.id}
                        style={{
                          overflowWrap: "anywhere"
                        }}
                      >
                        {call.id.slice(0, 8)}
                      </strong>

                      <small>
                        {formatDate(call.startedAt)}
                      </small>

                    </td>


                    {/* INTENT */}

                    <td>
                      {call.intent || "Not recorded"}
                    </td>


                    {/* ORDER ID */}

                    <td>
                      {call.orderId || "—"}
                    </td>


                    {/* VERIFICATION */}

                    <td>

                      <span
                        className={`history-badge ${
                          call.verified === true
                            ? "success"
                            : call.verified === false
                            ? "danger"
                            : "warning"
                        }`}
                      >
                        {getVerification(call.verified)}
                      </span>

                    </td>


                    {/* RESOLUTION */}

                    <td>

                      <span
                        className={`history-badge ${getResolutionClass(
                          call.resolution
                        )}`}
                      >

                        {call.resolution ||
                          (call.endedAt
                            ? "Not recorded"
                            : "In Progress")}

                      </span>

                    </td>


                    {/* DURATION */}

                    <td>
                      {formatDuration(call.durationSeconds)}
                    </td>


                    {/* VIEW DETAILS */}

                    <td>

                      <button
                        className="history-view-btn"
                        onClick={() =>
                          setSelectedCall(
                            selectedCall?.id === call.id
                              ? null
                              : call
                          )
                        }
                      >

                        {selectedCall?.id === call.id ? (
                          <>
                            Close
                            <ChevronUp size={16} />
                          </>
                        ) : (
                          <>
                            View
                            <ChevronDown size={16} />
                          </>
                        )}

                      </button>

                    </td>

                  </tr>

                ))}

            </tbody>

          </table>


          {/* LOADING */}

          {loading && (

            <div className="history-empty">

              <RefreshCw size={36} />

              <p>Loading real call history...</p>

            </div>

          )}


          {/* EMPTY */}

          {!loading &&
            !error &&
            filteredCalls.length === 0 && (

              <div className="history-empty">

                <History size={36} />

                <p>
                  {calls.length === 0
                    ? "No calls have been recorded yet."
                    : "No matching calls found."}
                </p>

              </div>

            )}

        </div>

      </div>


      {/* ========================================== */}
      {/* SELECTED CALL DETAILS */}
      {/* ========================================== */}

      {selectedCall && (

        <div className="page-card call-details-card">

          <div className="call-details-header">

            <div>

              <h2>
                Call Details — {selectedCall.id.slice(0, 8)}
              </h2>

              <p style={{ overflowWrap: "anywhere" }}>
                {selectedCall.id}
              </p>

            </div>


            <button
              className="history-close-btn"
              aria-label="Close details"
              onClick={() => setSelectedCall(null)}
            >
              <X size={22} />
            </button>

          </div>


          {/* METADATA */}

          <div className="call-meta-grid">

            <div>
              <span>Language</span>
              <strong>
                {selectedCall.language || "Not recorded"}
              </strong>
            </div>

            <div>
              <span>Verification</span>
              <strong>
                {getVerification(selectedCall.verified)}
              </strong>
            </div>

            <div>
              <span>Duration</span>
              <strong>
                {formatDuration(
                  selectedCall.durationSeconds
                )}
              </strong>
            </div>

            <div>
              <span>Intent</span>
              <strong>
                {selectedCall.intent || "Not recorded"}
              </strong>
            </div>

            <div>
              <span>Resolution</span>
              <strong>
                {selectedCall.resolution ||
                  (selectedCall.endedAt
                    ? "Not recorded"
                    : "In Progress")}
              </strong>
            </div>

            <div>
              <span>Order ID</span>
              <strong>
                {selectedCall.orderId || "—"}
              </strong>
            </div>

            <div>
              <span>Sentiment</span>
              <strong>
                {selectedCall.sentiment || "Not recorded"}
              </strong>
            </div>

            <div>
              <span>Started At</span>
              <strong>
                {formatDate(selectedCall.startedAt)}
              </strong>
            </div>

            <div>
              <span>Ended At</span>
              <strong>
                {selectedCall.endedAt
                  ? formatDate(selectedCall.endedAt)
                  : "In progress"}
              </strong>
            </div>

          </div>


          {/* SUMMARY */}

          <div className="call-summary">

            <div className="call-section-title">
              <FileText size={20} />
              <h3>Call Summary</h3>
            </div>

            <p>
              {selectedCall.summary ||
                "Summary has not been recorded yet."}
            </p>

          </div>


          {/* TOOLS */}

          <div className="call-tools">

            <div className="call-section-title">

              <Wrench size={20} />

              <h3>
                Tools Used ({selectedCall.tools.length})
              </h3>

            </div>


            {selectedCall.tools.length > 0 ? (

              <div className="tool-tags">

                {selectedCall.tools.map((tool, index) => (

                  <span
                    key={tool.id ?? `${tool.name}-${index}`}
                    title={
                      tool.timestamp
                        ? formatDate(tool.timestamp)
                        : ""
                    }
                  >

                    {tool.name}

                    {" — "}

                    {tool.success === true
                      ? "Success"
                      : tool.success === false
                      ? "Failed"
                      : "Unknown"}

                  </span>

                ))}

              </div>

            ) : (

              <p>No tools recorded.</p>

            )}

          </div>


          {/* TRANSCRIPT */}

          <div className="call-transcript">

            <div className="call-section-title">

              <MessageSquare size={20} />

              <h3>
                Conversation Transcript (
                {selectedCall.transcript.length})
              </h3>

            </div>


            <div className="transcript-messages">

              {selectedCall.transcript.length > 0 ? (

                selectedCall.transcript.map((item, index) => {

                  const speaker = getSpeaker(item.role);

                  const isAria = speaker === "Aria";

                  return (

                    <div
                      key={item.id ?? index}
                      className={`transcript-row ${
                        isAria
                          ? "aria-message"
                          : "customer-message"
                      }`}
                    >

                      <div className="transcript-avatar">
                        {isAria ? "A" : "C"}
                      </div>


                      <div>

                        <strong>{speaker}</strong>

                        <p>{item.text}</p>

                        {item.timestamp && (

                          <small
                            style={{
                              opacity: 0.65,
                              fontSize: "11px"
                            }}
                          >
                            {formatDate(item.timestamp)}
                          </small>

                        )}

                      </div>

                    </div>

                  );

                })

              ) : (

                <p>
                  No transcript has been recorded.
                </p>

              )}

            </div>

          </div>

        </div>

      )}

    </div>
  );
}
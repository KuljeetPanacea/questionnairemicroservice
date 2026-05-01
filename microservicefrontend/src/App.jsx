import { useEffect, useState } from "react";
import {
  LogicTreeModal,
  Button,
  QuestionnaireCard,
  QuestionnaireModal,
  QuestionView,
} from "./questionnaire/components";
import { API_BASE, colors, normalizeQuestionnaire } from "./questionnaire/shared";

async function fetchJson(url, options = {}) {
  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.message || `Request failed with status ${response.status}`);
  }

  return await response.json();
}

export default function App() {
  const [view, setView] = useState("list");
  const [questionnaires, setQuestionnaires] = useState([]);
  const [active, setActive] = useState(null);
  const [editing, setEditing] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [viewingLogic, setViewingLogic] = useState(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const data = await fetchJson(API_BASE);
        if (!cancelled) {
          setQuestionnaires(data.map(normalizeQuestionnaire));
        }
      } catch {
        if (!cancelled) {
          setError("Unable to load questionnaires from the backend. Make sure the API is running on port 5001.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = questionnaires.filter((questionnaire) => (
    questionnaire.title.toLowerCase().includes(search.toLowerCase())
  ));

  const handleCreate = async (payload) => {
    setSaving(true);
    setError("");

    try {
      const created = await fetchJson(API_BASE, {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setQuestionnaires((previous) => [normalizeQuestionnaire(created), ...previous]);
      setShowCreate(false);
    } catch (requestError) {
      setError(requestError.message || "Unable to create questionnaire.");
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async (payload) => {
    if (!editing?._id) return;

    setSaving(true);
    setError("");

    try {
      const updated = await fetchJson(`${API_BASE}/${editing._id}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });

      const normalized = normalizeQuestionnaire(updated);
      setQuestionnaires((previous) => previous.map((questionnaire) => (
        questionnaire._id === normalized._id ? normalized : questionnaire
      )));
      if (active?._id === normalized._id) {
        setActive(normalized);
      }
      setEditing(null);
    } catch (requestError) {
      setError(requestError.message || "Unable to update questionnaire.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    setDeletingId(id);
    setError("");

    try {
      await fetchJson(`${API_BASE}/${id}`, { method: "DELETE" });
      setQuestionnaires((previous) => previous.filter((questionnaire) => questionnaire._id !== id));
      if (active?._id === id) {
        setActive(null);
        setView("list");
      }
    } catch {
      setError("Unable to delete questionnaire.");
    } finally {
      setDeletingId(null);
    }
  };

  if (view === "run" && active) {
    return (
      <div style={{ minHeight: "100vh", padding: "0 24px", boxSizing: "border-box" }}>
        <QuestionView questionnaire={active} onDone={() => { setActive(null); setView("list"); }} />
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", padding: "0 24px 48px", boxSizing: "border-box" }}>
      {showCreate && (
        <QuestionnaireModal onClose={() => setShowCreate(false)} onSave={handleCreate} saving={saving} />
      )}
      {editing && (
        <QuestionnaireModal initialValue={editing} onClose={() => setEditing(null)} onSave={handleUpdate} saving={saving} />
      )}
      {viewingLogic && (
        <LogicTreeModal questionnaire={viewingLogic} onClose={() => setViewingLogic(null)} />
      )}

      <div style={{ maxWidth: 860, margin: "0 auto", paddingTop: 48 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 32, gap: 16 }}>
          <div>
            <h1 style={{ margin: "0 0 4px", fontWeight: 500, fontSize: 24 }}>Questionnaires</h1>
            <p style={{ margin: 0, fontSize: 14, color: colors.textMuted }}>
              {questionnaires.length} total - Typeform-style builder with conditions
            </p>
          </div>
          <Button variant="primary" onClick={() => setShowCreate(true)}>
            + New
          </Button>
        </div>

        <div style={{ marginBottom: 20 }}>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search questionnaires..."
            style={{ width: "100%", boxSizing: "border-box" }}
          />
        </div>

        {error && (
          <div style={{
            background: colors.danger,
            color: colors.dangerText,
            borderRadius: 10,
            padding: "12px 14px",
            marginBottom: 16,
            fontSize: 13,
          }}>
            {error}
          </div>
        )}

        {loading ? (
          <div style={{ textAlign: "center", padding: "60px 0", color: colors.textMuted, fontSize: 14 }}>
            Loading questionnaires...
          </div>
        ) : filtered.length === 0 ? (
          <div style={{
            textAlign: "center", padding: "60px 0",
            color: colors.textMuted, fontSize: 14,
          }}>
            <p style={{ margin: "0 0 8px", fontSize: 32 }}>o</p>
            <p style={{ margin: 0 }}>
              {questionnaires.length === 0 ? "No questionnaires in the backend yet" : "No questionnaires found"}
            </p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {filtered.map((questionnaire) => (
              <QuestionnaireCard
                key={questionnaire._id}
                questionnaire={questionnaire}
                onStart={(selected) => { setActive(selected); setView("run"); }}
                onViewLogic={(selected) => setViewingLogic(selected)}
                onEdit={(selected) => setEditing(selected)}
                onDelete={handleDelete}
                deletingId={deletingId}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

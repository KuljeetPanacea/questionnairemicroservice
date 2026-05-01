import { useEffect, useMemo, useState } from "react";
import {
  END_TARGET,
  FRAMEWORK_OPTIONS,
  QUESTION_TYPES,
  colors,
  createCondition,
  createMapping,
  createMetadata,
  createQuestion,
  getOperatorOptions,
  hasInvalidMapping,
  isChoiceType,
  isInputType,
  normalizeFramework,
  resolveNextQuestionId,
  sanitizeQuestionnaire,
} from "./shared";

export const Badge = ({ label, color = "info" }) => (
  <span style={{
    background: `var(--color-background-${color})`,
    color: `var(--color-text-${color})`,
    fontSize: 11,
    fontWeight: 500,
    padding: "2px 8px",
    borderRadius: 999,
    letterSpacing: "0.03em",
    textTransform: "uppercase",
  }}>{label}</span>
);

export const Button = ({ children, variant = "ghost", style, ...props }) => {
  const variants = {
    primary: {
      background: colors.text,
      color: colors.bg,
      border: "none",
    },
    ghost: {
      background: "transparent",
      color: colors.textMuted,
      border: `0.5px solid ${colors.border}`,
    },
    danger: {
      background: colors.danger,
      color: colors.dangerText,
      border: "none",
    },
  };

  return (
    <button
      {...props}
      style={{
        borderRadius: 8,
        padding: "8px 14px",
        fontSize: 13,
        cursor: props.disabled ? "not-allowed" : "pointer",
        fontFamily: "inherit",
        fontWeight: 500,
        opacity: props.disabled ? 0.55 : 1,
        ...variants[variant],
        ...style,
      }}
    >
      {children}
    </button>
  );
};

export function QuestionnaireCard({ questionnaire, onStart, onEdit, onDelete, onViewLogic, deletingId }) {
  const startQuestion = questionnaire.questions.find((question) => question.questionId === "start");
  const frameworks = [...new Set(
    questionnaire.questions.flatMap((question) => (
      (question.mappings || []).map((mapping) => mapping.framework).filter(Boolean)
    ))
  )];

  return (
    <div style={{
      background: colors.bg,
      border: `0.5px solid ${colors.border}`,
      borderRadius: 12,
      padding: "20px 24px",
      display: "flex",
      justifyContent: "space-between",
      alignItems: "flex-start",
      gap: 16,
    }}>
      <div style={{ flex: 1 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6, flexWrap: "wrap" }}>
          <p style={{ margin: 0, fontWeight: 500, fontSize: 15, color: colors.text }}>{questionnaire.title}</p>
          <Badge label={`${questionnaire.questions.length} steps`} color="info" />
          {frameworks.slice(0, 3).map((framework) => (
            <Badge key={framework} label={framework} color="success" />
          ))}
        </div>
        <p style={{ margin: 0, fontSize: 13, color: colors.textMuted }}>
          Starts with: "{startQuestion?.text || "No start question yet"}"
        </p>
      </div>
      <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
        <Button variant="primary" onClick={() => onStart(questionnaire)}>Start</Button>
        <Button onClick={() => onViewLogic(questionnaire)}>Logic tree</Button>
        <Button onClick={() => onEdit(questionnaire)}>Edit</Button>
        <Button
          variant="danger"
          onClick={() => onDelete(questionnaire._id)}
          disabled={deletingId === questionnaire._id}
        >
          {deletingId === questionnaire._id ? "Deleting..." : "Delete"}
        </Button>
      </div>
    </div>
  );
}

const getConditionSummary = (condition) => {
  const values = Array.isArray(condition?.values) ? condition.values.filter(Boolean) : [];

  switch (condition?.operator) {
    case "equals":
      return `is "${values[0] || "value"}"`;
    case "includesAny":
      return values.length ? `contains any: ${values.join(", ")}` : "contains any selected option";
    case "includesAll":
      return values.length ? `contains all: ${values.join(", ")}` : "contains all selected options";
    case "answered":
      return "is answered";
    case "always":
      return "always";
    default:
      return "custom condition";
  }
};

export function LogicTreeModal({ questionnaire, onClose }) {
  const questions = Array.isArray(questionnaire?.questions) ? questionnaire.questions : [];
  const questionMap = new Map(questions.map((question) => [question.questionId, question]));
  const startQuestion = questionMap.get("start") || questions[0];
  const visited = new Set();
  const nodes = [];

  const walk = (question, depth = 0, viaLabel = "start") => {
    if (!question) return;

    const nodeKey = `${question.questionId}-${depth}-${viaLabel}`;
    nodes.push({
      id: nodeKey,
      depth,
      viaLabel,
      questionId: question.questionId,
      text: question.text || "Untitled question",
      conditions: Array.isArray(question.conditions) ? question.conditions : [],
    });

    if (visited.has(question.questionId)) return;
    visited.add(question.questionId);

    const conditions = Array.isArray(question.conditions) ? question.conditions : [];
    conditions.forEach((condition) => {
      const nextId = condition?.nextQuestionId;
      if (!nextId || nextId === END_TARGET) {
        nodes.push({
          id: `${question.questionId}-${depth + 1}-end-${condition.operator}`,
          depth: depth + 1,
          viaLabel: getConditionSummary(condition),
          questionId: END_TARGET,
          text: "End questionnaire",
          conditions: [],
        });
        return;
      }

      walk(questionMap.get(nextId), depth + 1, getConditionSummary(condition));
    });
  };

  walk(startQuestion);

  return (
    <div style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.35)",
      display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100,
    }} onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div style={{
        background: colors.bg, borderRadius: 16, padding: 24, width: 860,
        maxHeight: "88vh", overflowY: "auto", border: `0.5px solid ${colors.border}`,
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 500 }}>Logic tree</h2>
            <p style={{ margin: "4px 0 0", color: colors.textMuted, fontSize: 13 }}>{questionnaire.title}</p>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", fontSize: 18, cursor: "pointer", color: colors.textMuted }}>x</button>
        </div>

        {!startQuestion ? (
          <p style={{ margin: 0, color: colors.textMuted, fontSize: 13 }}>No start question found.</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {nodes.map((node) => (
              <div
                key={node.id}
                style={{
                  marginLeft: node.depth * 20,
                  border: `0.5px solid ${colors.border}`,
                  borderRadius: 10,
                  background: node.questionId === END_TARGET ? colors.bgTertiary : colors.bgSecondary,
                  padding: "10px 12px",
                }}
              >
                <p style={{ margin: "0 0 4px", fontSize: 12, color: colors.textMuted }}>
                  {node.depth === 0 ? "START" : `WHEN ${node.viaLabel.toUpperCase()}`}
                </p>
                <p style={{ margin: 0, fontSize: 14, color: colors.text }}>
                  {node.questionId === END_TARGET ? "End questionnaire" : `${node.questionId}: ${node.text}`}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function MappingBuilder({ question, onChange }) {
  const mappings = question.mappings || [];
  const frameworkListId = `framework-options-${question.questionId}`;

  const updateMapping = (mappingIndex, patch) => {
    const mappingsNext = mappings.map((mapping, index) => {
      if (index !== mappingIndex) return mapping;

      if (patch.framework) {
        return {
          ...createMapping(normalizeFramework(patch.framework)),
          ...mapping,
          ...patch,
          framework: normalizeFramework(patch.framework),
        };
      }

      return { ...mapping, ...patch };
    });

    onChange({ ...question, mappings: mappingsNext });
  };

  const addMapping = () => {
    onChange({ ...question, mappings: [...mappings, createMapping()] });
  };

  const removeMapping = (mappingIndex) => {
    onChange({
      ...question,
      mappings: mappings.filter((_, index) => index !== mappingIndex),
    });
  };

  return (
    <div style={{ marginTop: 14, paddingTop: 14, borderTop: `0.5px solid ${colors.border}` }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
        <p style={{ margin: 0, fontSize: 12, fontWeight: 600, color: colors.textMuted, textTransform: "uppercase", letterSpacing: "0.06em" }}>
          Compliance mappings
        </p>
        <Button onClick={addMapping} style={{ padding: "5px 10px" }}>
          + mapping
        </Button>
      </div>

      <datalist id={frameworkListId}>
        {FRAMEWORK_OPTIONS.map((framework) => (
          <option key={framework} value={framework} />
        ))}
      </datalist>

      {mappings.map((mapping, mappingIndex) => {
        const framework = normalizeFramework(mapping.framework);
        const isPci = framework === "PCI_DSS";
        const isIso = framework.startsWith("ISO");

        return (
          <div key={`${question.questionId}-mapping-${mappingIndex}`} style={{
            borderTop: mappingIndex > 0 ? `0.5px solid ${colors.border}` : "none",
            paddingTop: mappingIndex > 0 ? 12 : 0,
            marginTop: mappingIndex > 0 ? 12 : 0,
          }}>
            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))",
              gap: 8,
              alignItems: "end",
            }}>
              <label style={{ fontSize: 12, color: colors.textMuted }}>
                Framework
                <input
                  list={frameworkListId}
                  value={mapping.framework}
                  onChange={(event) => updateMapping(mappingIndex, { framework: event.target.value })}
                  placeholder="PCI_DSS"
                  style={{ width: "100%", marginTop: 4 }}
                />
              </label>
              <label style={{ fontSize: 12, color: colors.textMuted }}>
                Version
                <input
                  value={mapping.version}
                  onChange={(event) => updateMapping(mappingIndex, { version: event.target.value })}
                  placeholder={isPci ? "4.0" : isIso ? "2022" : "Version"}
                  style={{ width: "100%", marginTop: 4 }}
                />
              </label>

              {isPci && (
                <>
                  <label style={{ fontSize: 12, color: colors.textMuted }}>
                    Requirement
                    <input
                      value={mapping.requirement}
                      onChange={(event) => updateMapping(mappingIndex, { requirement: event.target.value })}
                      placeholder="Req-1"
                      style={{ width: "100%", marginTop: 4 }}
                    />
                  </label>
                  <label style={{ fontSize: 12, color: colors.textMuted }}>
                    Sub-requirement
                    <input
                      value={mapping.subRequirement}
                      onChange={(event) => updateMapping(mappingIndex, { subRequirement: event.target.value })}
                      placeholder="Sub-req-1.2"
                      style={{ width: "100%", marginTop: 4 }}
                    />
                  </label>
                  <label style={{ fontSize: 12, color: colors.textMuted }}>
                    Control
                    <input
                      value={mapping.control}
                      onChange={(event) => updateMapping(mappingIndex, { control: event.target.value })}
                      placeholder="Control-1.2.7"
                      style={{ width: "100%", marginTop: 4 }}
                    />
                  </label>
                </>
              )}

              {isIso && (
                <>
                  <label style={{ fontSize: 12, color: colors.textMuted }}>
                    Clause
                    <input
                      value={mapping.clause}
                      onChange={(event) => updateMapping(mappingIndex, { clause: event.target.value })}
                      placeholder="Annex A"
                      style={{ width: "100%", marginTop: 4 }}
                    />
                  </label>
                  <label style={{ fontSize: 12, color: colors.textMuted }}>
                    Control
                    <input
                      value={mapping.control}
                      onChange={(event) => updateMapping(mappingIndex, { control: event.target.value })}
                      placeholder="A.8.20"
                      style={{ width: "100%", marginTop: 4 }}
                    />
                  </label>
                  <label style={{ fontSize: 12, color: colors.textMuted }}>
                    Control name
                    <input
                      value={mapping.controlName}
                      onChange={(event) => updateMapping(mappingIndex, { controlName: event.target.value })}
                      placeholder="Network security"
                      style={{ width: "100%", marginTop: 4 }}
                    />
                  </label>
                  <label style={{ fontSize: 12, color: colors.textMuted }}>
                    Domain
                    <input
                      value={mapping.domain}
                      onChange={(event) => updateMapping(mappingIndex, { domain: event.target.value })}
                      placeholder="Technology"
                      style={{ width: "100%", marginTop: 4 }}
                    />
                  </label>
                </>
              )}

              {!isPci && !isIso && (
                <>
                  <label style={{ fontSize: 12, color: colors.textMuted }}>
                    Requirement
                    <input
                      value={mapping.requirement}
                      onChange={(event) => updateMapping(mappingIndex, { requirement: event.target.value })}
                      placeholder="Requirement"
                      style={{ width: "100%", marginTop: 4 }}
                    />
                  </label>
                  <label style={{ fontSize: 12, color: colors.textMuted }}>
                    Control
                    <input
                      value={mapping.control}
                      onChange={(event) => updateMapping(mappingIndex, { control: event.target.value })}
                      placeholder="Control"
                      style={{ width: "100%", marginTop: 4 }}
                    />
                  </label>
                  <label style={{ fontSize: 12, color: colors.textMuted }}>
                    Domain
                    <input
                      value={mapping.domain}
                      onChange={(event) => updateMapping(mappingIndex, { domain: event.target.value })}
                      placeholder="Domain"
                      style={{ width: "100%", marginTop: 4 }}
                    />
                  </label>
                </>
              )}

              <Button onClick={() => removeMapping(mappingIndex)} style={{ padding: "10px 12px" }}>
                Remove
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function MetadataEditor({ question, onChange }) {
  const metadata = question.metadata || createMetadata();

  const updateMetadata = (patch) => {
    onChange({
      ...question,
      metadata: {
        ...metadata,
        ...patch,
      },
    });
  };

  return (
    <div style={{ marginTop: 14, paddingTop: 14, borderTop: `0.5px solid ${colors.border}` }}>
      <p style={{ margin: "0 0 10px", fontSize: 12, fontWeight: 600, color: colors.textMuted, textTransform: "uppercase", letterSpacing: "0.06em" }}>
        Metadata
      </p>

      <div style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))",
        gap: 8,
        alignItems: "end",
      }}>
        <label style={{ fontSize: 12, color: colors.textMuted }}>
          Risk
          <select
            value={metadata.riskLevel}
            onChange={(event) => updateMetadata({ riskLevel: event.target.value })}
            style={{ width: "100%", marginTop: 4 }}
          >
            <option value="">None</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>
        </label>
        <label style={{ fontSize: 12, color: colors.textMuted }}>
          Department
          <input
            value={metadata.department}
            onChange={(event) => updateMetadata({ department: event.target.value })}
            placeholder="Network Security"
            style={{ width: "100%", marginTop: 4 }}
          />
        </label>
        <label style={{ fontSize: 12, color: colors.textMuted }}>
          Category
          <input
            value={metadata.category}
            onChange={(event) => updateMetadata({ category: event.target.value })}
            placeholder="Network"
            style={{ width: "100%", marginTop: 4 }}
          />
        </label>
        <label style={{ fontSize: 12, color: colors.textMuted }}>
          Owner
          <input
            value={metadata.owner}
            onChange={(event) => updateMetadata({ owner: event.target.value })}
            placeholder="Security team"
            style={{ width: "100%", marginTop: 4 }}
          />
        </label>
        <label style={{ fontSize: 12, color: colors.textMuted }}>
          Evidence types
          <input
            value={metadata.evidenceTypesText}
            onChange={(event) => updateMetadata({ evidenceTypesText: event.target.value })}
            placeholder="Firewall rules, Change tickets"
            style={{ width: "100%", marginTop: 4 }}
          />
        </label>
        <label style={{ fontSize: 12, color: colors.textMuted }}>
          Tags
          <input
            value={metadata.tagsText}
            onChange={(event) => updateMetadata({ tagsText: event.target.value })}
            placeholder="cde, firewall"
            style={{ width: "100%", marginTop: 4 }}
          />
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: colors.textMuted, minHeight: 42 }}>
          <input
            type="checkbox"
            checked={metadata.evidenceRequired}
            onChange={(event) => updateMetadata({ evidenceRequired: event.target.checked })}
            style={{ width: 16, height: 16, margin: 0 }}
          />
          Evidence required
        </label>
      </div>
    </div>
  );
}

function ConditionBuilder({ question, questions, onChange }) {
  const [openValuePickerFor, setOpenValuePickerFor] = useState(null);

  const availableTargets = questions
    .filter((item) => item.questionId !== question.questionId)
    .map((item) => ({
      value: item.questionId,
      label: `${item.questionId} - ${item.text || "Untitled question"}`,
    }));

  const operatorOptions = getOperatorOptions(question.type);

  const updateCondition = (conditionIndex, patch) => {
    const conditions = question.conditions.map((condition, index) => (
      index === conditionIndex ? { ...condition, ...patch } : condition
    ));
    onChange({ ...question, conditions });
  };

  const addCondition = () => {
    const defaultOperator = operatorOptions[0]?.value || "always";
    onChange({
      ...question,
      conditions: [...question.conditions, createCondition(defaultOperator)],
    });
  };

  const removeCondition = (conditionIndex) => {
    onChange({
      ...question,
      conditions: question.conditions.filter((_, index) => index !== conditionIndex),
    });
  };

  const toggleConditionValue = (condition, conditionIndex, optionValue) => {
    const selectedValues = Array.isArray(condition.values) ? condition.values : [];
    const hasValue = selectedValues.includes(optionValue);
    const nextValues = hasValue
      ? selectedValues.filter((item) => item !== optionValue)
      : [...selectedValues, optionValue];

    updateCondition(conditionIndex, { values: nextValues });
  };

  useEffect(() => {
    const handleOutsideClick = (event) => {
      const dropdownContainer = event.target.closest?.("[data-condition-value-picker='true']");
      if (!dropdownContainer) {
        setOpenValuePickerFor(null);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    setOpenValuePickerFor(null);
  }, [question.questionId]);

  return (
    <div style={{ marginTop: 14, paddingTop: 14, borderTop: `0.5px solid ${colors.border}` }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
        <p style={{ margin: 0, fontSize: 12, fontWeight: 600, color: colors.textMuted, textTransform: "uppercase", letterSpacing: "0.06em" }}>
          Conditions
        </p>
      </div>

      {question.conditions.map((condition, conditionIndex) => {
        const conditionNeedsValues = isChoiceType(question.type) && condition.operator !== "always";
        const conditionPrefix = conditionIndex === 0 ? "IF" : "AND";

        return (
          <div key={`${question.questionId}-condition-${conditionIndex}`} style={{ marginBottom: 10 }}>
            <div style={{
              display: "grid",
              gridTemplateColumns: conditionNeedsValues ? "36px 220px 1fr 220px auto" : "36px 220px 220px auto",
              gap: 8,
              alignItems: "center",
            }}>
              <span style={{ fontSize: 12, color: colors.textMuted, letterSpacing: "0.04em" }}>
                {conditionPrefix}
              </span>
              <select
                value={condition.operator}
                onChange={(event) => updateCondition(conditionIndex, {
                  operator: event.target.value,
                  values: [],
                })}
                style={{ borderRadius: 999, padding: "8px 14px" }}
              >
                {operatorOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>

              {conditionNeedsValues && (
                question.type === "multiple" ? (
                  <div data-condition-value-picker="true" style={{ position: "relative" }}>
                    <button
                      type="button"
                      onClick={() => setOpenValuePickerFor((current) => (
                        current === conditionIndex ? null : conditionIndex
                      ))}
                      style={{
                        width: "100%",
                        borderRadius: 999,
                        border: `0.5px solid ${openValuePickerFor === conditionIndex ? "#e11d48" : colors.borderMid}`,
                        background: colors.bg,
                        color: colors.text,
                        padding: "8px 14px",
                        minHeight: 38,
                        textAlign: "left",
                        fontFamily: "inherit",
                        fontSize: 14,
                        cursor: "pointer",
                      }}
                    >
                      {condition.values?.length ? condition.values.join(", ") : "Select options"}
                    </button>

                    {openValuePickerFor === conditionIndex && (
                      <div style={{
                        position: "absolute",
                        top: "calc(100% + 6px)",
                        left: 0,
                        right: 0,
                        borderRadius: 10,
                        border: `0.5px solid ${colors.borderMid}`,
                        background: colors.bg,
                        boxShadow: "0 8px 20px rgba(0,0,0,0.12)",
                        zIndex: 20,
                        maxHeight: 220,
                        overflowY: "auto",
                      }}>
                        {question.options.filter(Boolean).map((option) => {
                          const selected = (condition.values || []).includes(option);
                          return (
                            <label
                              key={option}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 10,
                                padding: "10px 12px",
                                cursor: "pointer",
                                background: selected ? "rgba(225, 29, 72, 0.08)" : "transparent",
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={selected}
                                onChange={() => toggleConditionValue(condition, conditionIndex, option)}
                                style={{ width: 18, height: 18, accentColor: "#e11d48" }}
                              />
                              <span style={{ fontSize: 14, color: colors.text }}>
                                {option}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <select
                    value={condition.values?.[0] || ""}
                    onChange={(event) => updateCondition(conditionIndex, {
                      values: event.target.value ? [event.target.value] : [],
                    })}
                    style={{ borderRadius: 999, padding: "8px 14px" }}
                  >
                    <option value="">Select option</option>
                    {question.options.filter(Boolean).map((option) => (
                      <option key={option} value={option}>{option}</option>
                    ))}
                  </select>
                )
              )}

              <select
                value={condition.nextQuestionId || END_TARGET}
                onChange={(event) => updateCondition(conditionIndex, {
                  nextQuestionId: event.target.value,
                })}
                style={{ borderRadius: 999, padding: "8px 14px" }}
              >
                <option value={END_TARGET}>End questionnaire</option>
                {availableTargets.map((target) => (
                  <option key={target.value} value={target.value}>{target.label}</option>
                ))}
              </select>

              <Button
                onClick={() => removeCondition(conditionIndex)}
                disabled={question.conditions.length === 1}
                style={{ padding: "6px 10px" }}
              >
                Remove
              </Button>
            </div>
          </div>
        );
      })}

      <button
        type="button"
        onClick={addCondition}
        style={{
          marginTop: 6,
          border: "none",
          background: "transparent",
          padding: 0,
          color: "#e11d48",
          textDecoration: "underline",
          textUnderlineOffset: 3,
          cursor: "pointer",
          fontFamily: "inherit",
          fontSize: 14,
        }}
      >
        + Add Condition
      </button>

      {question.type === "multiple" && (
        <p style={{ margin: "6px 0 0", fontSize: 12, color: colors.textHint }}>
          Tip: use Ctrl/Cmd click to select multiple options in one condition.
        </p>
      )}
    </div>
  );
}

function QuestionEditor({ question, index, questions, onChange, onRemove, isExpanded, onToggle }) {
  const updateField = (field, value) => {
    onChange({ ...question, [field]: value });
  };

  const updateOption = (optionIndex, value) => {
    const previousOption = question.options[optionIndex];
    const options = question.options.map((option, currentIndex) => (
      currentIndex === optionIndex ? value : option
    ));

    const conditions = question.conditions.map((condition) => ({
      ...condition,
      values: (condition.values || []).map((item) => item === previousOption ? value : item).filter(Boolean),
    }));

    onChange({ ...question, options, conditions });
  };

  const addOption = () => {
    updateField("options", [...question.options, ""]);
  };

  const removeOption = (optionIndex) => {
    const optionToRemove = question.options[optionIndex];
    const options = question.options.filter((_, currentIndex) => currentIndex !== optionIndex);
    const conditions = question.conditions.map((condition) => ({
      ...condition,
      values: (condition.values || []).filter((item) => item !== optionToRemove),
    }));
    onChange({ ...question, options, conditions });
  };

  const handleTypeChange = (type) => {
    onChange({
      ...question,
      type,
      options: isChoiceType(type) ? (question.options.length ? question.options : ["", ""]) : [],
      conditions: [createCondition(type === "multiple" ? "includesAny" : isChoiceType(type) ? "equals" : "answered")],
    });
  };

  return (
    <div style={{
      background: colors.bgSecondary,
      borderRadius: 10,
      padding: "16px",
      marginBottom: 12,
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <div style={{ minWidth: 0 }}>
          <span style={{ fontSize: 12, color: colors.textHint, display: "block" }}>
            {index === 0 ? "ID: start" : `ID: ${question.questionId}`}
          </span>
          {!isExpanded && (
            <span style={{
              fontSize: 13,
              color: colors.textMuted,
              display: "block",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              marginTop: 2,
              maxWidth: 460,
            }}>
              {question.text || "Untitled question"}
            </span>
          )}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {index > 0 && (
            <Button variant="ghost" onClick={onRemove} style={{ padding: "5px 10px" }}>
              Remove
            </Button>
          )}
          <Button
            onClick={onToggle}
            style={{
              padding: "5px 10px",
              border: "none",
              color: isExpanded ? "white" : colors.text,
              background: isExpanded ? "#e11d48" : colors.bgTertiary,
            }}
          >
            {isExpanded ? "Collapse" : "Expand"}
          </Button>
        </div>
      </div>

      {isExpanded && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 180px", gap: 8, margin: "10px 0 12px" }}>
            <input
              value={question.text}
              onChange={(event) => updateField("text", event.target.value)}
              placeholder="Question text"
            />
            <select value={question.type} onChange={(event) => handleTypeChange(event.target.value)}>
              {QUESTION_TYPES.map((type) => (
                <option key={type.value} value={type.value}>{type.label}</option>
              ))}
            </select>
          </div>

          {isChoiceType(question.type) && (
            <div>
              <p style={{ margin: "0 0 8px", fontSize: 12, color: colors.textMuted }}>Options</p>
              {question.options.map((option, optionIndex) => (
                <div key={`${question.questionId}-option-${optionIndex}`} style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 8, marginBottom: 8 }}>
                  <input
                    value={option}
                    onChange={(event) => updateOption(optionIndex, event.target.value)}
                    placeholder={`Option ${optionIndex + 1}`}
                  />
                  <Button
                    onClick={() => removeOption(optionIndex)}
                    disabled={question.options.length <= 1}
                    style={{ padding: "6px 10px" }}
                  >
                    Remove
                  </Button>
                </div>
              ))}
              <Button onClick={addOption} style={{ padding: "5px 10px" }}>
                + option
              </Button>
            </div>
          )}

          {question.type === "file" && (
            <p style={{ margin: "8px 0 0", fontSize: 12, color: colors.textHint }}>
              File question stores file name in the runner UI. Backend upload storage is not added yet.
            </p>
          )}

          <MappingBuilder question={question} onChange={onChange} />
          <MetadataEditor question={question} onChange={onChange} />
          <ConditionBuilder question={question} questions={questions} onChange={onChange} />
        </>
      )}
    </div>
  );
}

export function QuestionnaireModal({ initialValue, onClose, onSave, saving }) {
  const [title, setTitle] = useState(initialValue?.title || "");
  const [questions, setQuestions] = useState(
    initialValue?.questions?.length
      ? initialValue.questions
      : [createQuestion("start")]
  );
  const [expandedQuestionId, setExpandedQuestionId] = useState(
    initialValue?.questions?.[0]?.questionId || "start"
  );
  const [validationError, setValidationError] = useState("");

  const addQuestion = () => {
    const nextId = `q${questions.length}`;
    setQuestions((previous) => [...previous, createQuestion(nextId)]);
    setExpandedQuestionId(nextId);
  };

  const updateQuestion = (questionIndex, updatedQuestion) => {
    setQuestions((previous) => previous.map((question, index) => (
      index === questionIndex ? updatedQuestion : question
    )));
  };

  const removeQuestion = (questionIndex) => {
    const removedQuestionId = questions[questionIndex].questionId;
    const nextQuestionId = questions[questionIndex + 1]?.questionId
      || questions[questionIndex - 1]?.questionId
      || null;

    setQuestions((previous) => previous
      .filter((_, index) => index !== questionIndex)
      .map((question) => ({
        ...question,
        conditions: question.conditions.map((condition) => ({
          ...condition,
          nextQuestionId: condition.nextQuestionId === removedQuestionId ? END_TARGET : condition.nextQuestionId,
        })),
      })));

    setExpandedQuestionId((current) => (
      current === removedQuestionId ? nextQuestionId : current
    ));
  };

  const handleSubmit = () => {
    const payload = sanitizeQuestionnaire({ title, questions });
    if (!payload.title || !payload.questions.length) {
      setValidationError("Title and at least one question are required.");
      return;
    }
    if (payload.questions.some((question) => !question.text)) {
      setValidationError("Every question needs text.");
      return;
    }
    if (payload.questions.some((question) => isChoiceType(question.type) && question.options.length === 0)) {
      setValidationError("Choice questions need at least one option.");
      return;
    }
    if (payload.questions.some((question) => question.mappings.some(hasInvalidMapping))) {
      setValidationError("PCI DSS mappings need requirement and control. ISO mappings need control.");
      return;
    }

    setValidationError("");
    onSave(payload);
  };

  return (
    <div style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.35)",
      display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100,
    }} onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div style={{
        background: colors.bg, borderRadius: 16, padding: 28, width: 820,
        maxHeight: "88vh", overflowY: "auto", border: `0.5px solid ${colors.border}`,
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 500 }}>
            {initialValue?._id ? "Edit questionnaire" : "New questionnaire"}
          </h2>
          <button onClick={onClose} style={{ background: "none", border: "none", fontSize: 18, cursor: "pointer", color: colors.textMuted }}>x</button>
        </div>

        <label style={{ fontSize: 13, color: colors.textMuted, display: "block", marginBottom: 4 }}>Title</label>
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="e.g. Customer onboarding form"
          style={{ width: "100%", marginBottom: 20, boxSizing: "border-box" }}
        />

        {validationError && (
          <div style={{
            background: colors.danger,
            color: colors.dangerText,
            borderRadius: 8,
            padding: "10px 12px",
            marginBottom: 16,
            fontSize: 13,
          }}>
            {validationError}
          </div>
        )}

        <p style={{ fontSize: 13, color: colors.textMuted, margin: "0 0 12px", fontWeight: 500 }}>
          Build your flow
        </p>

        {questions.map((question, index) => (
          <QuestionEditor
            key={question.questionId}
            question={question}
            index={index}
            questions={questions}
            onChange={(updatedQuestion) => updateQuestion(index, updatedQuestion)}
            onRemove={() => removeQuestion(index)}
            isExpanded={expandedQuestionId === question.questionId}
            onToggle={() => setExpandedQuestionId((current) => (
              current === question.questionId ? null : question.questionId
            ))}
          />
        ))}

        <button onClick={addQuestion} style={{
          width: "100%", background: "transparent",
          border: `0.5px dashed ${colors.borderMid}`,
          borderRadius: 8, padding: "10px", fontSize: 13,
          cursor: "pointer", color: colors.textMuted, fontFamily: "inherit",
          marginBottom: 20,
        }}>+ Add question</button>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={handleSubmit} disabled={saving}>
            {saving ? "Saving..." : initialValue?._id ? "Update" : "Create"}
          </Button>
        </div>
      </div>
    </div>
  );
}

const ProgressBar = ({ current, total }) => (
  <div style={{ marginBottom: 24 }}>
    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
      <span style={{ fontSize: 12, color: colors.textMuted }}>Question {current} of {total}</span>
      <span style={{ fontSize: 12, color: colors.textMuted }}>{Math.round((current / total) * 100)}%</span>
    </div>
    <div style={{ height: 3, background: colors.bgSecondary, borderRadius: 2 }}>
      <div style={{
        height: "100%",
        width: `${(current / total) * 100}%`,
        background: colors.text,
        borderRadius: 2,
        transition: "width 0.4s ease",
      }} />
    </div>
  </div>
);

export function QuestionView({ questionnaire, onDone }) {
  const [currentId, setCurrentId] = useState("start");
  const [singleAnswer, setSingleAnswer] = useState("");
  const [multiAnswer, setMultiAnswer] = useState([]);
  const [textInput, setTextInput] = useState("");
  const [fileAnswer, setFileAnswer] = useState(null);
  const [history, setHistory] = useState([]);
  const [done, setDone] = useState(false);

  const questionMap = useMemo(() => new Map(
    questionnaire.questions.map((question) => [question.questionId, question])
  ), [questionnaire.questions]);
  const question = questionMap.get(currentId);
  const progress = history.length + 1;
  const total = questionnaire.questions.length || 1;

  const currentAnswer = () => {
    if (question.type === "multiple") return multiAnswer;
    if (question.type === "file") return fileAnswer ? [fileAnswer.name] : [];
    if (isInputType(question.type)) return textInput.trim();
    return singleAnswer;
  };

  const resetInputs = () => {
    setSingleAnswer("");
    setMultiAnswer([]);
    setTextInput("");
    setFileAnswer(null);
  };

  const handleNext = () => {
    const response = currentAnswer();
    const answerForHistory = Array.isArray(response) ? response.join(", ") : response;

    if (!answerForHistory) return;

    setHistory((previous) => [...previous, {
      question: question.text,
      answer: answerForHistory,
    }]);

    const nextId = resolveNextQuestionId(question, response);
    if (!nextId || !questionMap.get(nextId)) {
      setDone(true);
      return;
    }

    setCurrentId(nextId);
    resetInputs();
  };

  const toggleMultiAnswer = (option) => {
    setMultiAnswer((previous) => (
      previous.includes(option)
        ? previous.filter((item) => item !== option)
        : [...previous, option]
    ));
  };

  if (!question) {
    return (
      <div style={{ maxWidth: 620, margin: "0 auto", padding: "40px 0" }}>
        <p style={{ color: colors.textMuted }}>This questionnaire does not have a valid start question.</p>
        <Button variant="primary" onClick={onDone}>Back</Button>
      </div>
    );
  }

  if (done) {
    return (
      <div style={{ maxWidth: 620, margin: "0 auto", padding: "40px 0" }}>
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <div style={{
            width: 56, height: 56, borderRadius: "50%",
            background: colors.success, display: "flex", alignItems: "center",
            justifyContent: "center", margin: "0 auto 16px", fontSize: 22, color: colors.successText,
          }}>OK</div>
          <h2 style={{ fontWeight: 500, fontSize: 20, margin: "0 0 6px" }}>Flow completed</h2>
          <p style={{ color: colors.textMuted, fontSize: 14, margin: 0 }}>Your Typeform-style flow reached the end.</p>
        </div>

        <div style={{ background: colors.bgSecondary, borderRadius: 12, padding: 20, marginBottom: 24 }}>
          <p style={{ fontSize: 12, fontWeight: 500, color: colors.textMuted, margin: "0 0 12px", textTransform: "uppercase", letterSpacing: "0.06em" }}>Summary</p>
          {history.map((item, index) => (
            <div key={`${item.question}-${index}`} style={{ paddingBottom: 10, marginBottom: 10, borderBottom: index < history.length - 1 ? `0.5px solid ${colors.border}` : "none" }}>
              <p style={{ margin: "0 0 2px", fontSize: 13, color: colors.textMuted }}>{item.question}</p>
              <p style={{ margin: 0, fontSize: 14, fontWeight: 500 }}>{item.answer}</p>
            </div>
          ))}
        </div>

        <Button variant="primary" onClick={onDone} style={{ width: "100%", padding: "12px" }}>
          Back to questionnaires
        </Button>
      </div>
    );
  }

  const canContinue = (() => {
    if (question.type === "multiple") return multiAnswer.length > 0;
    if (question.type === "file") return Boolean(fileAnswer);
    if (isInputType(question.type)) return Boolean(textInput.trim());
    return Boolean(singleAnswer);
  })();

  return (
    <div style={{ maxWidth: 620, margin: "0 auto", padding: "40px 0" }}>
      <button onClick={onDone} style={{
        background: "transparent", border: "none", cursor: "pointer",
        color: colors.textMuted, fontSize: 13, padding: 0, marginBottom: 28,
        fontFamily: "inherit",
      }}>Back to {questionnaire.title}</button>

      <ProgressBar current={progress} total={total} />

      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
        <Badge label={QUESTION_TYPES.find((item) => item.value === question.type)?.label || question.type} />
        {(question.mappings || []).slice(0, 2).map((mapping) => (
          <Badge key={`${mapping.framework}-${mapping.control || mapping.requirement || mapping.clause}`} label={mapping.control || mapping.requirement || mapping.framework} color="success" />
        ))}
        {question.type === "multiple" && <Badge label="Multi-select rules" color="info" />}
      </div>

      <h2 style={{ fontSize: 22, fontWeight: 500, margin: "0 0 12px", lineHeight: 1.4 }}>
        {question.text}
      </h2>
      <p style={{ margin: "0 0 24px", fontSize: 13, color: colors.textMuted }}>
        Branching follows the saved conditions for this question.
      </p>

      {question.type === "single" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 24 }}>
          {question.options.map((option) => (
            <button key={option} onClick={() => setSingleAnswer(option)} style={{
              background: singleAnswer === option ? colors.text : colors.bg,
              color: singleAnswer === option ? colors.bg : colors.text,
              border: `0.5px solid ${singleAnswer === option ? colors.text : colors.border}`,
              borderRadius: 10, padding: "13px 18px",
              textAlign: "left", fontSize: 14, cursor: "pointer",
              fontFamily: "inherit", transition: "all 0.15s",
            }}>{option}</button>
          ))}
        </div>
      )}

      {question.type === "multiple" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 24 }}>
          {question.options.map((option) => {
            const selected = multiAnswer.includes(option);
            return (
              <button key={option} onClick={() => toggleMultiAnswer(option)} style={{
                background: selected ? colors.text : colors.bg,
                color: selected ? colors.bg : colors.text,
                border: `0.5px solid ${selected ? colors.text : colors.border}`,
                borderRadius: 10, padding: "13px 18px",
                textAlign: "left", fontSize: 14, cursor: "pointer",
                fontFamily: "inherit", transition: "all 0.15s",
              }}>{option}</button>
            );
          })}
        </div>
      )}

      {question.type === "long_text" && (
        <textarea
          value={textInput}
          onChange={(event) => setTextInput(event.target.value)}
          placeholder="Type your answer"
          rows={5}
          style={{ width: "100%", marginBottom: 24, resize: "vertical" }}
        />
      )}

      {(question.type === "text" || question.type === "email" || question.type === "number") && (
        <input
          type={question.type === "text" ? "text" : question.type}
          value={textInput}
          onChange={(event) => setTextInput(event.target.value)}
          placeholder={question.type === "email" ? "Enter email address" : question.type === "number" ? "Enter a number" : "Type your answer"}
          style={{ width: "100%", marginBottom: 24 }}
        />
      )}

      {question.type === "file" && (
        <div style={{ marginBottom: 24 }}>
          <input
            type="file"
            onChange={(event) => setFileAnswer(event.target.files?.[0] || null)}
            style={{ width: "100%" }}
          />
          {fileAnswer && (
            <p style={{ margin: "8px 0 0", fontSize: 13, color: colors.textMuted }}>
              Selected file: {fileAnswer.name}
            </p>
          )}
        </div>
      )}

      <Button
        variant="primary"
        onClick={handleNext}
        disabled={!canContinue}
        style={{ width: "100%", padding: "13px", fontSize: 14 }}
      >
        Continue
      </Button>
    </div>
  );
}

export const API_BASE = "http://localhost:5001/api/questionnaires";
export const END_TARGET = "__END__";

export const QUESTION_TYPES = [
  { value: "single", label: "Single choice" },
  { value: "multiple", label: "Multiple choice" },
  { value: "text", label: "Short text" },
  { value: "long_text", label: "Long text" },
  { value: "email", label: "Email" },
  { value: "number", label: "Number" },
  { value: "file", label: "File upload" },
];

const CHOICE_TYPES = new Set(["single", "multiple"]);
const INPUT_TYPES = new Set(["text", "long_text", "email", "number", "file"]);
const METADATA_FIELDS = new Set([
  "riskLevel",
  "department",
  "category",
  "owner",
  "evidenceRequired",
  "evidenceTypes",
  "tags",
]);

export const FRAMEWORK_OPTIONS = [
  "PCI_DSS",
  "ISO_27001",
  "SOC2",
  "HIPAA",
  "GENERIC",
];

export const colors = {
  bg: "var(--color-background-primary)",
  bgSecondary: "var(--color-background-secondary)",
  bgTertiary: "var(--color-background-tertiary)",
  border: "var(--color-border-tertiary)",
  borderMid: "var(--color-border-secondary)",
  text: "var(--color-text-primary)",
  textMuted: "var(--color-text-secondary)",
  textHint: "var(--color-text-tertiary)",
  info: "var(--color-background-info)",
  infoText: "var(--color-text-info)",
  success: "var(--color-background-success)",
  successText: "var(--color-text-success)",
  danger: "var(--color-background-danger)",
  dangerText: "var(--color-text-danger)",
};

export const isChoiceType = (type) => CHOICE_TYPES.has(type);
export const isInputType = (type) => INPUT_TYPES.has(type);

const splitCsv = (value) => (
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
);

const joinList = (value) => (
  Array.isArray(value)
    ? value.join(", ")
    : value || ""
);

export const normalizeFramework = (framework) => (
  (framework || "").trim().replace(/[\s-]+/g, "_").toUpperCase()
);

const normalizeChoice = (choice) => {
  if (typeof choice === "string") return choice;
  if (choice && typeof choice === "object") return choice.label || choice.value || "";
  return "";
};

const normalizeExternalId = (value) => {
  if (!value) return "";
  if (typeof value === "object") return value.$oid || value.toString?.() || "";
  return String(value);
};

export const createMapping = (framework = "PCI_DSS") => ({
  framework,
  version: framework === "PCI_DSS" ? "4.0" : framework === "ISO_27001" ? "2022" : "",
  requirement: "",
  subRequirement: "",
  control: "",
  clause: "",
  controlName: "",
  domain: "",
});

export const createMetadata = (metadata = {}) => {
  const extra = Object.entries(metadata).reduce((acc, [key, value]) => {
    if (!METADATA_FIELDS.has(key)) {
      acc[key] = value;
    }
    return acc;
  }, {});

  return {
    riskLevel: metadata.riskLevel || "",
    department: metadata.department || "",
    category: metadata.category || "",
    owner: metadata.owner || "",
    evidenceRequired: Boolean(metadata.evidenceRequired),
    evidenceTypesText: joinList(metadata.evidenceTypes),
    tagsText: joinList(metadata.tags),
    extra,
  };
};

export const createCondition = (operator = "always") => ({
  operator,
  values: [],
  nextQuestionId: END_TARGET,
});

export const createQuestion = (questionId = "start") => ({
  questionId,
  text: "",
  type: "single",
  options: ["", ""],
  conditions: [createCondition("equals")],
  mappings: [],
  metadata: createMetadata(),
});

export const getOperatorOptions = (questionType) => {
  if (questionType === "single") {
    return [
      { value: "equals", label: "If selected is" },
      { value: "always", label: "Always" },
    ];
  }

  if (questionType === "multiple") {
    return [
      { value: "includesAny", label: "If includes any of" },
      { value: "includesAll", label: "If includes all of" },
      { value: "always", label: "Always" },
    ];
  }

  return [
    { value: "answered", label: "When question is answered" },
    { value: "always", label: "Always" },
  ];
};

const normalizeConditions = (question) => {
  if (Array.isArray(question.conditions) && question.conditions.length) {
    return question.conditions.map((condition) => ({
      operator: condition.operator || (question.type === "multiple" ? "includesAny" : isChoiceType(question.type) ? "equals" : "answered"),
      values: Array.isArray(condition.values) ? condition.values : [],
      nextQuestionId: condition.nextQuestionId || END_TARGET,
    }));
  }

  const branchingEntries = question.branching
    ? Object.entries(question.branching instanceof Map ? Object.fromEntries(question.branching.entries()) : question.branching)
    : [];

  if (branchingEntries.length) {
    return branchingEntries.map(([value, nextQuestionId]) => ({
      operator: question.type === "multiple" ? "includesAny" : isChoiceType(question.type) ? "equals" : "answered",
      values: value === "__default" ? [] : [value],
      nextQuestionId: nextQuestionId || END_TARGET,
    }));
  }

  const alwaysGoTo = normalizeExternalId(question.alwaysGoTo);
  if (alwaysGoTo) {
    return [{
      operator: "always",
      values: [],
      nextQuestionId: alwaysGoTo,
    }];
  }

  return [createCondition(isChoiceType(question.type) ? (question.type === "multiple" ? "includesAny" : "equals") : "answered")];
};

const cleanMapping = (mapping) => {
  if (!mapping || typeof mapping !== "object") return null;

  const cleaned = {
    ...createMapping(normalizeFramework(mapping.framework) || "GENERIC"),
    ...mapping,
    framework: normalizeFramework(mapping.framework) || "GENERIC",
    version: mapping.version || "",
    requirement: mapping.requirement || "",
    subRequirement: mapping.subRequirement || "",
    control: mapping.control || "",
    clause: mapping.clause || "",
    controlName: mapping.controlName || "",
    domain: mapping.domain || "",
  };

  return cleaned.framework ? cleaned : null;
};

const normalizeMappings = (question) => {
  const rawMappings = Array.isArray(question.mappings)
    ? question.mappings
    : question.compliance
      ? [question.compliance]
      : [];

  const mappings = rawMappings.map(cleanMapping).filter(Boolean);
  const legacyRequirement = question.requirement || question.requirements;
  const legacySubRequirement = question.subRequirement || question.subRequirements;
  const legacyControl = question.control || question.subControl;

  if (legacyRequirement || legacySubRequirement || legacyControl) {
    const pciMapping = cleanMapping({
      framework: "PCI_DSS",
      version: question.frameworkVersion || question.pciVersion || "4.0",
      requirement: legacyRequirement || "",
      subRequirement: legacySubRequirement || "",
      control: legacyControl || "",
    });

    const alreadyMapped = mappings.some((mapping) => (
      mapping.framework === "PCI_DSS"
      && mapping.requirement === pciMapping.requirement
      && mapping.control === pciMapping.control
    ));

    if (!alreadyMapped) {
      mappings.push(pciMapping);
    }
  }

  return mappings;
};

export const normalizeQuestionnaire = (questionnaire) => ({
  ...questionnaire,
  questions: (questionnaire.questions || []).map((question, index) => ({
    questionId: question.questionId || normalizeExternalId(question._id) || (index === 0 ? "start" : `q${index}`),
    text: question.text || "",
    type: question.type || "single",
    options: (Array.isArray(question.options) ? question.options : Array.isArray(question.choices) ? question.choices : [])
      .map(normalizeChoice)
      .filter(Boolean),
    conditions: normalizeConditions(question),
    mappings: normalizeMappings(question),
    metadata: createMetadata(question.metadata || {}),
  })),
});

const sanitizeMapping = (mapping) => {
  const framework = normalizeFramework(mapping.framework);
  if (!framework) return null;

  const cleaned = Object.entries({
    ...mapping,
    framework,
  }).reduce((acc, [key, value]) => {
    if (key === "extra") return acc;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed) acc[key] = trimmed;
      return acc;
    }
    if (value !== null && value !== undefined && value !== "") {
      acc[key] = value;
    }
    return acc;
  }, {});

  return cleaned.framework ? cleaned : null;
};

const sanitizeMetadata = (metadata = createMetadata()) => {
  const evidenceTypes = splitCsv(metadata.evidenceTypesText || "");
  const tags = splitCsv(metadata.tagsText || "");

  return Object.entries({
    ...(metadata.extra || {}),
    riskLevel: metadata.riskLevel,
    department: metadata.department,
    category: metadata.category,
    owner: metadata.owner,
    evidenceRequired: metadata.evidenceRequired,
    evidenceTypes,
    tags,
  }).reduce((acc, [key, value]) => {
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed) acc[key] = trimmed;
      return acc;
    }
    if (Array.isArray(value)) {
      if (value.length) acc[key] = value;
      return acc;
    }
    if (typeof value === "boolean") {
      if (value) acc[key] = value;
      return acc;
    }
    if (value !== null && value !== undefined && value !== "") {
      acc[key] = value;
    }
    return acc;
  }, {});
};

export const hasInvalidMapping = (mapping) => (
  (mapping.framework === "PCI_DSS" && (!mapping.requirement || !mapping.control))
  || (mapping.framework.startsWith("ISO") && !mapping.control)
);

export const sanitizeQuestionnaire = (questionnaire) => ({
  title: questionnaire.title.trim(),
  questions: questionnaire.questions.map((question) => {
    const options = isChoiceType(question.type)
      ? question.options.map((option) => String(option).trim()).filter(Boolean)
      : [];

    const conditions = (question.conditions || []).reduce((acc, condition) => {
      const nextQuestionId = condition.nextQuestionId || END_TARGET;
      const operator = condition.operator || "always";
      const values = Array.isArray(condition.values) ? condition.values.filter(Boolean) : [];
      const conditionNeedsValues = isChoiceType(question.type) && operator !== "always";

      if (nextQuestionId === END_TARGET) {
        if ((!isChoiceType(question.type) && operator === "answered") || operator === "always") {
          acc.push({ operator, values: [], nextQuestionId });
        }
        return acc;
      }

      if (conditionNeedsValues && values.length === 0) {
        return acc;
      }

      acc.push({
        operator,
        values: conditionNeedsValues ? values : [],
        nextQuestionId,
      });
      return acc;
    }, []);

    return {
      questionId: question.questionId,
      text: question.text.trim(),
      type: question.type,
      options,
      conditions: conditions.length
        ? conditions
        : [createCondition(isChoiceType(question.type) ? (question.type === "multiple" ? "includesAny" : "equals") : "answered")],
      mappings: (question.mappings || []).map(sanitizeMapping).filter(Boolean),
      metadata: sanitizeMetadata(question.metadata),
    };
  }),
});

const normalizeAnswer = (answer) => {
  if (Array.isArray(answer)) return answer;
  if (!answer) return [];
  return [answer];
};

const matchesCondition = (condition, answer) => {
  const answers = normalizeAnswer(answer);
  const values = condition.values || [];

  switch (condition.operator) {
    case "equals":
      return values.includes(answers[0]);
    case "includesAny":
      return answers.some((item) => values.includes(item));
    case "includesAll":
      return values.length > 0 && values.every((item) => answers.includes(item));
    case "answered":
      return answers.length > 0;
    case "always":
      return true;
    default:
      return false;
  }
};

export const resolveNextQuestionId = (question, answer) => {
  const conditions = Array.isArray(question.conditions) ? question.conditions : [];
  const match = conditions.find((condition) => matchesCondition(condition, answer));
  return match?.nextQuestionId || null;
};

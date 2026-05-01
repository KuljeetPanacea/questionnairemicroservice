import Questionnaire from "../models/questionnaire.model.js";

const cleanString = (value) => {
  if (value === null || value === undefined) {
    return "";
  }

  return String(value).trim();
};

const normalizeFramework = (framework) => cleanString(framework)
  .replace(/[\s-]+/g, "_")
  .toUpperCase();

const normalizeExternalId = (value) => {
  if (!value) {
    return "";
  }

  if (typeof value === "object") {
    return cleanString(value.$oid ?? value.toString?.());
  }

  return cleanString(value);
};

const cleanObject = (data) => Object.entries(data).reduce((acc, [key, value]) => {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed) {
      acc[key] = trimmed;
    }
    return acc;
  }

  if (Array.isArray(value)) {
    const cleanedItems = value.map((item) => typeof item === "string" ? item.trim() : item).filter(Boolean);
    if (cleanedItems.length) {
      acc[key] = cleanedItems;
    }
    return acc;
  }

  if (value !== null && value !== undefined && value !== "") {
    acc[key] = value;
  }

  return acc;
}, {});

const normalizeOption = (option) => {
  if (typeof option === "string") {
    return option;
  }

  if (option && typeof option === "object") {
    return option.label ?? option.value ?? "";
  }

  return "";
};

const normalizeOptions = (question) => {
  const rawOptions = Array.isArray(question?.options)
    ? question.options
    : Array.isArray(question?.choices)
      ? question.choices
      : [];

  return rawOptions.map(normalizeOption).map(cleanString).filter(Boolean);
};

const cleanMapping = (mapping) => {
  if (!mapping || typeof mapping !== "object" || Array.isArray(mapping)) {
    return null;
  }

  const cleaned = cleanObject({
    ...mapping,
    framework: normalizeFramework(mapping.framework),
  });

  return cleaned.framework ? cleaned : null;
};

const legacyPciMapping = (question) => {
  const requirement = cleanString(question?.requirement ?? question?.requirements);
  const subRequirement = cleanString(question?.subRequirement ?? question?.subRequirements);
  const control = cleanString(question?.control ?? question?.subControl);

  if (!requirement && !subRequirement && !control) {
    return null;
  }

  return cleanMapping({
    framework: "PCI_DSS",
    version: question?.frameworkVersion ?? question?.pciVersion ?? "4.0",
    requirement,
    subRequirement,
    control,
  });
};

const normalizeMappings = (question) => {
  const rawMappings = Array.isArray(question?.mappings)
    ? question.mappings
    : question?.compliance
      ? [question.compliance]
      : [];

  const mappings = rawMappings.map(cleanMapping).filter(Boolean);
  const pciMapping = legacyPciMapping(question);

  if (pciMapping) {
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

const normalizeMetadata = (metadata) => {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return {};
  }

  return metadata;
};

const normalizeConditions = (question) => {
  if (Array.isArray(question?.conditions)) {
    return question.conditions;
  }

  const alwaysGoTo = normalizeExternalId(question?.alwaysGoTo);
  if (alwaysGoTo) {
    return [{
      operator: "always",
      values: [],
      nextQuestionId: alwaysGoTo,
    }];
  }

  return [];
};

const normalizeQuestionPayload = (question, index) => ({
  ...question,
  questionId: question?.questionId || normalizeExternalId(question?._id) || (index === 0 ? "start" : `q${index}`),
  text: cleanString(question?.text),
  type: question?.type || "single",
  options: normalizeOptions(question),
  conditions: normalizeConditions(question),
  mappings: normalizeMappings(question),
  metadata: normalizeMetadata(question?.metadata),
});

const normalizeQuestionnairePayload = (data) => {
  if (!data || typeof data !== "object" || !Array.isArray(data.questions)) {
    return data;
  }

  return {
    ...data,
    title: cleanString(data.title),
    questions: data.questions.map(normalizeQuestionPayload),
  };
};

const normalizeAnswer = (answer) => {
  if (Array.isArray(answer)) {
    return answer.map((item) => String(item));
  }

  if (answer === null || answer === undefined) {
    return [];
  }

  return [String(answer)];
};

const matchesCondition = (condition, answer) => {
  const answers = normalizeAnswer(answer);
  const values = (condition?.values || []).map((item) => String(item));

  switch (condition?.operator) {
    case "equals":
      return answers[0] ? values.includes(answers[0]) : false;
    case "includesAny":
      return answers.some((item) => values.includes(item));
    case "includesAll":
      return values.length > 0 && values.every((item) => answers.includes(item));
    case "answered":
      return answers.length > 0 && answers.some((item) => item.trim() !== "");
    case "always":
      return true;
    default:
      return false;
  }
};

export const resolveNextQuestionId = (question, answer) => {
  const conditions = Array.isArray(question?.conditions) ? question.conditions : [];

  for (const condition of conditions) {
    if (condition?.nextQuestionId && matchesCondition(condition, answer)) {
      return condition.nextQuestionId;
    }
  }

  const legacyAnswer = Array.isArray(answer) ? answer[0] : answer;
  return question?.branching?.get?.(legacyAnswer) ?? question?.branching?.[legacyAnswer] ?? null;
};

export const listQuestionnaires = async () => {
  return await Questionnaire.find().sort({ createdAt: -1, _id: -1 });
};

export const createQuestionnaire = async (data) => {
  return await Questionnaire.create(normalizeQuestionnairePayload(data));
};

export const getQuestionnaire = async (id) => {
  return await Questionnaire.findById(id);
};

export const updateQuestionnaire = async (id, data) => {
  return await Questionnaire.findByIdAndUpdate(id, normalizeQuestionnairePayload(data), {
    returnDocument: "after",
    runValidators: true,
  });
};

export const deleteQuestionnaire = async (id) => {
  return await Questionnaire.findByIdAndDelete(id);
};

export const getNextQuestion = async (questionnaireId, questionId, answer) => {
  const questionnaire = await Questionnaire.findById(questionnaireId);
  if (!questionnaire) return null;

  const question = questionnaire.questions.find(
    q => q.questionId === questionId
  );
  if (!question) return null;

  const nextId = resolveNextQuestionId(question, answer);
  if (!nextId) return null;

  return questionnaire.questions.find(q => q.questionId === nextId);
};

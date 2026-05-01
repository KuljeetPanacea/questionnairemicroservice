import {
  listQuestionnaires,
  createQuestionnaire,
  getQuestionnaire,
  updateQuestionnaire,
  deleteQuestionnaire,
  getNextQuestion
} from "../services/questionnaire.service.js";

const sendError = (res, error) => {
  const isClientError = ["ValidationError", "CastError"].includes(error?.name);

  res.status(isClientError ? 400 : 500).json({
    message: error?.message || "Unexpected server error",
  });
};

export const list = async (_req, res) => {
  try {
    const data = await listQuestionnaires();
    res.json(data);
  } catch (error) {
    sendError(res, error);
  }
};

export const create = async (req, res) => {
  try {
    const data = await createQuestionnaire(req.body);
    res.status(201).json(data);
  } catch (error) {
    sendError(res, error);
  }
};

export const getById = async (req, res) => {
  try {
    const data = await getQuestionnaire(req.params.id);
    res.json(data);
  } catch (error) {
    sendError(res, error);
  }
};

export const next = async (req, res) => {
  try {
    const { questionnaireId, questionId, answer } = req.body;

    const nextQ = await getNextQuestion(
      questionnaireId,
      questionId,
      answer
    );

    res.json(nextQ);
  } catch (error) {
    sendError(res, error);
  }
};

export const update = async (req, res) => {
  try {
    const data = await updateQuestionnaire(req.params.id, req.body);
    res.json(data);
  } catch (error) {
    sendError(res, error);
  }
};

export const remove = async (req, res) => {
  try {
    const data = await deleteQuestionnaire(req.params.id);
    res.json(data);
  } catch (error) {
    sendError(res, error);
  }
};

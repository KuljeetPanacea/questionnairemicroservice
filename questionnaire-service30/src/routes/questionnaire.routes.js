import express from "express";
import {
  list,
  create,
  getById,
  update,
  remove,
  next,
} from "../controllers/questionnaire.controller.js";

const router = express.Router();

router.get("/", list);
router.post("/", create);
router.post("/next", next);
router.get("/:id", getById);
router.put("/:id", update);
router.delete("/:id", remove);

export default router;

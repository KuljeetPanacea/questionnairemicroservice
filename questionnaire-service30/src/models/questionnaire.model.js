import mongoose from "mongoose";

const conditionSchema = new mongoose.Schema({
  operator: String,
  values: [String],
  nextQuestionId: String,
}, { _id: false });

const complianceMappingSchema = new mongoose.Schema({
  framework: {
    type: String,
    trim: true,
    required: true,
    uppercase: true,
  },
  version: {
    type: String,
    trim: true,
  },
  requirement: {
    type: String,
    trim: true,
  },
  subRequirement: {
    type: String,
    trim: true,
  },
  control: {
    type: String,
    trim: true,
  },
  clause: {
    type: String,
    trim: true,
  },
  controlName: {
    type: String,
    trim: true,
  },
  domain: {
    type: String,
    trim: true,
  },
}, {
  _id: false,
  strict: false,
});

complianceMappingSchema.pre("validate", function validateMapping() {
  if (this.framework) {
    this.framework = this.framework.trim().replace(/[\s-]+/g, "_").toUpperCase();
  }

  if (this.framework === "PCI_DSS" && (!this.requirement || !this.control)) {
    this.invalidate("control", "PCI_DSS mappings require requirement and control.");
  }

  if (this.framework?.startsWith("ISO") && !this.control) {
    this.invalidate("control", "ISO mappings require a control.");
  }

});   

const questionSchema = new mongoose.Schema({
  questionId: String,
  text: String,
  type: String,
  options: [String],
  conditions: [conditionSchema],
  mappings: {
    type: [complianceMappingSchema],
    default: [],
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: () => ({}),
  },
  branching: {
    type: Map,
    of: String  
  }
}, { _id: false });

const questionnaireSchema = new mongoose.Schema({
  title: String,
  questions: [questionSchema]
}, {
  timestamps: true
});

questionnaireSchema.index({ "questions.mappings.framework": 1 });
questionnaireSchema.index({ "questions.mappings.framework": 1, "questions.mappings.control": 1 });

export default mongoose.model("Questionnaire", questionnaireSchema);

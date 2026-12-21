import mongoose from 'mongoose';

export const CHANGE_CATEGORIES = [
  'Authentication',
  'Authorization',
  'Database',
  'API',
  'UI/Frontend',
  'Performance',
  'Bug Fix',
  'General',
];

export const CHANGE_SIZES = ['Small', 'Medium', 'Large', 'Extra Large'];

export const DATABASE_IMPACTS = ['None', 'Read Only', 'Schema Change', 'Data Migration'];

export const AUTH_IMPACTS = ['None', 'Authentication', 'Authorization', 'Both'];

export const WORKFLOW_STATUSES = [
  'Submitted',
  'Under Review',
  'Changes Requested',
  'Resubmitted',
  'Approved',
  'Rejected',
  'Ready to Merge',
];

export const CHECKLIST_STATUSES = ['Pending', 'Passed', 'Failed', 'Not Applicable'];

const riskFactorSchema = new mongoose.Schema(
  {
    factor: { type: String, required: true },
    points: { type: Number, required: true },
    detail: { type: String, required: true },
    severity: { type: String, enum: ['info', 'low', 'medium', 'high'], default: 'info' },
  },
  { _id: false }
);

const riskAssessmentSchema = new mongoose.Schema(
  {
    score: { type: Number, required: true, min: 0, max: 100 },
    maxScore: { type: Number, default: 100 },
    level: { type: String, enum: ['Low', 'Medium', 'High'], required: true },
    factors: { type: [riskFactorSchema], default: [] },
    recommendedFocus: { type: [String], default: [] },
    methodologyVersion: { type: String, default: '1.0' },
    assessedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const checklistItemSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    title: { type: String, required: true },
    description: { type: String, default: '' },
    category: { type: String, required: true },
    required: { type: Boolean, default: true },
    status: { type: String, enum: CHECKLIST_STATUSES, default: 'Pending' },
    developerNote: { type: String, default: '', maxlength: 600 },
    reviewerNote: { type: String, default: '', maxlength: 600 },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedByName: { type: String, default: '' },
    updatedAt: { type: Date, default: null },
  },
  { _id: false }
);

const historyEntrySchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    fromStatus: { type: String, default: '' },
    toStatus: { type: String, default: '' },
    summary: { type: String, required: true },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    actorName: { type: String, required: true },
    actorRole: { type: String, enum: ['developer', 'reviewer'], required: true },
    revision: { type: Number, default: 1 },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const changeRequestSchema = new mongoose.Schema(
  {
    changeNumber: {
      type: String,
      required: true,
      unique: true,
    },
    title: {
      type: String,
      required: [true, 'Change title is required'],
      trim: true,
      minlength: 5,
      maxlength: 140,
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: [true, 'Project is required'],
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    assignedReviewer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      minlength: 15,
      maxlength: 4000,
    },
    reason: {
      type: String,
      required: [true, 'Reason for the change is required'],
      trim: true,
      minlength: 10,
      maxlength: 1500,
    },
    category: {
      type: String,
      enum: CHANGE_CATEGORIES,
      required: true,
    },
    affectedFiles: {
      type: [String],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 1,
        message: 'At least one affected file must be listed',
      },
    },
    changeSize: {
      type: String,
      enum: CHANGE_SIZES,
      required: true,
    },
    databaseImpact: {
      type: String,
      enum: DATABASE_IMPACTS,
      default: 'None',
    },
    authImpact: {
      type: String,
      enum: AUTH_IMPACTS,
      default: 'None',
    },
    sensitiveDataAffected: {
      type: Boolean,
      default: false,
    },
    securityConsiderations: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1500,
    },
    testsPerformed: {
      type: [String],
      default: [],
    },
    testingNotes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 3000,
    },
    status: {
      type: String,
      enum: WORKFLOW_STATUSES,
      default: 'Submitted',
    },
    revision: {
      type: Number,
      default: 1,
      min: 1,
    },
    riskAssessment: {
      type: riskAssessmentSchema,
      required: true,
    },
    checklist: {
      type: [checklistItemSchema],
      default: [],
    },
    latestDecision: {
      reviewer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      reviewerName: { type: String, default: '' },
      decision: { type: String, default: '' },
      summary: { type: String, default: '' },
      revision: { type: Number, default: 0 },
      decidedAt: { type: Date, default: null },
    },
    history: {
      type: [historyEntrySchema],
      default: [],
    },
    isDemo: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

changeRequestSchema.index({ project: 1, status: 1 });
changeRequestSchema.index({ author: 1, createdAt: -1 });
changeRequestSchema.index({ status: 1, 'riskAssessment.level': 1 });
changeRequestSchema.index({ updatedAt: -1 });

const ChangeRequest = mongoose.model('ChangeRequest', changeRequestSchema);
export default ChangeRequest;

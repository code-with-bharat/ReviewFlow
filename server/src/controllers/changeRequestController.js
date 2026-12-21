import ChangeRequest, {
  CHANGE_CATEGORIES,
  CHANGE_SIZES,
  DATABASE_IMPACTS,
  AUTH_IMPACTS,
  WORKFLOW_STATUSES,
} from '../models/ChangeRequest.js';
import Project from '../models/Project.js';
import User from '../models/User.js';
import Review from '../models/Review.js';
import Comment from '../models/Comment.js';
import { nextChangeNumber } from '../models/Counter.js';
import { assessRisk } from '../services/riskAssessmentService.js';
import { generateChecklist } from '../services/checklistService.js';
import { evaluateQualityGate } from '../services/qualityGateService.js';
import { getAllowedNextStatuses } from '../services/workflowService.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { isValidObjectId, escapeRegex } from '../utils/sanitize.js';
import {
  validateChangeRequestCreate,
  validateChangeRequestUpdate,
} from '../validators/changeRequestValidator.js';

export async function canViewChangeRequest(cr, user) {
  if (user.role === 'reviewer') return true;
  if (String(cr.author?._id || cr.author) === String(user._id)) return true;

  const projectId = cr.project?._id || cr.project;
  const project = await Project.findById(projectId).select('createdBy members').lean();
  if (!project) return false;
  if (String(project.createdBy) === String(user._id)) return true;
  return (project.members || []).some((m) => String(m.user) === String(user._id));
}

export const getMetadata = asyncHandler(async (_req, res) => {
  res.status(200).json({
    success: true,
    data: {
      categories: CHANGE_CATEGORIES,
      sizes: CHANGE_SIZES,
      databaseImpacts: DATABASE_IMPACTS,
      authImpacts: AUTH_IMPACTS,
      statuses: WORKFLOW_STATUSES,
      testTypes: [
        'Unit Tests',
        'Integration Tests',
        'API Tests',
        'Database Tests',
        'Security Tests',
        'Manual Testing',
        'Regression Tests',
      ],
    },
  });
});

export const previewRisk = asyncHandler(async (req, res) => {
  const riskAssessment = assessRisk(req.body || {});
  const checklistPreview = generateChecklist(req.body || {});
  res.status(200).json({
    success: true,
    data: {
      riskAssessment,
      checklistCount: checklistPreview.length,
      requiredChecklistCount: checklistPreview.filter((i) => i.required).length,
    },
  });
});

export const createChangeRequest = asyncHandler(async (req, res) => {
  const data = validateChangeRequestCreate(req.body);

  const project = await Project.findById(data.project);
  if (!project) {
    throw new ApiError(404, 'Selected project was not found.');
  }

  const isOwner = String(project.createdBy) === String(req.user._id);
  const isMember = (project.members || []).some(
    (m) => String(m.user) === String(req.user._id)
  );
  if (!isOwner && !isMember) {
    throw new ApiError(403, 'You must be the project owner or a member to submit a change request.');
  }

  if (data.assignedReviewer) {
    const reviewer = await User.findOne({ _id: data.assignedReviewer, role: 'reviewer' }).select('_id').lean();
    if (!reviewer) {
      throw new ApiError(400, 'Assigned reviewer must refer to an existing user with the reviewer role.');
    }
  }

  const riskAssessment = assessRisk(data);
  const checklist = generateChecklist(data);
  const changeNumber = await nextChangeNumber();

  const cr = await ChangeRequest.create({
    changeNumber,
    ...data,
    author: req.user._id,
    status: 'Submitted',
    revision: 1,
    riskAssessment,
    checklist,
    history: [
      {
        action: 'submitted',
        fromStatus: '',
        toStatus: 'Submitted',
        summary: `Submitted ${changeNumber} (${riskAssessment.level} risk, score ${riskAssessment.score}/100) with ${checklist.length} contextual checklist items.`,
        actor: req.user._id,
        actorName: req.user.name,
        actorRole: req.user.role,
        revision: 1,
      },
    ],
  });

  await cr.populate('project', 'name key');
  await cr.populate('author', 'name email role title');
  await cr.populate('assignedReviewer', 'name email role title');

  res.status(201).json({
    success: true,
    data: { changeRequest: cr },
  });
});

export const listChangeRequests = asyncHandler(async (req, res) => {
  const { status, riskLevel, category, projectId, search } = req.query;

  const filter = {};

  if (req.user.role !== 'reviewer') {
    const myProjects = await Project.find({
      $or: [{ createdBy: req.user._id }, { 'members.user': req.user._id }],
    }).distinct('_id');

    filter.$or = [{ author: req.user._id }, { project: { $in: myProjects } }];
  }

  if (status && WORKFLOW_STATUSES.includes(status)) {
    filter.status = status;
  }
  if (riskLevel && ['Low', 'Medium', 'High'].includes(riskLevel)) {
    filter['riskAssessment.level'] = riskLevel;
  }
  if (category && CHANGE_CATEGORIES.includes(category)) {
    filter.category = category;
  }
  if (projectId) {
    if (!isValidObjectId(projectId)) {
      throw new ApiError(400, 'Invalid projectId filter.');
    }
    filter.project = projectId;
  }
  if (typeof search === 'string' && search.trim()) {
    const safe = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$and = [
      ...(filter.$and || []),
      {
        $or: [{ changeNumber: safe }, { title: safe }, { description: safe }, { affectedFiles: safe }],
      },
    ];
  }

  const items = await ChangeRequest.find(filter)
    .sort({ updatedAt: -1 })
    .populate('project', 'name key')
    .populate('author', 'name email role title')
    .populate('assignedReviewer', 'name email role title')
    .lean();

  const crIds = items.map((i) => i._id);
  const blockingAgg = await Comment.aggregate([
    { $match: { changeRequest: { $in: crIds }, type: 'finding', severity: 'blocking', resolved: false } },
    { $group: { _id: '$changeRequest', count: { $sum: 1 } } },
  ]);
  const blockingMap = new Map(blockingAgg.map((b) => [String(b._id), b.count]));

  const formatted = items.map((cr) => {
    const required = (cr.checklist || []).filter((i) => i.required !== false);
    const verified = required.filter(
      (i) => i.status === 'Passed' || i.status === 'Not Applicable'
    ).length;
    return {
      _id: cr._id,
      changeNumber: cr.changeNumber,
      title: cr.title,
      project: cr.project,
      author: cr.author,
      assignedReviewer: cr.assignedReviewer,
      category: cr.category,
      changeSize: cr.changeSize,
      status: cr.status,
      revision: cr.revision,
      riskAssessment: {
        score: cr.riskAssessment?.score ?? 0,
        level: cr.riskAssessment?.level ?? 'Low',
      },
      checklistVerified: verified,
      checklistTotal: required.length,
      affectedFilesCount: (cr.affectedFiles || []).length,
      unresolvedBlocking: blockingMap.get(String(cr._id)) || 0,
      isDemo: Boolean(cr.isDemo),
      createdAt: cr.createdAt,
      updatedAt: cr.updatedAt,
    };
  });

  res.status(200).json({
    success: true,
    data: { changeRequests: formatted },
  });
});

export const getChangeRequestById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, 'Invalid change request ID.');
  }

  const cr = await ChangeRequest.findById(id)
    .populate('project', 'name key description techStack createdBy')
    .populate('author', 'name email role title')
    .populate('assignedReviewer', 'name email role title')
    .populate('latestDecision.reviewer', 'name email role title');

  if (!cr) {
    throw new ApiError(404, 'Change request not found.');
  }

  const allowed = await canViewChangeRequest(cr, req.user);
  if (!allowed) {
    throw new ApiError(403, 'You do not have permission to view this change request.');
  }

  const [comments, reviews] = await Promise.all([
    Comment.find({ changeRequest: cr._id })
      .sort({ createdAt: 1 })
      .populate('author', 'name email role title')
      .populate('resolvedBy', 'name email role')
      .lean(),
    Review.find({ changeRequest: cr._id })
      .sort({ createdAt: -1 })
      .populate('reviewer', 'name email role title')
      .lean(),
  ]);

  const unresolvedBlockingCount = comments.filter(
    (c) => c.type === 'finding' && c.severity === 'blocking' && !c.resolved
  ).length;

  const qualityGate = evaluateQualityGate(cr, unresolvedBlockingCount, {
    actorRole: req.user.role,
  });

  const allowedNextStatuses = getAllowedNextStatuses(cr.status, req.user.role);

  res.status(200).json({
    success: true,
    data: {
      changeRequest: cr,
      comments,
      reviews,
      qualityGate,
      unresolvedBlockingCount,
      allowedNextStatuses,
    },
  });
});

export const updateChangeRequest = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, 'Invalid change request ID.');
  }

  const cr = await ChangeRequest.findById(id);
  if (!cr) {
    throw new ApiError(404, 'Change request not found.');
  }

  if (String(cr.author) !== String(req.user._id)) {
    throw new ApiError(403, 'Only the author of this change request can update its details.');
  }

  if (['Approved', 'Rejected', 'Ready to Merge'].includes(cr.status)) {
    throw new ApiError(
      409,
      `Change request in "${cr.status}" status can no longer be edited directly.`
    );
  }

  const updates = validateChangeRequestUpdate(req.body);
  Object.assign(cr, updates);

  // Recompute deterministic risk assessment & merge checklist (preserving existing reviewer notes/statuses)
  const riskInput = {
    category: cr.category,
    affectedFiles: cr.affectedFiles,
    changeSize: cr.changeSize,
    databaseImpact: cr.databaseImpact,
    authImpact: cr.authImpact,
    sensitiveDataAffected: cr.sensitiveDataAffected,
    securityConsiderations: cr.securityConsiderations,
    testsPerformed: cr.testsPerformed,
    testingNotes: cr.testingNotes,
  };

  const previousScore = cr.riskAssessment?.score ?? 0;
  cr.riskAssessment = assessRisk(riskInput);
  cr.checklist = generateChecklist(riskInput, cr.checklist);

  cr.history.push({
    action: 'updated',
    fromStatus: cr.status,
    toStatus: cr.status,
    summary: `Submission updated by author. Risk score recalculated: ${previousScore} → ${cr.riskAssessment.score}/100 (${cr.riskAssessment.level}).`,
    actor: req.user._id,
    actorName: req.user.name,
    actorRole: req.user.role,
    revision: cr.revision,
  });

  await cr.save();
  await cr.populate('project', 'name key');
  await cr.populate('author', 'name email role title');

  res.status(200).json({
    success: true,
    data: { changeRequest: cr },
  });
});

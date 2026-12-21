import Project from '../models/Project.js';
import ChangeRequest from '../models/ChangeRequest.js';
import User from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { isValidObjectId, escapeRegex } from '../utils/sanitize.js';
import { validateProjectCreate, validateProjectUpdate } from '../validators/projectValidator.js';

function canAccessProject(project, user) {
  if (user.role === 'reviewer') return true;
  if (String(project.createdBy?._id || project.createdBy) === String(user._id)) return true;
  return (project.members || []).some(
    (m) => String(m.user?._id || m.user) === String(user._id)
  );
}

export const createProject = asyncHandler(async (req, res) => {
  const data = validateProjectCreate(req.body);

  const existing = await Project.findOne({ key: data.key });
  if (existing) {
    throw new ApiError(409, `A project with key "${data.key}" already exists.`);
  }

  const project = await Project.create({
    ...data,
    createdBy: req.user._id,
    members: [{ user: req.user._id, role: req.user.role }],
  });

  await project.populate('createdBy', 'name email role title');
  await project.populate('members.user', 'name email role title');

  res.status(201).json({
    success: true,
    data: { project },
  });
});

export const listProjects = asyncHandler(async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

  const filter =
    req.user.role === 'reviewer'
      ? {}
      : {
          $or: [{ createdBy: req.user._id }, { 'members.user': req.user._id }],
        };

  if (search) {
    const safe = new RegExp(escapeRegex(search), 'i');
    filter.$and = [
      {
        $or: [{ name: safe }, { key: safe }, { description: safe }, { techStack: safe }],
      },
    ];
  }

  const projects = await Project.find(filter)
    .sort({ createdAt: -1 })
    .populate('createdBy', 'name email role title')
    .populate('members.user', 'name email role title')
    .lean();

  const projectIds = projects.map((p) => p._id);
  const statsAgg = await ChangeRequest.aggregate([
    { $match: { project: { $in: projectIds } } },
    {
      $group: {
        _id: '$project',
        totalChanges: { $sum: 1 },
        pendingReviews: {
          $sum: {
            $cond: [{ $in: ['$status', ['Submitted', 'Under Review', 'Resubmitted']] }, 1, 0],
          },
        },
        highRiskChanges: {
          $sum: { $cond: [{ $eq: ['$riskAssessment.level', 'High'] }, 1, 0] },
        },
        readyToMerge: {
          $sum: { $cond: [{ $eq: ['$status', 'Ready to Merge'] }, 1, 0] },
        },
      },
    },
  ]);

  const statsMap = new Map(statsAgg.map((s) => [String(s._id), s]));

  const enriched = projects.map((p) => {
    const s = statsMap.get(String(p._id));
    return {
      ...p,
      stats: {
        totalChanges: s?.totalChanges || 0,
        pendingReviews: s?.pendingReviews || 0,
        highRiskChanges: s?.highRiskChanges || 0,
        readyToMerge: s?.readyToMerge || 0,
      },
    };
  });

  res.status(200).json({
    success: true,
    data: { projects: enriched },
  });
});

export const getProjectById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, 'Invalid project ID.');
  }

  const project = await Project.findById(id)
    .populate('createdBy', 'name email role title')
    .populate('members.user', 'name email role title');

  if (!project) {
    throw new ApiError(404, 'Project not found.');
  }

  if (!canAccessProject(project, req.user)) {
    throw new ApiError(403, 'You do not have access to this project.');
  }

  const changeRequests = await ChangeRequest.find({ project: project._id })
    .sort({ updatedAt: -1 })
    .populate('author', 'name email role title')
    .select('changeNumber title category status revision riskAssessment.score riskAssessment.level checklist affectedFiles updatedAt createdAt isDemo')
    .lean();

  res.status(200).json({
    success: true,
    data: {
      project,
      changeRequests: changeRequests.map((cr) => {
        const required = (cr.checklist || []).filter((i) => i.required !== false);
        const verified = required.filter(
          (i) => i.status === 'Passed' || i.status === 'Not Applicable'
        ).length;
        return {
          ...cr,
          checklistVerified: verified,
          checklistTotal: required.length,
          affectedFilesCount: (cr.affectedFiles || []).length,
        };
      }),
    },
  });
});

export const updateProject = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, 'Invalid project ID.');
  }

  const project = await Project.findById(id);
  if (!project) {
    throw new ApiError(404, 'Project not found.');
  }

  if (String(project.createdBy) !== String(req.user._id)) {
    throw new ApiError(403, 'Only the project owner can edit this project.');
  }

  const updates = validateProjectUpdate(req.body);
  Object.assign(project, updates);
  await project.save();

  await project.populate('createdBy', 'name email role title');
  await project.populate('members.user', 'name email role title');

  res.status(200).json({
    success: true,
    data: { project },
  });
});

export const addProjectMember = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, 'Invalid project ID.');
  }

  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email) {
    throw new ApiError(400, 'Member email is required.');
  }

  const project = await Project.findById(id);
  if (!project) {
    throw new ApiError(404, 'Project not found.');
  }

  if (String(project.createdBy) !== String(req.user._id)) {
    throw new ApiError(403, 'Only the project owner can add members.');
  }

  const memberUser = await User.findOne({ email });
  if (!memberUser) {
    throw new ApiError(404, `No user found with email "${email}".`);
  }

  const alreadyMember = project.members.some(
    (m) => String(m.user) === String(memberUser._id)
  );
  if (alreadyMember) {
    throw new ApiError(409, 'This user is already a member of the project.');
  }

  project.members.push({ user: memberUser._id, role: memberUser.role });
  await project.save();
  await project.populate('createdBy', 'name email role title');
  await project.populate('members.user', 'name email role title');

  res.status(200).json({
    success: true,
    data: { project },
  });
});

export const deleteProject = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, 'Invalid project ID.');
  }

  const project = await Project.findById(id);
  if (!project) {
    throw new ApiError(404, 'Project not found.');
  }

  if (String(project.createdBy) !== String(req.user._id)) {
    throw new ApiError(403, 'Only the project owner can delete this project.');
  }

  const linkedChanges = await ChangeRequest.countDocuments({ project: project._id });
  if (linkedChanges > 0) {
    throw new ApiError(
      409,
      `Cannot delete project with ${linkedChanges} existing change request(s). Archive or remove them first.`
    );
  }

  await project.deleteOne();
  res.status(200).json({
    success: true,
    data: { deletedId: id },
  });
});

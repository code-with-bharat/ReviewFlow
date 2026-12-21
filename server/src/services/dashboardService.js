import Project from '../models/Project.js';
import ChangeRequest from '../models/ChangeRequest.js';
import Comment from '../models/Comment.js';

export async function getDashboardData(user) {
  const isReviewer = user.role === 'reviewer';

  // Project scope: developers see projects they created or belong to; reviewers see all team projects.
  const projectFilter = isReviewer
    ? {}
    : {
        $or: [{ createdBy: user._id }, { 'members.user': user._id }],
      };

  const projects = await Project.find(projectFilter).select('_id name key').lean();
  const projectIds = projects.map((p) => p._id);

  // Change request scope
  const crFilter = isReviewer
    ? {}
    : {
        $or: [{ author: user._id }, { project: { $in: projectIds } }],
      };

  const [statusCounts, riskCounts, recentChanges, unresolvedBlockingAgg] = await Promise.all([
    ChangeRequest.aggregate([
      { $match: crFilter },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    ChangeRequest.aggregate([
      { $match: crFilter },
      { $group: { _id: '$riskAssessment.level', count: { $sum: 1 } } },
    ]),
    ChangeRequest.find(crFilter)
      .sort({ updatedAt: -1 })
      .limit(10)
      .populate('project', 'name key')
      .populate('author', 'name email role title')
      .select(
        'changeNumber title category status revision riskAssessment.score riskAssessment.level checklist affectedFiles updatedAt createdAt isDemo'
      )
      .lean(),
    Comment.aggregate([
      { $match: { type: 'finding', severity: 'blocking', resolved: false } },
      { $group: { _id: '$changeRequest', count: { $sum: 1 } } },
    ]),
  ]);

  const statusMap = Object.fromEntries(statusCounts.map((s) => [s._id, s.count]));
  const riskMap = Object.fromEntries(riskCounts.map((r) => [r._id, r.count]));
  const blockingByCr = new Map(unresolvedBlockingAgg.map((b) => [String(b._id), b.count]));

  const totalChanges = Object.values(statusMap).reduce((sum, n) => sum + n, 0);
  const pendingReviews =
    (statusMap.Submitted || 0) + (statusMap['Under Review'] || 0) + (statusMap.Resubmitted || 0);
  const awaitingDeveloperAction = statusMap['Changes Requested'] || 0;
  const approvedChanges = statusMap.Approved || 0;
  const rejectedChanges = statusMap.Rejected || 0;
  const readyToMergeChanges = statusMap['Ready to Merge'] || 0;

  // Priority queue tailored to role
  const queueFilter = isReviewer
    ? { status: { $in: ['Submitted', 'Resubmitted', 'Under Review', 'Approved'] } }
    : {
        ...crFilter,
        status: { $in: ['Changes Requested', 'Submitted', 'Resubmitted', 'Under Review'] },
      };

  const actionQueueRaw = await ChangeRequest.find(queueFilter)
    .sort({ 'riskAssessment.score': -1, updatedAt: -1 })
    .limit(6)
    .populate('project', 'name key')
    .populate('author', 'name role')
    .select('changeNumber title category status revision riskAssessment.score riskAssessment.level checklist affectedFiles updatedAt createdAt isDemo')
    .lean();

  const formatSummary = (cr) => {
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
      category: cr.category,
      status: cr.status,
      revision: cr.revision,
      riskScore: cr.riskAssessment?.score ?? 0,
      riskLevel: cr.riskAssessment?.level ?? 'Low',
      checklistVerified: verified,
      checklistTotal: required.length,
      unresolvedBlocking: blockingByCr.get(String(cr._id)) || 0,
      affectedFilesCount: Array.isArray(cr.affectedFiles) ? cr.affectedFiles.length : 0,
      isDemo: Boolean(cr.isDemo),
      updatedAt: cr.updatedAt,
      createdAt: cr.createdAt,
    };
  };

  // Recent activity feed pulled from actual embedded history entries
  const historyDocs = await ChangeRequest.find(crFilter)
    .sort({ updatedAt: -1 })
    .limit(8)
    .select('changeNumber title history project')
    .populate('project', 'key')
    .lean();

  const activityFeed = [];
  for (const doc of historyDocs) {
    for (const entry of doc.history || []) {
      activityFeed.push({
        changeRequestId: doc._id,
        changeNumber: doc.changeNumber,
        changeTitle: doc.title,
        projectKey: doc.project?.key || '',
        action: entry.action,
        fromStatus: entry.fromStatus,
        toStatus: entry.toStatus,
        summary: entry.summary,
        actorName: entry.actorName,
        actorRole: entry.actorRole,
        timestamp: entry.timestamp,
      });
    }
  }
  activityFeed.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  // Unresolved blocking count scoped to visible change requests
  const scopedIds = await ChangeRequest.find(crFilter).distinct('_id');
  const scopedIdSet = new Set(scopedIds.map(String));
  let totalUnresolvedBlocking = 0;
  for (const [id, count] of blockingByCr.entries()) {
    if (scopedIdSet.has(id)) totalUnresolvedBlocking += count;
  }

  return {
    role: user.role,
    stats: {
      totalProjects: projects.length,
      totalChanges,
      pendingReviews,
      awaitingDeveloperAction,
      highRiskChanges: riskMap.High || 0,
      mediumRiskChanges: riskMap.Medium || 0,
      lowRiskChanges: riskMap.Low || 0,
      approvedChanges,
      rejectedChanges,
      readyToMergeChanges,
      unresolvedBlockingFindings: totalUnresolvedBlocking,
    },
    statusBreakdown: {
      Submitted: statusMap.Submitted || 0,
      'Under Review': statusMap['Under Review'] || 0,
      'Changes Requested': statusMap['Changes Requested'] || 0,
      Resubmitted: statusMap.Resubmitted || 0,
      Approved: statusMap.Approved || 0,
      Rejected: statusMap.Rejected || 0,
      'Ready to Merge': statusMap['Ready to Merge'] || 0,
    },
    riskBreakdown: {
      Low: riskMap.Low || 0,
      Medium: riskMap.Medium || 0,
      High: riskMap.High || 0,
    },
    actionQueue: actionQueueRaw.map(formatSummary),
    recentChanges: recentChanges.map(formatSummary),
    recentActivity: activityFeed.slice(0, 12),
  };
}

import { Router } from 'express';
import {
  getMetadata,
  previewRisk,
  createChangeRequest,
  listChangeRequests,
  getChangeRequestById,
  updateChangeRequest,
} from '../controllers/changeRequestController.js';
import {
  updateChecklistItem,
  transitionStatus,
  getQualityGate,
} from '../controllers/reviewController.js';
import { addComment, resolveFinding } from '../controllers/commentController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.use(authenticate);

router.get('/meta', getMetadata);
router.post('/preview-risk', previewRisk);

router.get('/', listChangeRequests);
router.post('/', createChangeRequest);
router.get('/:id', getChangeRequestById);
router.patch('/:id', updateChangeRequest);

router.patch('/:id/checklist/:itemKey', updateChecklistItem);
router.post('/:id/transition', transitionStatus);
router.get('/:id/quality-gate', getQualityGate);

router.post('/:id/comments', addComment);
router.post('/:id/comments/:commentId/resolve', resolveFinding);

export default router;

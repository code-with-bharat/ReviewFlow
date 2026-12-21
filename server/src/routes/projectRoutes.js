import { Router } from 'express';
import {
  createProject,
  listProjects,
  getProjectById,
  updateProject,
  addProjectMember,
  deleteProject,
} from '../controllers/projectController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.use(authenticate);

router.get('/', listProjects);
router.post('/', createProject);
router.get('/:id', getProjectById);
router.patch('/:id', updateProject);
router.post('/:id/members', addProjectMember);
router.delete('/:id', deleteProject);

export default router;

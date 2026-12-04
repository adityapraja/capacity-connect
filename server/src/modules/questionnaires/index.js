export { Questionnaire } from './questionnaire.model.js';
export { questionnaireService } from './questionnaire.service.js';
export { questionnaireController } from './questionnaire.controller.js';
import questionnaireRoutes from './questionnaire.routes.js';
import questionRoutes from '../questions/question.routes.js';
export { questionnaireRoutes, questionRoutes };

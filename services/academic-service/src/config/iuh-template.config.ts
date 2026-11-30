import {
  getDefaultCurriculumTemplates,
  loadCurriculumTemplatesFromFile,
  SeedTemplateDefinition,
} from './curriculum-templates.config';

export {
  getDefaultCurriculumTemplates,
  loadCurriculumTemplatesFromFile,
  SeedTemplateDefinition,
};

export const DEFAULT_CURRICULUM_TEMPLATES: SeedTemplateDefinition[] =
  getDefaultCurriculumTemplates();

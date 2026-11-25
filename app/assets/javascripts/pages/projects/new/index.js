import {
  initNewProjectCreation,
  initNewProjectUrlSelect,
  initDeploymentTargetSelect,
} from '~/projects/new';
import initProjectVisibilitySelector from '~/projects/project_visibility';
import initProjectNew from '~/projects/project_new';

initProjectVisibilitySelector();
initProjectNew.bindEvents();
// Open the blank project form directly when no creation mode was requested.
if (!window.location.hash || window.location.hash === '#') {
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#blank_project`);
}

initNewProjectCreation();
initNewProjectUrlSelect();
initDeploymentTargetSelect();

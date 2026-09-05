// This allows us to dismiss alerts and banners that we've migrated from bootstrap
// Note: This ONLY works on elements that are created on page load
// You can follow this effort in the following epic
// https://gitlab.com/groups/gitlab-org/-/epics/4070

export default function initAlertHandler() {
  const DISMISSIBLE_SELECTORS = ['.gl-alert', '.gl-banner'];
  const DISMISS_LABEL = '[aria-label="Dismiss"]';
  const DISMISS_CLASS = '.gl-alert-dismiss';
  const DISMISS_BUTTON_SELECTOR = `${DISMISS_LABEL}, ${DISMISS_CLASS}`;

  DISMISSIBLE_SELECTORS.forEach((selector) => {
    const elements = document.querySelectorAll(selector);
    elements.forEach((element) => {
      const button = element.querySelector(DISMISS_LABEL) || element.querySelector(DISMISS_CLASS);
      if (!button) {
        return;
      }
      button.addEventListener('click', () => element.remove());
    });
  });

  // Some server-rendered alerts, such as the last-push banner, can be inserted
  // after this initializer has run. Delegate the click so their close buttons
  // remain functional without changing the existing alert markup.
  document.addEventListener('click', (event) => {
    const dismissButton = event.target.closest(DISMISS_BUTTON_SELECTOR);
    const dismissibleElement = dismissButton?.closest(DISMISSIBLE_SELECTORS.join(', '));

    dismissibleElement?.remove();
  });
}

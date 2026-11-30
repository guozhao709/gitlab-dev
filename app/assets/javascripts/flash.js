import * as Sentry from '@sentry/browser';
import { escape } from 'lodash';
import Vue from 'vue';
import { GlAlert } from '@gitlab/ui';
import { __ } from '~/locale';
import { spriteIcon } from './lib/utils/common_utils';

const FLASH_TYPES = {
  ALERT: 'alert',
  NOTICE: 'notice',
  SUCCESS: 'success',
  WARNING: 'warning',
};

const VARIANT_SUCCESS = 'success';
const VARIANT_WARNING = 'warning';
const VARIANT_DANGER = 'danger';
const VARIANT_INFO = 'info';
const VARIANT_TIP = 'tip';

const TYPE_TO_VARIANT = {
  [FLASH_TYPES.ALERT]: VARIANT_DANGER,
  [FLASH_TYPES.NOTICE]: VARIANT_INFO,
  [FLASH_TYPES.SUCCESS]: VARIANT_SUCCESS,
  [FLASH_TYPES.WARNING]: VARIANT_WARNING,
};

const FLASH_CLOSED_EVENT = 'flashClosed';

// const getCloseEl = (flashEl) => {
//   return flashEl.querySelector('.js-close-icon');
// };
//
// const hideFlash = (flashEl, fadeTransition = true) => {
//   if (fadeTransition) {
//     Object.assign(flashEl.style, {
//       transition: 'opacity 0.15s',
//       opacity: '0',
//     });
//   }
//
//   flashEl.addEventListener(
//     'transitionend',
//     () => {
//       flashEl.remove();
//       window.dispatchEvent(new Event('resize'));
//       flashEl.dispatchEvent(new Event(FLASH_CLOSED_EVENT));
//       if (document.body.classList.contains('flash-shown'))
//         document.body.classList.remove('flash-shown');
//     },
//     {
//       once: true,
//       passive: true,
//     },
//   );
//
//   if (!fadeTransition) flashEl.dispatchEvent(new Event('transitionend'));
// };

const FLASH_LIFETIME = 8000;
const PROJECT_DELETION_KEY = 'gitlab.admin.project-deletion';
const closingFlashes = new WeakSet();
const flashTimers = new WeakMap();

const getCloseEl = (flashEl) => flashEl.querySelector('.js-close-icon');

const hideFlash = (flashEl, fadeTransition = true) => {
  if (closingFlashes.has(flashEl)) return;
  closingFlashes.add(flashEl);

  let fallback;
  let finish;
  const onTransitionEnd = (event) => {
    if (event.target === flashEl && (!event.propertyName || event.propertyName === 'opacity')) {
      finish();
    }
  };
  finish = () => {
    window.clearTimeout(fallback);
    flashEl.removeEventListener('transitionend', onTransitionEnd);
    flashEl.remove();
    document.body.classList.remove('flash-shown');
    window.dispatchEvent(new Event('resize'));
    flashEl.dispatchEvent(new Event(FLASH_CLOSED_EVENT));
  };

  const reduceMotion = window.matchMedia?.(__('(prefers-reduced-motion: reduce)')).matches;
  if (!fadeTransition || reduceMotion) {
    finish();
    return;
  }

  Object.assign(flashEl.style, { transition: 'opacity 0.15s', opacity: '0' });
  flashEl.addEventListener('transitionend', onTransitionEnd);
  // A transition event can be skipped when the tab or element is hidden.
  fallback = window.setTimeout(finish, 250);
};

const scheduleDismiss = (element, dismiss) => {
  let timer;
  let hovered = element.matches(':hover');
  let focused = element.contains(document.activeElement);
  const resume = () => {
    window.clearTimeout(timer);
    if (document.hidden || hovered || focused) return;
    timer = window.setTimeout(() => {
      if (element.isConnected) dismiss();
      else flashTimers.get(element)?.();
    }, FLASH_LIFETIME);
  };
  const onMouseEnter = () => {
    hovered = true;
    resume();
  };
  const onMouseLeave = () => {
    hovered = false;
    resume();
  };
  const onFocusIn = () => {
    focused = true;
    resume();
  };
  const onFocusOut = (event) => {
    focused = element.contains(event.relatedTarget);
    resume();
  };
  const stop = () => {
    flashTimers.delete(element);
    window.clearTimeout(timer);
    element.removeEventListener('mouseenter', onMouseEnter);
    element.removeEventListener('mouseleave', onMouseLeave);
    element.removeEventListener('focusin', onFocusIn);
    element.removeEventListener('focusout', onFocusOut);
    document.removeEventListener('visibilitychange', resume);
  };
  flashTimers.set(element, stop);
  element.addEventListener('mouseenter', onMouseEnter);
  element.addEventListener('mouseleave', onMouseLeave);
  element.addEventListener('focusin', onFocusIn);
  element.addEventListener('focusout', onFocusOut);
  document.addEventListener('visibilitychange', resume);
  resume();
  return stop;
};

const rememberAdminProjectDeletion = (url) => {
  try {
    window.sessionStorage.setItem(PROJECT_DELETION_KEY, url);
  } catch {
    // Browser policies can disable session storage.
  }
};

const watchAdminProjectDeletion = (flashEl, target) => {
  const url = new URL(target, window.location.href);
  if (url.origin !== window.location.origin || !url.pathname.includes('/admin/projects/')) return;

  let remaining = 20;
  let timer;
  let stopped = false;
  flashEl.addEventListener(
    FLASH_CLOSED_EVENT,
    () => {
      stopped = true;
      window.clearTimeout(timer);
    },
    { once: true },
  );

  const check = async () => {
    if (stopped || !flashEl.isConnected) return;
    try {
      const response = await fetch(url.href, {
        method: 'HEAD',
        cache: 'no-store',
        redirect: 'manual',
      });
      if (stopped || !flashEl.isConnected) return;
      if (response.status === 404) {
        hideFlash(flashEl);
        return;
      }
      if (
        response.status === 401 ||
        response.status === 403 ||
        response.type === 'opaqueredirect'
      ) {
        return;
      }
    } catch {
      // A transient request failure does not confirm deletion.
    }

    remaining -= 1;
    if (remaining > 0) timer = window.setTimeout(check, 3000);
  };

  timer = window.setTimeout(check, 3000);
};

const addDismissFlashClickListener = (flashEl, fadeTransition) => {
  // There are some flash elements which do not have a closeEl.
  // https://gitlab.com/gitlab-org/gitlab/blob/763426ef344488972eb63ea5be8744e0f8459e6b/ee/app/views/layouts/header/_read_only_banner.html.haml
  getCloseEl(flashEl)?.addEventListener('click', () => hideFlash(flashEl, fadeTransition));
};

const initPageFlashes = () => {
  const flashes = document.querySelectorAll(
    '.flash-container .flash-alert, .flash-container .flash-notice, .flash-container .flash-success, .flash-container .flash-warning',
  );

  let deletionTarget;
  try {
    deletionTarget = window.sessionStorage.getItem(PROJECT_DELETION_KEY);
    window.sessionStorage.removeItem(PROJECT_DELETION_KEY);
  } catch {
    // The notice remains manually dismissible when storage is unavailable.
  }

  flashes.forEach((flashEl) => {
    addDismissFlashClickListener(flashEl);
    if (deletionTarget && flashEl.hasAttribute('data-flash-project-deletion')) {
      watchAdminProjectDeletion(flashEl, deletionTarget);
      return;
    }

    if (
      getCloseEl(flashEl) &&
      flashEl.matches('.flash-success, .flash-notice') &&
      !flashEl.matches('[data-flash-persistent]') &&
      !flashEl.querySelector('a, form, [role="button"]')
    ) {
      const stop = scheduleDismiss(flashEl, () => hideFlash(flashEl));
      flashEl.addEventListener(FLASH_CLOSED_EVENT, stop, { once: true });
    }
  });
};

const createAction = (config) => `
  <a
    href="${config.href || '#'}"
    class="flash-action"
    ${config.href ? '' : 'role="button"'}
  >
    ${escape(config.title)}
  </a>
`;

const createFlashEl = (message, type) => `
  <div class="flash-${type}" data-testid="alert-${TYPE_TO_VARIANT[type]}" role="${
  type === FLASH_TYPES.ALERT ? 'alert' : 'status'
}">
    <div class="flash-text">
      ${escape(message)}
      <button class="close-icon-wrapper js-close-icon" type="button" aria-label="${escape(
        __('Dismiss'),
      )}">
        ${spriteIcon('close', 'close-icon')}
      </button>
    </div>
  </div>
`;

/**
 * Render an alert at the top of the page, or, optionally an
 * arbitrary existing container. This alert is always dismissible.
 *
 * @example
 * // Render a new alert
 * import { createAlert, VARIANT_WARNING } from '~/flash';
 *
 * createAlert({ message: 'My error message' });
 * createAlert({ message: 'My warning message', variant: VARIANT_WARNING });
 *
 * @example
 * // Dismiss this alert programmatically
 * const alert = createAlert({ message: 'Message' });
 *
 * // ...
 *
 * alert.dismiss();
 *
 * @example
 * // Respond to the alert being dismissed
 * createAlert({ message: 'Message', onDismiss: () => {} });
 *
 * @param {object} options - Options to control the flash message
 * @param {string} options.message - Alert message text
 * @param {boolean} [options.autoDismiss] - Dismiss passive success messages automatically by default.
 * @param {VARIANT_SUCCESS|VARIANT_WARNING|VARIANT_DANGER|VARIANT_INFO|VARIANT_TIP} [options.variant] - Which GlAlert variant to use; it defaults to VARIANT_DANGER.
 * @param {object} [options.parent] - Reference to parent element under which alert needs to appear. Defaults to `document`.
 * @param {Function} [options.onDismiss] - Handler to call when this alert is dismissed.
 * @param {string} [options.containerSelector] - Selector for the container of the alert
 * @param {object} [options.primaryButton] - Object describing primary button of alert
 * @param {string} [options.primaryButton.link] - Href of primary button
 * @param {string} [options.primaryButton.text] - Text of primary button
 * @param {Function} [options.primaryButton.clickHandler] - Handler to call when primary button is clicked on. The click event is sent as an argument.
 * @param {object} [options.secondaryButton] - Object describing secondary button of alert
 * @param {string} [options.secondaryButton.link] - Href of secondary button
 * @param {string} [options.secondaryButton.text] - Text of secondary button
 * @param {Function} [options.secondaryButton.clickHandler] - Handler to call when secondary button is clicked on. The click event is sent as an argument.
 * @param {boolean} [options.captureError] - Whether to send error to Sentry
 * @param {object} [options.error] - Error to be captured in Sentry
 */
const createAlert = function createAlert({
  message,
  variant = VARIANT_DANGER,
  autoDismiss = variant === VARIANT_SUCCESS,
  parent = document,
  containerSelector = '.flash-container',
  primaryButton = null,
  secondaryButton = null,
  onDismiss = null,
  captureError = false,
  error = null,
}) {
  if (captureError && error) Sentry.captureException(error);

  const alertContainer = parent.querySelector(containerSelector);
  if (!alertContainer) return null;

  const el = document.createElement('div');
  alertContainer.appendChild(el);

  return new Vue({
    el,
    components: {
      GlAlert,
    },
    mounted() {
      if (autoDismiss && !primaryButton && !secondaryButton) {
        this.stopAutoDismiss = scheduleDismiss(this.$el, () => this.dismiss());
      }
    },
    beforeDestroy() {
      this.stopAutoDismiss?.();
    },
    methods: {
      /**
       * Public method to dismiss this alert and removes
       * this Vue instance.
       */
      dismiss() {
        if (!this.$el.parentNode) return;
        if (onDismiss) {
          onDismiss();
        }
        this.$destroy();
        this.$el.parentNode.removeChild(this.$el);
      },
    },
    render(h) {
      const on = {};

      on.dismiss = () => {
        this.dismiss();
      };

      if (primaryButton?.clickHandler) {
        on.primaryAction = (e) => {
          primaryButton.clickHandler(e);
        };
      }
      if (secondaryButton?.clickHandler) {
        on.secondaryAction = (e) => {
          secondaryButton.clickHandler(e);
        };
      }

      return h(
        GlAlert,
        {
          props: {
            dismissible: true,
            dismissLabel: __('Dismiss'),
            variant,
            primaryButtonLink: primaryButton?.link,
            primaryButtonText: primaryButton?.text,
            secondaryButtonLink: secondaryButton?.link,
            secondaryButtonText: secondaryButton?.text,
          },
          attrs: {
            'data-testid': `alert-${variant}`,
          },
          on,
        },
        message,
      );
    },
  });
};

/**
 * @deprecated use `createAlert` instead
 *
 * Flash banner supports different types of Flash configurations
 * along with ability to provide actionConfig which can be used to show
 * additional action or link on banner next to message
 *
 * @param {object} options - Options to control the flash message
 * @param {string} options.message - Flash message text
 * @param {boolean} [options.autoDismiss] - Dismiss passive success messages automatically by default.
 * @param {'alert'|'notice'|'success'|'warning'} [options.type] - Type of Flash; it defaults to 'alert'
 * @param {Element|Document} [options.parent] - Reference to parent element under which Flash needs to appear
 * @param {object} [options.actionConfig] - Map of config to show action on banner
 * @param {string} [options.actionConfig.href] - URL to which action config should point to (default: '#')
 * @param {string} [options.actionConfig.title] - Title of action
 * @param {Function} [options.actionConfig.clickHandler] - Method to call when action is clicked on
 * @param {boolean} [options.fadeTransition] - Boolean to determine whether to fade the alert out
 * @param {boolean} [options.addBodyClass] - Adds `flash-shown` class to the `body` element
 * @param {boolean} [options.captureError] - Boolean to determine whether to send error to Sentry
 * @param {object} [options.error] - Error to be captured in Sentry
 */
const createFlash = function createFlash({
  message,
  type = FLASH_TYPES.ALERT,
  autoDismiss = type === FLASH_TYPES.SUCCESS,
  parent = document,
  actionConfig = null,
  fadeTransition = true,
  addBodyClass = false,
  captureError = false,
  error = null,
}) {
  const flashContainer = parent.querySelector('.flash-container');

  if (!flashContainer) return null;

  Array.from(flashContainer.children).forEach((element) => flashTimers.get(element)?.());
  flashContainer.innerHTML = createFlashEl(message, type);

  const flashEl = flashContainer.querySelector(`.flash-${type}`);

  if (actionConfig) {
    flashEl.insertAdjacentHTML('beforeend', createAction(actionConfig));

    if (actionConfig.clickHandler) {
      flashEl
        .querySelector('.flash-action')
        .addEventListener('click', (e) => actionConfig.clickHandler(e));
    }
  }

  addDismissFlashClickListener(flashEl, fadeTransition);
  if (autoDismiss && !actionConfig) {
    const stop = scheduleDismiss(flashEl, () => hideFlash(flashEl, fadeTransition));
    flashEl.addEventListener(FLASH_CLOSED_EVENT, stop, { once: true });
  }

  flashContainer.classList.add('gl-display-block');

  if (addBodyClass) document.body.classList.add('flash-shown');

  if (captureError && error) Sentry.captureException(error);

  flashContainer.close = () => {
    getCloseEl(flashEl).click();
  };

  return flashContainer;
};

export {
  createFlash as default,
  hideFlash,
  initPageFlashes,
  rememberAdminProjectDeletion,
  addDismissFlashClickListener,
  FLASH_TYPES,
  FLASH_CLOSED_EVENT,
  createAlert,
  VARIANT_SUCCESS,
  VARIANT_WARNING,
  VARIANT_DANGER,
  VARIANT_INFO,
  VARIANT_TIP,
};

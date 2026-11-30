// Interface 5 presentation only. Existing forms, authorization and writes remain native.
import { __ } from '~/locale';

const tones = ['blue', 'purple', 'green', 'amber'];
const descriptions = {
  个人资料: '维护公开头像、当前状态与个人资料。',
  偏好设置: '设置界面外观、代码阅读与个人使用偏好。',
  账户与安全: '管理账户信息与原有安全设置。',
  应用: '管理已登记的应用与授权信息。',
  访问令牌: '管理现有访问令牌及其权限范围。',
  SSH密钥: __('管理用于访问工程仓库的 SSH 公钥。'),
  项目通用设置: '管理项目信息、协作方式与现有功能配置。',
  仓库设置: '维护分支、镜像、保护规则与仓库访问配置。',
  合并请求: '查看变更、协作评审并跟进合并进度。',
  合并请求详情: '查看变更说明、评审讨论及原有合并检查。',
  流水线: '查看项目验证过程与每次运行结果。',
  流水线详情: '查看阶段关系、作业与验证结果。',
  流水线编辑器: __('编辑并校验项目的原生 CI/CD 配置。'),
  发布: '查看版本说明、标签与交付附件。',
  工程文档: '维护工程说明、开发约定与版本使用指南。',
  项目成员: '查看项目成员及其原有访问级别。',
};

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function spriteReference() {
  const use = document.querySelector('svg use[href*="icons-"], svg use[xlink\\:href*="icons-"]');
  return (use?.getAttribute('href') || use?.getAttribute('xlink:href') || '').split('#')[0];
}

function sectionIcon(sprite, name, tone) {
  const wrapper = createElement('span', 'gz5-section-icon');
  wrapper.dataset.tone = tone;
  wrapper.setAttribute('aria-hidden', 'true');
  if (sprite) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `${sprite}#${name}`);
    svg.appendChild(use);
    wrapper.appendChild(svg);
  }
  return wrapper;
}

function decorate(root) {
  const sprite = spriteReference();
  root.querySelectorAll('.ui3-page-header > div:first-child').forEach((header) => {
    const title = header.querySelector('h1')?.textContent.trim();
    if (!header.querySelector('p') && descriptions[title]) {
      header.appendChild(createElement('p', 'gz5-page-description', descriptions[title]));
    }
  });
  root.querySelectorAll('.settings-header > h4, .ui3-setting-heading > h4').forEach((heading, index) => {
    if (heading.querySelector('.gz5-section-icon')) return;
    heading.prepend(sectionIcon(sprite, ['settings', 'shield', 'pipeline', 'project'][index % 4], tones[index % 4]));
  });
  root.querySelectorAll('.ui3-entry-card').forEach((card, index) => {
    const icon = card.querySelector(':scope > svg');
    if (!icon) return;
    const wrapper = createElement('span', 'gz5-section-icon');
    wrapper.dataset.tone = tones[index % 4];
    wrapper.setAttribute('aria-hidden', 'true');
    icon.before(wrapper);
    wrapper.appendChild(icon);
  });
  if (!document.body.classList.contains('gz5-admin')) return;
  root.querySelectorAll('td a[href], .gl-table-cell a[href]').forEach((link) => {
    const path = new URL(link.href, window.location.href).pathname;
    if (!/^\/admin\/(?:users\/[^/]+|projects\/.+|groups\/.+)$/.test(path)) return;
    if (/\/(?:new|edit)$/.test(path) || link.closest('.gz5-details-drawer')) return;
    if (link.dataset.gz5PreviewReady || !link.textContent.trim()) return;
    link.setAttribute('data-gz5-preview-ready', 'true');
    const button = createElement('button', 'gz5-quick-view', '快速查看');
    button.type = 'button';
    button.dataset.gz5DetailUrl = path;
    button.dataset.gz5DetailTitle = link.textContent.trim();
    button.setAttribute('aria-label', `快速查看 ${link.textContent.trim()}`);
    link.after(button);
  });
}

function fillReadOnlyDetails(target, source) {
  let count = 0;
  const facts = createElement('dl');
  source.querySelectorAll('dl dt').forEach((term) => {
    const value = term.nextElementSibling;
    if (!value || value.tagName !== 'DD' || count >= 30) return;
    const item = createElement('div', 'gz5-fact');
    item.appendChild(createElement('dt', '', term.textContent.trim()));
    item.appendChild(createElement('dd', '', value.textContent.trim()));
    facts.appendChild(item);
    count += 1;
  });
  if (count) target.appendChild(facts);
  source.querySelectorAll('table').forEach((table, index) => {
    if (index >= 2) return;
    const result = createElement('table');
    table.querySelectorAll('tr').forEach((row, rowIndex) => {
      if (rowIndex >= 16) return;
      const resultRow = createElement('tr');
      row.querySelectorAll('th,td').forEach((cell) => {
        resultRow.appendChild(createElement(cell.tagName.toLowerCase(), '', cell.textContent.trim()));
      });
      result.appendChild(resultRow);
    });
    target.appendChild(createElement('h3', '', index === 0 ? '已有记录' : '相关信息'));
    target.appendChild(result);
    count += 1;
  });
  if (!count) {
    const paragraphs = [...source.querySelectorAll('.description p, .profile-user-bio, .ui3-definition-list')]
      .map((element) => element.textContent.trim())
      .filter(Boolean);
    target.appendChild(createElement('p', '', paragraphs.join('\n') || '该记录的完整字段及管理操作请在原详情页查看。'));
  }
}

function initDrawer(root) {
  let drawer;
  let request;
  let activeTrigger;
  root.addEventListener('click', async (event) => {
    const trigger = event.target.closest('.gz5-quick-view');
    if (!trigger) return;
    activeTrigger = trigger;
    event.preventDefault();
    event.stopPropagation();
    if (!drawer) {
      drawer = createElement('dialog', 'gz5-details-drawer');
      drawer.setAttribute('aria-labelledby', 'gz5-drawer-title');
      document.body.appendChild(drawer);
      drawer.addEventListener('close', () => {
        request?.abort();
        activeTrigger?.focus();
      });
    }
    request?.abort();
    const controller = new AbortController();
    request = controller;
    drawer.replaceChildren();
    const header = createElement('header', 'gz5-drawer-header');
    const title = createElement('h2', '', trigger.dataset.gz5DetailTitle);
    title.id = 'gz5-drawer-title';
    const close = createElement('button', 'btn gl-button btn-default', '关闭');
    close.type = 'button';
    close.addEventListener('click', () => drawer.close());
    header.append(title, close);
    const body = createElement('div', 'gz5-drawer-body', '正在读取现有记录…');
    body.setAttribute('aria-live', 'polite');
    const footer = createElement('footer', 'gz5-drawer-footer');
    const open = createElement('a', 'btn gl-button btn-confirm', '打开完整页面');
    open.href = trigger.dataset.gz5DetailUrl;
    footer.appendChild(open);
    drawer.append(header, body, footer);
    if (!drawer.open) drawer.showModal();
    try {
      const response = await fetch(open.href, {
        credentials: 'same-origin',
        headers: { Accept: 'text/html' },
        signal: controller.signal,
      });
      if (!response.ok || new URL(response.url).pathname.startsWith('/users/')) throw new Error('unavailable');
      const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
      if (request !== controller || !drawer.open) return;
      const content = doc.querySelector('#content-body');
      if (!content) throw new Error('unavailable');
      body.replaceChildren();
      fillReadOnlyDetails(body, content);
    } catch (error) {
      if (error.name === 'AbortError') return;
      body.textContent = '暂时无法读取该记录，请打开完整页面查看；原有访问权限保持不变。';
    }
  });
}

function init() {
  if (!document.body?.classList.contains('gz5-enabled')) return;
  const root = document.querySelector('#content-body');
  if (!root || root.dataset.gz5Initialized) return;
  root.dataset.gz5Initialized = 'true';
  decorate(root);
  initDrawer(root);
  if (document.body.classList.contains('gz5-settings') || document.body.classList.contains('gz5-admin')) {
    let pending = false;
    new MutationObserver(() => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        decorate(root);
      });
    }).observe(root, { childList: true, subtree: true });
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
else init();


// A select presentation backed by the unchanged native visibility radios.
function initCreationVisibility() {
  const section = document.querySelector('[data-ui3-screen="project-new"] #blank-project-pane .gz-create-visibility');
  if (!section || section.querySelector('.gz-create-visibility-select')) return;
  const radios = Array.from(section.querySelectorAll('input[type="radio"]'));
  if (!radios.length) return;
  const select = document.createElement('select');
  select.className = 'gz-create-visibility-select';
  select.id = 'gz-create-visibility-select';
  select.setAttribute('aria-label', '可见性');
  radios.forEach((radio) => {
    const option = document.createElement('option');
    option.value = radio.value;
    option.textContent = radio.closest('.form-check').querySelector('.option-title').textContent.trim();
    option.selected = radio.checked;
    option.disabled = radio.disabled;
    select.appendChild(option);
    radio.addEventListener('change', () => { if (radio.checked) select.value = radio.value; });
  });
  select.addEventListener('change', () => {
    const radio = radios.find((item) => item.value === select.value);
    if (radio && !radio.disabled) radio.click();
  });
  section.querySelectorAll('.visibility-level-setting .form-check').forEach((item) => { item.setAttribute('hidden', ''); });
  section.querySelector('label').htmlFor = select.id;
  section.querySelector('label').after(select);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initCreationVisibility, { once: true });
else initCreationVisibility();

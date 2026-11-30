describe('Interface 5 opt-in presentation', () => {
  let readyStateSpy;
  let originalFetch;
  let showModalSpy;
  let originalReplaceChildren;

  beforeAll(() => {
    originalReplaceChildren = Element.prototype.replaceChildren;
    Element.prototype.replaceChildren = function replaceChildren(...children) {
      while (this.firstChild) this.removeChild(this.firstChild);
      this.append(...children);
    };
  });

  afterAll(() => {
    Element.prototype.replaceChildren = originalReplaceChildren;
  });

  function mount(classes, content) {
    document.body.className = classes;
    document.body.innerHTML = `<svg><use href="/assets/icons-example.svg#settings"></use></svg><main id="content-body">${content}</main>`;
    jest.isolateModules(() => {
      jest.requireActual('~/engineering_v5');
    });
  }

  beforeEach(() => {
    readyStateSpy = jest.spyOn(document, 'readyState', 'get').mockReturnValue('complete');
    originalFetch = global.fetch;
    global.fetch = jest.fn();
    showModalSpy = jest.fn(function showModal() {
      this.setAttribute('open', '');
      this.open = true;
    });
    HTMLDialogElement.prototype.showModal = showModalSpy;
  });

  afterEach(() => {
    readyStateSpy.mockRestore();
    global.fetch = originalFetch;
    document.body.innerHTML = '';
    document.body.className = '';
  });

  it('does not decorate an excluded workspace or register its detail actions', () => {
    mount('engineering-layout', '<section class="settings-header"><h4>Settings</h4></section><table><tr><td><a href="/admin/projects/team/model">Model</a></td></tr></table>');
    expect(document.querySelector('.gz5-section-icon')).toBeNull();
    expect(document.querySelector('.gz5-quick-view')).toBeNull();
    expect(document.querySelector('#content-body').dataset.gz5Initialized).toBeUndefined();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('decorates setting headings while preserving form fields and native handlers', () => {
    mount('engineering-layout gz5-enabled gz5-settings', '<form action="/profile" method="post"><section class="settings-header"><h4>Profile</h4><button type="button" class="js-settings-toggle">Expand</button></section><input id="name" name="user[name]" value="Existing name"></form>');
    expect(document.querySelectorAll('.gz5-section-icon')).toHaveLength(1);
    expect(document.querySelector('input').value).toBe('Existing name');
    expect(document.querySelector('input').name).toBe('user[name]');
    expect(document.querySelector('form').getAttribute('action')).toBe('/profile');
    const onClick = jest.fn();
    document.querySelector('.js-settings-toggle').addEventListener('click', onClick);
    document.querySelector('.js-settings-toggle').click();
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('loads real admin details read-only and retains the original full-page link', async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      url: 'http://localhost/admin/projects/team/model',
      text: () => Promise.resolve('<main id="content-body"><dl><dt>Project ID</dt><dd>42</dd></dl><form action="/delete"><button>Delete</button></form></main>'),
    });
    mount('engineering-layout gz5-enabled gz5-admin', '<table><tr><td><a id="original" href="/admin/projects/team/model">Model</a></td></tr></table>');
    document.querySelector('.gz5-quick-view').click();
    // Flush fetch and response.text() independently of jsdom animation frames.
    // eslint-disable-next-line no-restricted-syntax -- jsdom animation frames do not flush this fetch chain.
    await new Promise(setImmediate);
    expect(global.fetch).toHaveBeenCalledWith(expect.stringContaining('/admin/projects/team/model'), expect.objectContaining({ credentials: 'same-origin', headers: { Accept: 'text/html' } }));
    expect(global.fetch.mock.calls[0][1].method).toBeUndefined();
    expect(document.querySelector('.gz5-drawer-body').textContent).toContain('42');
    expect(document.querySelector('.gz5-drawer-body form')).toBeNull();
    expect(document.querySelector('#original').getAttribute('href')).toBe('/admin/projects/team/model');
    expect(document.querySelector('.gz5-drawer-footer a').getAttribute('href')).toBe('/admin/projects/team/model');
  });
});

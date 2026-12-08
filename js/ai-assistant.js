// Lazy-loaded floating drawer UI for EKIDEN ATLAS AI assistant.
// Loaded on demand via dynamic import() from js/app.js so initial page load is unaffected.
import {askAssistant, resolveEndpoint, resolvePublicContext} from './ai-assistant-core.js';

const E = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[ch]));

function safeHref(href) {
  const s = String(href || '').trim();
  if (!s) return '';
  if (s.startsWith('#') || s.startsWith('/')) return s;
  try {
    const u = new URL(s);
    if (u.protocol === 'https:' && !u.username && !u.password) return u.href;
  } catch {
    return '';
  }
  return '';
}

function isMobileViewport() {
  return typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(max-width: 620px)').matches;
}

export function mountAiAssistant({ fab, t, language, getContext }) {
  const backdrop = document.createElement('div');
  backdrop.id = 'ai-backdrop';
  backdrop.className = 'ai-backdrop';
  backdrop.hidden = true;

  const drawer = document.createElement('section');
  drawer.id = 'ai-drawer';
  drawer.className = 'ai-drawer';
  drawer.setAttribute('role', 'dialog');
  drawer.setAttribute('aria-labelledby', 'ai-drawer-title');
  drawer.hidden = true;

  document.body.append(backdrop, drawer);

  let isOpen = false;
  let busy = false;
  let messages = []; // [{ role: 'user'|'assistant', text?, pack? }]
  let activeContext = null;

  function currentRoute() {
    return typeof getContext === 'function' ? getContext() : null;
  }

  function refreshContext() {
    activeContext = resolvePublicContext(currentRoute());
  }

  function raceTitle(race) {
    return t({ hak: 'introHak', izu: 'introIzu', zen: 'introZen' }[race] || 'introHak');
  }

  function starterQueries() {
    return [
      t('aiStarter1'),
      t('aiStarter2'),
      t('aiStarter3'),
      t('aiStarter4'),
      t('aiStarter5'),
      t('aiStarter6'),
      t('aiStarter7')
    ];
  }

  function renderContextBar() {
    if (!activeContext) return '';
    if (activeContext.kind === 'athlete') {
      const name = activeContext.name;
      const chips = [
        { label: t('aiContextPb'), query: `${name} PB` },
        { label: t('aiContextEkidenRun'), query: `${name} ${t('aiContextEkidenRun')}` },
        { label: t('aiContextRecent'), query: `${name} ${t('aiContextRecent')}` },
        { label: t('aiContextDiary'), query: `${name} ${t('aiContextDiary')}` }
      ];
      return `<div class="ai-context" data-ai-context="athlete">
        <div class="ai-context-label">${E(t('aiContextAthlete', { name }))}</div>
        <div class="ai-chips">${chips.map(c => `<button type="button" class="ai-chip" data-ai-query="${E(c.query)}">${E(c.label)}</button>`).join('')}</div>
      </div>`;
    }
    if (activeContext.kind === 'ekiden') {
      const race = raceTitle(activeContext.race);
      return `<div class="ai-context" data-ai-context="ekiden">
        <div class="ai-context-label">${E(t('aiContextEkiden', { race }))}</div>
        <div class="ai-chips">
          <button type="button" class="ai-chip" data-ai-query="${E(`2026 ${race}`)}">2026 ${E(race)}</button>
          <button type="button" class="ai-chip" data-ai-query="${E(`${race} 2025`)}">2025 ${E(race)}</button>
        </div>
      </div>`;
    }
    return '';
  }

  function renderPack(pack) {
    const modeLabel = pack.mode === 'remote' ? t('aiModeRemote') : t('aiModeLocal');
    const fallbackNotice = pack.fallbackReason === 'rateLimit'
      ? t('aiFallbackRateLimit')
      : pack.fallbackReason === 'unavailable'
        ? t('aiFallbackUnavailable')
        : '';

    const formatLine = line => E(line.replace(/^\s*[-*]\s+/, '• '))
      .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');

    const answerLines = String(pack.answer || '')
      .split('\n')
      .filter(line => line.trim().length > 0)
      .map(line => `<p>${formatLine(line)}</p>`)
      .join('');

    const highlightsHtml = Array.isArray(pack.highlights) && pack.highlights.length
      ? `<dl class="ai-facts">${pack.highlights.slice(0, 6).map(h =>
          `<div><dt>${E(h.label)}</dt><dd>${E(h.value)}</dd></div>`
        ).join('')}</dl>`
      : '';

    const switchesHtml = Array.isArray(pack.switches) && pack.switches.length
      ? `<div class="ai-switches" aria-label="${E(t('aiSwitchHint'))}">
          ${pack.switches.map(sw => `
            <button type="button" class="ai-switch-btn" data-ai-query="${E(sw.query)}">
              <span>${E(sw.label)}</span>${sw.sublabel ? `<small>${E(sw.sublabel)}</small>` : ''}
            </button>
          `).join('')}
        </div>`
      : '';

    const validLinks = (pack.links || [])
      .map(link => ({ ...link, href: safeHref(link.href) }))
      .filter(link => Boolean(link.href));

    const linksHtml = validLinks.length
      ? `<div class="ai-links" aria-label="${E(t('aiLinksHeading'))}">
          ${validLinks.slice(0, 6).map(link => link.external
            ? `<a href="${E(link.href)}" target="_blank" rel="noopener noreferrer">${E(link.label)} ↗</a>`
            : `<a href="${E(link.href)}" data-ai-internal>${E(link.label)}</a>`
          ).join('')}
        </div>`
      : '';

    const scopeHtml = pack.scopeNote ? `<p class="ai-scope">${E(pack.scopeNote)}</p>` : '';
    const fallbackHtml = fallbackNotice ? `<p class="ai-fallback" role="status">${E(fallbackNotice)}</p>` : '';

    return `<article class="ai-msg ai-msg-assistant" data-intent="${E(pack.intent || 'local')}">
      <div class="ai-msg-meta">
        <strong class="ai-msg-title">${E(pack.title || t('aiTitle'))}</strong>
        <span class="ai-badge ${pack.mode === 'remote' ? 'is-remote' : ''}">${E(modeLabel)}</span>
      </div>
      ${fallbackHtml}
      <div class="ai-msg-body">${answerLines}</div>
      ${highlightsHtml}
      ${switchesHtml}
      ${linksHtml}
      ${scopeHtml}
    </article>`;
  }

  function renderWelcome() {
    const starters = starterQueries();
    return `<div class="ai-welcome">
      <h3>${E(t('aiWelcomeTitle'))}</h3>
      <p>${E(t('aiWelcomeBody'))}</p>
      <div class="ai-chips">
        ${starters.map(q => `<button type="button" class="ai-chip" data-ai-query="${E(q)}">${E(q)}</button>`).join('')}
      </div>
    </div>`;
  }

  function renderDrawer() {
    const hasEndpoint = Boolean(resolveEndpoint());
    const modeTag = hasEndpoint ? t('aiModeRemote') : t('aiModeLocal');
    const prevValue = drawer.querySelector('#ai-input')?.value || '';

    drawer.innerHTML = `
      <header class="ai-head">
        <div class="ai-head-main">
          <span class="ai-head-emblem" aria-hidden="true">AI</span>
          <h2 id="ai-drawer-title" class="ai-title">${E(t('aiTitle'))}</h2>
        </div>
        <div class="ai-head-actions">
          <span class="ai-mode-pill">${E(modeTag)}</span>
          ${messages.length ? `<button type="button" class="ai-icon-btn" data-ai-action="clear" aria-label="${E(t('aiClear'))}" title="${E(t('aiClear'))}">↺</button>` : ''}
          <button type="button" class="ai-icon-btn" data-ai-action="close" aria-label="${E(t('aiClose'))}" title="${E(t('aiClose'))}">×</button>
        </div>
      </header>
      ${renderContextBar()}
      <div class="ai-messages" id="ai-messages" role="log" aria-live="polite" aria-relevant="additions">
        ${messages.length ? messages.map(msg => msg.role === 'user'
          ? `<div class="ai-msg ai-msg-user"><p>${E(msg.text)}</p></div>`
          : renderPack(msg.pack)
        ).join('') : renderWelcome()}
        ${busy ? `<div class="ai-msg ai-msg-loading" role="status">${E(t('aiSending'))}</div>` : ''}
      </div>
      <form class="ai-form" id="ai-form" autocomplete="off">
        <label class="visually-hidden" for="ai-input">${E(t('aiPlaceholder'))}</label>
        <input id="ai-input" class="ai-input" type="search" maxlength="300" placeholder="${E(t('aiPlaceholder'))}" ${busy ? 'disabled' : ''}>
        <button class="btn btn-primary btn-sm ai-send" type="submit" ${busy ? 'disabled' : ''}>${E(t('aiSend'))}</button>
      </form>
    `;

    const input = drawer.querySelector('#ai-input');
    if (input && prevValue && !busy) input.value = prevValue;
    const log = drawer.querySelector('#ai-messages');
    if (log) log.scrollTop = log.scrollHeight;
  }

  async function submitQuery(raw) {
    const query = String(raw || '').trim();
    if (!query || busy) return;
    refreshContext();
    const history = messages
      .slice(-4)
      .map(m => m.role === 'user'
        ? { role: 'user', content: m.text }
        : { role: 'assistant', content: m.pack?.answer || '' });

    messages.push({ role: 'user', text: query });
    busy = true;
    renderDrawer();

    try {
      const pack = await askAssistant(query, {
        lang: language(),
        route: currentRoute(),
        context: activeContext,
        history
      });
      messages.push({ role: 'assistant', pack });
    } catch {
      messages.push({
        role: 'assistant',
        pack: {
          mode: 'local',
          intent: 'fallback',
          lang: language(),
          title: t('aiTitle'),
          answer: t('aiLoadFailed'),
          highlights: [],
          switches: [],
          links: [],
          scopeNote: ''
        }
      });
    } finally {
      busy = false;
      renderDrawer();
      const input = drawer.querySelector('#ai-input');
      if (input) {
        input.value = '';
        if (isOpen) input.focus({ preventScroll: true });
      }
    }
  }

  function open() {
    refreshContext();
    isOpen = true;
    drawer.hidden = false;
    backdrop.hidden = false;
    drawer.classList.add('is-open');
    if (fab) fab.setAttribute('aria-expanded', 'true');
    renderDrawer();
    drawer.querySelector('#ai-input')?.focus({ preventScroll: true });
  }

  function close(restoreFocus = true) {
    if (!isOpen) return;
    isOpen = false;
    drawer.classList.remove('is-open');
    drawer.hidden = true;
    backdrop.hidden = true;
    if (fab) {
      fab.setAttribute('aria-expanded', 'false');
      if (restoreFocus) fab.focus({ preventScroll: true });
    }
  }

  function toggle() {
    if (isOpen) close(true);
    else open();
  }

  function sync() {
    refreshContext();
    if (isOpen) renderDrawer();
  }

  backdrop.addEventListener('click', () => close(true));

  drawer.addEventListener('click', event => {
    const actionBtn = event.target.closest('[data-ai-action]');
    if (actionBtn) {
      const action = actionBtn.dataset.aiAction;
      if (action === 'close') close(true);
      if (action === 'clear') {
        messages = [];
        renderDrawer();
        drawer.querySelector('#ai-input')?.focus({ preventScroll: true });
      }
      return;
    }

    const queryBtn = event.target.closest('[data-ai-query]');
    if (queryBtn) {
      submitQuery(queryBtn.dataset.aiQuery);
      return;
    }

    const internalLink = event.target.closest('a[data-ai-internal]');
    if (internalLink && isMobileViewport()) {
      close(false);
    }
  });

  drawer.addEventListener('submit', event => {
    if (event.target?.id !== 'ai-form') return;
    event.preventDefault();
    const input = drawer.querySelector('#ai-input');
    submitQuery(input?.value || '');
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && isOpen) {
      event.preventDefault();
      close(true);
    }
  });

  return { open, close, toggle, sync, submitQuery, isOpen: () => isOpen };
}

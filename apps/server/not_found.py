"""Designed HTML 404 for unknown document routes. API errors stay JSON."""

NOT_FOUND_HTML = """<!doctype html>
<html lang="en" data-document="not-found">
<head>
  <meta charset="utf-8">
  <title>Page not found · Vivek Panchagnula</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <meta name="description" content="This address is not a page on this site.">
  <link rel="icon" type="image/svg+xml" sizes="any" href="/favicon.svg?v=2">
  <link rel="preload" href="/fonts/source-sans-3-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/fonts/source-serif-4-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
  <script>
    (function () {
      var choice = null;
      try {
        choice = localStorage.getItem('suite-theme')
          || localStorage.getItem('ft-theme')
          || localStorage.getItem('vw-theme');
      } catch (e) {}
      var t = choice;
      if (choice !== 'light' && choice !== 'dark') {
        choice = 'system';
        t = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      }
      document.documentElement.setAttribute('data-theme', t);
      document.documentElement.setAttribute('data-theme-choice', choice);
      document.documentElement.style.colorScheme = t;
    })();
  </script>
  <style>
    @font-face {
      font-family: "Source Sans 3";
      src: url("/fonts/source-sans-3-latin-wght-normal.woff2") format("woff2");
      font-weight: 400 700;
      font-style: normal;
      font-display: swap;
    }
    @font-face {
      font-family: "Source Serif 4";
      src: url("/fonts/source-serif-4-latin-wght-normal.woff2") format("woff2");
      font-weight: 400 700;
      font-style: normal;
      font-display: swap;
    }
    :root, [data-theme="light"] {
      color-scheme: light;
      --ground: #f6f5ee;
      --work: #fffef8;
      --selection: #e2ebee;
      --ink: #182935;
      --ink-secondary: #50616a;
      --rule: #d3d9d7;
      --edge: #737f85;
      --action: #174bb3;
      --action-hover: #123e96;
      --mark: #a34221;
      --on-action: #f6f5ee;
    }
    [data-theme="dark"] {
      color-scheme: dark;
      --ground: #10191f;
      --work: #19262d;
      --selection: #203746;
      --ink: #eef2e9;
      --ink-secondary: #afc0c5;
      --rule: #34454d;
      --edge: #84979f;
      --action: #9bc1ff;
      --action-hover: #c2d8ff;
      --mark: #ff9b71;
      --on-action: #10191f;
    }
    * { box-sizing: border-box; }
    html, body { margin: 0; min-height: 100%; }
    body {
      background: var(--ground);
      color: var(--ink);
      font-family: "Source Sans 3", ui-sans-serif, system-ui, sans-serif;
      font-size: 1rem;
      line-height: 1.5;
    }
    a { color: var(--action); }
    a:hover { color: var(--action-hover); }
    :focus-visible {
      outline: 2px solid var(--action);
      outline-offset: 2px;
    }
    .skip-link {
      position: absolute;
      left: 12px;
      top: 12px;
      z-index: 2;
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      padding: 8px 12px;
      background: var(--ink);
      color: var(--ground);
      text-decoration: none;
      transform: translateY(-200%);
    }
    .skip-link:focus { transform: none; }
    header.site-header {
      display: flex;
      align-items: center;
      min-height: 56px;
      padding: 0 max(16px, env(safe-area-inset-right)) 0 max(16px, env(safe-area-inset-left));
      background: var(--work);
      border-bottom: 1px solid var(--rule);
    }
    nav {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 16px;
      width: 100%;
      max-width: 1440px;
      margin: 0 auto;
    }
    .tabs {
      display: flex;
      flex: 1;
      flex-wrap: wrap;
      justify-content: center;
      gap: 4px;
    }
    .logo {
      display: inline-flex;
      align-items: center;
      min-width: 44px;
      min-height: 44px;
      color: var(--ink);
      font-family: "Source Serif 4", Palatino, Georgia, serif;
      font-size: 1.1875rem;
      font-weight: 600;
      letter-spacing: -0.02em;
      text-decoration: none;
    }
    nav a:not(.logo) {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 44px;
      min-height: 44px;
      padding: 0 12px;
      color: var(--ink-secondary);
      font-size: 0.875rem;
      font-weight: 600;
      text-decoration: none;
    }
    nav a:not(.logo):hover { color: var(--ink); background: var(--selection); }
    .theme {
      display: flex;
      align-items: stretch;
      height: 36px;
      margin-left: auto;
      border: 1px solid var(--edge);
      border-radius: 3px;
      overflow: hidden;
    }
    .theme button {
      min-width: 44px;
      min-height: 36px;
      padding: 0 10px;
      border: 0;
      background: transparent;
      color: var(--ink-secondary);
      font: inherit;
      font-size: 0.8125rem;
      font-weight: 600;
      cursor: pointer;
    }
    .theme button[aria-pressed="true"] {
      background: var(--selection);
      color: var(--ink);
    }
    main {
      max-width: 46rem;
      margin: 0 auto;
      padding: 32px 16px 64px;
    }
    .intro {
      display: block;
      min-height: 0;
      padding: 0 0 32px;
      background: transparent;
      border-bottom: 1px solid var(--rule);
    }
    .kicker {
      margin: 0 0 8px;
      color: var(--ink-secondary);
      font-size: 0.8125rem;
      font-weight: 500;
      letter-spacing: 0.04em;
    }
    h1 {
      margin: 0 0 16px;
      font-family: "Source Sans 3", ui-sans-serif, system-ui, sans-serif;
      font-size: 1.625rem;
      font-weight: 650;
      line-height: 2rem;
      letter-spacing: -0.02em;
    }
    .cut {
      display: block;
      width: 72px;
      height: 16px;
      margin: 0;
      color: var(--ink);
    }
    .cut rect { fill: var(--mark); }
    .panel {
      margin-top: 32px;
      padding: 0;
      border: 0;
      background: transparent;
    }
    p { margin: 0 0 32px; max-width: 66ch; color: var(--ink-secondary); }
    .panel p { margin-bottom: 24px; }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; }
    .actions a, .actions button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 44px;
      min-height: 44px;
      padding: 0 16px;
      border-radius: 3px;
      font: inherit;
      font-weight: 600;
      text-decoration: none;
      cursor: pointer;
    }
    .actions button {
      border: 1px solid var(--action);
      background: var(--action);
      color: var(--on-action);
    }
    .actions button:hover { background: var(--action-hover); color: var(--on-action); }
    .home, .secondary {
      border: 1px solid var(--edge);
      background: var(--work);
      color: var(--ink);
    }
    .home:hover, .secondary:hover { background: var(--selection); color: var(--ink); }
    @media (min-width: 1100px) {
      header.site-header { padding-left: 40px; padding-right: 40px; }
      main { padding-left: 40px; padding-right: 40px; }
    }
    @media (max-width: 759px) {
      header.site-header { min-height: 52px; padding-top: 8px; padding-bottom: 8px; }
      nav { gap: 8px 12px; }
      .tabs {
        order: 1;
        flex-basis: 100%;
        justify-content: space-around;
        gap: 0;
      }
      .tabs a { padding: 0 4px; font-size: clamp(0.78rem, 3.6vw, 0.875rem); }
      .theme { height: 44px; margin-left: auto; }
      .theme button { min-height: 44px; }
      main { padding-top: 24px; }
    }
    @media (max-width: 320px) {
      header.site-header, main { padding-left: 12px; padding-right: 12px; }
    }
    @media (prefers-reduced-motion: reduce) {
      * { transition: none !important; animation: none !important; }
    }
  </style>
</head>
<body>
  <a class="skip-link" href="#content">Skip to main content</a>
  <header class="site-header">
    <nav aria-label="Primary navigation">
      <a class="logo" href="/">Vivek</a>
      <div class="tabs">
        <a href="/home">Home</a>
        <a href="/work">Work</a>
        <a href="/about">About</a>
        <a href="/hub">Workspace</a>
        <a href="/secrets">Demo</a>
      </div>
      <div class="theme" id="not-found-theme" role="group" aria-label="Color mode">
        <button type="button" data-choice="system" aria-pressed="true" aria-label="Use the system color theme">System</button>
        <button type="button" data-choice="light" aria-pressed="false" aria-label="Use light theme">Light</button>
        <button type="button" data-choice="dark" aria-pressed="false" aria-label="Use dark theme">Dark</button>
      </div>
    </nav>
  </header>
  <main id="content">
    <header class="intro">
      <p class="kicker">404</p>
      <h1>This page is not here</h1>
      <svg class="cut" viewBox="0 0 72 16" aria-hidden="true">
        <path d="M0 4h26l5 5 5-5h36" fill="none" stroke="currentColor" stroke-width="1"></path>
        <rect x="29" y="12" width="2" height="2"></rect>
      </svg>
    </header>
    <div class="panel">
      <p>The address does not match a public page or a workspace document. Use Back, Home, or Workspace to continue.</p>
      <div class="actions">
        <button type="button" id="not-found-back">Back</button>
        <a class="home secondary" href="/home">Home</a>
        <a class="secondary" href="/hub">Workspace</a>
      </div>
    </div>
  </main>
  <script>
    (function () {
      var back = document.getElementById('not-found-back');
      if (!back) return;
      back.addEventListener('click', function () {
        if (window.history.length > 1) window.history.back();
        else window.location.assign('/home');
      });
      var theme = document.getElementById('not-found-theme');
      if (!theme) return;
      function applyTheme(choice, persist) {
        var resolved = choice;
        if (choice !== 'light' && choice !== 'dark') {
          choice = 'system';
          resolved = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        }
        document.documentElement.setAttribute('data-theme', resolved);
        document.documentElement.setAttribute('data-theme-choice', choice);
        document.documentElement.style.colorScheme = resolved;
        if (persist) {
          try { localStorage.setItem('suite-theme', choice); } catch (e) {}
        }
        var buttons = theme.querySelectorAll('button');
        for (var i = 0; i < buttons.length; i++) {
          buttons[i].setAttribute('aria-pressed', buttons[i].getAttribute('data-choice') === choice ? 'true' : 'false');
        }
      }
      theme.addEventListener('click', function (event) {
        var button = event.target.closest('button');
        if (!button || !theme.contains(button)) return;
        applyTheme(button.getAttribute('data-choice'), true);
      });
      applyTheme(document.documentElement.getAttribute('data-theme-choice') || 'system', false);
    })();
  </script>
</body>
</html>
"""

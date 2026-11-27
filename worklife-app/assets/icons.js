/* 内联 SVG 图标：全部使用 currentColor，尺寸由外部控制 */
window.App = window.App || {};

App.icons = (function () {
  const svg = (path, extra) =>
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
    'stroke-linecap="round" stroke-linejoin="round" ' + (extra || '') + '>' + path + '</svg>';

  return {
    home: svg('<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V20h13V9.5"/>'),
    plan: svg('<rect x="3.5" y="4.5" width="17" height="16" rx="2"/><path d="M8 3v3M16 3v3M3.5 9h17"/><path d="m8.5 14.5 1.8 1.8 3.4-3.6"/>'),
    media: svg('<rect x="3" y="4.5" width="18" height="13" rx="2"/><path d="m10 8.5 5 3-5 3z"/><path d="M8 21h8"/>'),
    dev: svg('<path d="m9 8-4 4 4 4"/><path d="m15 8 4 4-4 4"/>'),
    consult: svg('<circle cx="9" cy="8" r="3.2"/><path d="M3.5 20c0-3 2.5-5 5.5-5s5.5 2 5.5 5"/><path d="M16.5 8h4M18.5 6v4"/>'),
    fitness: svg('<path d="M6.5 8.5v7M17.5 8.5v7M4 10.5v3M20 10.5v3M6.5 12h11"/>'),
    food: svg('<path d="M7 3v8M4.5 3v4a2.5 2.5 0 0 0 5 0V3"/><path d="M7 11v10"/><path d="M17 3c-1.7 1-2.5 3-2.5 5.5S15.3 13 17 13h.5V3z"/><path d="M17.5 13v8"/>'),
    play: svg('<rect x="2.5" y="7" width="19" height="10" rx="4.5"/><path d="M7 10v4M5 12h4"/><circle cx="16" cy="11" r="1"/><circle cx="18.5" cy="13.5" r="1"/>'),
    settings: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.2 5.2l2.1 2.1M16.7 16.7l2.1 2.1M18.8 5.2l-2.1 2.1M7.3 16.7l-2.1 2.1"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    check: svg('<path d="m5 12.5 4.5 4.5L19 7"/>'),
    trash: svg('<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l.9 12.5h9.2L17.5 7"/><path d="M10.5 10.5v6M13.5 10.5v6"/>'),
    edit: svg('<path d="M4 20h4l10-10-4-4L4 16z"/><path d="m14.5 5.5 4 4"/>'),
    close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
    arrowRight: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
    calendar: svg('<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M8 3v3M16 3v3M3.5 9.5h17"/>'),
    list: svg('<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>'),
    chart: svg('<path d="M4 20V9M10 20V4M16 20v-7M22 20H2"/>'),
    upload: svg('<path d="M12 16V4M8 8l4-4 4 4"/><path d="M4 16v3.5h16V16"/>'),
    download: svg('<path d="M12 4v12M8 12l4 4 4-4"/><path d="M4 16v3.5h16V16"/>'),
    flag: svg('<path d="M6 21V3"/><path d="M6 4h11l-2 3.5L17 11H6"/>'),
    clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    note: svg('<path d="M5 3.5h9l5 5V20H5z"/><path d="M14 3.5V9h5M8.5 13h7M8.5 16.5h4"/>'),
    search: svg('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>'),
    memo: svg('<path d="M4 4.5h16v11l-4.5 4.5H4z"/><path d="M15.5 20v-4.5H20"/><path d="M8 9h8M8 12.5h5"/>'),
    folder: svg('<path d="M3.5 6.5h6l2 2.5h9v9.5h-17z"/>'),
    user: svg('<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c0-3.5 3-6 7-6s7 2.5 7 6"/>'),
    warn: svg('<path d="M12 4 2.5 20h19z"/><path d="M12 10v4.5M12 17.2v.3"/>'),
    chevronDown: svg('<path d="m6 9.5 6 6 6-6"/>'),
    restore: svg('<path d="M4 12a8 8 0 1 1 2.5 5.8"/><path d="M4 7v5h5"/>'),
    dot: svg('<circle cx="12" cy="12" r="3.5" fill="currentColor" stroke="none"/>')
  };
})();
// AppleScript that raises the tab whose URL starts with a prefix (spike-tab-reuse, attempt "osascript").
// Only built as a string here; carrel-spike.mjs runs it with `osascript -e` or prints it (--print-script).
// Running it needs macOS Automation permission for the terminal (a TCC prompt on first use).

export const APPS = { chrome: 'Google Chrome', safari: 'Safari', arc: 'Arc' };

const quote = (s) => '"' + String(s).replaceAll('\\', '\\\\').replaceAll('"', '\\"') + '"';

// Reads a tab's URL as text; a tab without one (missing value) yields "".
const readUrl = (tab) => [
  '\t\t\tset u to ""',
  '\t\t\ttry',
  `\t\t\t\tset u to (URL of ${tab}) as text`,
  '\t\t\tend try',
];

function chrome(prefix) {
  return [
    `set prefix to ${quote(prefix)}`,
    'tell application "Google Chrome"',
    '\trepeat with w in windows',
    '\t\tset i to 0',
    '\t\trepeat with t in tabs of w',
    '\t\t\tset i to i + 1',
    ...readUrl('t'),
    '\t\t\tif u starts with prefix then',
    '\t\t\t\tset active tab index of w to i',
    '\t\t\t\tset index of w to 1',
    '\t\t\t\tactivate',
    '\t\t\t\treturn "raised: Google Chrome tab " & i',
    '\t\t\tend if',
    '\t\tend repeat',
    '\tend repeat',
    'end tell',
    'return "not found: no Google Chrome tab starts with " & prefix',
  ];
}

function safari(prefix) {
  return [
    `set prefix to ${quote(prefix)}`,
    'tell application "Safari"',
    '\trepeat with w in windows',
    '\t\trepeat with t in tabs of w',
    ...readUrl('t'),
    '\t\t\tif u starts with prefix then',
    '\t\t\t\tset current tab of w to t',
    '\t\t\t\tset index of w to 1',
    '\t\t\t\tactivate',
    '\t\t\t\treturn "raised: Safari tab"',
    '\t\t\tend if',
    '\t\tend repeat',
    '\tend repeat',
    'end tell',
    'return "not found: no Safari tab starts with " & prefix',
  ];
}

// Arc keeps tabs in spaces; a tab in another space needs the space focused first.
function arc(prefix) {
  return [
    `set prefix to ${quote(prefix)}`,
    'tell application "Arc"',
    '\trepeat with w in windows',
    '\t\trepeat with s in spaces of w',
    '\t\trepeat with t in tabs of s',
    ...readUrl('t'),
    '\t\t\tif u starts with prefix then',
    '\t\t\t\ttry',
    '\t\t\t\t\ttell s to focus',
    '\t\t\t\tend try',
    '\t\t\t\ttell t to select',
    '\t\t\t\tactivate',
    '\t\t\t\treturn "raised: Arc tab"',
    '\t\t\tend if',
    '\t\tend repeat',
    '\t\tend repeat',
    '\tend repeat',
    'end tell',
    'return "not found: no Arc tab starts with " & prefix',
  ];
}

const BUILDERS = { chrome, safari, arc };

export function raiseScript(browser, urlPrefix) {
  const build = BUILDERS[browser];
  if (!build) throw new Error(`unknown browser "${browser}" (chrome, safari, arc)`);
  return build(urlPrefix).join('\n');
}

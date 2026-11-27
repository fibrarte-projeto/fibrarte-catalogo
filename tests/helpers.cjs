const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const path = require('node:path');
// No real Firebase SDK is loaded. Unexpected imports fail closed.
function load(file, mocks, globals = {}) {
  const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8')
    .replaceAll('import.meta.env', '__env');
  const code = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true
  }}).outputText;
  const exports = {};
  vm.runInNewContext(code, {
    exports, __env: {}, console, Error, URL, URLSearchParams, TextEncoder, Uint8Array, crypto: require('node:crypto').webcrypto,
    require(name) { if (name in mocks) return mocks[name]; throw Error('Unexpected import: ' + name); },
    ...globals
  }, { filename: file });
  return exports;
}
function hooks() {
  let cursor = 0;
  const slots = [], pending = [];
  const react = {
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial;
      return [slots[index], value => { slots[index] = typeof value === 'function' ? value(slots[index]) : value; }];
    },
    useRef(initial) { const index = cursor++; return slots[index] ||= { current: initial }; },
    useEffect(effect, deps) {
      const index = cursor++;
      const previous = slots[index];
      if (!previous || deps.some((v, i) => v !== previous.deps[i])) {
        if (previous?.cleanup) previous.cleanup();
        const slot = { deps }; slots[index] = slot;
        pending.push(() => { slot.cleanup = effect(); });
      }
    }
  };
  return { react, render(component, props) { cursor = 0; const tree = component(props); while (pending.length) pending.shift()(); return tree; },
    unmount() { for (const slot of slots) slot?.cleanup?.(); } };
}
const jsx = { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
function nodes(tree) {
  if (!tree || typeof tree !== 'object') return [];
  return [tree, ...[tree.props?.children].flat(Infinity).flatMap(nodes)];
}
function text(tree) { return JSON.stringify(tree, (_key, value) => typeof value === 'function' ? value.name : value); }

function fakeBrowser(initial = '/') {
  const stack = [initial]; let index = 0;
  const handlers = new Map();
  const location = {pathname: '', search: ''};
  const update = () => { const url = new URL(stack[index], 'http://test.invalid'); location.pathname = url.pathname; location.search = url.search; };
  const move = amount => { const next = index + amount; if (next >= 0 && next < stack.length) { index = next; update(); handlers.get('popstate')?.forEach(fn => fn()); } };
  const browser = {location, addEventListener: (name, callback) => {
    if (!handlers.has(name)) handlers.set(name, new Set()); handlers.get(name).add(callback);
  }, removeEventListener: (name, callback) => handlers.get(name)?.delete(callback),
    history: {pushState: (_state, _title, url) => {stack.splice(index + 1); stack.push(url); index++; update();},
      replaceState: (_state, _title, url) => {stack[index] = url; update();}, back: () => move(-1), forward: () => move(1)}};
  update(); return browser;
}
module.exports = {load, hooks, jsx, nodes, text, fakeBrowser};

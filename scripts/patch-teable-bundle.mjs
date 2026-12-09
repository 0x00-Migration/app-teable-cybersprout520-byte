import { promises as fs } from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] ?? '.');
const file = path.join(root, 'enterprise', 'backend-ee', 'dist', 'index.js');
let source = await fs.readFile(file, 'utf8');

source = source.replace(
  'var _sentry_nestjs__rspack_import_1 = __webpack_require__(5);',
  'var _sentry_nestjs__rspack_import_1 = {};',
);

const marker = source.indexOf('\n9(__unused_rspack_module');
const start = marker < 0 ? -1 : marker + 1;
const nextMatch = source.slice(start + 1).match(/\n\d+\(__unused_rspack_module/);
if (start < 0 || !nextMatch) throw new Error('Unable to locate Teable tracing module');
const next = start + 1 + nextMatch.index;
const stub = `9(__unused_rspack_module, __webpack_exports__, __webpack_require__) {
"use strict";
__webpack_require__.r(__webpack_exports__);
__webpack_require__.d(__webpack_exports__, {
  "default": () => (__rspack_default_export)
});
const __rspack_default_export = {
  start() {},
  shutdown() { return Promise.resolve(); }
};
},
`;
source = source.slice(0, start) + stub + source.slice(next + 1);
await fs.writeFile(file, source);

import vm from 'node:vm';
import { bridgeScript } from '../src/bridge.js';

const calls = [];
const context = {
  console,
  crypto: globalThis.crypto,
  TextDecoder,
  TextEncoder,
  URL,
  URLSearchParams,
  Date,
  Math,
  JSON,
  Object,
  Array,
  String,
  Number,
  Boolean,
  setTimeout,
  clearTimeout,
  location: { pathname: '/space', href: '' },
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  window: { next: { router: { push: () => {} } } },
  fetch: async (url, init = {}) => {
    const method = init.method || 'GET';
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ url, method, body });
    if (url === '/api/base/access/all') return Response.json([{ id: 'base1', name: 'Base' }]);
    if (url === '/api/base/base1/table' && method === 'GET') return Response.json([{ id: 'table1', name: 'People', baseId: 'base1', fields: [] }]);
    if (url === '/api/base/base1/table/' && method === 'POST') return Response.json({ id: 'table1', name: body.name, fields: body.fields });
    if (url === '/api/table/table1/field' && method === 'GET') return Response.json([{ id: 'f1', name: 'Name', type: 'singleLineText' }, { id: 'f2', name: 'Age', type: 'number' }]);
    if (url === '/api/table/table1/record' && method === 'POST') return Response.json({ records: body.records.map((record, index) => ({ id: 'r' + index, fields: record.fields })) });
    if (url.startsWith('/api/table/table1/record?')) return Response.json({ records: [{ id: 'r1', fields: { Name: 'Alice', Age: 25 } }] });
    if (url === '/api/table/table1/field' && method === 'POST') return Response.json({ id: 'f3', name: body.name, type: body.type });
    if (url === '/api/table/table1/field/f1/convert' && method === 'PUT') return Response.json({ id: 'f1', name: body.name, type: body.type, options: { choices: [{ id: 'c1', name: 'Alice' }] } });
    if (url === '/api/table/table1/view' && method === 'GET') return Response.json([{ id: 'v1', name: 'Grid', type: 'grid' }]);
    if (url === '/api/table/table1/view' && method === 'POST') return Response.json({ id: 'v2', name: body.name, type: body.type });
    return Response.json({ error: 'not found' }, { status: 404 });
  },
};
vm.createContext(context);
vm.runInContext(bridgeScript, context);
await new Promise((resolve) => setTimeout(resolve, 20));
const created = await context.window.__teableDopame.handlers.create_table({ name: 'People', fields: [{ name: 'Name', type: 'text' }, { name: 'Age', type: 'number' }], records: [{ Name: 'Alice', Age: 25 }] });
const found = await context.window.__teableDopame.handlers.find_records({ table: 'People' });
const imported = await context.window.__teableDopame.handlers.import_csv({ csv: 'Name,Age\nBob,30\nCarol,35', name: 'Imported' });
const kanban = await context.window.__teableDopame.handlers.add_kanban({ table: 'People', groupBy: 'Name' });
console.log(JSON.stringify({ created, found, imported, kanban }));

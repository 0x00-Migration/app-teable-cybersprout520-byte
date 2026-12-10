export const bridgeScript = String.raw`
(() => {
  const dyn = (specifier) => new Function('s', 'return import(s)')(specifier);
  const nextKey = 'teable.acde.next-window';
  let actions;
  let open;
  let self;
  const fail = (code, message) => Object.assign(new Error(message), { code });
  const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
  const names = (list) => list.map((item) => item.name).join(', ') || 'none';

  function fit(value) {
    if (JSON.stringify(value).length <= 48000) return value;
    if (Array.isArray(value.records)) {
      const all = value.records.length;
      while (value.records.length > 1 && JSON.stringify(value).length > 48000) value.records.length = Math.ceil(value.records.length / 2);
      return { ...value, truncated: true, returned: value.records.length, total: all };
    }
    if (Array.isArray(value.bases)) return { bases: value.bases.map((base) => ({ name: base.name, tables: base.tables.map((table) => table.name) })), truncated: true };
    return { truncated: true, value: String(value).slice(0, 12000) };
  }

  async function api(method, path, body, type) {
    const response = await fetch('/api' + path, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? {} : { 'content-type': type || 'application/json' },
      body: body === undefined ? undefined : type && type !== 'application/json' ? body : JSON.stringify(body),
    });
    const text = await response.text();
    if (response.status === 401) throw fail('not_signed_in', 'Sign in to Teable first.');
    if (!response.ok) {
      let message = text.slice(0, 500);
      try { message = JSON.parse(text).message || message; } catch {}
      throw fail('teable_' + response.status, String(message));
    }
    return text ? JSON.parse(text) : undefined;
  }

  async function baseOf(name) {
    const bases = await api('GET', '/base/access/all');
    if (name) {
      const found = bases.find((base) => same(base.name, name) || base.id === name);
      if (!found) throw fail('no_such_base', 'No base named "' + name + '". Bases: ' + names(bases));
      return found;
    }
    const current = location.pathname.match(/^\/base\/([^/]+)/)?.[1];
    const active = bases.find((base) => base.id === current);
    if (active) return active;
    if (bases.length === 1) return bases[0];
    if (bases.length > 1) throw fail('which_base', 'Several bases exist. Open one or pass its name. Bases: ' + names(bases));
    const spaces = await api('GET', '/space');
    const space = spaces[0] || await api('POST', '/space', { name: 'My space' });
    return api('POST', '/base', { spaceId: space.id, name: 'My base' });
  }

  async function tableOf(name, baseName) {
    if (!name) throw fail('which_table', 'A table name is required.');
    const all = await api('GET', '/base/access/all');
    const current = location.pathname.match(/^\/base\/([^/]+)/)?.[1];
    const bases = baseName ? [await baseOf(baseName)] : [...all].sort((a, b) => Number(b.id === current) - Number(a.id === current));
    const seen = [];
    for (const base of bases) {
      const tables = await api('GET', '/base/' + base.id + '/table');
      const found = tables.find((table) => same(table.name, name) || table.id === name);
      if (found) return { ...found, baseId: base.id };
      seen.push(...tables);
    }
    throw fail('no_such_table', 'No table named "' + name + '". Tables: ' + names(seen));
  }

  const fieldsOf = (table) => api('GET', '/table/' + table.id + '/field');
  function fieldIn(fields, name) {
    const found = fields.find((field) => same(field.name, name) || field.id === name);
    if (!found) throw fail('no_such_field', 'No field named "' + name + '". Fields: ' + names(fields));
    return found;
  }

  function fieldDefinition(field) {
    if (!field.name) throw fail('bad_field', 'Every field needs a name.');
    const type = field.type || 'text';
    if (type === 'text') return { name: field.name, type: 'singleLineText' };
    if (type === 'longText') return { name: field.name, type: 'longText' };
    if (type === 'number') return { name: field.name, type: 'number' };
    if (type === 'checkbox') return { name: field.name, type: 'checkbox' };
    if (type === 'date') return { name: field.name, type: 'date', options: { formatting: { date: 'YYYY-MM-DD', time: 'None', timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' } } };
    if (type === 'select') return { name: field.name, type: 'singleSelect', options: { choices: (field.choices || []).map((choice) => ({ name: String(choice) })) } };
    throw fail('bad_field', 'Unsupported field type: ' + type);
  }

  function show(table, viewId) {
    const url = '/base/' + table.baseId + '/table/' + table.id + (viewId ? '/' + viewId : '');
    try { window.next.router.push(url); } catch { location.href = url; }
    return url;
  }

  const plain = (records) => records.map((record) => ({ id: record.id, ...record.fields }));
  const filterOf = (fields, where) => JSON.stringify({
    conjunction: 'and',
    filterSet: where.map((item) => ({ fieldId: fieldIn(fields, item.field).id, operator: item.operator || 'is', value: item.value ?? null })),
  });

  function parseCsv(text) {
    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;
    text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (quoted) {
        if (char === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (char === '"') quoted = false;
        else cell += char;
      } else if (char === '"' && cell === '') quoted = true;
      else if (char === ',') { row.push(cell); cell = ''; }
      else if (char === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += char;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((items) => items.some((item) => item !== ''));
  }

  async function importCsv(csv, name, baseName) {
    const rows = parseCsv(csv);
    if (rows.length < 2) throw fail('no_csv', 'CSV needs a header row and at least one data row.');
    const headers = rows[0].map((item, index) => item.trim() || 'Column ' + (index + 1));
    const home = await baseOf(baseName);
    const table = await api('POST', '/base/' + home.id + '/table/', {
      name: name || 'Imported CSV',
      fields: headers.map((header) => ({ name: header, type: 'singleLineText' })),
      records: [],
    });
    const records = rows.slice(1).map((items) => ({ fields: Object.fromEntries(headers.map((header, index) => [header, items[index] ?? ''])) }));
    for (let i = 0; i < records.length; i += 100) {
      await api('POST', '/table/' + table.id + '/record', { fieldKeyType: 'name', typecast: true, records: records.slice(i, i + 100) });
    }
    return { home, table, rows: records.length };
  }

  async function enter(path, args) {
    const response = await fetch('/api/auth/' + path, {
      method: 'POST', credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: args.email, password: args.password }),
    });
    const text = await response.text();
    if (!response.ok) {
      let message = text.slice(0, 300);
      try { message = JSON.parse(text).message || message; } catch {}
      throw fail(path === 'signup' ? 'cannot_sign_up' : 'cannot_sign_in', String(message));
    }
    const user = JSON.parse(text);
    setTimeout(() => { location.href = '/space'; }, 300);
    return { signedIn: user.email, name: user.name, admin: !!user.isAdmin };
  }

  const handlers = {
    async list_tables({ base }) {
      const bases = base ? [await baseOf(base)] : await api('GET', '/base/access/all');
      return {
        bases: await Promise.all(bases.map(async (item) => ({
          name: item.name,
          tables: await Promise.all((await api('GET', '/base/' + item.id + '/table')).map(async (table) => ({
            name: table.name,
            fields: (await fieldsOf(table)).map((field) => ({ name: field.name, type: field.type })),
            views: (await api('GET', '/table/' + table.id + '/view')).map((view) => ({ name: view.name, type: view.type })),
          }))),
        }))),
      };
    },

    async create_table({ name, fields, records, base }) {
      const home = await baseOf(base);
      const table = await api('POST', '/base/' + home.id + '/table/', {
        name,
        fields: (fields && fields.length ? fields : [{ name: 'Name', type: 'text' }]).map(fieldDefinition),
        records: [],
      });
      let added = 0;
      if (records && records.length) {
        added = (await api('POST', '/table/' + table.id + '/record', {
          fieldKeyType: 'name', typecast: true, records: records.map((values) => ({ fields: values })),
        })).records.length;
      }
      return { table: table.name, base: home.name, fields: table.fields.map((field) => field.name), records: added, shown: show({ ...table, baseId: home.id }) };
    },

    async add_records({ table, records, base }) {
      if (!records || !records.length) throw fail('no_records', 'At least one record is required.');
      const target = await tableOf(table, base);
      const fields = await fieldsOf(target);
      for (const record of records) for (const key of Object.keys(record)) fieldIn(fields, key);
      const made = await api('POST', '/table/' + target.id + '/record', {
        fieldKeyType: 'name', typecast: true,
        records: records.map((record) => ({ fields: Object.fromEntries(Object.entries(record).map(([key, value]) => [fieldIn(fields, key).name, value])) })),
      });
      return { table: target.name, added: made.records.length, records: plain(made.records) };
    },

    async update_records({ table, where, set, base }) {
      if (!where || !where.length) throw fail('bad_arguments', 'At least one where condition is required.');
      if (!set || !Object.keys(set).length) throw fail('bad_arguments', 'At least one field in set is required.');
      const target = await tableOf(table, base);
      const fields = await fieldsOf(target);
      const values = Object.fromEntries(Object.entries(set).map(([key, value]) => [fieldIn(fields, key).name, value]));
      const query = new URLSearchParams({ fieldKeyType: 'name', take: '101', filter: filterOf(fields, where) });
      const found = (await api('GET', '/table/' + target.id + '/record?' + query)).records;
      if (found.length > 100) throw fail('too_many', 'More than 100 records match; narrow where.');
      for (const record of found) await api('PATCH', '/table/' + target.id + '/record/' + record.id, { fieldKeyType: 'name', typecast: true, record: { fields: values } });
      return { table: target.name, updated: found.length };
    },

    async find_records({ table, where, sortBy, descending, limit, base }) {
      const target = await tableOf(table, base);
      const fields = await fieldsOf(target);
      const query = new URLSearchParams({ fieldKeyType: 'name', take: String(Math.min(Math.max(Number(limit) || 100, 1), 1000)) });
      if (where && where.length) query.set('filter', filterOf(fields, where));
      if (sortBy) query.set('orderBy', JSON.stringify([{ fieldId: fieldIn(fields, sortBy).id, order: descending ? 'desc' : 'asc' }]));
      const found = (await api('GET', '/table/' + target.id + '/record?' + query)).records;
      return { table: target.name, count: found.length, records: plain(found) };
    },

    async add_formula({ table, name, expression, base }) {
      const target = await tableOf(table, base);
      const fields = await fieldsOf(target);
      const byId = expression.replace(/\{([^{}]+)\}/g, (_, key) => '{' + fieldIn(fields, key).id + '}');
      const field = await api('POST', '/table/' + target.id + '/field', { type: 'formula', name, options: { expression: byId } });
      return { table: target.name, field: field.name };
    },

    async link_tables({ table, to, name, many, base }) {
      const from = await tableOf(table, base);
      const other = await tableOf(to, base);
      const field = await api('POST', '/table/' + from.id + '/field', {
        type: 'link', name: name || other.name,
        options: { relationship: many ? 'manyMany' : 'manyOne', foreignTableId: other.id },
      });
      return { table: from.name, field: field.name, to: other.name };
    },

    async add_rollup({ table, name, link, field, function: fn, base }) {
      const target = await tableOf(table, base);
      const linkField = fieldIn(await fieldsOf(target), link);
      if (linkField.type !== 'link') throw fail('not_a_link', linkField.name + ' is not a link field.');
      const foreign = { id: linkField.options.foreignTableId };
      const looked = fieldIn(await fieldsOf(foreign), field);
      const func = fn || 'sum';
      const made = await api('POST', '/table/' + target.id + '/field', {
        type: 'rollup', name: name || func + ' of ' + looked.name,
        options: { expression: func + '({values})' },
        lookupOptions: { foreignTableId: foreign.id, linkFieldId: linkField.id, lookupFieldId: looked.id },
      });
      return { table: target.name, field: made.name };
    },

    async import_csv({ csv, name, base }) {
      const result = await importCsv(csv, name, base);
      return { table: result.table.name, base: result.home.name, rows: result.rows, shown: show({ ...result.table, baseId: result.home.id }) };
    },

    async add_kanban({ table, groupBy, name, base }) {
      const target = await tableOf(table, base);
      let field = fieldIn(await fieldsOf(target), groupBy);
      if (field.type !== 'singleSelect') {
        if (field.type !== 'singleLineText') throw fail('cannot_group', field.name + ' must be a select or text field.');
        field = await api('PUT', '/table/' + target.id + '/field/' + field.id + '/convert', { type: 'singleSelect', name: field.name });
      }
      const view = await api('POST', '/table/' + target.id + '/view', { type: 'kanban', name: name || 'By ' + field.name, options: { stackFieldId: field.id } });
      return { table: target.name, view: view.name, shown: show(target, view.id) };
    },

    async open_window({ table, view, base }) {
      let url = /^\/base\//.test(location.pathname) ? location.pathname : '/space';
      if (table) {
        const target = await tableOf(table, base);
        const views = view ? await api('GET', '/table/' + target.id + '/view') : [];
        const shown = view ? views.find((item) => same(item.name, view) || item.id === view) : null;
        url = '/base/' + target.baseId + '/table/' + target.id + (shown ? '/' + shown.id : '');
      }
      localStorage.setItem(nextKey, JSON.stringify({ url, at: Date.now() }));
      await open('teable', null, { newWindow: true });
      return { opened: true, url };
    },

    sign_up: (args) => enter('signup', args),
    sign_in: (args) => enter('signin', args),
  };

  async function boot() {
    try {
      self = (await dyn('acde:window')).window;
      open = (await dyn('acde:open')).open;
      self.setMenus([{
        id: 'file', label: 'File', items: [
          { id: 'new-window', label: 'New Window', shortcut: 'ctrl+n', onSelect: () => open('teable', null, { newWindow: true }).catch(() => {}) },
          { type: 'separator' },
          { id: 'close', label: 'Close Window', onSelect: () => self.close() },
        ],
      }]);
    } catch {}

    try { actions = (await dyn('acde:actions')).actions; } catch {}
    if (actions) {
      for (const [name, handler] of Object.entries(handlers)) {
        actions.handle(name, async (args, call) => {
          try { return { ok: true, output: fit(await handler(args || {}, call || {})) }; }
          catch (error) { return { error: { code: error.code || 'failed', message: String(error.message || error) } }; }
        });
      }
    }

    try {
      const next = JSON.parse(localStorage.getItem(nextKey) || 'null');
      if (next && Date.now() - next.at < 20000) {
        localStorage.removeItem(nextKey);
        if (next.url !== location.pathname) location.href = next.url;
      }
    } catch {}
    window.__teableDopame = { handlers, importCsv, parseCsv };
  }
  boot();
})();
`;

// `node cli.mjs widget …`: the widget tools without JSON quoting. The description comes on stdin, and answers print as plain lines.
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {callTool} from './tools.mjs';

export const widgetUsage = `  node cli.mjs widget make BOARD --config PATH < DESCRIPTION        (or --from NAME; also --title, --at X,Y, --width, --data JSON)
  node cli.mjs widget check --config PATH < DESCRIPTION             (reads it and places nothing; --press "Button" [--row tasks.r2] tries one; also --from, --data, --width)
  node cli.mjs widget read ITEM --config PATH [--what data|description|outline|all] [--list tasks] [--where "done = no"]
  node cli.mjs widget set ITEM tasks.r2.status=done budget=900 --config PATH
  node cli.mjs widget add ITEM LIST "Dishes | Ana" "Bins | Bo" --config PATH
  node cli.mjs widget remove ITEM tasks.r2 … --config PATH
  node cli.mjs widget press ITEM "Button label" [tasks.r2] --config PATH
  node cli.mjs widget edit ITEM --config PATH < DESCRIPTION          (or --old TEXT --new TEXT; also --title, --refresh, --fit: the card at the size of its content)
  node cli.mjs widget save ITEM NAME --config PATH [--rows] [--replace]
  node cli.mjs widget library [NAME] --config PATH [--remove]
  node cli.mjs widget help [PART]`;
export const WIDGET_FLAGS = ['rows', 'replace', 'remove', 'refresh', 'fit'];

/** `also`: the call does something without a description too (--title, --refresh, --fit), so one that does not come at once is not waited for. */
async function description(options, {also = false} = {}) {
  if (options.file) return readFile(path.resolve(options.file), 'utf8');
  if (process.stdin.isTTY) throw new Error('Give the description on standard input (<<\'EOF\' … EOF) or with --file PATH.');
  return new Promise((resolve, reject) => {
    let text = ''; const waiting = setTimeout(() => { process.stdin.destroy(); also ? resolve('') : reject(new Error('No description came on standard input. Use <<\'EOF\' … EOF or --file PATH.')); }, also ? 700 : 5000);
    process.stdin.setEncoding('utf8').on('data', part => { clearTimeout(waiting); text += part; }).on('end', () => { clearTimeout(waiting); resolve(text); }).on('error', reject);
  });
}
const plain = (out, keys) => keys.filter(key => out[key] !== undefined).map(key => {
  const value = Array.isArray(out[key]) ? out[key].join('\n') : String(out[key]);
  return ['help', 'text'].includes(key) ? value : value.includes('\n') || ['shows', 'notes', 'data', 'description', 'outline', 'changes'].includes(key) ? `${key}:\n${value}` : `${key}: ${value}`;
}).join('\n');

export async function widgetCommand(config, [action, ...rest], options) {
  const [target, ...more] = rest, need = (value, what) => { if (!value) throw new Error(`Give ${what}.\n${widgetUsage}`); return value; };
  const call = (name, input) => callTool(config, `widget.${name}`, Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)));
  switch (action) {
    case 'help': return plain(await call('help', {part: target}), ['help']);
    case 'make': {
      const at = options.at?.split(',').map(Number), data = options.data ? JSON.parse(options.data) : undefined;
      if (at && (at.length !== 2 || !at.every(Number.isFinite))) throw new Error('--at is X,Y: --at 400,0.');
      return plain(await call('make', {boardId: need(target, 'a board'), ...(options.from ? {from: options.from} : {widget: await description(options)}), title: options.title, data,
        ...(at ? {x: at[0], y: at[1]} : {}), width: options.width && Number(options.width), height: options.height && Number(options.height)}), ['itemId', 'size', 'link', 'shows', 'notes']);
    }
    case 'check': return plain(await call('check', {...(options.from ? {from: options.from} : {widget: await description(options)}), data: options.data ? JSON.parse(options.data) : undefined, width: options.width && Number(options.width), press: options.press, row: options.row}), ['reads', 'size', 'shows', 'notes', 'changes']);
    case 'read': return plain(await call('read', {itemId: need(target, 'a widget'), what: options.what, list: options.list, where: options.where}), ['title', 'description', 'data', 'outline']);
    case 'set': {
      const set = Object.fromEntries(need(more.length && more, 'what to set, such as tasks.r2.status=done').map(pair => { const cut = pair.indexOf('='); if (cut < 1) throw new Error(`Write ${pair} as path=value.`); return [pair.slice(0, cut).trim(), pair.slice(cut + 1)]; }));
      return plain(await call('data', {itemId: need(target, 'a widget'), set}), ['changed']);
    }
    case 'add': return plain(await call('data', {itemId: need(target, 'a widget'), add: {[need(more[0], 'its list')]: need(more.length > 1 && more.slice(1), 'the rows, each in quotes')}}), ['added']);
    case 'remove': return plain(await call('data', {itemId: need(target, 'a widget'), remove: need(more.length && more, 'the rows, such as tasks.r2')}), ['changed']);
    case 'press': {
      const row = options.row ?? (more.length > 1 && /(?:^|\.)r\d+$/.test(more.at(-1)) ? more.pop() : undefined);
      return plain(await call('data', {itemId: need(target, 'a widget'), press: need(more.join(' '), 'the button\'s label'), row}), ['changes']);
    }
    case 'edit': {
      // --title alone renames, --refresh alone refreshes, --fit alone fits the card. An agent's shell has no terminal, and may leave standard input open with nothing on it.
      const renaming = (options.title || options.refresh || options.fit) && !options.file, given = options.old !== undefined || renaming && process.stdin.isTTY ? '' : await description(options, {also: renaming});
      const text = options.old !== undefined ? {replace: [[options.old, options.new ?? '']]} : renaming && !given.trim() ? {} : {widget: given};
      return plain(await call('edit', {itemId: need(target, 'a widget'), title: options.title, refresh: options.refresh, fit: options.fit, ...text}), ['size', 'shows', 'notes']);
    }
    case 'save': return plain(await call('save', {itemId: need(target, 'a widget'), name: need(more[0], 'a name'), rows: options.rows, replace: options.replace}), ['saved', 'note']);
    case 'library': {
      const out = await call('library', {name: target, remove: options.remove});
      return out.widgets ? out.widgets.map(w => `${w.name}: ${w.error ? `does not read (${w.error})` : `${w.title}. ${w.holds}${w.rows ? ` with ${w.rows} rows` : ''}`}`).join('\n') || 'Nothing is saved yet.' : plain(out, ['text', 'removed']);
    }
    default: throw new Error(`Usage:\n${widgetUsage}`);
  }
}

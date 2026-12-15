import fs from 'node:fs';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { crearMotor } from '../demo/voz/core/motor.js';
const RAIZ = process.cwd();
const BASE = path.resolve(RAIZ, 'demo/voz');
const wasm = async () => { const m = await import(pathToFileURL(RAIZ + '/npm/pkg/lumen_mlight.js').href); await m.default({ module_or_path: readFileSync(RAIZ + '/npm/pkg/lumen_mlight_bg.wasm') }); return m; };
const motor = crearMotor({ wasm, urlCorpus: 'x', urlRutina: 'x', fetchImpl: async () => ({ json: async () => JSON.parse(fs.readFileSync(BASE + '/../rag/corpus.json', 'utf8')), text: async () => '' }) });
await motor.cargar();
const prod = await (await fetch('https://lumen-wasm.cadences.app/demo/voz/rutinas/explica.m')).text();
for (const q of ['que opinas de lumen', '¿qué te parece LUMEN?', 'que te parece lumen']) {
  const r = await motor.correrSeca(prod, q);
  console.log(JSON.stringify(q), '-> via:', r.via, '| ctx:', String(r.ctx || '').length, '| err:', r.error);
}

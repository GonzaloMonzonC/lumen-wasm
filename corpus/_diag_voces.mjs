import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.goto('https://lumen-wasm.cadences.app/demo/voz/?e2e=1', { waitUntil: 'domcontentloaded' });
await new Promise((r) => setTimeout(r, 1200));
const v = await p.evaluate(() => (speechSynthesis.getVoices() || []).map((x) => x.lang + ' · ' + x.name));
console.log('voces (' + v.length + '):');
for (const x of v) console.log('  ' + x);
await b.close();

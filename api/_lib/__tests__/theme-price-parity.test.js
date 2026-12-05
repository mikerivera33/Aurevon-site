// Labs theme + price parity guards.
//
//   1. Theme wiring: every public page links /theme/labs-theme.css exactly once,
//      in <head>, before the page's own inline <style> (page rules keep winning).
//      Admin consoles stay unthemed, like the motion background.
//   2. Palette: no public page carries the retired palette (#3B82F6 / #1E3A8A /
//      #1E40AF blues, their rgb triplets, or the warm #f0ede8 / #b8b3ab / #6b6760
//      greys). The replacements are AA-checked; see theme/labs-theme.css.
//   3. Fonts: every legacy family name sits behind the labs face (Cabinet
//      Grotesk / Satoshi), so the labs fonts win wherever they are loaded.
//   4. Prices: PRODUCT_CATALOG (checkout.js), tiers.js, every openAUREVONPayment
//      call, the add-on data-amount labels, the BASE_PRICES map, every
//      __CHECKOUT__ href and every dollar figure on a public page agree.
//      merch.html is excluded: its prices live in Snipcart, not the catalog.

import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TIER_NFT_MAP } from '../tiers.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

const ADMIN_PAGES = new Set(['operator.html', 'aurevon-crm.html', 'setup-wizard.html']);
const THEME_LINK = '<link rel="stylesheet" href="/theme/labs-theme.css">';

function htmlFiles(dir, out = []) {
  for (const name of readdirSync(join(ROOT, dir))) {
    const rel = dir ? `${dir}/${name}` : name;
    if (['node_modules', 'docs', '.git', 'motion', 'theme'].includes(name)) continue;
    const full = join(ROOT, rel);
    if (statSync(full).isDirectory()) htmlFiles(rel, out);
    else if (name.endsWith('.html')) out.push(rel);
  }
  return out;
}

const pages = htmlFiles('');
const publicPages = pages.filter((p) => !ADMIN_PAGES.has(p.split('/').pop()));
const adminPages = pages.filter((p) => ADMIN_PAGES.has(p.split('/').pop()));
const pricedPages = publicPages.filter((p) => p !== 'merch.html');

describe('labs theme wiring', () => {
  it('finds the expected page set', () => {
    expect(publicPages.length).toBeGreaterThanOrEqual(20);
    expect(adminPages.length).toBe(3);
  });

  it('ships the shared theme stylesheet', () => {
    expect(existsSync(join(ROOT, 'theme/labs-theme.css'))).toBe(true);
  });

  it.each(publicPages)('%s links the theme once, in <head>, before its inline <style>', (page) => {
    const html = read(page);
    expect(html.split(THEME_LINK).length - 1, `${page}: theme link count`).toBe(1);
    const at = html.indexOf(THEME_LINK);
    const head = html.indexOf('</head>');
    expect(at, `${page}: theme link must sit in <head>`).toBeLessThan(head);
    const style = html.indexOf('<style');
    if (style > -1 && style < head) expect(at, `${page}: theme link must precede inline <style>`).toBeLessThan(style);
  });

  it('self-hosts every @font-face file it declares, as real woff2 under /theme/fonts/', () => {
    const css = read('theme/labs-theme.css');
    const urls = [...css.matchAll(/@font-face\s*\{[^}]*url\('([^']+)'\)/g)].map((m) => m[1]);
    expect(urls.length).toBeGreaterThanOrEqual(2);
    for (const url of urls) {
      expect(url, 'font must be same-origin (CSP font-src self)').toMatch(/^\/theme\/fonts\/[\w-]+\.woff2$/);
      const file = join(ROOT, url.slice(1));
      expect(existsSync(file), `${url} missing`).toBe(true);
      expect(readFileSync(file).subarray(0, 4).toString('latin1'), `${url} is not woff2`).toBe('wOF2');
    }
    for (const family of ['Cabinet Grotesk', 'Satoshi']) expect(css).toContain(`font-family: '${family}'`);
  });

  it.each(adminPages)('%s (admin console) stays unthemed', (page) => {
    expect(read(page)).not.toContain('/theme/labs-theme.css');
  });
});

describe('labs palette and fonts', () => {
  const RETIRED = [
    /#3B82F6\b/i, /#1E3A8A\b/i, /#1E40AF\b/i,
    /\b59,\s*130,\s*246\b/, /\b30,\s*58,\s*138\b/, /\b30,\s*64,\s*175\b/,
    /#f0ede8\b/i, /#b8b3ab\b/i, /#6b6760\b/i,
  ];

  it.each(publicPages)('%s carries no retired palette literals', (page) => {
    const html = read(page);
    for (const re of RETIRED) expect(html, `${page} still contains ${re}`).not.toMatch(re);
  });

  it.each(publicPages)('%s puts the labs face ahead of every legacy font family', (page) => {
    const html = read(page);
    for (const m of html.matchAll(/(?:^|[^+=\w])(Archivo Black|DM Sans|Rajdhani|Space Grotesk)\b/g)) {
      const before = html.slice(Math.max(0, m.index - 40), m.index + 1);
      expect(/Cabinet Grotesk|Satoshi/.test(before), `${page}: "${m[1]}" without a labs face before it at ${m.index}`).toBe(true);
    }
  });
});

describe('price parity with PRODUCT_CATALOG', () => {
  // Static parse: importing checkout.js would pull in the Stripe SDK.
  const src = read('api/stripe/checkout.js');
  const catalog = Object.fromEntries(
    [...src.matchAll(/^\s+(\w+): \{\s*\n\s*name: '([^']*)',[\s\S]*?amount: '([\d.]+)',/gm)].map((m) => [
      m[1],
      { name: m[2], amount: Number(m[3]) },
    ]),
  );
  const amountOf = (tier) => TIER_NFT_MAP[tier]?.amount;
  const money = (s) => Number(String(s).replace(/[$,]/g, ''));
  const fmt = (n) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2 });

  it('parses the full catalog', () => {
    expect(Object.keys(catalog).sort()).toEqual(
      [
        're_bogo', 're_single', 're_full', 're_retainer', 're_enterprise', 'comm_monthly', 'comm_lifetime',
        'addon_rush', 'addon_memo', 'addon_lender', 'addon_sensitivity', 'addon_portfolio', 'addon_whitelabel',
      ].sort(),
    );
  });

  it('PRODUCT_CATALOG amounts equal tiers.js', () => {
    for (const [key, { amount }] of Object.entries(catalog)) expect(amount, key).toBe(amountOf(key));
  });

  it('every openAUREVONPayment call charges the catalog amount', () => {
    let calls = 0;
    for (const page of pricedPages) {
      for (const [, tier, amount] of read(page).matchAll(/openAUREVONPayment\(\{\s*tier:\s*'([a-z_]+)',\s*amount:\s*'([\d.,]+)'/g)) {
        calls++;
        expect(amountOf(tier), `${page}: unknown tier ${tier}`).toBeDefined();
        expect(money(amount), `${page}: ${tier}`).toBe(amountOf(tier));
      }
    }
    expect(calls).toBeGreaterThanOrEqual(7);
  });

  it('every __CHECKOUT__ key (href or JS config) names a catalog product', () => {
    const seen = new Set();
    for (const page of pricedPages) {
      for (const [, key] of read(page).matchAll(/["']__CHECKOUT__([a-z_]+)/g)) {
        seen.add(key);
        expect(catalog[key], `${page}: __CHECKOUT__${key} is not in PRODUCT_CATALOG`).toBeDefined();
      }
    }
    // Every catalog product is reachable from some page.
    expect([...seen].sort()).toEqual(Object.keys(catalog).sort());
  });

  it('add-on buttons show the catalog amount', () => {
    let labels = 0;
    for (const page of pricedPages) {
      for (const [, key, amount] of read(page).matchAll(/href="__CHECKOUT__([a-z_]+)[^"]*"[^>]*data-amount="([^"]+)"/g)) {
        labels++;
        expect(money(amount), `${page}: ${key} data-amount`).toBe(catalog[key].amount);
      }
    }
    expect(labels).toBeGreaterThanOrEqual(6);
  });

  it('aurevon-re BASE_PRICES matches tiers.js', () => {
    const m = read('aurevon-re.html').match(/const BASE_PRICES = \{([^}]*)\}/);
    expect(m).not.toBeNull();
    for (const [, tier, amount] of m[1].matchAll(/(\w+):\s*([\d.]+)/g)) expect(Number(amount), tier).toBe(amountOf(tier));
  });

  it('every dollar figure on a public page is a catalog price or a known non-price', () => {
    const allowed = new Set(Object.values(catalog).flatMap(({ amount }) => [fmt(amount), '$' + amount.toFixed(2)]));
    // Not prices: promo discount, BOGO savings, empty totals, gas-fee note, intake example figure.
    const NON_PRICE = new Set(['$50', '$200+', '$0', '$0.00', '$0.01', '$1,250,000']);
    for (const page of pricedPages) {
      for (const [token] of read(page).matchAll(/\$[0-9][0-9,]*(?:\.[0-9]+)?\+?/g)) {
        expect(allowed.has(token) || NON_PRICE.has(token), `${page}: unexpected price ${token}`).toBe(true);
      }
    }
  });
});

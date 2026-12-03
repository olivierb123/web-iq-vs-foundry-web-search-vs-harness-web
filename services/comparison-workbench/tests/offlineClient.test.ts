import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { api } from '../src/api';
import { readPreviewState } from '../src/api/previewState';
import viteConfiguration, { resolveGatewayTarget } from '../vite.config';

describe('offline API boundary', () => {
  it('does not fetch while importing the composed API seam', async () => {
    const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('SYNTHETIC network forbidden'));
    try {
      vi.resetModules();
      const { api: imported } = await import('../src/api');
      expect(imported.getCatalog().routes).toHaveLength(5);
      imported.buildPreview(imported.createInput('foundry-direct'));
      expect(network).not.toHaveBeenCalled();
    } finally {
      network.mockRestore();
    }
  });

  it('uses the exact preserved draft and shared catalogs', () => {
    expect(api.getDraft()).toBe(readFileSync(new URL('../../../Web-IQ-vs-Foundry-Web-Search-vs-Harness-Web.md', import.meta.url), 'utf8'));
    expect(api.getCatalog().scenarios.map((scenario) => scenario.id)).toEqual(['fsi', 'briefing', 'migration', 'combined']);
    expect(api.getCatalog().routes).toHaveLength(5);
    expect(api.getCatalog().claims.every((claim) => claim.checkedAt === null)).toBe(true);
  });

  it('never dispatches while inspecting all five routes', () => {
    const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network forbidden in offline tests'));
    try {
      for (const route of api.getCatalog().routes) {
        const preview = api.buildPreview(api.createInput(route.id));
        expect(preview.kind).toBe('request-preview');
        expect(preview.liveEnabled).toBe(false);
        expect(preview.observedEngine).toBe('unknown');
      }
      expect(api.listExecutions()).toEqual([]);
      expect(network).not.toHaveBeenCalled();
    } finally {
      network.mockRestore();
    }
  });

  it('keeps unsafe URLs and incompatible source controls rejected', () => {
    expect(() => api.validatePublicUrl('http://127.0.0.1/')).toThrow();
    expect(() => api.buildPreview({ ...api.createInput('foundry-direct'), scopeName: 'WrongRoute' })).toThrow(/source controls/i);
    expect(() => api.buildPreview({ ...api.createInput('web-iq'), sourceMode: 'scope', scopeName: 'SYNTHETIC_Scope' })).toThrow(/alternate modes/i);
    const preview = api.buildPreview(api.createInput('search-then-fetch'));
    expect(preview.outboundSteps[1].status).toBe('awaiting-source-selection');
    expect(preview.outboundSteps[1].request).toBeNull();
  });

  it('allows only development fixture overrides without persistence', () => {
    for (const state of ['loading', 'error', 'empty'] as const) {
      expect(readPreviewState(`?previewState=${state}`, true)).toBe(state);
      expect(readPreviewState(`?previewState=${state}`, false)).toBe('data');
    }
    expect(readPreviewState('?previewState=observed', true)).toBe('data');
  });

  it('uses the same Host/Origin-preserving proxy for server and preview without starting either', () => {
    expect(resolveGatewayTarget()).toBe('http://127.0.0.1:8787');
    expect(resolveGatewayTarget('http://127.0.0.1:49152/')).toBe('http://127.0.0.1:49152');
    expect(resolveGatewayTarget('http://127.0.0.1:65535')).toBe('http://127.0.0.1:65535');
    expect(resolveGatewayTarget('http://127.0.0.1:80/')).toBe('http://127.0.0.1');
    expect(viteConfiguration.server).toMatchObject({ host: true, allowedHosts: true, strictPort: false });
    expect(viteConfiguration.preview?.host).toBe('127.0.0.1');
    expect(viteConfiguration.server?.proxy).toEqual(viteConfiguration.preview?.proxy);
    expect(viteConfiguration.preview?.proxy).toMatchObject({ '/api': { changeOrigin: false, followRedirects: false, ws: false } });
  });

  it.each([
    'https://127.0.0.1:8787', 'http://localhost:8787', 'http://127.1:8787',
    'http://2130706433:8787', 'http://0177.0.0.1:8787', 'http://[::1]:8787',
    'http://SYNTHETIC.example:8787', 'http://127.0.0.1:0', 'http://127.0.0.1:65536',
    'http://127.0.0.1:8787/private', 'http://127.0.0.1:8787/?SYNTHETIC=secret',
    'http://127.0.0.1:8787/#SYNTHETIC', 'http://SYNTHETIC:secret@127.0.0.1:8787',
    ' http://127.0.0.1:8787', 'http://127.0.0.1:8787\\SYNTHETIC', '',
  ])('rejects unsafe proxy target %s with a fixed sanitized error', value => {
    expect(() => resolveGatewayTarget(value)).toThrow('Invalid local gateway proxy configuration. Use an HTTP 127.0.0.1 origin with a valid port.');
  });
});
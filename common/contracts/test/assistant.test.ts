import { describe, expect, it } from 'vitest';
import {
  AI_API_ORIGINS, AI_PROVIDERS, AI_VENDOR_NAMES, AI_VENDORS, aiModelLabel, DEFAULT_AI_MODELS, DEFAULT_AI_VENDOR, withLinkBrickKind,
} from '../src/assistant.ts';

describe('the providers the Link AI dialog lists', () => {
  it('are Anthropic, OpenAI, Gemini and Grok, with Anthropic and Claude Opus 5.5 the default, as the assistant ran before the list', () => {
    expect(AI_VENDORS).toEqual(['anthropic', 'openai', 'gemini', 'xai']);
    expect(DEFAULT_AI_VENDOR).toBe('anthropic');
    expect(AI_PROVIDERS.anthropic).toEqual({
      label: 'Anthropic',
      console: 'https://platform.claude.com/settings/keys',
      keyPrefix: 'sk-ant-',
      api: 'https://api.anthropic.com',
      models: [
        { id: 'claude-opus-5-5', label: 'Claude Opus 5.5' },
        { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5' },
        { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5' },
      ],
    });
    expect(DEFAULT_AI_MODELS).toEqual({ anthropic: 'claude-opus-5-5', openai: 'gpt-5.5', gemini: 'gemini-3.1-pro-preview', xai: 'grok-4.5' });
    expect(AI_VENDOR_NAMES).toEqual({ anthropic: 'Anthropic', openai: 'OpenAI', gemini: 'Google Gemini', xai: 'xAI Grok' });
    expect(AI_API_ORIGINS).toEqual(['https://api.anthropic.com', 'https://api.openai.com', 'https://generativelanguage.googleapis.com', 'https://api.x.ai']);
  });

  it("each have a name, a console on https, their keys' prefix and models with distinct ids, the default first", () => {
    for (const vendor of AI_VENDORS) {
      const { label, console, keyPrefix, api, models } = AI_PROVIDERS[vendor];
      expect(label, vendor).not.toBe('');
      expect(keyPrefix, vendor).not.toBe('');
      expect(new URL(console).protocol, vendor).toBe('https:');
      // an origin, which the CSP names as it is
      expect(new URL(api).origin, vendor).toBe(api);
      expect(new URL(api).protocol, vendor).toBe('https:');
      expect(models.length, vendor).toBeGreaterThan(0);
      expect(new Set(models.map(({ id }) => id)).size, vendor).toBe(models.length);
      expect(models.every(({ id, label }) => id !== '' && label !== ''), vendor).toBe(true);
      expect(DEFAULT_AI_MODELS[vendor], vendor).toBe(models[0]!.id);
      expect(AI_VENDOR_NAMES[vendor], vendor).toBe(label);
    }
  });

  it("name a model by its label, or by its id when it isn't in the list", () => {
    expect(aiModelLabel('anthropic', 'claude-sonnet-5-5')).toBe('Claude Sonnet 5.5');
    expect(aiModelLabel('anthropic', 'claude-opus-4-8')).toBe('claude-opus-4-8');
  });
});

describe("a Link Brick's brick_kind", () => {
  it('is added at the end of code without one, in Python or R, and code with one is kept', () => {
    expect(withLinkBrickKind('def handle() -> int:\n    return 1\n\n\n')).toBe("def handle() -> int:\n    return 1\n\nbrick_kind = 'link'\n");
    expect(withLinkBrickKind('handle <- function() 1\n', 'r')).toBe('handle <- function() 1\n\nbrick_kind <- "link"\n');
    for (const code of ["x = 1\nbrick_kind = 'link'\n", 'brick_kind <- "link"\nhandle <- function() 1\n', "brick_kind='link'"]) {
      expect(withLinkBrickKind(code)).toBe(code);
    }
  });
});

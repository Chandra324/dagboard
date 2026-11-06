import { describe, expect, it } from 'vitest';
import { gitServer, isGitServer, isQuotaExceeded } from '../src/storage.ts';

describe('a git server by its URL', () => {
  it("is the URL's origin, over HTTPS anywhere or plain HTTP on the device", () => {
    expect(gitServer('https://git.example.com/ada/dagboards.git')).toBe('https://git.example.com');
    expect(gitServer(' https://git.example.com:8443/ada ')).toBe('https://git.example.com:8443');
    expect(gitServer('http://localhost:3000/ada/dagboards')).toBe('http://localhost:3000');
    expect(gitServer('http://127.0.0.1:8080')).toBe('http://127.0.0.1:8080');
    expect(gitServer('http://[::1]:9000/')).toBe('http://[::1]:9000');
  });

  it('is none for plain HTTP on another host, another scheme, a user name or password, or no URL', () => {
    for (const url of ['http://192.168.1.20:3000/ada', 'http://git.example.com/ada', 'git://localhost/ada', 'ssh://git@example.com/ada', 'https://ada:secret@git.example.com/ada', 'git.example.com/ada', '']) {
      expect(gitServer(url), url).toBeUndefined();
    }
  });

  it('names a host as its origin alone, never GitHub or GitLab by their names', () => {
    expect(isGitServer('https://git.example.com')).toBe(true);
    expect(isGitServer('http://localhost:3000')).toBe(true);
    for (const host of ['github.com', 'gitlab.com', 'https://git.example.com/ada', 'http://git.example.com', 3000, undefined]) {
      expect(isGitServer(host), String(host)).toBe(false);
    }
  });
});

describe("the browser's refusal of a write for want of storage", () => {
  it('is a QuotaExceededError, by its name, or a DOMException with the legacy code 22', () => {
    expect(isQuotaExceeded(new DOMException('', 'QuotaExceededError'))).toBe(true);
    expect(isQuotaExceeded(Object.assign(new Error(''), { name: 'QuotaExceededError' }))).toBe(true);
    const legacy = Object.defineProperties(new DOMException('', 'Error'), { name: { value: 'QUOTA_EXCEEDED_ERR' }, code: { value: 22 } });
    expect(isQuotaExceeded(legacy)).toBe(true);
  });

  it("is no other error, nor a value that isn't one", () => {
    for (const err of [new DOMException('', 'AbortError'), new Error('QuotaExceededError'), { code: 22 }, 'QuotaExceededError', null, undefined]) {
      expect(isQuotaExceeded(err), String(err)).toBe(false);
    }
  });
});

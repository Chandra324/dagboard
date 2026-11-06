// The server's settings from its command line and environment: stdio and dagboard.ai's
// app by default, HTTP with its port, each variable, the app's base as a folder, --help and --version, the relay's port,
// timeout and file, or none, and the values it refuses.
import { describe, expect, it } from 'vitest';
import { MAX_RELAY_TIMEOUT, settingsFrom } from '../src/settings.ts';

const RELAY = { port: 8787, file: '/home/me/.config/dagboard-mcp/relay.json', callTimeoutMs: 300_000 };

describe('the settings', () => {
  it("are stdio, dagboard.ai's app and the relay on 8787 by default", () => {
    expect(settingsFrom([], {}, '/home/me')).toEqual({ transport: 'stdio', port: 8080, appBase: 'https://dagboard.ai/', connectDomains: [], relay: RELAY });
  });

  it('take HTTP and its port from the command line, and the rest from the environment', () => {
    expect(settingsFrom(['--http', '--port', '9000'], {
      MCP_APP_BASE: 'http://localhost:4173/',
      MCP_CONNECT_DOMAINS: ' https://api.github.com/ , https://raw.githubusercontent.com,',
    }, '/home/me')).toEqual({
      transport: 'http',
      port: 9000,
      appBase: 'http://localhost:4173/',
      connectDomains: ['https://api.github.com', 'https://raw.githubusercontent.com'],
      relay: RELAY,
    });
    expect(settingsFrom(['--http', '--port', '0'], {}).port).toBe(0);
    expect(settingsFrom([], { MCP_APP_BASE: 'http://localhost:4173/app' }).appBase).toBe('http://localhost:4173/app/');
    expect(settingsFrom([], { MCP_APP_BASE: 'https://dagboard.ai' }).appBase).toBe('https://dagboard.ai/');
    expect(settingsFrom(['--help'], {}).print).toBe('help');
    expect(settingsFrom(['--version'], {}).print).toBe('version');
  });

  it("take the relay's port from the command line or the environment, or none for off, its timeout, and its file", () => {
    expect(settingsFrom(['--relay-port', '9999'], { MCP_RELAY_PORT: '9000' }, '/home/me').relay).toEqual({ ...RELAY, port: 9999 });
    expect(settingsFrom([], { MCP_RELAY_PORT: '9000', MCP_RELAY_TIMEOUT: '60' }, '/home/me').relay).toEqual({ ...RELAY, port: 9000, callTimeoutMs: 60_000 });
    expect(settingsFrom([], { MCP_RELAY_TIMEOUT: String(MAX_RELAY_TIMEOUT) }, '/home/me').relay!.callTimeoutMs).toBe(2_147_483_000);
    expect(settingsFrom(['--relay-port', 'off'], {})).not.toHaveProperty('relay');
    expect(settingsFrom([], { MCP_RELAY_PORT: 'off' })).not.toHaveProperty('relay');
    expect(settingsFrom([], { XDG_CONFIG_HOME: '/xdg' }, '/home/me').relay!.file).toBe('/xdg/dagboard-mcp/relay.json');
    expect(settingsFrom([], { XDG_CONFIG_HOME: '/xdg', MCP_RELAY_FILE: '/tmp/relay.json' }).relay!.file).toBe('/tmp/relay.json');
  });

  it("refuse an unknown option, a port that is none, without --http or the relay's, and plain HTTP but on this machine", () => {
    expect(() => settingsFrom(['--host', '0.0.0.0'], {})).toThrow("Unknown option '--host'");
    expect(() => settingsFrom(['--http', '--port', 'eighty'], {})).toThrow('--port must be a port number');
    expect(() => settingsFrom(['--http', '--port', '70000'], {})).toThrow('--port must be a port number');
    expect(() => settingsFrom(['--port', '9000'], {})).toThrow('--port is for --http');
    expect(() => settingsFrom(['--http', '--port', '8787'], {})).toThrow("--port and the relay's port are both 8787");
    expect(() => settingsFrom(['--http', '--port', '9000'], { MCP_RELAY_PORT: '9000' })).toThrow("the relay's port are both 9000");
    expect(settingsFrom(['--http', '--port', '8787', '--relay-port', 'off'], {}).port).toBe(8787);
    expect(settingsFrom(['--http', '--port', '0', '--relay-port', '0'], {}).port).toBe(0);
    expect(() => settingsFrom(['--relay-port', 'on'], {})).toThrow('--relay-port and MCP_RELAY_PORT must be a port number or off');
    expect(() => settingsFrom([], { MCP_RELAY_PORT: '65536' })).toThrow('must be a port number or off');
    expect(() => settingsFrom([], { MCP_RELAY_TIMEOUT: '0' })).toThrow('MCP_RELAY_TIMEOUT must be a number of seconds');
    // A longer delay than a timer holds fires at once, so every call in the tab would stop
    expect(() => settingsFrom([], { MCP_RELAY_TIMEOUT: '99999999' })).toThrow('MCP_RELAY_TIMEOUT must be at most 2147483 seconds');
    expect(() => settingsFrom([], { MCP_APP_BASE: 'http://dagboard.ai/' })).toThrow('MCP_APP_BASE must be an https URL');
    expect(() => settingsFrom([], { MCP_CONNECT_DOMAINS: 'http://example.com' })).toThrow('MCP_CONNECT_DOMAINS must be an https URL');
  });
});

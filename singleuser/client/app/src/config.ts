// The app's config: where its links out go. The sidebar's Learn more links Discord and
// GitHub only once their URLs are set here: Discord's invite once there's a server,
// and GitHub once there's a public repo for users' issues. The site's footer links
// the same Discord. Its docs and legal documents are the app's own pages. Settings → AI's Local AI
// apps tell the user to run @microquant/mcp from npm only once the release says it's there.

/** The app's links out. */
export interface AppConfig {
  /** The community's Discord server. Without it, Learn more has no Discord. */
  discordUrl?: string;
  /** The public repository. Without it, Learn more has no GitHub. */
  githubUrl?: string;
  /**
   * Whether `@microquant/mcp` is on npm, so Settings → AI's Local AI apps say how to add it to an
   * AI app, and let it use the workspace. Without it, they say they're coming soon, unless this
   * browser's flags turn them on (flags.ts), and the page doesn't connect to an MCP server.
   */
  mcpOnNpm?: boolean;
}

export const APP_CONFIG: AppConfig = {
  // An invite that never expires and has no use limit
  discordUrl: 'https://discord.gg/JAra84ZFuR',
};

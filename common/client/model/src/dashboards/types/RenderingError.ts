export class RenderingError extends Error {
  renderMsg: string;

  constructor(message: string) {
    super();
    this.renderMsg = message;
  }
}

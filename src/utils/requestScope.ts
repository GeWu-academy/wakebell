export class RequestScope {
  private controller: AbortController | null = null;
  private active = true;

  start(): AbortController {
    this.controller?.abort();
    this.controller = new AbortController();
    return this.controller;
  }

  isCurrent(controller: AbortController): boolean {
    return this.active && this.controller === controller && !controller.signal.aborted;
  }

  dispose(): void {
    this.active = false;
    this.controller?.abort();
    this.controller = null;
  }
}

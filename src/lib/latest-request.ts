/** Invalidates asynchronous picker/scanner results when a newer selection starts. */
export class LatestRequest {
  private sequence = 0;
  start() {
    const sequence = ++this.sequence;
    return () => sequence === this.sequence;
  }
  cancel() {
    this.sequence++;
  }
}

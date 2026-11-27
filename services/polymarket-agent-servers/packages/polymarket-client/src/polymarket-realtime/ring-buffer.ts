export class RingBuffer<T> {
  private items: T[] = [];

  constructor(private readonly maxSize = 500) {}

  push(item: T) {
    this.items.push(item);
    if (this.items.length > this.maxSize) {
      this.items.shift();
    }
  }

  latest(limit = this.maxSize): T[] {
    return this.items.slice(-limit);
  }

  clear() {
    this.items = [];
  }
}

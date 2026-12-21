import type { StateStore } from './types'
export class MemoryStore implements StateStore {
  private m = new Map<string, unknown>()
  async get<T>(k: string) { return this.m.get(k) as T | undefined }
  async set<T>(k: string, v: T) { this.m.set(k, structuredClone(v)) }
}

/// <reference types="node" />
import { ReadableStream, TransformStream, WritableStream } from 'node:stream/web'

for (const [name, value] of Object.entries({
  ReadableStream,
  TransformStream,
  WritableStream,
})) {
  Object.defineProperty(globalThis, name, {
    value,
    configurable: true,
    writable: true,
  })
}

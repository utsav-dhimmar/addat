/** Holds asynchronous work until a test releases it. */
export function deferred<T>() {
  const completion: { resolve?: (value: T) => void } = {};
  const promise = new Promise<T>((finish) => {
    completion.resolve = finish;
  });
  if (!completion.resolve) throw new Error("Promise is not initialized");
  return { promise, resolve: completion.resolve };
}

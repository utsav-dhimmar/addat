import "@testing-library/jest-dom/vitest";
import { webcrypto } from "node:crypto";

// jsdom does not implement the router's scroll reset.
window.scrollTo = () => undefined;

// VM pools expose jsdom's window as the global, and its `crypto` has no
// `subtle`. The in-memory API hashes tag reservations with it, so keep the
// Node Web Crypto that the forked pool already provides.
if (!window.crypto.subtle) {
  Object.defineProperty(window, "crypto", { value: webcrypto, configurable: true });
}

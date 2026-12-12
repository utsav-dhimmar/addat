import "@testing-library/jest-dom/vitest";

// jsdom does not implement the router's scroll reset.
window.scrollTo = () => undefined;

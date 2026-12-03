import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactElement } from "react";

export function renderWithQuery(element: ReactElement, client = new QueryClient()) {
  return render(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
}

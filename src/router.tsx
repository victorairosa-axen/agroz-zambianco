import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    // "/API/..." não casa com "/api/..." (defesa extra ao login do middleware)
    caseSensitive: true,
    defaultPreloadStaleTime: 0,
  });

  return router;
};

"use client";

import { requireJson, xmatrixRawResponse } from "./api-client";
export { directHubRequest } from "./hub-transport";

/** Explicit Hub URLs use the same transport and renewal path as ordinary Web API requests. */
export async function hubReadResponse(input: { hubPath: string; webUrl: string; token: string;
  priority?: RequestInit["priority"];
  signal?: AbortSignal; method?: "GET" | "POST" | "PUT" | "PATCH"; body?: unknown; headers?: Record<string, string> }): Promise<Response> {
  return xmatrixRawResponse(input.webUrl, {
    method: input.method ?? "GET",
    signal: input.signal,
    ...(input.priority && { priority: input.priority }),
    headers: {
      ...input.headers,
      ...(input.token ? { Authorization: `Bearer ${input.token}` } : {}),
      ...(input.body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(input.body === undefined ? {} : { body: JSON.stringify(input.body) }),
  }, input.hubPath);
}

/** A request's JSON, from the Hub straight when it answers this page (`hubReadResponse`). */
export async function xmatrixHubRead<T>(input: { hubPath: string; webUrl: string; token: string;
  signal?: AbortSignal; method?: "GET" | "POST" | "PUT" | "PATCH"; body?: unknown }): Promise<T> {
  return requireJson<T>(await hubReadResponse(input), input.signal);
}

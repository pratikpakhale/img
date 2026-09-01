/// <reference lib="webworker" />
import * as Comlink from "comlink";
import { render } from "./pipeline";

/**
 * Spread rather than exposed directly: Comlink wants a plain object, not a
 * module namespace. Everything the bench asks of the pixels goes through here,
 * so a large export never touches the thread that is drawing the grid.
 */
const api = { render };

export type ImageWorkerApi = typeof api;

Comlink.expose(api);

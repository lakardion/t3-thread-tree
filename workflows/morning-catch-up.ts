import { body, options } from "./lib/morning-catch-up.ts";

const { workflow } = T3;

/**
 * Lists the threads that look done, the threads that wait, and the paused
 * runs. Then it asks you once. Your answer settles or snoozes the threads.
 *
 * Needs:
 * - the workflow file in a git checkout of the repo
 * - that checkout is a T3 project
 */
export default workflow("morning-catch-up", options, body);

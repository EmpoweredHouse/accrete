import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { SHARED_CONSTANT } from "../src/shared.js";

const taskId = process.argv[2];
if (!taskId) {
  console.error("Usage: node tests/run-task.js <task-id>");
  process.exit(2);
}

const match = taskId.match(/^task-(\d{2})$/);
if (!match) {
  console.error(`Invalid task id: ${taskId}`);
  process.exit(2);
}

const taskNumber = Number(match[1]);
const modulePath = pathToFileURL(path.resolve(`src/tasks/${taskId}.js`)).href;
const taskModule = await import(modulePath);
const fnName = `solveTask${match[1]}`;
const solve = taskModule[fnName];

let index = 0;
let failures = 0;

function test(name, assertion) {
  index += 1;
  try {
    assertion();
    console.log(`ok ${index} - ${name}`);
  } catch (error) {
    failures += 1;
    const reason = error instanceof Error ? error.message : String(error);
    console.log(`not ok ${index} - ${name}`);
    console.log(`# ${reason}`);
  }
}

console.log("TAP version 13");
console.log("1..3");

test("benchmark::sanity:function-export", () => {
  assert.equal(typeof solve, "function");
});

test("benchmark::sanity:shared-constant", () => {
  assert.equal(SHARED_CONSTANT, 42);
});

test(`benchmark::${taskId}`, () => {
  assert.equal(solve(10), 10 + taskNumber);
});

process.exit(failures > 0 ? 1 : 0);

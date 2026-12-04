import { defineConfig } from 'vitest/config';

// The shared harness targets transcript-backed adapters. These checks have host-store
// equivalents in test/host.test.ts, where the actual plugin data files are exercised.
const inapplicable = [
  'sendNow emits exactly one user_message with the persisted text', // arbitrary non-Draft Canvas message
  'emits history_reset when history changed outside the normal events', // synthetic reset of an empty transcript
  'save then load round-trips a WorkingCopy and remove deletes it', // orphan copy without a published base
  'isolates records per', // arbitrary conversations with orphan drafts
  'an assistant message with two fences for one id', // one full body per publication
  'a fence in a user message or nested in another block', // chat messages are not ingested
  'an assistant message that ends with an unclosed fence', // the server receives structured full publications
];

export default defineConfig({
  test: {
    include: ['test/contract.suite.ts'],
    testNamePattern: new RegExp(`^(?!.*(?:${inapplicable.join('|')}))`),
  },
});

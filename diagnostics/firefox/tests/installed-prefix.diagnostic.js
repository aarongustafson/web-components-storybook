import { test } from '@playwright/test';
import { beginObservation, finishObservation } from '../observe.js';

test.beforeEach(beginObservation);
test.afterEach(finishObservation);
await import('../fixtures/tabs-artifact.fixture.js');

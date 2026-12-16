import { test } from '@playwright/test';
import { beginObservation, finishObservation } from '../observe.js';

test.beforeEach(beginObservation);
test.afterEach(finishObservation);
await import('../../../test/catalog.spec.js');

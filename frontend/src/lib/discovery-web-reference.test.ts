import test from 'node:test';
import assert from 'node:assert/strict';
import { createDiscoveryInterview } from './discovery/engine';
import type { DiscoveryAnswer } from './discovery/schema';
import { minimalEstimateSchema } from './quote/estimate-input';
import { discoveryWebEstimateInput } from './discovery-web-reference';

const confirmed = (value: DiscoveryAnswer['value']): DiscoveryAnswer => ({ value, status: 'confirmed', origin: 'client', evidence: [] });

test('discovery maps known web choices to the public estimator without sending written responses', () => {
 const document = createDiscoveryInterview();
 document.answers['solution.types'] = confirmed(['corporate']);
 document.answers['solution.modules'] = confirmed(['web']);
 document.answers['web.content'] = confirmed(['catalog', 'gallery', 'forms']);
 document.answers['web.commerce'] = confirmed(false);
 document.answers['business.problem'] = confirmed('private client notes');
 const request = discoveryWebEstimateInput(document);
 assert.deepEqual(minimalEstimateSchema.parse(request), {projectType:'catalog',design:'essential',timeline:'flexible',features:['catalog','gallery','contact'],hasOtherFunctions:false});
 assert.ok(!JSON.stringify(request).includes('private client notes'));
 document.answers['web.commerce'].status = 'pending';
 assert.equal(discoveryWebEstimateInput(document), null);
 document.answers['web.commerce'] = confirmed(false);
 document.answers['solution.modules'] = confirmed(['web','inventory']);
 assert.equal(discoveryWebEstimateInput(document), null);
 document.answers['solution.modules'] = confirmed(['web']);
 document.answers['web.content'] = confirmed(['blog']);
 assert.equal(discoveryWebEstimateInput(document), null);
});

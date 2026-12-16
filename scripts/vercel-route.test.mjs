import test from 'node:test';
import assert from 'node:assert/strict';
import {restoreApiUrl} from '../server/vercel-route.js';
test('Vercel rewrite preserves API route, methods and OAuth query data',()=>{
 assert.equal(restoreApiUrl('/api/bootstrap'),'/api/bootstrap');
 assert.equal(restoreApiUrl('/api/index?__gs_path=complaints%2FABCD%2Fstatus'),'/api/complaints/ABCD/status');
 assert.equal(restoreApiUrl('/api/index?__gs_path=auth/google/callback&state=test&code=one%2Btwo'),'/api/auth/google/callback?state=test&code=one%2Btwo');
 assert.equal(restoreApiUrl('/api/funds?__gs_path=auth/google'),'/api/funds');
 assert.throws(()=>restoreApiUrl('/api/index?__gs_path=https://evil.example'));
 assert.throws(()=>restoreApiUrl('/api/index?__gs_path=..%2Fauth'));
});

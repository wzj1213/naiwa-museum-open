import test from 'node:test';
import assert from 'node:assert/strict';
import {exhibitLink,linkedExhibit,savedWorks} from '../src/bookmarks.js';
import {works} from '../src/collection.js';

test('all exhibits round-trip through the current host path without joining a group or forwarding parameters',()=>{
 const exhibits=works.map(work=>({work}));
 for(const exhibit of exhibits){
   const {id}=exhibit.work;
   const url=exhibitLink('https://museum.invalid/visit/index.html?view=watch&auth=private#join=ABCDEFGH',id);
   assert.equal(url,'https://museum.invalid/visit/index.html?work='+id);
   assert.equal(linkedExhibit(new URL(url).searchParams.get('work'),exhibits),exhibit);
 }
 for(const id of [null,undefined,'','unknown','__proto__','constructor','x=0&z=0'])
   assert.equal(linkedExhibit(id,exhibits),null);
 assert.equal(exhibitLink('file:///example/museum.html','angel'),null);
 assert.equal(exhibitLink('http://localhost:1234/?work=angel','watch'),'http://localhost:1234/?work=watch');
});

test('old or corrupted bookmark data can never invent an entry',()=>{
 for(const value of [undefined,null,'not JSON','true','7','{}','"watch"'])
   assert.equal(savedWorks(value,works).size,0);
 const pins=savedWorks('["angel","watch","angel","unknown","__proto__",43,null]',works);
 assert.deepEqual(pins,new Set(['angel','watch']));
});

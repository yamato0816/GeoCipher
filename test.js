require("./core.js");
const assert=require("node:assert/strict");
const C=globalThis.GeoCipher;
let passed=0;
for(let i=0;i<24;i++){
 const classic=i%4===0,type=["text","url","program"][i%3];
 const payload=classic?"HELLO VIVANT":i%3===0?"こんにちは、幾何学の世界！".repeat(i+1):i%3===1?"https://example.com/"+"a".repeat(i*3):"PRINT hello\nADD 2 3\n".repeat(i+1);
 const g=C.generate(payload,type,classic),pdf=C.pdf(g.pieces,"A report (experimental) on geometry and energy. A new analysis of research.");
 const p=C.parsePDF(pdf),d=C.solve(p);
 assert.equal(p.length,g.pieces.length);assert.equal((new TextDecoder().decode(pdf).match(/\/Type \/Page\b/g)||[]).length,g.pieces.length);
 assert.equal(d.text,payload);assert.equal(d.type,type);assert.equal(d.holes,g.holes);assert.equal(d.faces.length,6);assert.equal(d.sheets.length,g.layers);passed++;
}
for(const payload of ["a","😀", "x".repeat(1591),"https://example.com/?a=1&b=2"]){
 const g=C.generate(payload,"text");assert.equal(C.solve(C.parsePDF(C.pdf(g.pieces))).text,payload);passed++;
}
assert.throws(()=>C.generate("x".repeat(14),"text",true));
assert.throws(()=>C.generate("x".repeat(1592),"text"));
assert.throws(()=>C.parsePDF(new Uint8Array([1,2,3])));
const p=C.generate("test","text").pieces;
assert.throws(()=>C.solve(p.slice(1)));
for(const cover of ["a","A short note. This document presents a comparison.","a verylongunbrokenwordwithmanyletters and a b c d e f g","Research (a) with backslash \\ and data."]){
 const g=C.generate("layout test");assert.equal(C.solve(C.parsePDF(C.pdf(g.pieces,cover))).text,"layout test");passed++;
}
console.log(passed+" roundtrip tests passed; invalid inputs rejected.");

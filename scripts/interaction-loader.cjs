/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const ts = require("typescript");
const matrix = "docs/functional-interaction-audit/interaction-matrix.json";
const ids = new Map(JSON.parse(fs.readFileSync(matrix,"utf8")).rows.map(r=>[r.id,r.key]));

// Add attributes only to DOM nodes and primitives known to forward their props.
module.exports = function interactionLoader(source) {
  if(process.env.LIVESCHOOL_INTERACTION_TEST!=="1")throw Error("Fixture-only loader");
  const name = this.resourcePath.slice(this.rootContext.length+1).replaceAll("\\","/");
  if(!name.startsWith("src/"))return source;
  this.addDependency(this.rootContext+"/"+matrix);
  const file=ts.createSourceFile(name,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  const edits=[];
  function walk(n){
    if(ts.isJsxOpeningElement(n)||ts.isJsxSelfClosingElement(n)){
      const tag=n.tagName.getText(file);
      const p=file.getLineAndCharacterOfPosition(n.getStart(file));
      const id=ids.get(name+":"+(p.line+1)+":"+(p.character+1));
      if(id&&/^(?:[a-z]|Button$|Link$|TabsTrigger$|Input$|Textarea$)/.test(tag)){
        edits.push([n.tagName.end,' data-interaction="'+id+'"']);
      }
    }
    ts.forEachChild(n,walk);
  }
  walk(file);
  for(const [i,text] of edits.reverse())source=source.slice(0,i)+text+source.slice(i);
  return source;
};

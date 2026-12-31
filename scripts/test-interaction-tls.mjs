import {spawnSync} from "node:child_process";
import {createServer} from "node:https";
import {request} from "node:http";
import {existsSync} from "node:fs";
const binary="C:/Program Files/Git/usr/bin/openssl.exe";
const result=spawnSync(existsSync(binary)?binary:"openssl",["req","-x509","-nodes","-newkey","rsa:2048","-subj","/CN=127.0.0.1","-days","1","-addext","subjectAltName=IP:127.0.0.1","-keyout","-","-out","-"],{encoding:"utf8"});
if(result.status!==0)throw Error("Local TLS fixture requires OpenSSL");
const pem=result.stdout;
createServer({key:pem,cert:pem},(req,res)=>{
  if(req.headers.host!=="127.0.0.1:3185"){res.writeHead(403);res.end();return}
  const upstream=request({method:req.method,path:req.url,hostname:"127.0.0.1",port:3184,
    headers:{...req.headers,"x-forwarded-proto":"https","x-forwarded-host":req.headers.host}},reply=>{
    res.writeHead(reply.statusCode,reply.headers);
    reply.pipe(res);
  });
  upstream.on("error",()=>{res.writeHead(502);res.end()});
  req.pipe(upstream);
}).listen(3185,"127.0.0.1");

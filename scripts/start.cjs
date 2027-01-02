require('dotenv').config();
// 한 번 읽은 코드를 기억해 둬서 다음에 더 빨리 켜져요. 못 해도 그냥 켜져요.
try{require('node:module').enableCompileCache?.(require('node:path').join(__dirname,'../node_modules/.cache/studiomin'));}catch{}
if(process.env.DATA_ROOT){const fs=require('node:fs'),path=require('node:path');const root=path.resolve(process.env.DATA_ROOT);fs.mkdirSync(root,{recursive:true});process.chdir(root);}
require('../dist/index.js');

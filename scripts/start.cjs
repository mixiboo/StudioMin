require('dotenv').config();
if(process.env.DATA_ROOT){const fs=require('node:fs'),path=require('node:path');const root=path.resolve(process.env.DATA_ROOT);fs.mkdirSync(root,{recursive:true});process.chdir(root);}
require('../dist/index.js');

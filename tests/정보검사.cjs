const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
fs.mkdirSync('tmp',{recursive:true});
const dir=fs.mkdtempSync(path.resolve('tmp/studio-info-'));
process.env.LEVELS_FILE=path.join(dir,'l.json');process.env.AUTOMOD_FILE=path.join(dir,'a.json');process.env.PROFANITY_FILE=path.join(dir,'p.json');
const {Collection}=require('discord.js');
test('/서버정보, /유저정보 임베드',async()=>{
 const roles=new Collection([['g',{id:'g',position:0}],['r1',{id:'r1',position:2}]]);
 const member={displayColor:0,displayAvatarURL:()=>'https://cdn.discordapp.com/a.png',roles:{cache:roles},joinedTimestamp:Date.now(),premiumSinceTimestamp:null,isCommunicationDisabled:()=>false,voice:{channelId:null}};
 const guild={id:'g',name:'스튜디오',ownerId:'o',createdTimestamp:Date.now(),memberCount:3,premiumTier:1,premiumSubscriptionCount:2,verificationLevel:1,description:null,iconURL:()=>null,bannerURL:()=>null,
  channels:{cache:new Collection([['a',{type:0}],['b',{type:2}],['c',{type:4}]])},members:{cache:new Collection([['bot',{user:{bot:true}}]]),fetch:async()=>member},roles:{cache:roles},emojis:{cache:new Collection()},stickers:{cache:new Collection()}};
 guild.fetch=async()=>guild;
 const user={id:'u',username:'min',displayName:'민준',bot:false,createdTimestamp:Date.now(),displayAvatarURL:()=>'https://cdn.discordapp.com/a.png',bannerURL:()=>null};user.fetch=async()=>user;
 const replies=[];
 const i={guild,user,options:{getUser:()=>null},reply:async o=>replies.push(o)};
 await require('../dist/commands/info/server-info').execute(i);
 await require('../dist/commands/info/user-info').execute(i);
 const s=replies[0].embeds[0].toJSON(),u=replies[1].embeds[0].toJSON();
 assert.equal(s.title,'스튜디오');assert.ok(s.fields.find(f=>f.name==='채널').value.includes('음성 1'));
 assert.ok(u.fields.find(f=>f.name==='역할 1개').value.includes('<@&r1>'));assert.equal(u.fields.find(f=>f.name==='레벨').value,'0 (0 XP)');
});

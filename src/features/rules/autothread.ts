import { MessageType, PermissionFlagsBits as P, SlashCommandBuilder, type ChatInputCommandInteraction, type Message, type TextChannel } from 'discord.js';
import { managerGuild } from '../../services/opsShared';
import { isTrusted } from '../safety/shared';
import { F, actorOf, addOptions, answer, featureStore, formSection, missingPerms, needStaff, settingsReply, type Command, type Feature, type Section } from '../kit';

// 자동 스레드: 정한 채널에 글이 올라오면 그 글에 댓글 스레드를 바로 열어요.

const WHO = { all: '모두의 글', staff: '관리진의 글만', photo: '사진이나 파일이 있는 글만' }, KEEP = { '60': '1시간', '1440': '하루', '4320': '3일', '10080': '일주일' };
export const store = featureStore('autothread', {
    enabled: F.toggle(false, '자동 스레드 사용', { slash: '사용' }), channels: F.channels('스레드를 열 채널'), who: F.select<keyof typeof WHO>('all', WHO, '어떤 글에 열까요', { slash: '대상' }),
    name: F.text('{내용}', 80, '스레드 이름', { min: 1, slash: '이름', hint: '{내용}은 글의 첫 줄, {이름}은 쓴 사람, {날짜}는 오늘이에요' }), keep: F.select<keyof typeof KEEP>('1440', KEEP, '조용하면 접는 때', { slash: '접는때' }),
    first: F.text('', 300, '스레드에 먼저 올릴 말', { ph: '예: 댓글은 여기에 남겨 주세요' }),
}, () => ({ made: 0 }), { check: n => { if (n.enabled && !n.channels.length) throw new Error('스레드를 열 채널을 하나 이상 골라 주세요.'); } });
const DAY = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric' });
/** 글의 첫 줄에서 멘션과 서식, 주소를 걷어 내고 이름을 지어요. 남는 말이 없으면 쓴 사람 이름을 써요. */
export function threadName(shape: string, content: string, author: string, at = Date.now()): string {
    const line = content.replace(/<a?:(\w+):\d+>/g, '').replace(/<[@#][!&]?\d+>/g, '').replace(/https?:\/\/\S+/g, '').split('\n').map(x => x.replace(/^[#>\-\s]+/, '').replace(/[*_~`|]/g, '').trim()).find(Boolean) ?? '';
    const out = shape.replace(/\{(내용|이름|날짜)\}/g, (_, k) => k === '내용' ? line || `${author} 님의 글` : k === '이름' ? author : DAY.format(at)).replace(/\s+/g, ' ').trim(); return (out || `${author} 님의 글`).slice(0, 100);
}
function open(m: Message): Promise<void> | undefined {
    if (!m.guild || !m.author || m.author.bot || m.webhookId || m.hasThread || (m.type !== MessageType.Default && m.type !== MessageType.Reply)) return undefined; const s = store.settings(m.guild.id);
    if (!s.enabled || !s.channels.includes(m.channelId) || (s.who === 'staff' && !isTrusted(m.member)) || (s.who === 'photo' && !m.attachments.size)) return undefined; const guildId = m.guild.id;
    return m.startThread({ name: threadName(s.name, m.content, m.member?.displayName ?? m.author.username), autoArchiveDuration: Number(s.keep), reason: '자동 스레드' }).then(async t => {
        store.touch(guildId, d => { d.made++; }); if (s.first) await t.send({ content: s.first, allowedMentions: { parse: [] } });
    }).catch(e => { if (![10008, 160004].includes((e as any)?.code)) console.error('자동 스레드 실패:', (e as Error)?.message); }); // 글이 이미 지워졌거나 스레드가 있으면 괜찮아요
}
const data = new SlashCommandBuilder().setName('자동스레드').setDescription('글마다 댓글 스레드를 여는 채널을 정해요 (관리진)').setDMPermission(false)
    .addSubcommand(s => s.setName('추가').setDescription('이 채널의 글마다 스레드를 열어요').addChannelOption(o => o.setName('채널').setDescription('스레드를 열 채널').setRequired(true).addChannelTypes(0, 5)))
    .addSubcommand(s => s.setName('빼기').setDescription('이 채널은 그만 열어요').addChannelOption(o => o.setName('채널').setDescription('뺄 채널').setRequired(true).addChannelTypes(0, 5)))
    .addSubcommand(s => addOptions(s.setName('설정').setDescription('어떤 글에 열지와 이름을 정해요'), store.fields));
const command: Command = {
    data,
    execute: (i: ChatInputCommandInteraction) => answer(i, async () => {
        const guild = managerGuild(i.guild!), sub = i.options.getSubcommand(), a = actorOf(i as any); needStaff(a, 'automod'); if (sub === '설정') return settingsReply(i, 'autothread', store);
        const ch = i.options.getChannel('채널', true), s = store.settings(guild.id), rest = s.channels.filter(x => x !== ch.id && guild.channels.cache.has(x));
        if (sub === '빼기') { if (!s.channels.includes(ch.id)) throw new Error('자동 스레드 채널이 아니에요.'); await store.save(guild, { channels: rest, enabled: s.enabled && rest.length > 0 }, a); return `<#${ch.id}>에는 스레드를 열지 않을게요.`; }
        await store.save(guild, { channels: [...rest, ch.id], enabled: true }, a); return `<#${ch.id}>에 글이 올라오면 댓글 스레드를 열게요.`;
    }),
};
/** 채널마다 스레드를 열 수 있는지 봐요. */
const cannot = (guild: import('discord.js').Guild, ids: string[]) => { const me = guild.members.me; return me ? ids.map(id => guild.channels.cache.get(id) as TextChannel | undefined).filter(ch => ch && !ch.permissionsFor(me)?.has([P.ViewChannel, P.CreatePublicThreads])).map(ch => `#${ch!.name}에서 봇이 스레드를 만들 수 없어요. 채널 권한에서 공개 스레드 만들기를 켜 주세요.`) : []; };
export const autothread: Feature = {
    id: 'autothread', store, commands: [command], on: { messageCreate: open },
    sections: c => {
        const guild = managerGuild(c.guild), s = store.settings(guild.id);
        return [
            { kind: 'intro', on: s.enabled, text: '정한 채널에 글이 올라오면 그 글에 댓글 스레드를 바로 열어요. 공지나 자랑 채널이 댓글로 밀리지 않아요.', commands: ['/자동스레드 추가', '/자동스레드 설정'], warn: [...missingPerms(guild, 'CreatePublicThreads'), ...cannot(guild, s.channels)] },
            { kind: 'stats', items: [{ label: '정한 채널', value: `${s.channels.length}개` }, { label: '지금까지 연 스레드', value: `${store.get(guild.id).made.toLocaleString('ko-KR')}개` }] },
            formSection('설정', store.fields, s, guild, { action: 'autothread.save' }),
        ] as Section[];
    },
};
